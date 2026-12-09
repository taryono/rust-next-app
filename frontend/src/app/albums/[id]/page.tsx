"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  EmptyState,
  ErrorAlert,
  Spinner,
  cardCls,
  inputCls,
  labelCls,
  primaryBtnCls,
} from "@/components/arsipku-ui";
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

  const smallBtn =
    "flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors duration-state-change";

  return (
    <ArsipKuShell active="album">
      <div>
        <Link
          href="/albums"
          className="inline-flex items-center gap-1 font-label text-label-lg text-light-primary hover:underline"
        >
          <MsIcon name="arrow_back" size={18} />
          Kembali ke Album
        </Link>
        <h1 className="font-headline text-display-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
          {album?.name ?? "Album"}
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">{album?.description || ""}</p>
      </div>

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <section className={cardCls}>
        <header className="px-5 py-3 border-b border-light-outline-variant font-headline text-title-md text-light-on-surface">
          Tambah Foto ke Album
        </header>
        <form onSubmit={onUpload} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className={labelCls}>Judul Foto</label>
            <input
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Kosongkan untuk pakai nama file"
            />
          </div>
          <div className="md:col-span-5">
            <label className={labelCls}>File Foto</label>
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_ACCEPT}
              className={inputCls}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" className={`${primaryBtnCls} w-full`} disabled={busy}>
              <MsIcon name={busy ? "hourglass_top" : "upload"} size={18} />
              Unggah
            </button>
          </div>
        </form>
      </section>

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
        <EmptyState icon="image" text="Album ini masih kosong. Unggah foto pertamamu." />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {photos.map((p) => (
            <article key={p.id} className={`${cardCls} overflow-hidden flex flex-col`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(p.file_path)} alt={p.title} className="w-full h-[200px] object-cover" />
              <div className="px-3 py-2 flex-1">
                <div className="font-label text-label-lg text-light-on-surface truncate">{p.title || p.file_name}</div>
                <div className="font-body text-body-sm text-light-on-surface-variant">
                  {new Date(p.created_at).toLocaleDateString("id-ID")}
                </div>
              </div>
              <div className="px-3 py-2 border-t border-light-outline-variant flex gap-1.5">
                <a className={smallBtn} href={fileUrl(p.file_path)} target="_blank" rel="noreferrer" title="Lihat">
                  <MsIcon name="visibility" size={17} />
                </a>
                <button type="button" className={smallBtn} onClick={() => onRename(p)} title="Ganti judul">
                  <MsIcon name="edit" size={17} />
                </button>
                <button
                  type="button"
                  className={`${smallBtn} hover:!bg-light-error-container hover:!text-light-error hover:!border-light-error`}
                  onClick={() => onDelete(p)}
                  title="Hapus"
                >
                  <MsIcon name="delete" size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </ArsipKuShell>
  );
}

function AlbumDetailWithParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <AlbumDetailContent id={id} />;
}

export default function AlbumDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <AuthGuard>
      <Suspense fallback={<Spinner />}>
        <AlbumDetailWithParams params={params} />
      </Suspense>
    </AuthGuard>
  );
}
