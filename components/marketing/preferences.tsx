'use client';
import Link from 'next/link';

export function MarketingPreferences({ open, show, choose }: {
    open: boolean; show: () => void; choose: (allow: boolean) => void;
}) {
    if (!open) return <button type="button" onClick={show} className="block min-h-11 w-full border-t border-white/10 bg-ink px-4 py-3 text-center text-xs text-white/70 underline hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white">Ad preferences</button>;
    return <section role="region" aria-label="Advertising cookie preferences" className="fixed inset-x-0 bottom-0 z-[70] border-t border-black/10 bg-white p-4 shadow-lg sm:p-5">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-xl text-sm text-ink">Allow Meta advertising cookies to measure visits and purchases? <Link href="/privacy" className="underline">Privacy policy</Link></p>
            <div className="flex shrink-0 gap-3">
                <button type="button" onClick={() => choose(false)} className="rounded border border-ink px-5 py-3 text-sm font-bold">Decline</button>
                <button type="button" onClick={() => choose(true)} className="rounded border border-ink px-5 py-3 text-sm font-bold">Allow</button>
            </div>
        </div>
    </section>;
}
