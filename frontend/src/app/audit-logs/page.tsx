"use client";

import { useCallback, useEffect, useState } from "react";
import SuperadminGuard from "@/components/SuperadminGuard";
import ArsipKuShell from "@/components/ArsipKuShell";
import {
  ErrorAlert,
  PageHeader,
  cardCls,
  inputCls,
  tdCls,
  thCls,
} from "@/components/arsipku-ui";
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
    return (
      <span className="px-2.5 py-1 rounded-full bg-light-tertiary text-light-on-tertiary font-mono text-mono-sm whitespace-nowrap">
        {action}
      </span>
    );
  if (action.includes("delete") || action.includes("purge"))
    return (
      <span className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-mono text-mono-sm whitespace-nowrap">
        {action}
      </span>
    );
  return (
    <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-mono text-mono-sm whitespace-nowrap">
      {action}
    </span>
  );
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
    <ArsipKuShell active="aktivitas">
      <PageHeader
        title="Log Audit"
        subtitle="Semua proses upload dan penghapusan dokumen, foto, dan album tercatat di sini untuk kebutuhan audit."
        icon="receipt_long"
      />

      {error && <ErrorAlert message={error} onClose={() => setError(null)} />}

      <div className="max-w-xs">
        <select
          className={inputCls}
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

      <section className={`${cardCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={thCls}>Waktu</th>
                <th className={thCls}>User</th>
                <th className={thCls}>Aksi</th>
                <th className={thCls}>Entitas</th>
                <th className={thCls}>Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-body text-body-md text-light-on-surface-variant">
                    Belum ada log tercatat.
                  </td>
                </tr>
              )}
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-light-outline-variant/60 hover:bg-light-surface-container-low transition-colors duration-state-change">
                  <td className={`${tdCls} whitespace-nowrap`}>
                    {new Date(l.created_at).toLocaleString("id-ID")}
                  </td>
                  <td className={tdCls}>{l.user_email}</td>
                  <td className={tdCls}>{actionBadge(l.action)}</td>
                  <td className={tdCls}>
                    <span className="font-body text-body-sm text-light-on-surface-variant">{l.entity_type}</span>
                    <br />
                    {l.entity_name}
                  </td>
                  <td className={`${tdCls} text-light-on-surface-variant`}>{l.details ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ArsipKuShell>
  );
}

export default function AuditLogsPage() {
  return (
    <SuperadminGuard>
      <AuditContent />
    </SuperadminGuard>
  );
}
