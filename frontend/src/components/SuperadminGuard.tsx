"use client";

import AuthGuard from "@/components/AuthGuard";
import { useAuthStore } from "@/store/auth";

/** Halaman khusus superadmin (manajemen user & log audit). */
export default function SuperadminGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);

  return (
    <AuthGuard>
      {user && user.role !== "superadmin" ? (
        <main className="container py-5">
          <div className="alert alert-warning">
            <i className="bi bi-shield-lock me-2"></i>
            Halaman ini hanya untuk superadmin.
          </div>
        </main>
      ) : (
        children
      )}
    </AuthGuard>
  );
}
