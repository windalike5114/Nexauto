import { publicPageMetadata } from "@/src/interface/seo";
import type { Metadata } from "next";
import { InfoPage, InfoSection } from "@/components/info-page";

export const metadata: Metadata = publicPageMetadata({
  title: "Privacy Policy",
  description: "NexAutoParts privacy policy explaining how customer, order, vehicle, and technical information is collected and used.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <InfoPage title="Privacy Policy" intro="Last updated: December 2026. This Privacy Policy explains how NexAutoParts collects, uses, stores, and protects your personal information when you visit our website, create an account, or purchase products from us.">
      <InfoSection title="Information We Collect">
        <p>We may collect your name, email address, phone number, delivery address, billing address, order history, payment status, delivery information, and return history.</p>
        <p>To help recommend compatible products, you may voluntarily provide vehicle make, model, year, series, body, or other fitment information.</p>
      </InfoSection>
      <InfoSection title="How We Use Your Information">
        <p>Your information may be used to process orders, deliver products, provide customer support, verify warranty claims, improve our website, improve compatibility recommendations, prevent fraud, comply with legal obligations, and respond to enquiries.</p>
      </InfoSection>
      <InfoSection title="Cookies and Payment Security">
        <p>Our website uses cookies to remember shopping cart contents, save login sessions, analyse traffic, and improve performance.</p>
        <p>NexAutoParts does not store full credit card details. Payments are securely processed through trusted third-party payment providers such as Stripe.</p>
      </InfoSection>
      <InfoSection title="Sharing Information">
        <p>We do not sell your personal information. We may share necessary information with courier companies, payment providers, website hosting providers, support systems, fraud prevention services, and accounting or taxation software.</p>
      </InfoSection>
      <InfoSection title="Advertising Measurement">
        <p>We use Meta Pixel and Meta Conversions API to measure advertising effectiveness and improve the relevance of our advertising. For visits we can identify as being in New Zealand, this measurement is enabled by default unless you have opted out or your browser sends a Do Not Track or Global Privacy Control signal. For other or unidentified locations, it remains off unless you choose Allow in Ad preferences.</p>
        <p>Events can include public page and product views, confirmed fit results, cart additions, checkout starts, product identifiers and confirmed purchase values in NZD. Matching information can include advertising cookie identifiers, browser information, IP address and email or phone details provided at checkout after they have been normalised and hashed. Hashing is a matching safeguard and does not make the information anonymous.</p>
        <p>Meta Platforms receives this information and may process it outside New Zealand under its own privacy policy. Our matching contexts and event queue are kept for up to seven days. Events exclude payment card details, typed notes, vehicle registration and private payment links.</p>
        <p>You can turn advertising measurement off or on using Ad preferences at the bottom of any shopping page. A saved Decline choice takes priority over the New Zealand default. Your choice does not affect shopping, payment or essential order processing.</p>
      </InfoSection>
      <InfoSection title="Website Analytics">
        <p>We use a random visit identifier stored for the browser session to measure page paths, active time, traffic source, device category and shopping steps. We use this first-party data to improve the site and identify checkout problems. The analytics records exclude typed form values and card details.</p>
        <p>Our authorised staff can review these records, including the order and payment outcomes associated with a visit. The records are hosted by our database provider and kept for up to 90 days. Browser signals such as Global Privacy Control or Do Not Track turn off visit tracking. We still record checkout and payment outcomes for transaction support.</p>
      </InfoSection>
      <InfoSection title="Your Rights">
        <p>Subject to applicable New Zealand privacy laws, you may request access to your personal information, correction of inaccurate information, account updates, deletion where legally permitted, or withdrawal of marketing consent.</p>
      </InfoSection>
      <InfoSection title="Contact">
        <p>For privacy questions, contact NexAutoParts at support@nexautoparts.co.nz. We are based in Auckland, New Zealand.</p>
      </InfoSection>
    </InfoPage>
  );
}
