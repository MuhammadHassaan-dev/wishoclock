import { Resend } from "resend";
import { env } from "@/server/lib/env";
import { logger } from "@/server/lib/logger";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

export type EmailResult = { providerMessageId: string };

export interface EmailProvider {
  send(msg: EmailMessage): Promise<EmailResult>;
}

class ResendProvider implements EmailProvider {
  private client = new Resend(env().RESEND_API_KEY);

  async send(msg: EmailMessage): Promise<EmailResult> {
    const { data, error } = await this.client.emails.send({
      from: env().EMAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      headers: msg.headers,
    });
    if (error || !data) throw new Error(`Resend error: ${error?.message ?? "unknown"}`);
    return { providerMessageId: data.id };
  }
}

class ConsoleEmailProvider implements EmailProvider {
  async send(msg: EmailMessage): Promise<EmailResult> {
    logger.info({ to: msg.to, subject: msg.subject }, `[email:console]\n${msg.text}`);
    return { providerMessageId: `console_email_${Date.now()}` };
  }
}

let provider: EmailProvider | undefined;
export function email(): EmailProvider {
  if (!provider) {
    provider = env().EMAIL_PROVIDER === "resend" ? new ResendProvider() : new ConsoleEmailProvider();
  }
  return provider;
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const shell = (title: string, inner: string, footer: string) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#07060f;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#f4f3ff">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#07060f;padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#120f26;border:1px solid rgba(255,255,255,.1);border-radius:24px;overflow:hidden">
        <tr><td style="height:6px;background:linear-gradient(90deg,#6d5dfc,#ff5c8a,#ffd166)"></td></tr>
        <tr><td style="padding:36px 32px">${inner}</td></tr>
        <tr><td style="padding:16px 32px 28px;color:#a7a3c4;font-size:12px;line-height:1.5">${footer}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

export function greetingEmail(opts: {
  recipientName: string;
  senderName: string;
  headline: string; // e.g. "Happy Birthday"
  message: string;
  greetingUrl: string;
  thumbnailUrl?: string | null;
  unsubscribeUrl: string;
}): Pick<EmailMessage, "subject" | "html" | "text"> {
  const subject = `${opts.headline}, ${opts.recipientName}! A greeting from ${opts.senderName} 🎉`;
  const media = opts.thumbnailUrl
    ? `<a href="${esc(opts.greetingUrl)}" style="display:block;margin:24px 0;border-radius:16px;overflow:hidden">
         <img src="${esc(opts.thumbnailUrl)}" alt="Play video greeting" width="496" style="width:100%;display:block;border-radius:16px"></a>`
    : "";
  const inner = `
    <p style="margin:0 0 8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#c9c3ff">You've received a greeting</p>
    <h1 style="margin:0 0 16px;font-size:30px;line-height:1.15">${esc(opts.headline)}, ${esc(opts.recipientName)}!</h1>
    <p style="margin:0 0 8px;font-size:16px;line-height:1.6;color:#e6e3ff">${esc(opts.senderName)} recorded something special for you.</p>
    ${media}
    ${opts.message ? `<blockquote style="margin:20px 0;padding:16px 20px;border-left:3px solid #6d5dfc;background:rgba(255,255,255,.04);border-radius:12px;font-size:16px;line-height:1.6;white-space:pre-wrap">${esc(opts.message)}</blockquote>` : ""}
    <a href="${esc(opts.greetingUrl)}" style="display:inline-block;margin-top:12px;padding:14px 26px;border-radius:999px;background:linear-gradient(90deg,#6d5dfc,#ff5c8a);color:#fff;text-decoration:none;font-weight:600">Open your greeting</a>`;
  const footer = `Sent with Wish o'clock on behalf of ${esc(opts.senderName)}. Don't want these emails? <a href="${esc(opts.unsubscribeUrl)}" style="color:#c9c3ff">Opt out</a>.`;
  const text = `${opts.headline}, ${opts.recipientName}!\n\n${opts.senderName} sent you a greeting.\n\n${opts.message}\n\nOpen it: ${opts.greetingUrl}\n\nOpt out: ${opts.unsubscribeUrl}`;
  return { subject, html: shell(subject, inner, footer), text };
}

export function reminderEmail(opts: {
  senderName: string;
  contactName: string;
  occasion: string;
  daysLeft: number;
  localDate: string;
  createUrl: string;
}): Pick<EmailMessage, "subject" | "html" | "text"> {
  const when = opts.daysLeft === 1 ? "tomorrow" : `in ${opts.daysLeft} days`;
  const subject = `${opts.contactName}'s ${opts.occasion.toLowerCase()} is ${when}`;
  const inner = `
    <p style="margin:0 0 8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#c9c3ff">Reminder</p>
    <h1 style="margin:0 0 16px;font-size:28px;line-height:1.2">${esc(opts.contactName)}'s ${esc(opts.occasion.toLowerCase())} is ${when}</h1>
    <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#e6e3ff">Hi ${esc(opts.senderName)}, it's on ${esc(opts.localDate)}. Record a short video now and we'll deliver it at midnight their time.</p>
    <a href="${esc(opts.createUrl)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:linear-gradient(90deg,#6d5dfc,#ff5c8a);color:#fff;text-decoration:none;font-weight:600">Record a greeting</a>`;
  const text = `${subject}\n\nIt's on ${opts.localDate}. Record a greeting: ${opts.createUrl}`;
  return { subject, html: shell(subject, inner, "You get these because reminders are on for this date."), text };
}
