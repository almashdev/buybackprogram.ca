// Cloudflare Email Worker for buybackprogram.ca (Email Routing > catch-all > this worker). Every message is kept in
// the team inbox (FORWARD_TO, one verified address) and passed to the site, which puts it on the seller's sale, the
// person's lead, or a new contact request. Secrets: INBOUND_EMAIL_SECRET (same value as on the server), FORWARD_TO.
// Plain text only: the first text part, or the HTML with tags removed; attachments stay in the team inbox.
export default {
  async email(message, env) {
    if (env.FORWARD_TO) await message.forward(env.FORWARD_TO).catch(() => undefined);
    const raw = await new Response(message.raw).text();
    const head = raw.split(/\r?\n\r?\n/)[0] ?? '';
    const h = (name) => (new RegExp(`^${name}:\\s*(.*(?:\\r?\\n[ \\t].*)*)`, 'im').exec(head)?.[1] ?? '').replace(/\r?\n[ \t]+/g, ' ').trim();
    const auto = /auto-(replied|generated)/i.test(h('Auto-Submitted')) || /bulk|junk|list/i.test(h('Precedence')) || !!h('List-Id');
    const fromName = /^"?([^"<]*)"?\s*</.exec(h('From'))?.[1]?.trim() ?? '';
    const body = JSON.stringify({ from: message.from, name: fromName, to: message.to, subject: h('Subject').slice(0, 300), message_id: h('Message-ID').slice(0, 300), auto, text: textOf(raw).slice(0, 20000) });
    const time = String(Date.now());
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.INBOUND_EMAIL_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${time}.${body}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await fetch(`${env.SITE_URL || 'https://buybackprogram.ca'}/api/inbound/email`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-bb-time': time, 'x-bb-signature': sig }, body });
  },
};
// The readable text of a message: the first text/plain part (quoted-printable or base64 decoded), else HTML stripped,
// and the quoted earlier message ("On ... wrote:") cut off.
function textOf(raw) {
  const parts = raw.split(/\r?\n--[^\r\n]+\r?\n/);
  const pick = parts.find((p) => /content-type:\s*text\/plain/i.test(p)) ?? parts.find((p) => /content-type:\s*text\/html/i.test(p)) ?? raw;
  const [ph, ...rest] = pick.split(/\r?\n\r?\n/);
  let t = rest.join('\n\n');
  if (/content-transfer-encoding:\s*base64/i.test(ph)) { try { t = new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s+/g, '')), (c) => c.charCodeAt(0))); } catch { /* keep as is */ } }
  else if (/content-transfer-encoding:\s*quoted-printable/i.test(ph)) t = t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)));
  if (/content-type:\s*text\/html/i.test(ph)) t = t.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  return t.split(/\r?\nOn .{5,200} wrote:\r?\n|\r?\n-{2,} ?Original Message/i)[0].replace(/\n{3,}/g, '\n\n').trim();
}
