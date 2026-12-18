import { publicPageMetadata } from "@/src/interface/seo";
import { Clock, Mail, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { ContactForm } from "@/components/forms/contact-form";

export const metadata: Metadata = publicPageMetadata({
  title: "Contact Us",
  description: "Contact NexAutoParts for help with vehicle fitment, orders, shipping, returns, warranty claims, and auto parts support.",
  path: "/contact",
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ category?: string; vehicle?: string; part?: string }> }) {
  const query = await searchParams;
  const requestedPart = query.part || query.category || "";
  const vehicle = query.vehicle || "";
  return (
    <main className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
      <section>
        
        <h1 className="text-4xl font-black sm:text-5xl">Contact us</h1>
        <div className="mt-6 grid gap-4">
          <ContactItem icon={<MapPin className="h-5 w-5" />} title="Location" text="Auckland, New Zealand" />
          <ContactItem icon={<Mail className="h-5 w-5" />} title="Email" text="support@nexautoparts.co.nz" />
          <ContactItem icon={<Clock className="h-5 w-5" />} title="Hours" text="Monday - Friday / 9:00 AM - 5:00 PM" />
        </div>
      </section>

      <ContactForm sourcePage="Contact page" defaultPartOrSku={requestedPart} defaultVehicle={vehicle} />
    </main>
  );
}

function ContactItem({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded bg-mint/10 text-mint">{icon}</div>
      <div>
        <p className="text-xs font-semibold text-steel">{title}</p>
        {title==='Email'?<a href={`mailto:${text}`} className="text-sm font-medium underline underline-offset-4">{text}</a>:<p className="text-sm text-ink">{text}</p>}
      </div>
    </div>
  );
}
