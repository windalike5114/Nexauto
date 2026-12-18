import Link from "next/link";

export function InfoPage({
  title,
  intro,
  children
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-[76ch] px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-4xl font-black sm:text-5xl">{title}</h1>
      {intro?<p className="mt-5 leading-8 text-steel">{intro}</p>:null}
      <div className="mt-10 space-y-10">{children}</div>
    </main>
  );
}

export function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="bg-white">
      <h2 className="text-xl font-black">{title}</h2>
      <div className="mt-3 space-y-3 leading-7 text-steel [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </article>
  );
}

export function HelpCta() {
  return (
    <section className="rounded-lg border border-black/10 bg-ink p-6 text-white shadow-sm">
      <h2 className="text-xl font-black">Need Help?</h2>
      
      <Link href="/contact" className="mt-5 inline-flex h-11 items-center rounded bg-signal px-5 text-sm font-black text-white hover:bg-red-700">
        Contact Us
      </Link>
    </section>
  );
}
