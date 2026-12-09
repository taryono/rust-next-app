"use client";

/** Komponen & kelas Bootstrap 5 bersama untuk halaman ArsipKu. */
export const inputCls = "form-control";
export const labelCls = "form-label fw-semibold";
export const primaryBtnCls = "btn btn-primary d-inline-flex align-items-center justify-content-center gap-2";
export const outlineBtnCls = "btn btn-outline-secondary d-inline-flex align-items-center justify-content-center gap-2";
export const cardCls = "card card-arsip";
export const thCls = "";
export const tdCls = "";
export const iconBtnCls = "btn btn-outline-secondary btn-sm d-inline-flex align-items-center justify-content-center";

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
    <section className="mb-4">
      <h1 className="h3 d-flex align-items-center gap-3 mb-1">
        <span className="icon-tile icon-tile-sm">
          <i className={`bi ${icon}`}></i>
        </span>
        {title}
      </h1>
      {subtitle && <p className="text-muted mb-0">{subtitle}</p>}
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
    <div className="alert alert-danger d-flex align-items-start gap-2" role="alert">
      <i className="bi bi-exclamation-octagon-fill flex-shrink-0 mt-1"></i>
      <span className="flex-grow-1">{message}</span>
      {onClose && (
        <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose}></button>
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
    <div className="alert alert-success d-flex align-items-start gap-2" role="alert">
      <i className="bi bi-check-circle-fill flex-shrink-0 mt-1"></i>
      <span className="flex-grow-1">{message}</span>
      {onClose && (
        <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose}></button>
      )}
    </div>
  );
}

export function EmptyState({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="card card-arsip">
      <div className="card-body py-5 d-flex flex-column align-items-center gap-2 text-center">
        <span className="icon-tile rounded-circle">
          <i className={`bi ${icon}`}></i>
        </span>
        <p className="text-muted mb-0">{text}</p>
      </div>
    </div>
  );
}

export function Spinner({ label = "Memuat…" }: { label?: string }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center py-5 gap-3">
      <div className="spinner-border text-primary" role="status">
        <span className="visually-hidden">{label}</span>
      </div>
      <p className="text-muted mb-0">{label}</p>
    </div>
  );
}
