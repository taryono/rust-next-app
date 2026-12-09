"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  EmptyState,
  ErrorAlert,
  PageHeader,
  cardCls,
  inputCls,
} from "@/components/arsipku-ui";
import { fileUrl } from "@/lib/api";
import {
  apiError,
  deletePhoto,
  listAlbums,
  listAllPhotos,
  type Album,
  type Photo,
} from "@/lib/services";

function GalleryContent() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumId, setAlbumId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (filter = "") => {
    try {
      setPhotos(await listAllPhotos(filter));
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
    listAlbums()
      .then(setAlbums)
      .catch(() => setAlbums([]));
  }, [load]);

  async function onDelete(p: Photo) {
    if (!confirm(`Hapus foto "${p.title || p.file_name}"?`)) return;
    try {
      await deletePhoto(p.id);
      await load(albumId);
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <ArsipKuShell active="galeri">
      <PageHeader
        title="Galeri"
        subtitle="Semua foto dari seluruh album dalam satu tampilan."
        icon="gallery_thumbnail"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="max-w-xs">
        <select
          className={inputCls}
          value={albumId}
          onChange={(e) => {
            setAlbumId(e.target.value);
            load(e.target.value);
          }}
        >
          <option value="">Semua Album</option>
          {albums.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {photos.length === 0 ? (
        <EmptyState icon="image" text="Belum ada foto. Buat album dulu, lalu unggah foto ke dalamnya." />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {photos.map((p) => (
            <article key={p.id} className={`${cardCls} overflow-hidden flex flex-col`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(p.file_path)} alt={p.title} className="w-full h-[200px] object-cover" />
              <div className="px-3 py-2 flex-1">
                <div className="font-label text-label-lg text-light-on-surface truncate">{p.title || p.file_name}</div>
                <div className="font-body text-body-sm text-light-on-surface-variant flex items-center gap-1">
                  <MsIcon name="folder" size={14} />
                  {p.album_name}
                  {p.owner_name ? ` · ${p.owner_name}` : ""}
                </div>
              </div>
              <div className="px-3 py-2 border-t border-light-outline-variant flex gap-1.5">
                <a
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-light-primary text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change font-label text-label-sm"
                  href={fileUrl(p.file_path)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MsIcon name="visibility" size={16} />
                  Lihat
                </a>
                <button
                  type="button"
                  className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error hover:border-light-error transition-colors duration-state-change"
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

export default function GalleryPage() {
  return (
    <AuthGuard>
      <GalleryContent />
    </AuthGuard>
  );
}
