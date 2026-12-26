import 'server-only';
import { siteAiOf } from '@almash/kit/ai';
import { aiSpend } from './ai-spend';
import { rpc } from './db';

// The website's AI (REQ-142): the second step of every automatic answer, after the site's own code and before the agents and a person. It says only
// what our facts say; the database checks its words (app.site_words_error). Null when no model is set.
export const siteAi = () => siteAiOf(process.env, (body) => rpc<string | null>('site_words_error', { p_body: body }), aiSpend);
