"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import { fileUrl } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  categoryIcon,
  formatBytes,
  listTrash,
  purgeTrashItem,
  restoreTrashItem,
  type TrashItem,
} from "@/lib/services";

function TrashContent() {
  const currentUser = useAuthStore((s) => s.user);
  const showOwner = currentUser?.role === "admin" || currentUser?.role === "superadmin";
  const [items, setItems] = useState<TrashItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await listTrash());
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRestore(item: TrashItem) {
    try {
      await restoreTrashItem(item.kind, item.id);
      setNotice(`"${item.file_name}" berhasil dipulihkan.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onPurge(item: TrashItem) {
    if (!confirm(`Hapus PERMANEN "${item.file_name}"? File akan hilang dari disk dan tidak bisa dipulihkan.`)) return;
    try {
      await purgeTrashItem(item.kind, item.id);
      setNotice(`"${item.file_name}" dihapus permanen.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <main className="container py-4">
      <h1 className="h3 mb-1">
        <i className="bi bi-trash3 me-2"></i>Sampah
      </h1>
      <p className="text-muted">
        Dokumen dan foto yang dihapus masuk ke sini terlebih dahulu. Pulihkan bila masih
        dibutuhkan, atau hapus permanen untuk membebaskan disk.
      </p>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}
      {notice && (
        <div className="alert alert-success alert-dismissible" role="alert">
          {notice}
          <button type="button" className="btn-close" onClick={() => setNotice(null)}></button>
        </div>
      )}

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>File</th>
                <th>Jenis</th>
                {showOwner && <th>Pemilik</th>}
                <th>Ukuran</th>
                <th>Dihapus</th>
                <th className="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={showOwner ? 6 : 5} className="text-center text-muted py-4">
                    Sampah kosong. Belum ada file yang dihapus.
                  </td>
                </tr>
              )}
              {items.map((item) => (
                <tr key={`${item.kind}-${item.id}`}>
                  <td>
                    <div className="fw-semibold">
                      <i className={`bi ${item.kind === "photo" ? "bi-file-image" : categoryIcon("document")} me-2 text-primary`}></i>
                      {item.title || item.file_name}
                    </div>
                    <div className="text-muted small">{item.file_name}</div>
                  </td>
                  <td>
                    <span className={`badge ${item.kind === "photo" ? "bg-info text-dark" : "bg-secondary"}`}>
                      {item.kind === "photo" ? "Foto" : "Dokumen"}
                    </span>
                  </td>
                  {showOwner && <td>{item.owner_name ?? "-"}</td>}
                  <td>{formatBytes(item.file_size)}</td>
                  <td>
                    {item.deleted_at
                      ? new Date(item.deleted_at).toLocaleString("id-ID")
                      : "-"}
                  </td>
                  <td className="text-end">
                    <div className="btn-group">
                      <a
                        className="btn btn-sm btn-outline-secondary"
                        href={fileUrl(item.file_path)}
                        target="_blank"
                        rel="noreferrer"
                        title="Lihat file"
                      >
                        <i className="bi bi-eye"></i>
                      </a>
                      <button
                        className="btn btn-sm btn-outline-success"
                        onClick={() => onRestore(item)}
                        title="Pulihkan"
                      >
                        <i className="bi bi-arrow-counterclockwise"></i>
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => onPurge(item)}
                        title="Hapus permanen"
                      >
                        <i className="bi bi-trash-fill"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

export default function TrashPage() {
  return (
    <AuthGuard>
      <TrashContent />
    </AuthGuard>
  );
}
