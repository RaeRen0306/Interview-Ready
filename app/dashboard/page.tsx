import Link from "next/link";
import RecentActivity from "@/components/RecentActivity";

export default function Dashboard() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Welcome to Interview Ready</h1>
      <p className="mb-8 text-slate-600">Practice. Improve. Get Hired.</p>

      <div className="mb-10 rounded-xl bg-slate-900 p-8 text-white">
        <h2 className="mb-2 text-2xl font-semibold">Ready to practice?</h2>
        <p className="mb-3 text-slate-300">
          Build a mock interview for the job you want, answer one question at a time, and review your answers at the end.
        </p>
        <p className="mb-6 text-slate-300">
          <span className="font-medium text-teal-300">🎤 Not a fan of typing?</span> Turn on Voice mode. You&apos;ll hear each
          question and can answer out loud.
        </p>
        <Link
          href="/dashboard/interview"
          className="inline-block rounded-lg bg-teal-500 px-6 py-3 font-medium text-white hover:bg-teal-600"
        >
          Start Interview
        </Link>
      </div>

      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50 p-5">
        <div>
          <p className="font-semibold text-slate-900">New here, or need a refresher?</p>
          <p className="text-sm text-slate-700">
            Read the guide, or tap the <span className="font-medium">? Help</span> button in the bottom-right corner of any page.
          </p>
        </div>
        <Link
          href="/dashboard/help"
          className="rounded-lg border border-teal-600 bg-white px-4 py-2 font-medium text-teal-700 hover:bg-teal-100"
        >
          How It Works
        </Link>
      </div>

      <RecentActivity />
    </div>
  );
}
