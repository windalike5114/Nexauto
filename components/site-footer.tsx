import Link from "next/link";
import {CampaignLinkLabel} from "@/components/campaign";
import Image from "next/image";
import { Clock, Mail, MapPin } from "lucide-react";
import { blobMediaAssets } from "@/src/interface/media";
import {appRoute} from '@/src/interface/navigation';
import {FooterMarks} from './footer-marks';


const footerGroups = [
  {
    title: "Shop",
    links: [
      ["All Products", "/shop"],
      ["Wiper Blades", "/shop?category=wipers"],
      ["Oil Filters", "/shop?category=filters"],
      ["Brake Pads", "/shop?category=brakes"],
      ["Light Bulbs", "/shop?category=bulbs"],
      ["Weekly Deals", "/specials"]
    ]
  },
  {
    title: "Customer Care",
    links: [
      ["Shipping Information", "/shipping"],
      ["Returns & Refunds", "/returns"],
      ["Warranty", "/warranty"],
      ["Installation Guides", "/wiper-installation-guides"],
      ["FAQs", "/faq"],
      ["Contact Us", "/contact"],
      ["Vehicle Finder", "/parts#change-vehicle"],
      ["Track Your Order", "/account"]
    ]
  },
  {
    title: "Company",
    links: [
      ["About Us", "/about"],
      ["Blog", "/blog"],
      ["Privacy Policy", "/privacy"],
      ["Terms & Conditions", "/terms"]
    ]
  }
];

export function SiteFooter() {
  return (
    <footer className="border-t border-black/10 bg-ink text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 lg:grid-cols-5 lg:px-8">
        <FooterCompanyDetails/>

        {footerGroups.map((group) => (
          <section key={group.title}>
            <h3 className="font-black">{group.title}</h3>
            <div className="mt-4 grid gap-2 text-sm text-white/70">
              {group.links.map(([label = "", href = "/"]) => (
                <Link prefetch={false} key={href + label} href={appRoute(href)} className="rounded-sm hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  {href==="/specials"?<CampaignLinkLabel/>:label}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
      <FooterBottom/>
    </footer>
  );
}



function FooterCompanyDetails(){
  return (<section className="lg:col-span-2">
          <div className="flex items-center gap-3">
            <div className="rounded bg-white px-3 py-2">
              <Image
                src={blobMediaAssets.brand.mainLogo}
                alt="NexAutoParts"
                width={220}
                height={44}
                className="h-8 w-auto object-contain"
              />
            </div>
          </div>
          
          <div className="mt-5 space-y-3 text-sm text-white/70">
            <p className="flex gap-3">
              <MapPin className="mt-0.5 h-4 w-4 text-signal" />
              Auckland, New Zealand
            </p>
            <p className="flex gap-3">
              <Mail className="mt-0.5 h-4 w-4 text-signal" />
              support@nexautoparts.co.nz
            </p>
            <p className="flex gap-3">
              <Clock className="mt-0.5 h-4 w-4 text-signal" />
              Monday - Friday / 9:00 AM - 5:00 PM
            </p>
          </div>
        </section>);
}



function FooterBottom(){
  return (<div className="border-t border-white/10">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 text-xs font-bold text-white/60 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center lg:px-8">
          <FooterMarks/>
          <div className="flex flex-col gap-1 lg:text-right">
            <span>(c) 2026 NexAutoParts. All rights reserved. NZBN 9429053285928.</span>
            <span>Secure checkout powered by Stripe.</span>
          </div>
        </div>
      </div>);
}
