import 'server-only';
import { spendGuard } from '@almash/kit/ai/spend';
import type { AiSpend } from '@almash/kit/ai';
import { rpc } from './db';

// REQ-107: the kit's AI spend guard on this brand's database (migration 0080).
type Row = Parameters<AiSpend['record']>[0];
export const aiSpend: AiSpend = {
  stopped: spendGuard(() => rpc<{ stopped?: boolean }>('ai_spend')),
  record: (r: Row) => { void rpc('ai_served_add', { p: r }).catch(() => undefined); }
};
