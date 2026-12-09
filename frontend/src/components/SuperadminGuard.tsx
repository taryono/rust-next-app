"use client";

import AuthGuard from "@/components/AuthGuard";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import { useAuthStore } from "@/store/auth";

/** Halaman khusus superadmin (manajemen user & log audit). */
export default function SuperadminGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);

  return (
    <AuthGuard>
      {user && user.role !== "superadmin" ? (
        <ArsipKuShell>
          <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-3 font-body text-body-md text-light-on-surface flex items-center gap-2">
            <MsIcon name="shield_lock" size={20} className="text-light-primary" />
            Halaman ini hanya untuk superadmin.
          </div>
        </ArsipKuShell>
      ) : (
        children
      )}
    </AuthGuard>
  );
}
