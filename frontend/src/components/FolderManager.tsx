"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorAlert } from "@/components/arsipku-ui";
import { fileUrl } from "@/lib/api";
import {
  apiError,
  createFolder,
  deleteFolder,
  formatBytes,
  getFolderContents,
  listFolders,
  listRoles,
  updateFolder,
  type FolderContents,
  type FolderItem,
  type RoleItem,
} from "@/lib/services";

/**
 * Manajemen folder/direktori dokumen — khusus superadmin (desain "Buat Folder
 * Baru"). Kiri: form Detail Direktori (buat/edit folder, induk, kuota, role
 * yang diizinkan). Kanan: Struktur Direktori — klik folder untuk melihat
 * subfolder + semua file di dalamnya.
 */
export default function FolderManager() {
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Form
  const [editing, setEditing] = useState<FolderItem | null>(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [quota, setQuota] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Isi folder yang sedang dibuka
  const [contents, setContents] = useState<FolderContents | null>(null);

  const load = useCallback(async () => {
    try {
      const [f, r] = await Promise.all([listFolders(), listRoles()]);
      setFolders(f);
      setRoles(r);
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setEditing(null);
    setName("");
    setParentId("");
    setQuota("");
    setRoleIds([]);
  }

  function startEdit(f: FolderItem) {
    setEditing(f);
    setName(f.name);
    setParentId(f.parent_id ?? "");
    setQuota(f.quota_gb != null ? String(f.quota_gb) : "");
    setRoleIds(f.roles.map((r) => r.id));
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        parent_id: parentId === "" ? null : parentId,
        quota_gb: quota.trim() === "" ? null : Number(quota),
        role_ids: roleIds,
      };
      if (editing) {
        await updateFolder(editing.id, payload);
      } else {
        await createFolder(payload);
      }
      resetForm();
      await load();
      if (contents) {
        setContents(await getFolderContents(contents.folder.id));
      }
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(f: FolderItem) {
    if (
      !confirm(
        `Hapus folder "${f.path}" beserta subfoldernya? Dokumen di dalamnya tidak ikut terhapus (foldernya dikosongkan).`,
      )
    )
      return;
    try {
      await deleteFolder(f.id);
      if (editing?.id === f.id) resetForm();
      if (contents?.folder.id === f.id) setContents(null);
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function openFolder(f: FolderItem) {
    try {
      setContents(await getFolderContents(f.id));
    } catch (err) {
      setError(apiError(err));
    }
  }

  const parentOptions = folders.filter((f) => f.id !== editing?.id);

  return (
    <section className="mb-4" aria-label="Manajemen folder dokumen">
      <div className="mb-3">
        <h2 className="h4 mb-1">Buat Folder Baru</h2>
        <p className="text-muted mb-0">
          Atur struktur direktori baru beserta izin akses role dan batas kuota
          penyimpanan.
        </p>
      </div>

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="row g-4">
        {/* ===== Detail Direktori (form) ===== */}
        <div className="col-lg-7">
          <form onSubmit={onSave} className="card card-arsip card-body h-100">
            <h3 className="h5 mb-0">Detail Direktori</h3>
            <p className="text-muted small">
              Isi nama folder dan lokasi induk pada penyimpanan utama
            </p>

            <div className="mb-3">
              <label className="form-label fw-semibold" htmlFor="folder-name">
                Nama Folder
              </label>
              <input
                id="folder-name"
                className="form-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Arsip_Pajak_2026"
                required
              />
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label fw-semibold" htmlFor="folder-parent">
                  Lokasi Induk
                </label>
                <select
                  id="folder-parent"
                  className="form-select"
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                >
                  <option value="">/ (induk utama)</option>
                  {parentOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.path}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold" htmlFor="folder-quota">
                  Batas Kuota (GB)
                </label>
                <input
                  id="folder-quota"
                  type="number"
                  min={0}
                  className="form-control"
                  value={quota}
                  onChange={(e) => setQuota(e.target.value)}
                  placeholder="Tanpa batas"
                />
              </div>
            </div>

            <div className="mb-3">
              <span className="form-label fw-semibold d-block">
                Divisi / Role yang Diizinkan
              </span>
              <div className="d-flex flex-wrap gap-3">
                {roles.map((r) => (
                  <div className="form-check" key={r.id}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`folder-role-${r.id}`}
                      checked={roleIds.includes(r.id)}
                      onChange={(e) =>
                        setRoleIds((prev) =>
                          e.target.checked
                            ? [...prev, r.id]
                            : prev.filter((x) => x !== r.id),
                        )
                      }
                    />
                    <label className="form-check-label" htmlFor={`folder-role-${r.id}`}>
                      {r.name}
                    </label>
                  </div>
                ))}
              </div>
              <div className="form-text">
                Kosongkan bila folder boleh diakses semua role. Superadmin selalu
                punya akses.
              </div>
            </div>

            <hr />
            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={resetForm}
              >
                Batal
              </button>
              <button className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving}>
                {saving ? (
                  <span className="spinner-border spinner-border-sm"></span>
                ) : (
                  <i className="bi bi-folder-plus"></i>
                )}
                {editing ? "Simpan Perubahan" : "Simpan Folder"}
              </button>
            </div>
          </form>
        </div>

        {/* ===== Struktur Direktori ===== */}
        <div className="col-lg-5">
          <div className="card card-arsip card-body h-100">
            <div className="d-flex align-items-center justify-content-between">
              <h3 className="h5 mb-0">Struktur Direktori</h3>
              <i className="bi bi-diagram-3 text-primary"></i>
            </div>
            <p className="text-muted small">Daftar folder aktif dan total berkas</p>

            {!contents ? (
              <div className="d-flex flex-column gap-2">
                {folders.length === 0 && (
                  <div className="text-muted small border rounded p-3 text-center">
                    Belum ada folder. Buat folder pertama lewat form di samping.
                  </div>
                )}
                {folders.map((f) => (
                  <div
                    key={f.id}
                    className="border rounded p-2 px-3 d-flex align-items-center gap-2 folder-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => openFolder(f)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") openFolder(f);
                    }}
                    title="Klik untuk melihat isi folder"
                  >
                    <i className="bi bi-folder2-open text-primary fs-5"></i>
                    <span className="fw-semibold flex-grow-1 text-truncate">{f.path}</span>
                    <span className="text-muted small text-nowrap">
                      {f.file_count} file • {formatBytes(f.total_bytes)}
                      {f.quota_gb != null && ` / ${f.quota_gb} GB`}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-secondary p-0"
                      title="Edit folder"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(f);
                      }}
                    >
                      <i className="bi bi-pencil"></i>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-danger p-0"
                      title="Hapus folder"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(f);
                      }}
                    >
                      <i className="bi bi-trash"></i>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <div className="d-flex align-items-center gap-2 mb-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setContents(null)}
                  >
                    <i className="bi bi-arrow-left"></i> Semua Folder
                  </button>
                  <span className="fw-semibold text-truncate">{contents.folder.path}</span>
                </div>
                <div className="text-muted small mb-3">
                  {contents.folder.file_count} file •{" "}
                  {formatBytes(contents.folder.total_bytes)}
                  {contents.folder.quota_gb != null &&
                    ` • kuota ${contents.folder.quota_gb} GB`}
                  {contents.folder.roles.length > 0 &&
                    ` • akses: ${contents.folder.roles.map((r) => r.name).join(", ")}`}
                </div>

                {contents.subfolders.length > 0 && (
                  <div className="d-flex flex-column gap-2 mb-3">
                    {contents.subfolders.map((f) => (
                      <div
                        key={f.id}
                        className="border rounded p-2 px-3 d-flex align-items-center gap-2 folder-row"
                        role="button"
                        tabIndex={0}
                        onClick={() => openFolder(f)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") openFolder(f);
                        }}
                      >
                        <i className="bi bi-folder2 text-primary fs-5"></i>
                        <span className="fw-semibold flex-grow-1 text-truncate">
                          {f.name}
                        </span>
                        <span className="text-muted small">
                          {f.file_count} file • {formatBytes(f.total_bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="d-flex flex-column gap-2">
                  {contents.documents.length === 0 &&
                    contents.subfolders.length === 0 && (
                      <div className="text-muted small border rounded p-3 text-center">
                        Folder ini masih kosong.
                      </div>
                    )}
                  {contents.documents.map((d) => (
                    <div
                      key={d.id}
                      className="border rounded p-2 px-3 d-flex align-items-center gap-2"
                    >
                      <i className="bi bi-file-earmark-text text-primary"></i>
                      <span className="flex-grow-1 text-truncate small fw-semibold">
                        {d.file_name}
                      </span>
                      <span className="text-muted small text-nowrap">
                        {formatBytes(d.file_size)}
                      </span>
                      <a
                        className="btn btn-sm btn-link text-primary p-0"
                        href={fileUrl(d.file_path)}
                        target="_blank"
                        rel="noreferrer"
                        title="Buka file"
                      >
                        <i className="bi bi-box-arrow-up-right"></i>
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
