"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import { useAuthStore } from "@/store/auth";
import {
  apiError,
  deleteUser,
  listUsers,
  setUserRole,
  type AdminUser,
} from "@/lib/services";

const ROLES = ["user", "admin", "superadmin"];

function roleBadge(role: string) {
  if (role === "superadmin") return <span className="badge bg-danger">superadmin</span>;
  if (role === "admin") return <span className="badge bg-warning text-dark">admin</span>;
  return <span className="badge bg-secondary">user</span>;
}

function UsersContent() {
  const me = useAuthStore((s) => s.user);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await listUsers());
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRoleChange(u: AdminUser, role: string) {
    try {
      await setUserRole(u.id, role);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onDelete(u: AdminUser) {
    if (!confirm(`Hapus user ${u.email} beserta semua dokumen, album, dan fotonya?`)) return;
    try {
      await deleteUser(u.id);
      await load();
    } catch (e) {
      setError(apiError(e));
    }
  }

  return (
    <main className="container py-4">
      <h1 className="h3 mb-3">
        <i className="bi bi-people me-2"></i>Manajemen Pengguna
      </h1>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Role</th>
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
                  <td>{roleBadge(u.role)}</td>
                  <td>{new Date(u.created_at).toLocaleDateString("id-ID")}</td>
                  <td className="text-end">
                    <div className="d-inline-flex gap-1">
                      <select
                        className="form-select form-select-sm"
                        style={{ width: "auto" }}
                        value={u.role}
                        disabled={me?.id === u.id}
                        onChange={(e) => onRoleChange(u, e.target.value)}
                        title="Ubah role"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        disabled={me?.id === u.id}
                        onClick={() => onDelete(u)}
                        title="Hapus user"
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-muted small mt-3">
        Role <strong>superadmin</strong> mengelola semua user &amp; log audit. Role{" "}
        <strong>admin</strong> bisa melihat konten semua user (read-only untuk milik orang
        lain). Role <strong>user</strong> hanya mengakses datanya sendiri. Perubahan role
        berlaku setelah user login ulang.
      </p>
    </main>
  );
}

export default function AdminUsersPage() {
  return (
    <SuperadminGuard>
      <UsersContent />
    </SuperadminGuard>
  );
}
