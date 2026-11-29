// Copied from the almash build (lib/email-templates.ts: baseEmailHtml,
// ctaButton, divider, detailRow, detailTable, inquiryBlock,
// confirmationEmailHtml, notifyAdminEmailHtml), cut to this one brand.
// Change: every value from a form is HTML-escaped.
import type { Brand } from "@/lib/brand"

export function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function emailAddress(header: string): string {
  return header.match(/<([^>]+)>/)?.[1] ?? header
}

function baseEmailHtml({ brand, preheader, body }: { brand: Brand; preheader: string; body: string }): string {
  const year = new Date().getFullYear()
  const domain = brand.website.replace("https://", "")
  const contact = emailAddress(brand.replyTo)

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${brand.name}</title>
</head>
<body style="margin:0;padding:0;background:#efefef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;mso-line-height-rule:exactly;">
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;color:#efefef;">${preheader}</div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#efefef;">
    <tr>
      <td style="padding:40px 16px;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;margin:0 auto;">
          <tr>
            <td style="background:${brand.headerBg};padding:36px 40px;border-radius:8px 8px 0 0;">
              <p style="margin:0;font-size:24px;font-weight:700;color:${brand.headerTextColor};letter-spacing:-0.3px;line-height:1.2;">${brand.name}</p>
              <p style="margin:8px 0 0;font-size:13px;color:${brand.headerTextColor};opacity:0.55;line-height:1.5;">${brand.tagline}</p>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;padding:40px;">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="background:#f7f7f7;padding:24px 40px;border-top:1px solid #e8e8e8;border-radius:0 0 8px 8px;">
              <p style="margin:0;font-size:12px;color:#999999;line-height:1.6;">
                This is an automated message from ${brand.name}. Reply to this email or reach us at
                <a href="mailto:${contact}" style="color:${brand.accentColor};text-decoration:none;">${contact}</a>.
              </p>
              <p style="margin:10px 0 0;font-size:11px;color:#cccccc;">
                &copy; ${year} ${brand.name} &middot;
                <a href="${brand.website}" style="color:#cccccc;text-decoration:none;">${domain}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim()
}

function ctaButton(brand: Brand, text: string, href: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:28px;padding:13px 28px;background:${brand.accentColor};color:${brand.ctaTextColor};text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;letter-spacing:0.2px;">${text}</a>`
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid #eeeeee;margin:28px 0;" />`
}

function detailRow(label: string, value: string, accentColor: string): string {
  return `<tr><td style="padding:10px 0;border-bottom:1px solid #f0f0f0;"><span style="font-size:12px;font-weight:600;color:${accentColor};text-transform:uppercase;letter-spacing:0.5px;">${escapeHtml(label)}</span><br /><span style="font-size:15px;color:#333333;line-height:1.5;">${escapeHtml(value)}</span></td></tr>`
}

function detailTable(rows: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:24px 0;">${rows}</table>`
}

function inquiryBlock(text: string, accentColor: string): string {
  return `<div style="border-left:3px solid ${accentColor};padding:14px 18px;background:#f9f9f9;margin:24px 0;border-radius:0 4px 4px 0;"><p style="margin:0;font-size:14px;color:#555555;line-height:1.6;font-style:italic;white-space:pre-line;">${escapeHtml(text)}</p></div>`
}

/** Sent to the person who filled in the form. `intro` and `outro` are this site's own words. */
export function confirmationEmailHtml({
  brand,
  name,
  inquiry,
  intro,
  outro,
  cta,
}: {
  brand: Brand
  name?: string
  inquiry?: string
  intro: string
  outro: string
  cta: string
}): string {
  const greeting = name ? `Hi ${escapeHtml(name)},` : "Hi there,"
  const body = `
    <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
    <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">${intro}</p>
    ${inquiry ? inquiryBlock(inquiry, brand.accentColor) : ""}
    <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">${outro}</p>
    ${divider()}
    <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The ${brand.name} Team</strong></p>
    ${ctaButton(brand, cta, brand.website)}
  `
  return baseEmailHtml({ brand, preheader: `Thanks for reaching out to ${brand.name}`, body })
}

/** Sent to the business inbox for each new lead. */
export function notifyAdminEmailHtml({
  brand,
  title,
  fields,
  leadId,
}: {
  brand: Brand
  title: string
  fields: Record<string, unknown>
  leadId: string
}): string {
  const rows = Object.entries(fields)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => detailRow(k, String(v), brand.accentColor))
    .join("")
  const body = `
    <div style="display:inline-block;background:${brand.accentColor};border-radius:4px;padding:6px 14px;margin-bottom:20px;">
      <p style="margin:0;font-size:11px;font-weight:700;color:white;text-transform:uppercase;letter-spacing:1px;">Admin Notification</p>
    </div>
    <p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111111;">${escapeHtml(title)}</p>
    <p style="margin:0 0 20px;font-size:14px;color:#666666;">${brand.name} &middot; ${new Date().toLocaleDateString("en-CA")}</p>
    ${divider()}
    ${rows ? detailTable(rows) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">Open the Admin portal to work this lead.</p>
    ${ctaButton(brand, "Open in Admin", `${brand.website}/admin/leads/${leadId}`)}
  `
  return baseEmailHtml({ brand, preheader: `[${brand.name}] ${escapeHtml(title)}`, body })
}
