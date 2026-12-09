"use client";

import { MsIcon } from "@/components/ArsipKuShell";

/** Kelas-kelas Tailwind bersama untuk halaman ArsipKu. */
export const inputCls =
  "w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md placeholder:text-light-outline focus:outline-none focus:ring-2 focus:ring-light-primary/40 focus:border-light-primary transition-colors duration-state-change";
export const labelCls =
  "block font-label text-label-lg text-light-on-surface mb-1.5";
export const primaryBtnCls =
  "inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change font-label text-label-lg disabled:opacity-60";
export const outlineBtnCls =
  "inline-flex items-center justify-center gap-2 px-3 py-2 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors duration-state-change font-label text-label-lg disabled:opacity-60";
export const cardCls =
  "bg-light-surface-container-lowest border border-light-outline-variant rounded";
export const thCls =
  "text-left px-4 py-3 font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant border-b border-light-outline-variant bg-light-surface-container-low whitespace-nowrap";
export const tdCls = "px-4 py-3 font-body text-body-md text-light-on-surface align-middle";
export const iconBtnCls =
  "inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors duration-state-change disabled:opacity-50";

export function PageHeader({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle?: string;
  icon: string;
}) {
  return (
    <section className="flex flex-col gap-1">
      <h1 className="font-headline text-display-lg-mobile md:text-headline-lg text-light-on-surface flex items-center gap-3">
        <span className="w-10 h-10 rounded bg-light-surface-container text-light-primary inline-flex items-center justify-center shrink-0">
          <MsIcon name={icon} size={22} />
        </span>
        {title}
      </h1>
      {subtitle && (
        <p className="font-body text-body-md text-light-on-surface-variant">{subtitle}</p>
      )}
    </section>
  );
}

export function ErrorAlert({
  message,
  onClose,
}: {
  message: string;
  onClose?: () => void;
}) {
  return (
    <div className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md flex items-start gap-2" role="alert">
      <MsIcon name="error" size={20} className="shrink-0 mt-px" />
      <span className="flex-1">{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Tutup" className="shrink-0 hover:opacity-70">
          <MsIcon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

export function SuccessAlert({
  message,
  onClose,
}: {
  message: string;
  onClose?: () => void;
}) {
  return (
    <div className="rounded border border-light-tertiary bg-light-surface-container-low text-light-on-surface px-4 py-3 font-body text-body-md flex items-start gap-2" role="alert">
      <MsIcon name="check_circle" size={20} className="shrink-0 mt-px text-light-tertiary" />
      <span className="flex-1">{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Tutup" className="shrink-0 hover:opacity-70">
          <MsIcon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, text }: { icon: string; text: string }) {
  return (
    <div className={`${cardCls} px-4 py-10 flex flex-col items-center gap-2 text-center`}>
      <span className="w-12 h-12 rounded-full bg-light-surface-container text-light-primary inline-flex items-center justify-center">
        <MsIcon name={icon} size={24} />
      </span>
      <p className="font-body text-body-md text-light-on-surface-variant">{text}</p>
    </div>
  );
}

export function Spinner({ label = "Memuat…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <span
        className="inline-block w-8 h-8 rounded-full animate-spin"
        style={{ border: "3px solid #FFE9EA", borderTopColor: "#780026" }}
        role="status"
      />
      <p className="font-body text-body-md" style={{ color: "#594143" }}>
        {label}
      </p>
    </div>
  );
}
