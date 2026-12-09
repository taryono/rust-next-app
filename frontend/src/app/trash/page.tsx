"use client";

import { useCallback, useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  ErrorAlert,
  PageHeader,
  SuccessAlert,
  cardCls,
  iconBtnCls,
  tdCls,
  thCls,
} from "@/components/arsipku-ui";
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
    <ArsipKuShell active="sampah">
      <PageHeader
        title="Sampah"
        subtitle="Dokumen dan foto yang dihapus masuk ke sini terlebih dahulu. Pulihkan bila masih dibutuhkan, atau hapus permanen untuk membebaskan disk."
        icon="delete"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}
      {notice && <SuccessAlert message={notice} onClose={() => setNotice(null)} />}

      <section className={`${cardCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={thCls}>File</th>
                <th className={thCls}>Jenis</th>
                {showOwner && <th className={thCls}>Pemilik</th>}
                <th className={thCls}>Ukuran</th>
                <th className={thCls}>Dihapus</th>
                <th className={`${thCls} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={showOwner ? 6 : 5} className="px-4 py-10 text-center font-body text-body-md text-light-on-surface-variant">
                    Sampah kosong. Belum ada file yang dihapus.
                  </td>
                </tr>
              )}
              {items.map((item) => (
                <tr key={`${item.kind}-${item.id}`} className="border-b border-light-outline-variant/60 hover:bg-light-surface-container-low transition-colors duration-state-change">
                  <td className={tdCls}>
                    <div className="font-label text-label-lg flex items-center gap-2">
                      <MsIcon
                        name={item.kind === "photo" ? "image" : categoryIcon("document")}
                        size={20}
                        className="text-light-primary shrink-0"
                      />
                      {item.title || item.file_name}
                    </div>
                    <div className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">{item.file_name}</div>
                  </td>
                  <td className={tdCls}>
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                        item.kind === "photo"
                          ? "bg-light-tertiary text-light-on-tertiary"
                          : "bg-light-surface-container-high text-light-on-surface"
                      }`}
                    >
                      {item.kind === "photo" ? "Foto" : "Dokumen"}
                    </span>
                  </td>
                  {showOwner && <td className={tdCls}>{item.owner_name ?? "-"}</td>}
                  <td className={tdCls}>{formatBytes(item.file_size)}</td>
                  <td className={tdCls}>
                    {item.deleted_at ? new Date(item.deleted_at).toLocaleString("id-ID") : "-"}
                  </td>
                  <td className={`${tdCls} text-right`}>
                    <div className="inline-flex gap-1.5">
                      <a className={iconBtnCls} href={fileUrl(item.file_path)} target="_blank" rel="noreferrer" title="Lihat file">
                        <MsIcon name="visibility" size={17} />
                      </a>
                      <button
                        type="button"
                        className={`${iconBtnCls} hover:!bg-light-tertiary hover:!text-light-on-tertiary hover:!border-light-tertiary`}
                        onClick={() => onRestore(item)}
                        title="Pulihkan"
                      >
                        <MsIcon name="restore_from_trash" size={17} />
                      </button>
                      <button
                        type="button"
                        className={`${iconBtnCls} hover:!bg-light-error-container hover:!text-light-error hover:!border-light-error`}
                        onClick={() => onPurge(item)}
                        title="Hapus permanen"
                      >
                        <MsIcon name="delete_forever" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ArsipKuShell>
  );
}

export default function TrashPage() {
  return (
    <AuthGuard>
      <TrashContent />
    </AuthGuard>
  );
}
