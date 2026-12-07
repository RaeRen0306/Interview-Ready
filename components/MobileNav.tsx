"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Sidebar, { SidebarFallback } from "@/components/Sidebar";
import TesterCode from "@/components/TesterCode";

// On phones the sidebar is hidden. This shows a slim bar across the top
// with a Menu button that slides the sidebar out from the left.
export default function MobileNav() {
  const [open, setOpen] = useState(false);

  // Close with the Escape key.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden print:hidden">
      <div className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-slate-900 px-3 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-base font-bold text-white min-[400px]:text-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0" />
          <span className="truncate">
            Interview <span className="text-teal-400">Ready</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <TesterCode variant="bar" />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            className="shrink-0 rounded-lg border border-slate-600 px-2.5 py-1.5 text-sm font-medium text-white hover:bg-white/10"
          >
            ☰ Menu
          </button>
        </div>
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/40" onClick={() => setOpen(false)} />
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed left-0 top-0 z-50 h-full w-72 max-w-[85vw] overflow-y-auto bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => {
              // Tapping any link closes the menu.
              if ((e.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            <div className="mb-6 flex items-center justify-between">
              <span className="text-lg font-bold text-white">
                Interview <span className="text-teal-400">Ready</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
              >
                Close
              </button>
            </div>
            <Suspense fallback={<SidebarFallback />}>
              <Sidebar />
            </Suspense>
          </div>
        </>
      )}
    </div>
  );
}
