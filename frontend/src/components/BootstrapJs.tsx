"use client";

import { useEffect } from "react";

/** Muat JavaScript Bootstrap (collapse navbar, dropdown, dsb.) di sisi klien. */
export default function BootstrapJs() {
  useEffect(() => {
    import("bootstrap/dist/js/bootstrap.bundle.min.js");
  }, []);
  return null;
}
