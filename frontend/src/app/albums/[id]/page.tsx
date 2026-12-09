"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import FilePreview from "@/components/FilePreview";
import UploadProgressBar from "@/components/UploadProgress";
import { fileUrl } from "@/lib/api";
import { chunkedUpload, CHUNK_SIZE, type UploadProgress } from "@/lib/upload";
import {
  apiError,
  deletePhoto,
  getAlbum,
  IMAGE_ACCEPT,
  listPhotos,
  updatePhoto,
  type Album,
  type Photo,
} from "@/lib/services";

function AlbumDetailContent({ id }: { id: string }) {
  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastUploaded, setLastUploaded] = useState<Photo | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([getAlbum(id), listPhotos(id)]);
      setAlbum(a);
      setPhotos(p);
    } catch (e) {
      setError(apiError(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Pilih file foto dulu");
      return;
    }
    setBusy(true);
    setError(null);
    setUploadError(null);
    setLastUploaded(null);
    setProgress({
      percent: 0,
      uploadedBytes: 0,
      totalBytes: file.size,
      currentChunk: 0,
      totalChunks: Math.max(1, Math.ceil(file.size / CHUNK_SIZE)),
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const photo = await chunkedUpload<Photo>({
        kind: "photo",
        file,
        title,
        albumId: id,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setLastUploaded(photo);
      setTitle("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : apiError(err));
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function onDelete(p: Photo) {
    if (!confirm(`Hapus foto "${p.title || p.file_name}"?`)) return;
    try {
      await deletePhoto(p.id);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onRename(p: Photo) {
    const t = prompt("Judul foto:", p.title);
    if (t === null) return;
    try {
      await updatePhoto(p.id, t);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <main className="container py-4">
      <Link href="/albums" className="btn btn-link px-0 mb-2">
        <i className="bi bi-arrow-left me-1"></i>Kembali ke Album
      </Link>

      <h1 className="h3 mb-1">{album?.name ?? "Album"}</h1>
      <p className="text-muted">{album?.description || ""}</p>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}

      <div className="card mb-4">
        <div className="card-header fw-semibold">Tambah Foto ke Album</div>
        <div className="card-body">
          <form onSubmit={onUpload} className="row g-3">
            <div className="col-md-5">
              <label className="form-label">Judul Foto</label>
              <input
                className="form-control"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Kosongkan untuk pakai nama file"
              />
            </div>
            <div className="col-md-5">
              <label className="form-label">File Foto</label>
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_ACCEPT}
                className="form-control"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button className="btn btn-primary w-100" disabled={busy}>
                {busy ? (
                  <span className="spinner-border spinner-border-sm"></span>
                ) : (
                  <>
                    <i className="bi bi-upload me-1"></i>Unggah
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {(busy || uploadError) && (
        <UploadProgressBar
          fileName={file?.name ?? ""}
          progress={progress}
          error={uploadError}
          onCancel={() => abortRef.current?.abort()}
        />
      )}

      {lastUploaded && !busy && (
        <FilePreview
          filePath={lastUploaded.file_path}
          fileName={lastUploaded.file_name}
          category="image"
          fileSize={lastUploaded.file_size}
          title={lastUploaded.title}
        />
      )}

      {photos.length === 0 ? (
        <div className="alert alert-info">Album ini masih kosong. Unggah foto pertamamu.</div>
      ) : (
        <div className="row g-3">
          {photos.map((p) => (
            <div className="col-6 col-md-3" key={p.id}>
              <div className="card h-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(p.file_path)} alt={p.title} className="card-img-top gallery-img" />
                <div className="card-body py-2">
                  <div className="small fw-semibold text-truncate">{p.title || p.file_name}</div>
                  <div className="text-muted small">
                    {new Date(p.created_at).toLocaleDateString("id-ID")}
                  </div>
                </div>
                <div className="card-footer d-flex gap-1 py-2">
                  <a
                    className="btn btn-sm btn-outline-primary flex-fill"
                    href={fileUrl(p.file_path)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <i className="bi bi-eye"></i>
                  </a>
                  <button className="btn btn-sm btn-outline-secondary flex-fill" onClick={() => onRename(p)}>
                    <i className="bi bi-pencil"></i>
                  </button>
                  <button className="btn btn-sm btn-outline-danger flex-fill" onClick={() => onDelete(p)}>
                    <i className="bi bi-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

function AlbumDetailWithParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <AlbumDetailContent id={id} />;
}

export default function AlbumDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <AuthGuard>
      <Suspense
        fallback={
          <main className="container py-5 text-center">
            <div className="spinner-border text-primary" role="status"></div>
          </main>
        }
      >
        <AlbumDetailWithParams params={params} />
      </Suspense>
    </AuthGuard>
  );
}
