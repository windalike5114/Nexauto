import {LoaderCircle} from 'lucide-react';

export default function AdminLoading() {
  return <main className="min-h-screen bg-[#F6F7F9] px-4 py-8 text-ink">
    <p role="status" className="mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-black/10 bg-white p-5 font-semibold">
      <LoaderCircle aria-hidden className="h-5 w-5 motion-safe:animate-spin"/> Loading admin…
    </p>
  </main>;
}
