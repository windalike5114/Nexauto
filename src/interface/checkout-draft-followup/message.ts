import {calculateCartLinePricing} from '@/lib/domain/pricing';
import type {DraftReminderDelivery} from '../../domain/checkout-draft-followup';
import type {SendEmailInput} from '../../domain/mail';
import {escapeHtml,type EmailPresentation} from '../email';
import {renderFollowupLayout} from '../checkout-followup';

const money = new Intl.NumberFormat('en-NZ', {style:'currency',currency:'NZD',currencyDisplay:'code'});
const priceNote = 'Prices and availability are checked again at checkout. Delivery and any eligible discounts are confirmed there.';
const firstReminder = {
  subject:'Your NexAutoParts cart is ready when you are',
  title:'Pick up where you left off',
  intro:'We saved the parts you picked and any delivery details you entered. Open your saved checkout whenever you’re ready.',
};
const nextDayReminder = {
  subject:'Questions about the parts in your NexAutoParts cart?',
  title:'Need a hand choosing the right parts?',
  intro:'If you’re unsure about fitment, delivery or returns, we’re here to help. Your saved checkout is ready to review.',
};
const fitmentHelp = 'Reply with your vehicle’s year, make and model so we can help check the fit.';

function itemRow({item,finalLineTotal}: ReturnType<typeof calculateCartLinePricing>[number],siteUrl:string) {
  const image = item.imageUrl ? new URL(item.imageUrl,siteUrl) : null;
  const thumbnail = image?.protocol === 'https:' ? `<td class="image-cell" width="76" style="padding:12px 12px 12px 0"><img class="item-image" src="${escapeHtml(image.href)}" width="64" alt="" style="display:block;height:auto"></td>` : '';
  return `<tr style="vertical-align:middle">${thumbnail}<td${thumbnail ? '' : ' colspan="2"'} style="padding:12px 0;line-height:1.4;overflow-wrap:anywhere">
    <strong>${escapeHtml(item.name)}</strong><br><span style="font-size:13px;color:#475569">SKU ${escapeHtml(item.sku)} · Qty ${item.qty}</span></td>
    <td style="padding:12px 0 12px 10px;text-align:right;font-weight:bold;white-space:nowrap">${escapeHtml(money.format(finalLineTotal))}</td></tr>`;
}

function helpSection(siteUrl:string) {
  const shipping = new URL('/shipping',siteUrl).href;
  const returns = new URL('/returns',siteUrl).href;
  return {
    html:`<p>${escapeHtml(fitmentHelp)} See our <a href="${escapeHtml(shipping)}">delivery information</a> and <a href="${escapeHtml(returns)}">returns policy</a>.</p>`,
    text:`${fitmentHelp}\nDelivery information: ${shipping}\nReturns policy: ${returns}`,
  };
}

export function draftReminderMessage(delivery:DraftReminderDelivery,config:EmailPresentation):SendEmailInput {
  const first = delivery.stage === '30m';
  const copy = first ? firstReminder : nextDayReminder;
  const help = first ? {html:'',text:''} : helpSection(config.siteUrl);
  const unsubscribe = new URL('/email/unsubscribe',config.siteUrl);
  unsubscribe.searchParams.set('token',delivery.unsubscribeToken);
  const lines = calculateCartLinePricing(delivery.items);
  const subtotal = money.format(lines.reduce((sum,line) => sum + line.finalLineTotal,0));
  const body = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tbody>${lines.map(line => itemRow(line,config.siteUrl)).join('')}</tbody></table>
    <p style="margin:12px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;text-align:right;font-weight:bold">Items subtotal &nbsp; ${escapeHtml(subtotal)}</p>
    <p style="margin:22px 0;text-align:center"><a href="${escapeHtml(delivery.returnUrl)}" style="display:inline-block;background:#D71920;color:#fff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Return to checkout</a></p>
    <p style="font-size:13px;color:#475569">${escapeHtml(priceNote)}</p>
    ${help.html}
    <p style="font-size:12px"><a href="${escapeHtml(unsubscribe.href)}">Unsubscribe from checkout reminders</a></p>`;
  const items = lines.map(({item,finalLineTotal}) => `${item.name} (SKU ${item.sku}) · Qty ${item.qty} · ${money.format(finalLineTotal)}`);
  const text = [copy.title,copy.intro,...items,`Items subtotal: ${subtotal}`,`Return to checkout: ${delivery.returnUrl}`,
    priceNote,help.text,'The NexAutoParts team',`Unsubscribe: ${unsubscribe.href}`].filter(Boolean).join('\n\n');
  return {type:'checkout_followup',to:delivery.email,from:config.orderSender,replyTo:config.support,subject:copy.subject,
    html:renderFollowupLayout({...copy,body},config),text,idempotencyKey:`checkout-draft-followup/${delivery.draftId}/${delivery.stage}`};
}
