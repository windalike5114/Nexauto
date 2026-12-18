import type { Metadata } from "next";
import { publicPageMetadata } from '@/src/interface/seo';
import { helpQuestions, type HelpQuestion } from '@/src/interface/help-content';
import { appRoute } from '@/src/interface/navigation';
import Link from 'next/link';

export const metadata: Metadata = publicPageMetadata({
  title: "Auto Parts & Wiper FAQs NZ",
  description: "Answers about wiper sizes, adapters and installation, oil filters, brake pads, bulbs, vehicle fitment and ordering from NexAutoParts.",
  path: '/faq',
});

export default function FaqPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      
      <h1 className="text-4xl font-black">Frequently asked questions</h1>
      <div className="mt-8 grid gap-4">
        {helpQuestions.map(faq => <HelpAnswer key={faq.question} faq={faq} />)}
      </div>
    </main>
  );
}

function HelpAnswer({ faq }: { faq: HelpQuestion }) {
  return (
    <article id={faq.id} className="scroll-mt-64 rounded-lg border border-black/10 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-black">{faq.question}</h2>
      <p className="mt-3 leading-7 text-steel">{faq.answer}</p>
      {faq.href && faq.linkLabel ? (
        <Link href={appRoute(faq.href)} className="mt-3 inline-flex min-h-11 items-center font-bold text-signal underline">
          {faq.linkLabel}
        </Link>
      ) : null}
    </article>
  );
}
