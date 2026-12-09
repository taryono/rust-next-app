"use client";

import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { useAuthStore } from "@/store/auth";

/** Halaman khusus superadmin (manajemen user & log audit). */
export default function SuperadminGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);

  return (
    <AuthGuard>
      {user && user.role !== "superadmin" ? (
        <AppShell>
          <div className="alert alert-warning d-flex align-items-center gap-2">
            <i className="bi bi-shield-lock"></i>
            Halaman ini hanya untuk superadmin.
          </div>
        </AppShell>
      ) : (
        children
      )}
    </AuthGuard>
  );
}
