"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import { apiError, listAuditLogs, type AuditLog } from "@/lib/services";

const ACTION_FILTERS = [
  { value: "", label: "Semua Aksi" },
  { value: "document.upload", label: "Upload Dokumen" },
  { value: "document.delete", label: "Hapus Dokumen" },
  { value: "photo.upload", label: "Upload Foto" },
  { value: "photo.delete", label: "Hapus Foto" },
  { value: "album.delete", label: "Hapus Album" },
  { value: "user.role_change", label: "Ubah Role" },
  { value: "user.delete", label: "Hapus User" },
];

function actionBadge(action: string) {
  if (action.includes("upload"))
    return <span className="badge bg-success">{action}</span>;
  if (action.includes("delete")) return <span className="badge bg-danger">{action}</span>;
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
    <main className="container py-4">
      <h1 className="h3 mb-3">
        <i className="bi bi-journal-text me-2"></i>Log Audit
      </h1>
      <p className="text-muted">
        Semua proses upload dan penghapusan dokumen, foto, dan album tercatat di sini
        untuk kebutuhan audit.
      </p>

      {error && (
        <div className="alert alert-danger alert-dismissible" role="alert">
          {error}
          <button type="button" className="btn-close" onClick={() => setError(null)}></button>
        </div>
      )}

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

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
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
    </main>
  );
}

export default function AuditLogsPage() {
  return (
    <SuperadminGuard>
      <AuditContent />
    </SuperadminGuard>
  );
}
