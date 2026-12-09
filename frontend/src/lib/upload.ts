import api from "@/lib/api";
import {
  apiError,
  DOCUMENT_ACCEPT,
  IMAGE_ACCEPT,
  type DocumentItem,
  type Photo,
} from "@/lib/services";

/** Ukuran chunk — sinkron dengan CHUNK_SIZE di backend (2 MB). */
export const CHUNK_SIZE = 2 * 1024 * 1024;

/** Batas maksimal upload (MB) — samakan dengan MAX_UPLOAD_MB di backend. */
export const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 100);

/** Batas efektif dari server (Pengaturan admin bisa mengubahnya). */
let effectiveMaxMb = MAX_UPLOAD_MB;

/** Ambil batas efektif terbaru dari GET /api/config. Gagal = pakai nilai lama. */
export async function refreshUploadLimit(): Promise<void> {
  try {
    const { getAppConfig } = await import("@/lib/services");
    const cfg = await getAppConfig();
    if (cfg.max_upload_mb > 0) effectiveMaxMb = cfg.max_upload_mb;
  } catch {
    // Abaikan: validasi server tetap menjadi penentu akhir.
  }
}

export interface UploadProgress {
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
  currentChunk: number;
  totalChunks: number;
}

export class UploadValidationError extends Error {}

function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

/** Validasi di sisi client sebelum upload dimulai (server tetap memvalidasi ulang). */
export function validateFile(file: File, kind: "document" | "photo"): void {
  const allowed = (kind === "photo" ? IMAGE_ACCEPT : DOCUMENT_ACCEPT)
    .split(",")
    .map((s) => s.trim());
  const ext = extensionOf(file.name);
  if (!ext || !allowed.includes(ext)) {
    throw new UploadValidationError(
      `Ekstensi file "${file.name}" tidak diizinkan. Yang diizinkan: ${allowed.join(", ")}`
    );
  }
  if (file.size <= 0) {
    throw new UploadValidationError("File kosong tidak bisa diunggah.");
  }
  if (file.size > effectiveMaxMb * 1024 * 1024) {
    throw new UploadValidationError(
      `Ukuran file ${(file.size / 1024 / 1024).toFixed(1)} MB melebihi batas maksimal ${effectiveMaxMb} MB.`
    );
  }
}

interface InitResponse {
  upload_id: string;
  chunk_size: number;
  total_chunks: number;
}

export interface ChunkedUploadOptions {
  kind: "document" | "photo";
  file: File;
  title?: string;
  description?: string;
  albumId?: string;
  folderId?: string;
  onProgress?: (p: UploadProgress) => void;
  signal?: AbortSignal;
}

/**
 * Upload file besar secara bertahap (chunked):
 * init → kirim chunk 2 MB satu per satu → complete.
 * Mengembalikan record dokumen/foto yang dibuat server.
 */
export async function chunkedUpload<T = DocumentItem | Photo>(
  opts: ChunkedUploadOptions
): Promise<T> {
  const { kind, file, onProgress, signal } = opts;
  validateFile(file, kind);

  const init = await api
    .post<InitResponse>("/uploads/init", {
      kind,
      album_id: opts.albumId ?? null,
      folder_id: opts.folderId ?? null,
      file_name: file.name,
      file_size: file.size,
      title: opts.title ?? null,
      description: opts.description ?? null,
    })
    .then((r) => r.data)
    .catch((e) => {
      throw new Error(apiError(e));
    });

  const chunkSize = init.chunk_size || CHUNK_SIZE;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
  let uploaded = 0;

  try {
    for (let i = 0; i < totalChunks; i++) {
      if (signal?.aborted) {
        await api.delete(`/uploads/${init.upload_id}`).catch(() => undefined);
        throw new Error("Upload dibatalkan.");
      }
      const slice = file.slice(i * chunkSize, Math.min(file.size, (i + 1) * chunkSize));
      await api.put(`/uploads/${init.upload_id}/chunk/${i}`, slice, {
        headers: { "Content-Type": "application/octet-stream" },
        signal,
        onUploadProgress: (ev) => {
          const inChunk = ev.loaded ?? 0;
          onProgress?.({
            percent: Math.min(100, Math.round(((uploaded + inChunk) / file.size) * 100)),
            uploadedBytes: uploaded + inChunk,
            totalBytes: file.size,
            currentChunk: i + 1,
            totalChunks,
          });
        },
      });
      uploaded += slice.size;
      onProgress?.({
        percent: Math.round((uploaded / file.size) * 100),
        uploadedBytes: uploaded,
        totalBytes: file.size,
        currentChunk: i + 1,
        totalChunks,
      });
    }
  } catch (e) {
    // Bersihkan sesi di server bila chunk gagal di tengah jalan.
    await api.delete(`/uploads/${init.upload_id}`).catch(() => undefined);
    if (e instanceof Error && e.message === "Upload dibatalkan.") throw e;
    throw new Error(apiError(e));
  }

  return api
    .post<T>(`/uploads/${init.upload_id}/complete`, null, { signal })
    .then((r) => r.data)
    .catch((e) => {
      throw new Error(apiError(e));
    });
}
