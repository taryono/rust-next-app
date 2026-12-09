"use client";

import { useEffect } from "react";

/** Muat JavaScript Bootstrap (untuk dropdown, collapse navbar, modal, dll). */
export default function BootstrapJs() {
  useEffect(() => {
    // @ts-expect-error - modul bootstrap tidak punya tipe bawaan
    import("bootstrap/dist/js/bootstrap.bundle.min.js");
  }, []);
  return null;
}
