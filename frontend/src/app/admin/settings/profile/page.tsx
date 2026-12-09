"use client";

import { useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AppShell from "@/components/AppShell";
import { useAuthStore, type User } from "@/store/auth";
import { apiError, updateProfile } from "@/lib/services";

function ProfileContent() {
  const user = useAuthStore((s) => s.user);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const updated = await updateProfile({
        name: name.trim(),
        email: email.trim(),
        current_password: newPassword ? currentPassword : undefined,
        new_password: newPassword || undefined,
      });
      useAuthStore.setState({ user: updated as User });
      setCurrentPassword("");
      setNewPassword("");
      setSuccess(
        newPassword
          ? "Profil & kata sandi berhasil diperbarui."
          : "Profil berhasil diperbarui.",
      );
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell active="pengaturan">
      <Link href="/admin/settings" className="text-decoration-none small fw-semibold">
        <i className="bi bi-arrow-left me-1"></i>
        Kembali ke Pengaturan
      </Link>
      <section className="mt-2 mb-4">
        <h1 className="h3 mb-1">Edit Profil</h1>
        <p className="text-muted mb-0">
          Ubah nama, email, dan kata sandi akun kamu sendiri.
        </p>
      </section>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success" role="alert">
          {success}
        </div>
      )}

      <form onSubmit={onSave} className="card card-arsip card-body" style={{ maxWidth: 640 }}>
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="profile-name">
            Nama
          </label>
          <input
            id="profile-name"
            className="form-control"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="mb-3">
          <label className="form-label fw-semibold" htmlFor="profile-email">
            Email
          </label>
          <input
            id="profile-email"
            type="email"
            className="form-control"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="mb-1 fw-semibold">Ganti Kata Sandi (opsional)</div>
        <div className="row g-3 mb-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="profile-current">
              Kata Sandi Saat Ini
            </label>
            <input
              id="profile-current"
              type="password"
              className="form-control"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="profile-new">
              Kata Sandi Baru
            </label>
            <input
              id="profile-new"
              type="password"
              className="form-control"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
            />
          </div>
        </div>
        <div className="d-flex justify-content-end gap-2">
          <Link href="/admin/settings" className="btn btn-outline-secondary">
            Batal
          </Link>
          <button className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving}>
            {saving ? (
              <span className="spinner-border spinner-border-sm"></span>
            ) : (
              <i className="bi bi-save"></i>
            )}
            Simpan Profil
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function ProfileSettingsPage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
