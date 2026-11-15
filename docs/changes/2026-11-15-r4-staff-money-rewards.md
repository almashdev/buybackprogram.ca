# Commissions, KPIs, the company statement, the staff assistant and rewards (migrations 0045, 0046)

Migration `0045_staff_money_rewards.sql`, guides in `0046_learn_content.sql`, DB test `34_staff_money_rewards.sql`. From CarmaCars 0021, 0037, 0058, 0059, 0079, 0080, 0174, 0214, 1305, 1504.

| Part | What changed |
| --- | --- |
| Commissions | A paid sale owned by a Sales person records its paid devices (`app.commission`, trigger on the sale); the month's tier (`commission_tier`) sets the amount per device for all of them; a payout corrected down after it was sent takes the same share back (trigger on the payout). Admin sets tiers and locks an ended month; each person gets `staff_commission_statement`. `/staff/commissions` (Sales, Admin) |
| KPIs | `kpi_target` (8 measures across Sales, Intake and Finance), `kpi_values` from recorded work, `/staff/scorecard` for every role with the working mode of the day (`staff_mode`), `/admin/kpis` with every scorecard and editable targets |
| Statement and expenses | `gl_account`, `expense_category`, `expense`; `statement_lines` by ledger account (shop sales in; payouts, bonuses, partner and Sales commissions, expenses out); the `statement` job drafts last month on the set day with a To do and `staff_company_statement_ready`; Admin finalises and the month then refuses changes. `/staff/money` (Finance, Admin) with CSV and PDF |
| Staff assistant | Floating on every staff page: answers from the guide sections for the person's role (`assistant_context`), worded by the model inside the allowance (feature `assistant`) when switched on; never changes anything |
| Rewards | `reward_tier` (Member, Gold 3, Platinum 6, Diamond 12 devices in 24 months), the daily `rewards` job moves tiers and emails `rewards_tier_up`; Platinum and Diamond get a bonus code on their birthday and on the holiday day (`rewards_bonus`, Diamond double), once a year each (owner rule: the top two tiers). `/account/rewards` with the birthday saved once |

Defaults (your default, confirm): commission $2 a device, $3 from 50, $4 from 150 in a month; the 8 KPI targets; ledger accounts and expense categories; rewards tiers 3, 6 and 12 devices; birthday and holiday bonus $10 (Diamond $20), codes good 60 days, holiday day December 1.
