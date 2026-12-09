"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { ErrorAlert, PageHeader, SuccessAlert } from "@/components/arsipku-ui";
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
    <AppShell active="sampah">
      <PageHeader
        title="Sampah"
        subtitle="Dokumen dan foto yang dihapus masuk ke sini terlebih dahulu. Pulihkan bila masih dibutuhkan, atau hapus permanen untuk membebaskan disk."
        icon="bi-trash3"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}
      {notice && <SuccessAlert message={notice} onClose={() => setNotice(null)} />}

      <div className="card card-arsip">
        <div className="table-responsive">
          <table className="table table-arsip align-middle mb-0">
            <thead>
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
                    <div className="text-muted small font-monospace">{item.file_name}</div>
                  </td>
                  <td>
                    <span className={`badge ${item.kind === "photo" ? "bg-success" : "bg-secondary"}`}>
                      {item.kind === "photo" ? "Foto" : "Dokumen"}
                    </span>
                  </td>
                  {showOwner && <td>{item.owner_name ?? "-"}</td>}
                  <td>{formatBytes(item.file_size)}</td>
                  <td>{item.deleted_at ? new Date(item.deleted_at).toLocaleString("id-ID") : "-"}</td>
                  <td className="text-end">
                    <a
                      className="btn btn-sm btn-outline-primary me-1"
                      href={fileUrl(item.file_path)}
                      target="_blank"
                      rel="noreferrer"
                      title="Lihat file"
                    >
                      <i className="bi bi-eye"></i>
                    </a>
                    <button
                      className="btn btn-sm btn-outline-success me-1"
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

export default function TrashPage() {
  return (
    <AuthGuard>
      <TrashContent />
    </AuthGuard>
  );
}
