import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-900 px-6 py-10 text-center text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Interview Ready logo" width={160} height={160} className="mb-4 h-24 w-24 sm:mb-6 sm:h-40 sm:w-40" />
      <h1 className="mb-3 text-4xl font-bold sm:mb-4 sm:text-6xl">
        Interview <span className="text-teal-400">Ready</span>
      </h1>
      <p className="text-xl text-slate-400 sm:text-2xl">Practice. Improve. Get Hired.</p>

      {/* On phones the buttons come right under the title; on bigger screens they follow the three boxes. */}
      <div className="mt-6 flex flex-col items-center sm:order-last sm:mt-8">
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/dashboard/interview"
            className="rounded-lg bg-teal-500 px-8 py-3 text-lg font-medium text-white hover:bg-teal-600"
          >
            Start Interview
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-500 px-8 py-3 text-lg font-medium text-white hover:bg-white/10"
          >
            Go to Dashboard
          </Link>
        </div>
        <Link href="/dashboard/help" className="mt-4 text-sm text-teal-300 hover:text-white hover:underline">
          How it works
        </Link>
      </div>

      <ul className="mb-2 mt-8 flex sm:mb-0 max-w-3xl flex-col gap-3 text-left sm:flex-row sm:text-center">
        <li className="flex-1 rounded-lg border border-teal-400/60 bg-teal-500/10 px-4 py-3">
          <span className="block font-semibold text-teal-300">🎤 Answer out loud</span>
          <span className="text-sm text-slate-300">No typing needed. Hear each question and just talk.</span>
        </li>
        <li className="flex-1 rounded-lg border border-slate-700 px-4 py-3">
          <span className="block font-semibold text-white">✦ An AI coach</span>
          <span className="text-sm text-slate-300">Scores every answer and shows you how to make it stronger.</span>
        </li>
        <li className="flex-1 rounded-lg border border-slate-700 px-4 py-3">
          <span className="block font-semibold text-white">Questions for your job</span>
          <span className="text-sm text-slate-300">Written for your exact job title, level and resume.</span>
        </li>
      </ul>
    </main>
  );
}
