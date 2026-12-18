import { publicPageMetadata } from "@/src/interface/seo";
import type { Metadata } from "next";
import { HelpCta, InfoPage, InfoSection } from "@/components/info-page";

export const metadata: Metadata = publicPageMetadata({
  title: "Shipping Information",
  description: "NexAutoParts shipping information, order processing times, delivery coverage, tracking, and damaged delivery guidance.",
  path: "/shipping",
});

export default function ShippingPage() {
  return (
    <InfoPage title="Shipping Information">
      <InfoSection title="Order Processing">
        <p>Most in-stock orders are processed within 1 business day after payment has been successfully received.</p>
        <p>Orders placed during weekends or public holidays will be processed on the next business day. During promotional events or periods of high demand, processing times may be slightly longer.</p>
      </InfoSection>
      <InfoSection title="Delivery Coverage">
        <p>We currently deliver to addresses throughout New Zealand, including residential addresses, business addresses, rural delivery addresses, and PO Boxes where supported by the selected courier.</p>
        <p>International shipping is not available unless otherwise stated.</p>
      </InfoSection>
      <InfoSection title="Estimated Delivery Times">
        <ul>
          <li>Auckland: 1-2 business days</li>
          <li>North Island: 1-3 business days</li>
          <li>South Island: 2-4 business days</li>
          <li>Rural delivery: additional 1-3 business days</li>
        </ul>
        <p>Delivery estimates are a guide only and may vary due to courier operations, weather, or public holidays.</p>
      </InfoSection>
      <InfoSection title="Shipping Costs and Tracking">
        <p>Free NZ shipping on orders of NZ$50 or more after discounts.</p>
        <ul><li>Below NZ$50 — Auckland: NZ$3</li><li>Rest of North Island: NZ$5</li><li>South Island: NZ$9</li></ul>
        <p>Once your order has been dispatched, you will receive courier information, a tracking number, and a tracking link where available.</p>
      </InfoSection>
      <InfoSection title="Damaged Deliveries">
        <p>If your parcel arrives damaged, take photographs of the packaging and product, contact us within 48 hours of delivery, and keep all packaging until your claim has been assessed.</p>
      </InfoSection>
      <HelpCta />
    </InfoPage>
  );
}
