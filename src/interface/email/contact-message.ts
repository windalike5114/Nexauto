import type {SendEmailInput} from '../../domain/mail';
import {escapeHtml,renderEmailLayout,renderRows,type EmailPresentation} from './layout';
export type ContactEmailInput = {
  name: string;
  email: string;
  partOrSku?: string;
  message: string;
  sourcePage: string;
  sourceUrl: string;
  productName?: string;
  productSku?: string;
};
export function contactEmailMessages(input:ContactEmailInput,config:EmailPresentation,now:Date):SendEmailInput[]{
  return [contactInternalMessage(input,config,now),contactConfirmationMessage(input,config)];
}
function contactInternalMessage(input:ContactEmailInput,config:EmailPresentation,now:Date):SendEmailInput{
const partOrSku = input.partOrSku?.trim();
const submitted = now.toLocaleString("en-NZ", { timeZone: "Pacific/Auckland" });
const internalRows: Array<[string, unknown]> = [
    ["Name", input.name],
    ["Email", input.email],
    ["Part or SKU", partOrSku || "Not provided"],
    ["Message", input.message],
    ["Submitted", submitted],
    ["Source Page", input.sourcePage],
    ["Source URL", input.sourceUrl]
  ];
if (input.productName) internalRows.push(["Product Name", input.productName]);
if (input.productSku) internalRows.push(["Product SKU", input.productSku]);
return {
    type: "contact_internal",
    to: config.support,
    from: config.websiteSender,
    replyTo: input.email,
    subject: `New website enquiry from ${input.name}`,
    html: renderEmailLayout({
      title: "New NexAutoParts Website Enquiry",
      body: renderRows(internalRows)
    },config),
    text: contactInternalText({input,partOrSku,submitted})
  };
}
function contactConfirmationMessage(input:ContactEmailInput,config:EmailPresentation):SendEmailInput{
const partOrSku=input.partOrSku?.trim();
const partHtml = partOrSku
    ? `<p style="margin:18px 0 6px;font-weight:800">Part or SKU:</p><p style="margin:0 0 14px">${escapeHtml(partOrSku)}</p>`
    : "";
return {
    type: "contact_confirmation",
    to: input.email,
    from: config.noReplySender,
    replyTo: config.support,
    subject: "We've received your enquiry | NexAutoParts",
    html: renderEmailLayout({
      title: `Hi ${input.name},`,
      intro: "Thanks for contacting NexAutoParts.",
      body: `<p style="margin:0 0 14px">We've received your enquiry and our team will review it as soon as possible.</p>
        ${partHtml}
        <p style="margin:18px 0 6px;font-weight:800">Your message:</p>
        <p style="margin:0 0 14px;white-space:pre-wrap">${escapeHtml(input.message)}</p>
        <p style="margin:18px 0 0">If you need to provide more information, reply directly to this email or contact <a href="mailto:${escapeHtml(config.support)}">${escapeHtml(config.support)}</a>.</p>`
    },config),
    text: contactConfirmationText({input,partOrSku,config})
  };
}


type contactInternalTextInput={input:ContactEmailInput;
partOrSku:string | undefined;
submitted:string;};
function contactInternalText({input,partOrSku,submitted}:contactInternalTextInput){return [
      "New NexAutoParts Website Enquiry",
      "",
      `Name: ${input.name}`,
      `Email: ${input.email}`,
      `Part or SKU: ${partOrSku || "Not provided"}`,
      "",
      "Message:",
      input.message,
      "",
      `Submitted: ${submitted}`,
      `Source Page: ${input.sourcePage}`,
      `Source URL: ${input.sourceUrl}`,
      input.productName ? `Product Name: ${input.productName}` : "",
      input.productSku ? `Product SKU: ${input.productSku}` : ""
    ]
      .filter(Boolean)
      .join("\n");}


type contactConfirmationTextInput={input:ContactEmailInput;
partOrSku:string | undefined;
config:EmailPresentation;};
function contactConfirmationText({input,partOrSku,config}:contactConfirmationTextInput){return [
      `Hi ${input.name},`,
      "",
      "Thanks for contacting NexAutoParts.",
      "We've received your enquiry and our team will review it as soon as possible.",
      "",
      partOrSku ? `Part or SKU:\n${partOrSku}\n` : "",
      "Your message:",
      input.message,
      "",
      "If you need to provide more information, reply directly to this email or contact:",
      config.support,
      "",
      "NexAutoParts",
      "Quality Auto Parts for New Zealand Drivers"
    ]
      .filter(Boolean)
      .join("\n");}
