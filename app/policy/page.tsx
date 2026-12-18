import { publicPageMetadata } from "@/src/interface/seo";
import Link from "next/link";
import type { Metadata } from "next";
import {appRoute} from '@/src/interface/navigation';


export const metadata: Metadata = publicPageMetadata({
  title: "Policies",
  description: "NexAutoParts policy hub for shipping, returns, warranty, privacy, and terms and conditions.",
  path: "/policy",
});

const policies = [
  ["Shipping Information", "/shipping"],
  ["Returns & Refunds", "/returns"],
  ["Warranty", "/warranty"],
  ["Privacy Policy", "/privacy"],
  ["Terms & Conditions", "/terms"]
];

export default function PolicyPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      
      <h1 className="text-4xl font-black">Policies</h1>
      
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {policies.map(([title, href]) => (
          <Link key={href} href={appRoute(href??"/policy")} className="rounded-lg border border-black/10 bg-white p-6 shadow-sm hover:border-ink">
            <h2 className="text-xl font-black">{title}</h2>
          </Link>
        ))}
      </div>
    </main>
  );
}
