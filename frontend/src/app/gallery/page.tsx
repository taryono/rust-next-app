"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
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
    <main className="container py-4">
      <h1 className="h3 mb-3">
        <i className="bi bi-images me-2"></i>Galeri
      </h1>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}

      <div className="row mb-3">
        <div className="col-md-4">
          <select
            className="form-select"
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
      </div>

      {photos.length === 0 ? (
        <div className="alert alert-info">
          Belum ada foto. Buat album dulu, lalu unggah foto ke dalamnya.
        </div>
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
                    <i className="bi bi-folder me-1"></i>
                    {p.album_name}
                    {p.owner_name ? ` · ${p.owner_name}` : ""}
                  </div>
                </div>
                <div className="card-footer d-flex gap-1 py-2">
                  <a
                    className="btn btn-sm btn-outline-primary flex-fill"
                    href={fileUrl(p.file_path)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <i className="bi bi-eye me-1"></i>Lihat
                  </a>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => onDelete(p)}>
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

export default function GalleryPage() {
  return (
    <AuthGuard>
      <GalleryContent />
    </AuthGuard>
  );
}
