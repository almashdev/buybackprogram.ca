import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { TOOLS, doorArgs, fileIds, listEntry, swapFiles, whyMissing } from '@/features/api-access/tools';
import { connectorFileLink } from './connector-files';
import { env } from '@/lib/env';
import { door, rpc } from './db';
import { createHash } from 'node:crypto';

// The MCP server (Streamable HTTP, JSON answers) behind /api/mcp. A bearer token is an API key or a connector token;
// both act as one staff member inside their role, and a read-only one never changes anything.
export interface Who { key_id: string; staff_id: string; role: string; scope: 'read' | 'write'; name: string }
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
/** `app`: the call came through the phone app's API, where a phone key has its own limit of calls a minute (0111). */
export async function apiWho(auth: string | null, app = false): Promise<{ ok: true; who: Who } | { ok: false; status: number; message: string }> {
  const t = /^Bearer\s+(bbk_[0-9a-f]{64})$/i.exec(auth ?? '')?.[1];
  if (!t) return { ok: false, status: 401, message: 'Sign in: connect the assistant again, or send an API key.' };
  const r = await rpc<{ ok: boolean; status?: number; message?: string } & Who>('api_auth', { p_token_hash: sha(t), p_app: app });
  return r.ok ? { ok: true, who: r } : { ok: false, status: r.status ?? 401, message: r.message ?? 'Not allowed.' };
}
export const resourceMetadataUrl = () => `${env.appUrl}/.well-known/oauth-protected-resource`;
type Rpc = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const text = (s: string, isError = false) => ({ content: [{ type: 'text', text: s }], isError });

export async function mcpOne(m: Rpc, who: Who): Promise<Record<string, unknown> | null> {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: m.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (m.id === undefined) return null; // a notification: nothing to answer
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return reply({ protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'buyback', title: 'BuyBack Program', version: '1' },
        instructions: `You act as ${who.name} (${who.role}) at BuyBack Program, a business that buys used phones, tablets and laptops. Read with the list tools. Every change is previewed first: show the preview to the person and call again with confirm true only when they agree.` });
    }
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS.filter((t) => !t.write || who.scope === 'write').filter((t) => t.call !== 'admin_read' || who.role === 'admin').map(listEntry) });
    case 'tools/call': {
      const t = TOOLS.find((x) => x.name === m.params?.name);
      if (!t) return fail(-32602, 'Unknown tool.');
      const a = (m.params?.arguments ?? {}) as Record<string, unknown>;
      const args = doorArgs(t, a);
      if (t.write && who.scope !== 'write') return reply(text('This connection is read only. Ask an Admin for a key that may change things.', true));
      const why = whyMissing(t, a);
      if (why) return reply(text(why, true));
      try {
        if (t.write) {
          if (a.confirm !== true) {
            const pid = await rpc<string>('api_preview_new', { p_key: who.key_id, p_tool: t.name, p_args: args });
            return reply(text(`Preview, nothing has changed yet. ${t.preview?.(args) ?? t.title}. To do it, call ${t.name} again with the same arguments plus confirm: true and preview_id: "${pid}". The preview works for 15 minutes.`));
          }
          if (typeof a.preview_id !== 'string' || !(await rpc<boolean>('api_preview_use', { p_key: who.key_id, p_id: a.preview_id, p_tool: t.name, p_args: args })))
            return reply(text('That preview is missing, used or out of date, or the arguments changed. Call without confirm for a new preview.', true));
        }
        const out = await door({ id: who.staff_id, aal: 'aal2' }, t.call, t.door, args);
        const ids = [...new Set(fileIds(out))];
        const links = Object.fromEntries(await Promise.all(ids.map(async (d) => [d, await connectorFileLink(d, who.staff_id)] as const)));
        return reply(text(JSON.stringify(ids.length ? swapFiles(out, links) : out)));
      } catch (e) { return reply(text(refusalMessage(e), true)); }
    }
    default: return fail(-32601, 'That method is not offered.');
  }
}
