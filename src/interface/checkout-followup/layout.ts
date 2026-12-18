import { escapeHtml, type EmailPresentation } from '@/src/interface/email';

export function renderFollowupLayout(content: { title: string; intro: string; body: string }, config: EmailPresentation) {
  return `<!doctype html>
<html lang="en-NZ">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    @media(max-width:480px){
      .mail-pad{padding:24px 20px!important}
      .image-cell{width:60px!important;padding-right:10px!important}
      .item-image{width:48px!important;max-width:48px!important}
      .mail-title{font-size:23px!important}
    }
  </style>
</head>
<body style="margin:0;background:#f6f1ec;color:#1b1f24;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f1ec;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px">
        <tr><td align="center" style="padding:26px;background:#fff;border-radius:10px">
          <img src="${escapeHtml(config.logo)}" alt="NexAutoParts" width="210" style="display:block;max-width:210px;height:auto">
        </td></tr>
        <tr><td style="height:16px"></td></tr>
        <tr><td class="mail-pad" style="padding:32px;background:#fff;border-radius:10px">
          <h1 class="mail-title" style="margin:0 0 16px;font-size:27px;line-height:1.25;letter-spacing:-.4px">${escapeHtml(content.title)}</h1>
          <p style="margin:0 0 14px;color:#475569;font-size:15px;line-height:1.65">${escapeHtml(content.intro)}</p>
          <div style="font-size:15px;line-height:1.65">${content.body}</div>
        </td></tr>
        <tr><td align="center" style="padding:20px 12px;color:#64748b;font-size:12px">NexAutoParts</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
