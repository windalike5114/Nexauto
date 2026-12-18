import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { followupMessage } from '@/src/interface/checkout-followup';
import { SavedCheckoutPanel, SavedCheckoutLayout, SavedDeliveryEditor } from '@/components/saved-checkout';
import type { FollowupDelivery } from '@/src/domain/checkout-followup';
import type { SavedCheckoutSummary } from '@/src/interface/saved-checkout';

const output = path.resolve('outputs/checkout-followup-preview-20261129');
Object.assign(globalThis, { React });
fs.mkdirSync(output, { recursive: true });
const png = (file: string) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
const logo = png('outputs/black-friday-2026/sources/logo.png');
const details: FollowupDelivery = {
  orderId: '00000000-0000-4000-8000-000000000001', stage: '30m',
  email: 'sample@example.invalid', unsubscribeToken: '00000000-0000-4000-8000-000000000002',
  returnUrl: 'https://nexautoparts.co.nz/checkout/return?token=EXAMPLE_ONLY', expiresAt: 1795996800000,
  totalMinor: 9900, currency: 'nzd', items: [
    { name: 'Front Wiper Blades — 24″ + 18″', quantity: 1, lineTotalMinor: 6900, imageUrl: png('public/products/wiper-blade.png') },
    { name: 'Rear Wiper Blade — 12″', quantity: 1, lineTotalMinor: 2200, imageUrl: png('public/products/rear-wiper-blade.png') },
  ],
};
const config = { siteUrl: 'https://nexautoparts.co.nz', logo, support: 'support@nexautoparts.co.nz',
  orders: 'orders@nexautoparts.co.nz', orderSender: 'NexAutoParts <orders@nexautoparts.co.nz>', websiteSender: '', noReplySender: '' };
const first = followupMessage(details, config);
const second = followupMessage({ ...details, stage: '1h' }, config);
fs.writeFileSync(path.join(output, '30-minute.html'), first.html);
fs.writeFileSync(path.join(output, '1-hour.html'), second.html);
const summary: SavedCheckoutSummary = {
  orderId: details.orderId, email: details.email, items: details.items, totalMinor: details.totalMinor, deliveryRevision: 0,
  shippingAddress: { recipientName: 'Sample Customer', phone: '021 000 0000', line1: '12 Example Street',
    suburb: 'Sample Suburb', city: 'Auckland', postcode: '0000', country: 'NZ' },
};
const css = fs.readdirSync('.next/static/css').filter(file => file.endsWith('.css'))
  .map(file => fs.readFileSync(path.join('.next/static/css', file), 'utf8')).join('\n');
const checkoutDocument = (content: string) => `<!doctype html><html lang="en-NZ"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>
  <body><header style="padding:24px;text-align:center"><img alt="NexAutoParts" width="220" src="${logo}"></header>
  ${content}</body></html>`;
const savedHtml = checkoutDocument(renderToStaticMarkup(createElement(SavedCheckoutPanel, { order: summary })));
const editHtml = checkoutDocument(renderToStaticMarkup(createElement(SavedCheckoutLayout, {
  order: summary, paymentDisabled: true,
}, createElement('section', { className: 'rounded-xl border border-black/10 bg-white p-6' },
    createElement('h2', { className: 'text-xl font-bold' }, 'Delivery details'),
    createElement(SavedDeliveryEditor, { address: summary.shippingAddress, pending: false, error: '', save() {}, cancel() {} })))));
fs.writeFileSync(path.join(output, 'saved-checkout.html'), savedHtml);
fs.writeFileSync(path.join(output, 'edit-delivery.html'), editHtml);
const payload = Buffer.from(JSON.stringify([
  { subject: first.subject, html: first.html, text: first.text },
  { subject: second.subject, html: second.html, text: second.text },
  { subject: 'nexautoparts.co.nz/checkout/saved', html: savedHtml, editHtml, text: '站内确认页：可点击 Edit 修改收货资料，保存后进入原 Stripe 付款页面。' },
])).toString('base64');
fs.writeFileSync(path.join(output, 'index.html'), previewPage(payload));
console.log(path.join(output, 'index.html'));

function previewPage(payload: string) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NexAuto 邮件模板预览</title>
  <style>
  :root{--bg:#fafafa;--card:#fff;--primary:#18181b;--border:#e4e4e7;--muted:#71717a;--fg:#18181b}
  [data-theme="dark"]{--bg:#09090b;--card:#18181b;--primary:#fafafa;--border:#3f3f46;--muted:#a1a1aa;--fg:#fafafa}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif}
  .container{max-width:1280px;margin:auto;padding:24px}.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  h1{margin:0 auto 0 0;font-size:20px;font-weight:650}.btn{padding:8px 12px;border:1px solid var(--border);border-radius:6px;color:var(--fg);background:var(--card);font:inherit;cursor:pointer}
  .btn[aria-pressed="true"]{border-color:var(--primary);font-weight:650}.subject{padding:18px 0;font-weight:600;overflow-wrap:anywhere}
  .frame-wrap{overflow-x:auto;width:100%;border:1px solid var(--border);border-radius:8px;background:var(--card)}
  iframe{display:block;width:100%;min-height:400px;margin:auto;border:0;transition:max-width .15s}footer{margin-top:16px;color:var(--muted);font-size:12px}
  @media(max-width:600px){.container{padding:14px}h1{width:100%}.btn{padding:7px 9px}}
  @media print{.toolbar button{display:none}.container{padding:0}.frame-wrap{border:0}body{background:var(--card)}}
  </style></head><body><main class="container"><div class="toolbar"><h1>邮件模板预览</h1>
  <button class="btn stage" data-stage="0" aria-pressed="true">30 分钟</button><button class="btn stage" data-stage="1" aria-pressed="false">1 小时</button><button class="btn stage" data-stage="2" aria-pressed="false">站内确认页</button>
  <button class="btn" id="size" aria-pressed="false">手机尺寸</button><button class="btn" id="copy">复制正文</button><button class="btn" id="themeToggle">切换明暗</button></div>
  <p class="subject" id="subject"></p><div class="frame-wrap"><iframe id="preview" title="模板实际渲染" sandbox="allow-same-origin"></iframe></div>
  <footer class="colophon">2026-11-29 · 示例商品与资料 · 使用实际邮件和订单确认页渲染器 · 预览链接不执行操作</footer><p id="status" role="status"></p></main>
  <script>
  const messages=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('${payload}'),c=>c.charCodeAt(0))));
  const frame=document.getElementById('preview');let selected=0,mobile=false;
  function render(edit=false){document.getElementById('subject').textContent=messages[selected].subject;frame.style.height='400px';frame.srcdoc=edit?messages[selected].editHtml:messages[selected].html;frame.style.maxWidth=mobile?'375px':'100%';document.querySelectorAll('.stage').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.stage)===selected)));}
  frame.addEventListener('load',()=>{const doc=frame.contentDocument;doc.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();const button=e.target.closest('button');if(selected===2&&button?.textContent==='Edit')render(true);if(selected===2&&button?.textContent==='Cancel')render()});doc.addEventListener('submit',e=>{e.preventDefault();document.getElementById('status').textContent='这是模板预览，未保存到服务器。'});requestAnimationFrame(()=>frame.style.height=(doc.documentElement.scrollHeight+4)+'px')});
  document.querySelectorAll('.stage').forEach(b=>b.addEventListener('click',()=>{selected=Number(b.dataset.stage);render()}));
  document.getElementById('size').onclick=()=>{mobile=!mobile;document.getElementById('size').setAttribute('aria-pressed',String(mobile));render()};
  document.getElementById('themeToggle').onclick=()=>document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(messages[selected].subject+'\\n\\n'+messages[selected].text);document.getElementById('status').textContent='已复制正文'}catch{document.getElementById('status').textContent='浏览器未允许复制，可直接选择正文复制'}};render();
  </script></body></html>`;
}
