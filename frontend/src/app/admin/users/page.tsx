"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import AppShell from "@/components/AppShell";
import { ErrorAlert, PageHeader, SuccessAlert } from "@/components/arsipku-ui";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  createRole,
  createUser,
  deleteRole,
  deleteUser,
  listRoles,
  listUsers,
  updateRole,
  updateUser,
  type AdminUser,
  type RoleItem,
} from "@/lib/services";

function RoleBadges({ roles }: { roles: RoleItem[] }) {
  if (roles.length === 0) return <span className="badge bg-secondary">user</span>;
  return (
    <span className="d-inline-flex flex-wrap gap-1">
      {roles.map((r) => (
        <span
          key={r.id}
          className={`badge ${
            r.name === "superadmin"
              ? "bg-primary"
              : r.name === "admin"
                ? "bg-warning text-dark"
                : r.name === "user"
                  ? "bg-secondary"
                  : "bg-info text-dark"
          }`}
        >
          {r.name}
        </span>
      ))}
    </span>
  );
}

function RoleCheckboxes({
  roles,
  selected,
  onToggle,
}: {
  roles: RoleItem[];
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="d-flex flex-wrap gap-3">
      {roles.map((r) => (
        <div className="form-check" key={r.id}>
          <input
            className="form-check-input"
            type="checkbox"
            id={`role-${r.id}`}
            checked={selected.includes(r.id)}
            onChange={(e) => onToggle(r.id, e.target.checked)}
          />
          <label className="form-check-label" htmlFor={`role-${r.id}`}>
            {r.name}
          </label>
        </div>
      ))}
    </div>
  );
}

function toggleId(list: string[], id: string, checked: boolean) {
  return checked ? [...list, id] : list.filter((x) => x !== id);
}

function UsersContent() {
  const me = useAuthStore((s) => s.user);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form role baru & edit role
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);

  // Form user baru & edit user
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoleIds, setNewRoleIds] = useState<string[]>([]);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [u, r] = await Promise.all([listUsers(), listRoles()]);
      setUsers(u);
      setRoles(r);
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ---------- Roles ----------
  async function onCreateRole(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createRole(roleName, roleDesc);
      setRoleName("");
      setRoleDesc("");
      setNotice(`Role "${roleName}" dibuat.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onSaveRole(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRole) return;
    try {
      await updateRole(editingRole.id, editingRole.name, editingRole.description ?? "");
      setEditingRole(null);
      setNotice("Role diperbarui.");
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onDeleteRole(r: RoleItem) {
    if (!confirm(`Hapus role "${r.name}"? Role ini akan dicabut dari ${r.user_count} user.`)) return;
    try {
      await deleteRole(r.id);
      setNotice(`Role "${r.name}" dihapus.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  // ---------- Users ----------
  async function onCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createUser(newName, newEmail, newPassword, newRoleIds);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRoleIds([]);
      setNotice(`User ${newEmail} dibuat.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  function startEditUser(u: AdminUser) {
    setEditingUser(u);
    setEditRoleIds(u.roles.map((r) => r.id));
  }

  async function onSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await updateUser(editingUser.id, editingUser.name, editingUser.email, editRoleIds);
      setEditingUser(null);
      setNotice("User diperbarui.");
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onDeleteUser(u: AdminUser) {
    if (!confirm(`Hapus user ${u.email} beserta semua dokumen, album, dan fotonya?`)) return;
    try {
      await deleteUser(u.id);
      setNotice(`User ${u.email} dihapus.`);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <AppShell active="pengguna">
      <PageHeader
        title="Pengguna & Role"
        subtitle="Kelola role (tabel roles + pivot user_roles) dan semua user terdaftar. Halaman ini hanya untuk superadmin."
        icon="bi-people"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}
      {notice && <SuccessAlert message={notice} onClose={() => setNotice(null)} />}

      {/* ================= ROLES ================= */}
      <div className="card card-arsip mb-4">
        <div className="card-header fw-semibold">
          <i className="bi bi-shield-lock me-2"></i>Roles
        </div>
        <div className="card-body">
          <form onSubmit={onCreateRole} className="row g-3 mb-4">
            <div className="col-md-4">
              <label className="form-label fw-semibold">Nama Role Baru</label>
              <input
                className="form-control"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                required
                placeholder="mis. editor"
              />
              <div className="form-text">Huruf kecil, angka, underscore.</div>
            </div>
            <div className="col-md-6">
              <label className="form-label fw-semibold">Deskripsi</label>
              <input
                className="form-control"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
              />
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button className="btn btn-primary w-100">
                <i className="bi bi-plus-lg me-1"></i>Tambah
              </button>
            </div>
          </form>

          {editingRole && (
            <form onSubmit={onSaveRole} className="card card-arsip card-body mb-3">
              <div className="fw-semibold mb-2">Edit Role</div>
              <div className="row g-2">
                <div className="col-md-4">
                  <input
                    className="form-control"
                    value={editingRole.name}
                    disabled={editingRole.is_builtin}
                    onChange={(e) => setEditingRole({ ...editingRole, name: e.target.value })}
                    required
                  />
                  {editingRole.is_builtin && (
                    <div className="form-text">Nama role bawaan tidak bisa diubah.</div>
                  )}
                </div>
                <div className="col-md-6">
                  <input
                    className="form-control"
                    value={editingRole.description ?? ""}
                    onChange={(e) =>
                      setEditingRole({ ...editingRole, description: e.target.value })
                    }
                    placeholder="Deskripsi"
                  />
                </div>
                <div className="col-md-2 d-flex gap-2">
                  <button className="btn btn-primary flex-fill">Simpan</button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary flex-fill"
                    onClick={() => setEditingRole(null)}
                  >
                    Batal
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="table-responsive">
            <table className="table table-arsip align-middle mb-0">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Deskripsi</th>
                  <th>Jumlah User</th>
                  <th className="text-end">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="fw-semibold">{r.name}</span>{" "}
                      {r.is_builtin && <span className="badge bg-light text-dark border">bawaan</span>}
                    </td>
                    <td className="text-muted">{r.description || "-"}</td>
                    <td>{r.user_count}</td>
                    <td className="text-end">
                      <button
                        className="btn btn-sm btn-outline-secondary me-1"
                        onClick={() => setEditingRole(r)}
                        title="Edit role"
                      >
                        <i className="bi bi-pencil"></i>
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        disabled={r.is_builtin}
                        onClick={() => onDeleteRole(r)}
                        title={r.is_builtin ? "Role bawaan tidak bisa dihapus" : "Hapus role"}
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ================= USERS ================= */}
      <div className="card card-arsip">
        <div className="card-header fw-semibold">
          <i className="bi bi-people me-2"></i>Pengguna
        </div>
        <div className="card-body">
          <form onSubmit={onCreateUser} className="row g-3 mb-4">
            <div className="col-md-3">
              <label className="form-label fw-semibold">Nama</label>
              <input
                className="form-control"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                minLength={2}
                placeholder="Nama user"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label fw-semibold">Email</label>
              <input
                className="form-control"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
                placeholder="user@email.com"
              />
            </div>
            <div className="col-md-3">
              <label className="form-label fw-semibold">Password</label>
              <input
                className="form-control"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Minimal 8 karakter"
              />
            </div>
            <div className="col-md-3 d-flex align-items-end">
              <button className="btn btn-primary w-100">
                <i className="bi bi-person-plus me-1"></i>Buat User
              </button>
            </div>
            <div className="col-12">
              <label className="form-label fw-semibold d-block">Roles</label>
              <RoleCheckboxes
                roles={roles}
                selected={newRoleIds}
                onToggle={(id, checked) => setNewRoleIds((s) => toggleId(s, id, checked))}
              />
              <div className="form-text">Kosongkan untuk role default &quot;user&quot;.</div>
            </div>
          </form>

          {editingUser && (
            <form onSubmit={onSaveUser} className="card card-arsip card-body mb-3">
              <div className="fw-semibold mb-2">Edit User</div>
              <div className="row g-2 mb-2">
                <div className="col-md-5">
                  <input
                    className="form-control"
                    value={editingUser.name}
                    onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-5">
                  <input
                    className="form-control"
                    type="email"
                    value={editingUser.email}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-2 d-flex gap-2">
                  <button className="btn btn-primary flex-fill">Simpan</button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary flex-fill"
                    onClick={() => setEditingUser(null)}
                  >
                    Batal
                  </button>
                </div>
              </div>
              <label className="form-label fw-semibold d-block">Roles</label>
              <RoleCheckboxes
                roles={roles}
                selected={editRoleIds}
                onToggle={(id, checked) => setEditRoleIds((s) => toggleId(s, id, checked))}
              />
            </form>
          )}

          <div className="table-responsive">
            <table className="table table-arsip align-middle mb-0">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Roles</th>
                  <th>Terdaftar</th>
                  <th className="text-end">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="fw-semibold">
                      {u.name}
                      {me?.id === u.id && <span className="text-muted small"> (kamu)</span>}
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <RoleBadges roles={u.roles} />
                    </td>
                    <td>{new Date(u.created_at).toLocaleDateString("id-ID")}</td>
                    <td className="text-end">
                      <button
                        className="btn btn-sm btn-outline-secondary me-1"
                        onClick={() => startEditUser(u)}
                        title="Edit user & roles"
                      >
                        <i className="bi bi-pencil"></i>
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        disabled={me?.id === u.id}
                        onClick={() => onDeleteUser(u)}
                        title="Hapus user"
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <p className="text-muted small mt-3">
        Satu user bisa memegang banyak role lewat pivot <code>user_roles</code>. Role utama
        (untuk izin &amp; JWT) adalah yang prioritasnya tertinggi: superadmin &gt; admin &gt;
        user &gt; role kustom. Role <strong>superadmin</strong> mengelola user, role, dan log
        audit; <strong>admin</strong> melihat konten semua user (read-only untuk milik orang
        lain) dan dashboard admin; <strong>user</strong> hanya datanya sendiri. Perubahan role
        berlaku setelah user login ulang. Menu <strong>Pengguna</strong> di top menu hanya
        tampil untuk superadmin.
      </p>
    </AppShell>
  );
}

export default function AdminUsersPage() {
  return (
    <SuperadminGuard>
      <UsersContent />
    </SuperadminGuard>
  );
}
