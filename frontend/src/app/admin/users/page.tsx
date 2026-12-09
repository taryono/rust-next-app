"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import AppShell from "@/components/AppShell";
import { ErrorAlert, PageHeader } from "@/components/arsipku-ui";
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
  if (role === "superadmin") return <span className="badge bg-primary">superadmin</span>;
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
    <AppShell active="pengguna">
      <PageHeader
        title="Manajemen Pengguna"
        subtitle="Kelola semua user terdaftar, ubah role, dan hapus akun."
        icon="bi-people"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="card card-arsip">
        <div className="table-responsive">
          <table className="table table-arsip align-middle mb-0">
            <thead>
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
