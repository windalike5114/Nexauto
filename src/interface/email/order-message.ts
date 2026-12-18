import {formatMoney,formatNewZealandDateTime} from '@/src/interface/format';
import type {SendEmailInput} from '../../domain/mail';
import {escapeHtml,renderEmailLayout,renderRows,type EmailPresentation} from './layout';
type OrderEmailItem = {
  sku: string;
  productName: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  attributes: Record<string, unknown>;
};

export type OrderConfirmationEmailInput = {
  orderId: string;
  orderNumber?: string;
  email: string;
  customerName: string | null;
  createdAt: string;
  currency: string;
  subtotal: number;
  total: number;
  status: string;
  shippingAddress: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
  items: OrderEmailItem[];
  emailEventId?: string | null;
  vehicle?: {
    make: string;
    model: string;
    year: number;
    series?: string;
    body?: string;
  } | null;
};

export function orderConfirmationMessage(input:OrderConfirmationEmailInput,config:EmailPresentation):SendEmailInput{
const orderNumber = input.orderNumber ?? formatOrderNumber(input.orderId);
const siteUrl = config.siteUrl;
const itemRows = orderConfirmationItems({input});
const vehicleRows = input.vehicle ? renderRows(buildVehicleRows(input.vehicle)) : "";
return {
    type: "order_confirmation",
    to: input.email,
    from: config.orderSender,
    replyTo: config.support,
    subject: `Order confirmed - #${orderNumber}`,
    orderId: input.orderId,
    emailEventId: input.emailEventId,
    html: renderEmailLayout({
      title: `Order confirmed - #${orderNumber}`,
      intro: "Thanks for your order. Your payment has been received and your order is now being prepared.",
      button: {
        label: "View Order",
        href: `${siteUrl}/account`
      },
      body: orderConfirmationBody({input,orderNumber,itemRows,vehicleRows})
    },config),
    text: orderConfirmationText({orderNumber,input,config})
  };
}

function formatVehicle(vehicle: NonNullable<OrderConfirmationEmailInput["vehicle"]>) {
  return [`${vehicle.make} ${vehicle.model} ${vehicle.year}`, vehicle.series, vehicle.body].filter(Boolean).join(" · ");
}

function buildVehicleRows(vehicle: NonNullable<OrderConfirmationEmailInput["vehicle"]>): Array<[string, unknown]> {
  const rows: Array<[string, unknown]> = [
    ["Vehicle make", vehicle.make],
    ["Vehicle model", vehicle.model],
    ["Vehicle year", vehicle.year]
  ];
  if (vehicle.series) rows.push(["Generation", vehicle.series]);
  if (vehicle.body) rows.push(["Body / chassis", vehicle.body]);
  return rows;
}

export function formatOrderNumber(orderId: string) {
  const digits = orderId.replace(/\D/g, "").slice(-5).padStart(5, "0");
  return `NEX${digits}`;
}

function getSizeSummary(attributes: Record<string, unknown>) {
  const driver = attributes.driver_length;
  const passenger = attributes.passenger_length;
  const rear = attributes.rear_length;
  return [driver ? `Driver ${driver}` : "", passenger ? `Passenger ${passenger}` : "", rear ? `Rear ${rear}` : ""]
    .filter(Boolean)
    .join(" / ");
}

function formatAddress(address: Record<string, unknown>) {
  const line1 = address.line1;
  const line2 = address.line2;
  const city = address.city;
  const postalCode = address.postal_code ?? address.postcode;
  const country = address.country;
  const notes=typeof address.deliveryNotes==='string'&&address.deliveryNotes.trim()?`Delivery notes: ${address.deliveryNotes}`:null;
  return [address.recipientName??address.name,line1, line2,address.suburb, city,address.region??address.state, postalCode, country,notes].filter(Boolean).join("\n") || "Not provided";
}

type orderConfirmationBodyInput={input:OrderConfirmationEmailInput;
orderNumber:string;
itemRows:string;
vehicleRows:string;};
function orderConfirmationBody({input,orderNumber,itemRows,vehicleRows}:orderConfirmationBodyInput){return `<p style="margin:0 0 18px">Hi ${escapeHtml(input.customerName ?? "there")},</p>
        ${renderRows([
          ["Order number", orderNumber],
          ["Order date", formatNewZealandDateTime(input.createdAt)],
          ["Payment status", input.status],
          ["Delivery method", "Standard delivery"]
        ])}
        <h2 style="margin:28px 0 10px;font-size:18px">Order summary</h2>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">
          <thead>
            <tr>
              <th align="left" style="padding:0 0 8px;color:#51606f">Product</th>
              <th align="center" style="padding:0 8px 8px;color:#51606f">Qty</th>
              <th align="right" style="padding:0 0 8px;color:#51606f">Total</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
        <div style="margin-top:18px">${renderRows([
          ["Subtotal", formatMoney(input.subtotal)],
          ["Discount", "Calculated at checkout where applicable"],
          ["Delivery fee", "Calculated at checkout"],
          ["Total", formatMoney(input.total)]
        ])}</div>
        ${
          input.vehicle
            ? `<h2 style="margin:28px 0 10px;font-size:18px">Vehicle information</h2>${vehicleRows}`
            : ""
        }
        <h2 style="margin:28px 0 10px;font-size:18px">Shipping address</h2>
        <p style="margin:0;white-space:pre-wrap">${escapeHtml(formatAddress(input.shippingAddress))}</p>`;}


type orderConfirmationTextInput={orderNumber:string;
input:OrderConfirmationEmailInput;
config:EmailPresentation;};
function orderConfirmationText({orderNumber,input,config}:orderConfirmationTextInput){return [
      `Order confirmed - #${orderNumber}`,
      "",
      `Hi ${input.customerName ?? "there"},`,
      "Thanks for your order. Your payment has been received and your order is now being prepared.",
      "",
      `Order number: ${orderNumber}`,
      `Order date: ${formatNewZealandDateTime(input.createdAt)}`,
      `Payment status: ${input.status}`,
      "",
      "Order summary:",
      ...input.items.map((item) => `${item.productName} (${item.sku}) x${item.qty} - ${formatMoney(item.lineTotal)}`),
      "",
      `Subtotal: ${formatMoney(input.subtotal)}`,
      `Total: ${formatMoney(input.total)}`,
      input.vehicle ? `Vehicle: ${formatVehicle(input.vehicle)}` : "",
      "",
      "Shipping address:",
      formatAddress(input.shippingAddress),
      "",
      `Support: ${config.support}`
    ]
      .filter(Boolean)
      .join("\n");}


type orderConfirmationItemsInput={input:OrderConfirmationEmailInput;};
function orderConfirmationItems({input}:orderConfirmationItemsInput){return input.items
    .map((item) => {
      const sizes = getSizeSummary(item.attributes);
      return `<tr>
        <td style="padding:12px 0;border-bottom:1px solid #eef2f7">
          <p style="margin:0;font-weight:800">${escapeHtml(item.productName)}</p>
          <p style="margin:4px 0 0;color:#51606f;font-family:monospace;font-size:12px">${escapeHtml(item.sku)}</p>
          ${sizes ? `<p style="margin:4px 0 0;color:#51606f;font-size:12px">${escapeHtml(sizes)}</p>` : ""}
        </td>
        <td align="center" style="padding:12px 8px;border-bottom:1px solid #eef2f7">${item.qty}</td>
        <td align="right" style="padding:12px 0;border-bottom:1px solid #eef2f7">${formatMoney(item.lineTotal)}</td>
      </tr>`;
    })
    .join("");}
