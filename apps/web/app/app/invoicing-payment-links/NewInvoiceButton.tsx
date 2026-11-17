"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { INVOICES_PATH } from "../../../lib/freelance";

/** The "New invoice" link; on phones, also a floating button placed on the page body. */
export function NewInvoiceButton({ className, label = "+ New invoice", portal = false }: { className: string; label?: string; portal?: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const link = (
    <Link href={`${INVOICES_PATH}/new`} className={className}>
      {portal ? <><span aria-hidden="true">+</span> {label}</> : label}
    </Link>
  );
  if (!portal) return link;
  return mounted ? createPortal(link, document.body) : null;
}
