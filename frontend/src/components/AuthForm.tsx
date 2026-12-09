"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ArsipKuShell, { MsIcon } from "@/components/ArsipKuShell";
import { inputCls, labelCls } from "@/components/arsipku-ui";
import { useAuthStore } from "@/store/auth";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { login, register, isLoading, error } = useAuthStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const isLogin = mode === "login";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = isLogin
      ? await login(email, password)
      : await register(name, email, password);
    if (ok) router.push("/dashboard");
  }

  return (
    <ArsipKuShell variant="public">
      <div className="flex justify-center py-6 md:py-10">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 md:p-8 flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="w-12 h-12 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
              <MsIcon name="folder_managed" size={26} />
            </div>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {isLogin ? "Masuk ke ArsipKu" : "Daftar Akun ArsipKu"}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Manajemen dokumen, album &amp; galeri pribadi kamu.
            </p>
          </div>

          {error && (
            <div className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            {!isLogin && (
              <div>
                <label className={labelCls} htmlFor="auth-name">Nama</label>
                <input
                  id="auth-name"
                  className={inputCls}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  placeholder="Nama kamu"
                />
              </div>
            )}

            <div>
              <label className={labelCls} htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className={inputCls}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="kamu@email.com"
              />
            </div>

            <div>
              <label className={labelCls} htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                className={inputCls}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={isLogin ? 1 : 8}
                placeholder={isLogin ? "Password kamu" : "Minimal 8 karakter"}
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-lg disabled:opacity-60"
              disabled={isLoading}
            >
              {isLoading ? "Memproses…" : isLogin ? "Masuk" : "Daftar"}
            </button>
          </form>

          <p className="text-center font-body text-body-md text-light-on-surface-variant">
            {isLogin ? (
              <>
                Belum punya akun?{" "}
                <Link href="/register" className="text-light-primary font-label text-label-lg hover:underline">
                  Daftar
                </Link>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <Link href="/login" className="text-light-primary font-label text-label-lg hover:underline">
                  Masuk
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </ArsipKuShell>
  );
}
