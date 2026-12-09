"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import AppShell from "@/components/AppShell";
import { ErrorAlert, PageHeader } from "@/components/arsipku-ui";
import { apiError, listAuditLogs, type AuditLog } from "@/lib/services";

const ACTION_FILTERS = [
  { value: "", label: "Semua Aksi" },
  { value: "document.upload", label: "Upload Dokumen" },
  { value: "document.delete", label: "Hapus Dokumen" },
  { value: "photo.upload", label: "Upload Foto" },
  { value: "photo.delete", label: "Hapus Foto" },
  { value: "album.delete", label: "Hapus Album" },
  { value: "user.role_change", label: "Ubah Role User" },
  { value: "user.create", label: "Buat User" },
  { value: "user.update", label: "Update User" },
  { value: "user.delete", label: "Hapus User" },
  { value: "role.create", label: "Buat Role" },
  { value: "role.update", label: "Update Role" },
  { value: "role.delete", label: "Hapus Role" },
];

function actionBadge(action: string) {
  if (action.includes("upload"))
    return <span className="badge bg-success">{action}</span>;
  if (action.includes("delete") || action.includes("purge"))
    return <span className="badge bg-danger">{action}</span>;
  return <span className="badge bg-info text-dark">{action}</span>;
}

function AuditContent() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (a = "") => {
    try {
      setLogs(await listAuditLogs(a));
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell active="aktivitas">
      <PageHeader
        title="Log Audit"
        subtitle="Semua proses upload dan penghapusan dokumen, foto, dan album tercatat di sini untuk kebutuhan audit."
        icon="bi-journal-text"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="row mb-3">
        <div className="col-md-4">
          <select
            className="form-select"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              load(e.target.value);
            }}
          >
            {ACTION_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card card-arsip">
        <div className="table-responsive">
          <table className="table table-arsip align-middle mb-0">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>User</th>
                <th>Aksi</th>
                <th>Entitas</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-muted py-4">
                    Belum ada log tercatat.
                  </td>
                </tr>
              )}
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="text-nowrap">
                    {new Date(l.created_at).toLocaleString("id-ID")}
                  </td>
                  <td>{l.user_email}</td>
                  <td>{actionBadge(l.action)}</td>
                  <td>
                    <span className="text-muted small">{l.entity_type}</span>
                    <br />
                    {l.entity_name}
                  </td>
                  <td className="small text-muted">{l.details ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

export default function AuditLogsPage() {
  return (
    <SuperadminGuard>
      <AuditContent />
    </SuperadminGuard>
  );
}
