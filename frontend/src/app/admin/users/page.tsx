"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import {
  ErrorAlert,
  PageHeader,
  cardCls,
  iconBtnCls,
  tdCls,
  thCls,
} from "@/components/arsipku-ui";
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
  if (role === "superadmin")
    return (
      <span className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
        superadmin
      </span>
    );
  if (role === "admin")
    return (
      <span className="px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
        admin
      </span>
    );
  return (
    <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-label text-label-sm">
      user
    </span>
  );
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
    <ArsipKuShell active="pengguna">
      <PageHeader
        title="Manajemen Pengguna"
        subtitle="Kelola semua user terdaftar, ubah role, dan hapus akun."
        icon="group"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <section className={`${cardCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={thCls}>Nama</th>
                <th className={thCls}>Email</th>
                <th className={thCls}>Role</th>
                <th className={thCls}>Terdaftar</th>
                <th className={`${thCls} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-light-outline-variant/60 hover:bg-light-surface-container-low transition-colors duration-state-change">
                  <td className={`${tdCls} font-label text-label-lg`}>
                    {u.name}
                    {me?.id === u.id && (
                      <span className="font-body text-body-sm text-light-on-surface-variant"> (kamu)</span>
                    )}
                  </td>
                  <td className={tdCls}>{u.email}</td>
                  <td className={tdCls}>{roleBadge(u.role)}</td>
                  <td className={tdCls}>{new Date(u.created_at).toLocaleDateString("id-ID")}</td>
                  <td className={`${tdCls} text-right`}>
                    <div className="inline-flex gap-1.5 items-center">
                      <select
                        className="px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md disabled:opacity-50"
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
                        type="button"
                        className={`${iconBtnCls} hover:!bg-light-error-container hover:!text-light-error hover:!border-light-error`}
                        disabled={me?.id === u.id}
                        onClick={() => onDelete(u)}
                        title="Hapus user"
                      >
                        <MsIcon name="delete" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="font-body text-body-md text-light-on-surface-variant">
        Role <strong>superadmin</strong> mengelola semua user &amp; log audit. Role{" "}
        <strong>admin</strong> bisa melihat konten semua user (read-only untuk milik orang
        lain). Role <strong>user</strong> hanya mengakses datanya sendiri. Perubahan role
        berlaku setelah user login ulang.
      </p>
    </ArsipKuShell>
  );
}

export default function AdminUsersPage() {
  return (
    <SuperadminGuard>
      <UsersContent />
    </SuperadminGuard>
  );
}
