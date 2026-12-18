import Link from "next/link";
import type { Metadata } from "next";
import { LifeBuoy } from "lucide-react";
import { installationGuides } from "@/src/interface/installation-guides";
import { WiperGuideReferences } from "@/components/installation-guides";
import { loadInstallationGuideMatch } from "@/src/infrastructure/di/installation-guides";
import { publicPageMetadata } from "@/src/interface/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Wiper Installation Guide Centre",
  description:
    "Find NexAutoParts wiper installation guides, adapter reference images, videos, safety notices and troubleshooting information.",
  path: "/wiper-installation-guides",
});

export default function WiperInstallationGuidesPage() {
  return (
    <main>
      <section className="border-b border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <h1 className="max-w-4xl text-4xl font-black leading-tight sm:text-5xl">Wiper Installation Guide Centre</h1>
        </div>
      </section>

      <InstallationGuideSelector/>

      <InstallationSafetyGuides/>

      <InstallationShoppingLinks/>

      <InstallationQuestions/>
    </main>
  );
}

function InstallationShoppingLinks() {
  return <nav aria-label="Wiper shopping and size help" className="mx-auto flex max-w-7xl flex-wrap gap-x-6 px-4 py-5 text-sm font-bold sm:px-6 lg:px-8">
    <Link href="/shop?category=wipers" className="inline-flex min-h-11 items-center text-red-700 underline underline-offset-4 hover:text-ink">Shop front wipers</Link>
    <Link href="/blog/how-to-find-correct-wiper-blade-size" className="inline-flex min-h-11 items-center text-red-700 underline underline-offset-4 hover:text-ink">Check your blade sizes</Link>
  </nav>;
}

const installationFaqs = [
  {
    question: "How do I identify my wiper arm connection?",
    answer: "Compare your arm and supplied adapter with the guide images. Vehicle examples are only a guide."
  },
  {
    question: "Are 16 mm and 19 mm push button adapters interchangeable?",
    answer: "Treat these as different connections. Match the arm and adapter's shape, width and release mechanism; width alone does not confirm compatibility."
  },
  {
    question: "Do I need specialist tools?",
    answer: "Most installations need no specialist tools; follow the guide for your adapter."
  },
  {
    question: "What if my supplied adapter looks different?",
    answer: "Stop and contact fitment support with a photo of the arm and adapter. Do not force it."
  },
  {
    question: "Can I test the blades on a dry windscreen?",
    answer: "No. Test on a wet windscreen with washer fluid."
  },
  {
    question: "Why does one blade look longer than the other?",
    answer: "Many vehicles use different lengths on each side; check your selected product and vehicle fitment."
  },
  {
    question: "Why are my new blades streaking, skipping or noisy?",
    answer: "Clean and wet the windscreen, check the blade is seated correctly, and remove any protective sleeve."
  }
];



function InstallationQuestions(){
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-black">Installation FAQ</h2>
          <div className="mt-6 max-w-4xl divide-y divide-black/10 overflow-hidden rounded-lg border border-black/10 bg-white">
            {installationFaqs.map((faq) => (
              <details key={faq.question} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-black">
                  {faq.question}
                  <span className="text-signal group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-7 text-steel">{faq.answer}</p>
              </details>
            ))}
          </div>
          <div className="mt-8">
            <Link href="/contact" className="inline-flex min-h-11 items-center justify-center gap-2 rounded bg-signal px-4 text-sm font-black text-white hover:bg-red-700">
              <LifeBuoy aria-hidden className="h-4 w-4" />
              Contact Fitment Support
            </Link>
          </div>
        </div>
      </section>);
}



function InstallationSafetyGuides(){
  return (<section className="border-t border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <h2 className="text-xl font-black">Installation safety</h2>
          <ul className="mt-4 grid list-disc gap-x-10 gap-y-3 pl-5 text-sm leading-6 text-steel sm:grid-cols-2">
            <li>Support the arm. Never let it snap back onto the glass.</li>
            <li>Check each blade is secure before driving.</li>
            <li>Stop if the adapter won&apos;t align or lock. Never force it.</li>
            <li>Test on a wet windscreen with washer fluid.</li>
          </ul>
        </div>
      </section>);
}



async function InstallationGuideSelector() {
  const { checkedVehicle, match } = await loadInstallationGuideMatch();
  return <section className="bg-white">
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <WiperGuideReferences guides={installationGuides} match={match} checkedVehicle={checkedVehicle}/>
    </div>
  </section>;
}
