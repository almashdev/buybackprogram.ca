# Growth, live chat and the assistant (migrations 0033, 0034, 0035)

Migrations `0033_growth.sql`, `0034_chat_ai.sql` (both from the staged release 3 SQL in the earlier stage folder, rebased on the current schema), guides in `0035_learn_content.sql`. DB tests `27_growth.sql`, `28_chat_ai.sql`.

| Part | What changed |
| --- | --- |
| Reviews | `app.review`: one per paid sale, written by the seller from `/sale/<token>/review`, published as written by Sales or Admin, hidden only with a reason (audited). Request a few days after the payout (`review_request_days` 3) and one reminder (`review_reminder_days` 7); held when the payout failed, the device was repriced down, or the seller wrote in the last three days. Shown on model pages; Product star rating only from `seo_rating_min_reviews` (5) reviews of that model. Emails `review_request`, `review_reminder`, `staff_review_received` |
| Bonus codes | `app.bonus_code`: money added to an offer when it is made (by the code typed on the sell request or the seller's email); given back when the offer ends unanswered. Staff make codes on `/staff/reviews`; sellers see theirs in the account |
| Prize game | `app.game_prize`, `app.game_play`: the database draws the prize by weight; a claim makes a lead (kind `game`), a bonus code and the `game_code` email; one code per address per 90 days. Eight games ported (wheel, scratch, cups, Plinko, coin, dice, slots, mystery boxes). `game_code_reminder` (marketing, consent only) three days before the end |
| Partners | `app.partner`, `app.partner_earning`: off until an Admin adds one; `?ref=<name>` kept 30 days on the device ties a request to the partner; each paid device earns the partner's commission. Private partner page `/partner/<token>` with no seller details |
| Campaigns | `app.campaign`: Admin drafts and sends to people who may get marketing email, paced by `marketing_per_day` (90). Comeback emails `comeback_1w`, `comeback_1m` with today's table price for the quoted device |
| Chat | `app.chat`, `app.chat_message`: a price question is answered by the database from the price table; other questions by the FAQ through the language model adapter (`src/integrations/llm`, fake by default, `LLM_PROVIDER=anthropic` with a key); a model reply with a dollar figure, no answer or a fault hands the chat to Sales (urgent alert, to-do, `staff_chat_waiting`). Staff reply on `/staff/chats`; the assistant stays quiet after a staff reply. A typed email makes a lead; closing sends `chat_transcript` |
| AI allowance | `app.ai_usage`: a daily allowance per feature (`ai_daily_cents` 200), the model as a setting (`ai_model`), refusals counted; at the allowance the feature pauses and shows so on `/admin/growth` |
| Jobs | `growth` daily at 10:15 Toronto; `chats` every 15 minutes (closes quiet chats after `chat_close_hours`) |
| Fix | `/api/live` read only the first 8 topics a page asked for, so the Payouts and ID check lists did not refresh live; now 16 |
