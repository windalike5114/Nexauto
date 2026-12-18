import type { FollowupDelivery, FollowupItem } from '@/src/domain/checkout-followup';
import type { SendEmailInput } from '@/src/domain/mail';
import { escapeHtml, type EmailPresentation } from '@/src/interface/email';
import { renderFollowupLayout } from './layout';

const paidNote = 'If you’ve already completed your payment, please ignore this email.';
const support = 'Need help with payment or checking the right part? Reply to this email and we’ll be happy to help.';
const money = (minor: number) => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', currencyDisplay: 'code' }).format(minor / 100);

function reminderCopy(delivery: FollowupDelivery) {
  const name = delivery.items[0]?.name.replace(/\s+/g, ' ').trim().slice(0, 100) ?? 'Your NexAutoParts order';
  const items = delivery.items.length > 1 ? `${name} + ${delivery.items.length - 1} more` : name;
  return delivery.stage === '30m'
    ? { subject: `We've saved your order to save you time: ${items}`, title: "We've saved your order for a limited time",
      intro: 'You recently added items to your Shopping Cart but didn’t complete checkout. We’ve saved your items and details, so you can pick up where you left off.' }
    : { subject: `We've kept your checkout handy: ${items}`, title: 'Your saved checkout is right here',
      intro: 'Just leaving your saved checkout here in case you’d like to come back to it. You can review your items and continue below.' };
}

function itemCard(item: FollowupItem) {
  const image = item.imageUrl
    ? `<td class="image-cell" width="88" style="padding:16px 12px 16px 0;vertical-align:middle;border-bottom:1px solid #e5e7eb"><img class="item-image" src="${escapeHtml(item.imageUrl)}" alt="" width="76" style="display:block;max-width:76px;height:auto" /></td>` : '';
  const columns = item.imageUrl ? '' : ' colspan="2"';
  return `<tr>${image}<td${columns} style="padding:16px 0;vertical-align:middle;border-bottom:1px solid #e5e7eb">
    <p style="margin:0;font-weight:bold;line-height:1.4">${escapeHtml(item.name)}</p>
    <p style="margin:6px 0 0;color:#64748b;font-size:13px">Qty ${item.quantity}</p>
    </td><td style="padding:16px 0 16px 12px;text-align:right;vertical-align:middle;border-bottom:1px solid #e5e7eb;white-space:nowrap;font-weight:bold">${escapeHtml(money(item.lineTotalMinor))}</td></tr>`;
}

export function followupMessage(delivery: FollowupDelivery, config: EmailPresentation): SendEmailInput {
  const copy = reminderCopy(delivery);
  const unsubscribe = new URL('/email/unsubscribe', config.siteUrl);
  unsubscribe.searchParams.set('token', delivery.unsubscribeToken);
  const body = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    ${delivery.items.map(item => `<tbody>${itemCard(item)}</tbody>`).join('')}</table>
    <p style="margin:20px 0 0;text-align:right;font-weight:bold">Total ${escapeHtml(money(delivery.totalMinor))}</p>
    <p style="margin:24px 0;text-align:center"><a href="${escapeHtml(delivery.returnUrl)}" style="display:inline-block;background:#D71920;color:#fff;text-decoration:none;padding:13px 24px;border-radius:8px;font-weight:bold">Return to checkout</a></p>
    <p style="margin:0 0 20px;color:#64748b;font-size:13px">${escapeHtml(paidNote)}</p>
    <p>${escapeHtml(support)}</p>
    <p style="font-size:12px"><a href="${escapeHtml(unsubscribe.href)}" style="color:#64748b">Unsubscribe from checkout reminders</a></p>`;
  const items = delivery.items.map(item => `${item.quantity} × ${item.name} — ${money(item.lineTotalMinor)}`);
  const text = [copy.title, copy.intro, ...items, `Total ${money(delivery.totalMinor)}`,
    `Return to checkout: ${delivery.returnUrl}`, paidNote, support, 'The NexAutoParts team', `Unsubscribe: ${unsubscribe.href}`].join('\n\n');
  return { subject: copy.subject, text, html: renderFollowupLayout({ title: copy.title, intro: copy.intro, body }, config), type: 'checkout_followup',
    to: delivery.email, from: config.orderSender, replyTo: config.support, orderId: delivery.orderId,
    idempotencyKey: `checkout-followup/${delivery.orderId}/${delivery.stage}` };
}
