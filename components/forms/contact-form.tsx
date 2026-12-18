"use client";

import { useEffect, useState } from "react";
import {requestContact} from "@/src/interface/contact";
import { useVehicleContext } from '@/components/vehicle-context';
import { vehicleContextLabel, vehicleContextDetails,type VehicleContext } from '@/src/domain/vehicle';

type ContactFormProps = {
  sourcePage: string;
  productName?: string;
  productSku?: string;
  defaultPartOrSku?: string;
  defaultVehicle?: string;
};

const successMessage = "Thanks for getting in touch. We've received your enquiry and will respond as soon as possible.";
const errorMessage = "We couldn't send your enquiry. Please try again or email support@nexautoparts.co.nz.";

export function ContactForm({ sourcePage, productName, productSku, defaultPartOrSku = "", defaultVehicle = "" }: ContactFormProps) {
  const { vehicle: currentVehicle } = useVehicleContext();
  const currentVehicleLabel = currentVehicle ? [vehicleContextLabel(currentVehicle),vehicleContextDetails(currentVehicle)].filter(Boolean).join(' · ') : '';
  const [sourceUrl, setSourceUrl] = useState("https://nexautoparts.co.nz");
  const [partOrSku, setPartOrSku] = useState(defaultPartOrSku);
  useEffect(() => {
    setSourceUrl(window.location.href);
  }, []);

  const {submitting,status,submit}=useContactSubmission({sourcePage,sourceUrl,partOrSku,productName,productSku},()=>setPartOrSku(defaultPartOrSku));

  return (
    <ContactFormPanel submit={submit} partOrSku={partOrSku} setPartOrSku={setPartOrSku} currentVehicle={currentVehicle} defaultVehicle={defaultVehicle} currentVehicleLabel={currentVehicleLabel} status={status} submitting={submitting}/>
  );
}

function FormField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-sm font-black text-ink">{label}</span>
      {children}
    </label>
  );
}


type ContactFormPanelProps={
  submit:(event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  partOrSku:string;
  setPartOrSku:React.Dispatch<React.SetStateAction<string>>;
  currentVehicle:VehicleContext | null;
  defaultVehicle:string;
  currentVehicleLabel:string;
  status:{ type: "success" | "error"; message: string; } | null;
  submitting:boolean;
};
function ContactFormPanel({submit,partOrSku,setPartOrSku,currentVehicle,defaultVehicle,currentVehicleLabel,status,submitting}:ContactFormPanelProps){
  return (<section className="rounded-lg border border-black/10 bg-white p-4 shadow-panel sm:p-6">
      <h2 className="text-xl font-black">Message us</h2>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div className="hidden">
          <label>
            Company
            <input name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <ContactNameField/>
        <ContactEmailField/>
        <ContactPartField partOrSku={partOrSku} setPartOrSku={setPartOrSku}/>
        <ContactVehicleField currentVehicle={currentVehicle} defaultVehicle={defaultVehicle} currentVehicleLabel={currentVehicleLabel}/>
        <ContactMessageField/>
        <p className="rounded-lg bg-zinc-100 p-3 text-xs font-bold leading-5 text-steel">
          Need to send photos? Submit this enquiry, then reply to the confirmation email with your product, connector or vehicle photos attached.
        </p>
        {status ? (
          <div
            className={`rounded border p-3 text-sm font-bold ${
              status.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-signal/30 bg-red-50 text-signal"
            }`}
          >
            {status.message}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded bg-signal px-5 font-black text-white transition hover:bg-red-700 disabled:bg-zinc-300"
        >
          {submitting ? "Sending..." : "Send enquiry"}
        </button>
      </form>
    </section>);
}



function ContactNameField(){
  return (<FormField id="contact-name" label="Name">
          <input
            id="contact-name"
            name="name"
            required
            maxLength={120}
            className="mt-2 h-12 w-full rounded border border-black/10 px-3 text-base outline-none focus:border-ink"
          />
        </FormField>);
}



function ContactEmailField(){
  return (<FormField id="contact-email" label="Email">
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            maxLength={254}
            className="mt-2 h-12 w-full rounded border border-black/10 px-3 text-base outline-none focus:border-ink"
          />
        </FormField>);
}


type ContactVehicleFieldProps={
  currentVehicle:VehicleContext | null;
  defaultVehicle:string;
  currentVehicleLabel:string;
};
function ContactVehicleField({currentVehicle,defaultVehicle,currentVehicleLabel}:ContactVehicleFieldProps){
  return (<FormField id="contact-vehicle" label="Vehicle details (optional)">
          <input
            id="contact-vehicle"
            name="vehicle"
            key={currentVehicle?.applicationId??`manual:${defaultVehicle}`}
            defaultValue={currentVehicleLabel || defaultVehicle}
            readOnly={Boolean(currentVehicle)}
            maxLength={240}
            className="mt-2 h-12 w-full rounded border border-black/10 px-3 text-base outline-none focus:border-ink"
            placeholder="Year, make, model, engine or chassis"
          />
        </FormField>);
}

type ContactMetadata={sourcePage:string;sourceUrl:string;partOrSku:string;productName?:string;productSku?:string};
function useContactSubmission(metadata:ContactMetadata,onSuccess:()=>void){
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setStatus(null);

    const formData = new FormData(event.currentTarget);
    const form = event.currentTarget;
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const vehicle = String(formData.get("vehicle") ?? "").trim();
    const company = String(formData.get("company") ?? "");

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
      setStatus({ type: "error", message: "Please enter your name, a valid email address, and a message." });
      setSubmitting(false);
      return;
    }

    try {
      const result=await requestContact({...metadata,name,email,message,vehicle,company});
      if(!result.ok)throw new Error(result.error.message);

      setStatus({ type: "success", message: successMessage });
      form.reset();
      onSuccess();
    } catch {
      setStatus({ type: "error", message: errorMessage });
    } finally {
      setSubmitting(false);
    }
  }
  return {submitting,status,submit};
}


type ContactPartFieldProps={
  partOrSku:string;
  setPartOrSku:React.Dispatch<React.SetStateAction<string>>;
};
function ContactPartField({partOrSku,setPartOrSku}:ContactPartFieldProps){
  return (<FormField id="contact-part" label="Part or SKU (optional)">
          <input
            id="contact-part"
            name="partOrSku"
            value={partOrSku}
            onChange={(event) => setPartOrSku(event.target.value)}
            maxLength={160}
            className="mt-2 h-12 w-full rounded border border-black/10 px-3 text-base outline-none focus:border-ink"
          />
        </FormField>);
}



function ContactMessageField(){
  return (<FormField id="contact-message" label="How can we help?">
          <textarea
            id="contact-message"
            name="message"
            required
            maxLength={2000}
            className="mt-2 min-h-[140px] w-full rounded border border-black/10 p-3 text-base outline-none focus:border-ink"
          />
        </FormField>);
}
