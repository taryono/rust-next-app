"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  EmptyState,
  ErrorAlert,
  PageHeader,
  cardCls,
  iconBtnCls,
  inputCls,
  labelCls,
  primaryBtnCls,
} from "@/components/arsipku-ui";
import {
  apiError,
  createAlbum,
  deleteAlbum,
  listAlbums,
  updateAlbum,
  type Album,
} from "@/lib/services";

function AlbumsContent() {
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
    <ArsipKuShell active="album">
      <PageHeader
        title="Album Saya"
        subtitle="Buat album dan kelompokkan foto berdasarkan tema."
        icon="photo_library"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <section className={cardCls}>
        <header className="px-5 py-3 border-b border-light-outline-variant font-headline text-title-md text-light-on-surface">
          Buat Album Baru
        </header>
        <form onSubmit={onCreate} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className={labelCls}>Nama Album</label>
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="mis. Liburan 2026"
            />
          </div>
          <div className="md:col-span-5">
            <label className={labelCls}>Deskripsi</label>
            <input
              className={inputCls}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat (opsional)"
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" className={`${primaryBtnCls} w-full`}>
              <MsIcon name="add" size={18} />
              Buat
            </button>
          </div>
        </form>
      </section>

      {editing && (
        <form onSubmit={onSaveEdit} className={`${cardCls} p-5 flex flex-col gap-3`}>
          <div className="font-headline text-title-md text-light-on-surface">Edit Album</div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <input
                className={inputCls}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
              />
            </div>
            <div className="md:col-span-5">
              <input
                className={inputCls}
                value={editing.description ?? ""}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Deskripsi"
              />
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className={`${primaryBtnCls} flex-1`}>Simpan</button>
              <button
                type="button"
                className="flex-1 inline-flex items-center justify-center px-3 py-2 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low font-label text-label-lg"
                onClick={() => setEditing(null)}
              >
                Batal
              </button>
            </div>
          </div>
        </form>
      )}

      {albums.length === 0 ? (
        <EmptyState icon="photo_library" text="Belum ada album. Buat album pertamamu lewat formulir di atas." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {albums.map((a) => (
            <article key={a.id} className={`${cardCls} flex flex-col overflow-hidden`}>
              <div className="p-5 flex flex-col gap-2 flex-1">
                <div className="flex items-start justify-between">
                  <span className="w-12 h-12 rounded bg-light-surface-container text-light-tertiary inline-flex items-center justify-center">
                    <MsIcon name="folder_open" size={26} />
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-light-tertiary text-light-on-tertiary font-label text-label-sm">
                    {a.photo_count} foto
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface mt-1">{a.name}</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {a.description || "Tidak ada deskripsi"}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-auto">
                  Dibuat {new Date(a.created_at).toLocaleDateString("id-ID")}
                </p>
              </div>
              <div className="px-5 py-3 border-t border-light-outline-variant flex gap-2">
                <Link href={`/albums/${a.id}`} className={`${primaryBtnCls} flex-1 !py-1.5`}>
                  <MsIcon name="photo_library" size={17} />
                  Buka
                </Link>
                <button type="button" className={iconBtnCls} onClick={() => setEditing(a)} title="Edit">
                  <MsIcon name="edit" size={17} />
                </button>
                <button
                  type="button"
                  className={`${iconBtnCls} hover:!bg-light-error-container hover:!text-light-error hover:!border-light-error`}
                  onClick={() => onDelete(a)}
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

export default function AlbumsPage() {
  return (
    <AuthGuard>
      <AlbumsContent />
    </AuthGuard>
  );
}
