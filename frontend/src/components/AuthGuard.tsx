"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";

/** Bungkus halaman yang wajib login dengan komponen ini. */
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Tunggu rehidrasi zustand persist dari localStorage
    if (!useAuthStore.persist.hasHydrated()) {
      const unsub = useAuthStore.persist.onFinishHydration(() => setReady(true));
      return unsub;
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!token) {
      router.replace("/login");
    } else {
      fetchMe();
    }
  }, [ready, token, router, fetchMe]);

  if (!ready || !token) {
    return (
      <main style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "5rem 1rem", gap: "0.75rem", fontFamily: "system-ui, sans-serif" }}>
        <span
          style={{ display: "inline-block", width: 32, height: 32, borderRadius: "50%", border: "3px solid #FFE9EA", borderTopColor: "#780026", animation: "arsipku-spin 0.8s linear infinite" }}
          role="status"
        />
        <style>{`@keyframes arsipku-spin { to { transform: rotate(360deg); } }`}</style>
        <p style={{ color: "#594143", margin: 0 }}>Memuat…</p>
      </main>
    );
  }
  return <>{children}</>;
}
