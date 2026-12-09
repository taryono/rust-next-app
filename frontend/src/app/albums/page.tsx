"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import FolderManager from "@/components/FolderManager";
import { EmptyState, ErrorAlert, PageHeader } from "@/components/arsipku-ui";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  createAlbum,
  deleteAlbum,
  listAlbums,
  updateAlbum,
  type Album,
} from "@/lib/services";

function AlbumsContent() {
  const isSuperadmin = useAuthStore((s) => s.user?.role === "superadmin");
  const [albums, setAlbums] = useState<Album[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Album | null>(null);

  const load = useCallback(async () => {
    try {
      setAlbums(await listAlbums());
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createAlbum(name, description);
      setName("");
      setDescription("");
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onDelete(a: Album) {
    if (!confirm(`Hapus album "${a.name}" beserta semua fotonya?`)) return;
    try {
      await deleteAlbum(a.id);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateAlbum(editing.id, editing.name, editing.description ?? "");
      setEditing(null);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <AppShell active="album">
      <PageHeader
        title="Album Saya"
        subtitle="Buat album dan kelompokkan foto berdasarkan tema."
        icon="bi-collection"
      />

      {/* Manajemen folder dokumen — hanya tampil untuk superadmin */}
      {isSuperadmin && <FolderManager />}

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="card card-arsip mb-4">
        <div className="card-header fw-semibold">Buat Album Baru</div>
        <div className="card-body">
          <form onSubmit={onCreate} className="row g-3">
            <div className="col-md-5">
              <label className="form-label fw-semibold">Nama Album</label>
              <input
                className="form-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="mis. Liburan 2026"
              />
            </div>
            <div className="col-md-5">
              <label className="form-label fw-semibold">Deskripsi</label>
              <input
                className="form-control"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
              />
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button className="btn btn-primary w-100">
                <i className="bi bi-plus-lg me-1"></i>Buat
              </button>
            </div>
          </form>
        </div>
      </div>

      {editing && (
        <form onSubmit={onSaveEdit} className="card card-arsip card-body mb-4">
          <div className="fw-semibold mb-2">Edit Album</div>
          <div className="row g-2">
            <div className="col-md-5">
              <input
                className="form-control"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
              />
            </div>
            <div className="col-md-5">
              <input
                className="form-control"
                value={editing.description ?? ""}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Deskripsi"
              />
            </div>
            <div className="col-md-2 d-flex gap-2">
              <button className="btn btn-primary flex-fill">Simpan</button>
              <button
                type="button"
                className="btn btn-outline-secondary flex-fill"
                onClick={() => setEditing(null)}
              >
                Batal
              </button>
            </div>
          </div>
        </form>
      )}

      {albums.length === 0 ? (
        <EmptyState icon="bi-collection" text="Belum ada album. Buat album pertamamu lewat formulir di atas." />
      ) : (
        <div className="row g-4">
          {albums.map((a) => (
            <div className="col-md-4" key={a.id}>
              <div className="card card-arsip h-100">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <span className="icon-tile icon-tile-green">
                      <i className="bi bi-folder2-open"></i>
                    </span>
                    <span className="badge bg-success">{a.photo_count} foto</span>
                  </div>
                  <h2 className="h5 mt-2">{a.name}</h2>
                  <p className="text-muted small">
                    {a.description || "Tidak ada deskripsi"}
                  </p>
                  <p className="text-muted small mb-0">
                    Dibuat {new Date(a.created_at).toLocaleDateString("id-ID")}
                  </p>
                </div>
                <div className="card-footer d-flex gap-2 bg-white">
                  <Link href={`/albums/${a.id}`} className="btn btn-sm btn-primary flex-fill">
                    <i className="bi bi-images me-1"></i>Buka
                  </Link>
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setEditing(a)}
                    title="Edit"
                  >
                    <i className="bi bi-pencil"></i>
                  </button>
                  <button
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => onDelete(a)}
                    title="Hapus"
                  >
                    <i className="bi bi-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export default function AlbumsPage() {
  return (
    <AuthGuard>
      <AlbumsContent />
    </AuthGuard>
  );
}
