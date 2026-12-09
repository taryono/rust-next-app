"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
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
    <AppShell variant="public">
      <div className="row justify-content-center py-4">
        <div className="col-md-6 col-lg-5 col-xl-4">
          <div className="card card-arsip shadow-sm">
            <div className="card-body p-4 p-md-5">
              <div className="text-center mb-4">
                <span className="brand-badge mb-3" style={{ width: 48, height: 48, fontSize: "1.4rem" }}>
                  <i className="bi bi-folder2-open"></i>
                </span>
                <h1 className="h4 mb-1">{isLogin ? "Masuk ke ArsipKu" : "Daftar Akun ArsipKu"}</h1>
                <p className="text-muted small mb-0">
                  Manajemen dokumen, album &amp; galeri pribadi kamu.
                </p>
              </div>

              {error && (
                <div className="alert alert-danger py-2" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={onSubmit}>
                {!isLogin && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold" htmlFor="auth-name">Nama</label>
                    <input
                      id="auth-name"
                      className="form-control"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      minLength={2}
                      placeholder="Nama kamu"
                    />
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="auth-email">Email</label>
                  <input
                    id="auth-email"
                    className="form-control"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="kamu@email.com"
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="auth-password">Password</label>
                  <input
                    id="auth-password"
                    className="form-control"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={isLogin ? 1 : 8}
                    placeholder={isLogin ? "Password kamu" : "Minimal 8 karakter"}
                  />
                </div>

                <button type="submit" className="btn btn-primary w-100" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2"></span>
                      Memproses…
                    </>
                  ) : isLogin ? (
                    "Masuk"
                  ) : (
                    "Daftar"
                  )}
                </button>
              </form>

              <p className="text-center text-muted small mt-3 mb-0">
                {isLogin ? (
                  <>
                    Belum punya akun? <Link href="/register">Daftar</Link>
                  </>
                ) : (
                  <>
                    Sudah punya akun? <Link href="/login">Masuk</Link>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
