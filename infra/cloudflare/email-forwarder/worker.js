// Cloudflare Email Worker for buybackprogram.ca (Email Routing > catch-all > this worker). Every message is kept in
// the team inbox (FORWARD_TO, one verified address) and passed to the site, which puts it on the seller's sale, the
// person's lead, or a new contact request, and sets aside what no seller writes (codes, receipts, pitches). Secrets: INBOUND_EMAIL_SECRET (same value as on the server), FORWARD_TO.
// Plain text only: the first text part, or the HTML with tags removed; attachments stay in the team inbox.
export default {
  async email(message, env) {
    if (env.FORWARD_TO) await message.forward(env.FORWARD_TO).catch(() => undefined);
    const raw = await new Response(message.raw).text();
    const head = raw.split(/\r?\n\r?\n/)[0] ?? '';
    const h = (name) => (new RegExp(`^${name}:\\s*(.*(?:\\r?\\n[ \\t].*)*)`, 'im').exec(head)?.[1] ?? '').replace(/\r?\n[ \t]+/g, ' ').trim();
    // who wrote it is the From line: message.from is the bounce address, which for a service is a machine's
    const fromLine = h('From'), sender = /<([^<>@\s]+@[^<>\s]+)>\s*$/.exec(fromLine)?.[1] ?? /[^\s<>"]+@[^\s<>"]+/.exec(fromLine)?.[0] ?? message.from;
    const fromName = wordsOf(/^"?([^"<]*)"?\s*</.exec(fromLine)?.[1]?.trim() ?? '');
    // the headers that say a machine or a list sent it; the site sorts (src/features/inbound/sort.ts)
    const headers = {};
    for (const k of ['auto-submitted', 'precedence', 'list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond', 'x-auto-response-suppress']) { const v = h(k); if (v) headers[k] = v.slice(0, 200); }
    const body = JSON.stringify({ from: sender, bounce: message.from, name: fromName, to: message.to, subject: wordsOf(h('Subject')).slice(0, 300), message_id: h('Message-ID').slice(0, 300), headers, text: textOf(raw).slice(0, 20000) });
    const time = String(Date.now());
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.INBOUND_EMAIL_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${time}.${body}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await fetch(`${env.SITE_URL || 'https://buybackprogram.ca'}/api/inbound/email`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-bb-time': time, 'x-bb-signature': sig }, body });
  },
};
// "=C3=A9" is one letter in two bytes: a run of them is read together.
const quoted = (t) => t.replace(/(?:=[0-9A-F]{2})+/gi, (x) => new TextDecoder().decode(Uint8Array.from(x.slice(1).split('='), (b) => parseInt(b, 16))));
// A header in another alphabet arrives coded: =?UTF-8?B?...?= or =?UTF-8?Q?...?=
const wordsOf = (v) => v.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([\w-]+)\?([BQ])\?([^?]*)\?=/gi, (all, set, how, w) => {
  try { return /b/i.test(how) ? new TextDecoder(set).decode(Uint8Array.from(atob(w), (c) => c.charCodeAt(0))) : quoted(w.replace(/_/g, ' ')); } catch { return all; }
});
// The readable text of a message: the first text/plain part (quoted-printable or base64 decoded), else HTML stripped,
// and the quoted earlier message ("On ... wrote:") cut off.
function textOf(raw) {
  const parts = raw.split(/\r?\n--[^\r\n]+\r?\n/);
  const pick = parts.find((p) => /content-type:\s*text\/plain/i.test(p)) ?? parts.find((p) => /content-type:\s*text\/html/i.test(p)) ?? raw;
  const [ph, ...rest] = pick.split(/\r?\n\r?\n/);
  let t = rest.join('\n\n');
  if (/content-transfer-encoding:\s*base64/i.test(ph)) { try { t = new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s+/g, '')), (c) => c.charCodeAt(0))); } catch { /* keep as is */ } }
  else if (/content-transfer-encoding:\s*quoted-printable/i.test(ph)) t = quoted(t.replace(/=\r?\n/g, ''));
  if (/content-type:\s*text\/html/i.test(ph)) t = t.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  return t.split(/\r?\nOn .{5,200} wrote:\r?\n|\r?\n-{2,} ?Original Message/i)[0].replace(/\n{3,}/g, '\n\n').trim();
}
