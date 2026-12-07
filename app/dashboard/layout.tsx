import { Suspense } from "react";
import Link from "next/link";
import Sidebar, { SidebarFallback } from "@/components/Sidebar";
import HelpPanel from "@/components/HelpPanel";
import MobileNav from "@/components/MobileNav";
import TesterCode from "@/components/TesterCode";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      {/* Phones: a top bar with a Menu button */}
      <MobileNav />

      {/* Computers and tablets: the sidebar, as before */}
      <aside className="hidden w-64 shrink-0 bg-slate-900 p-5 md:block print:hidden">
        <Link href="/" className="mb-8 flex items-center gap-3 text-xl font-bold text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0" />
          <span>
            Interview <span className="text-teal-400">Ready</span>
          </span>
        </Link>
        <Suspense fallback={<SidebarFallback />}>
          <Sidebar />
        </Suspense>
        <TesterCode variant="sidebar" />
      </aside>

      <main className="min-w-0 flex-1 p-4 pb-24 sm:p-10 sm:pb-24">{children}</main>

      <Suspense fallback={null}>
        <HelpPanel />
      </Suspense>
    </div>
  );
}
