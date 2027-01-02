# BuyBack Program: notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: public site, seller account, partner, business, staff, admin, investor, native app
- Push: FCM and web push (src/server/push.ts)
- SMS: text_outbox through the hub gateway (src/server/texts.ts), email fallback text_fell_back. A lead who left only a phone number and did not answer gets one follow-up text at most in a row (setting lead_phone_text, app.lead_phone_follow), else Sales get a To do to call
- In-app: staff alerts; no rule table

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `account_deleted` | seller | transactional | A seller deletes their account. | yes |
| `account_password_reset` | seller | transactional | A seller asks to choose a new password. | yes |
| `account_security_notice` | seller | transactional | A password, the name or the payout details change, or a sign-in on a new device. | yes |
| `account_sign_in_link` | seller | transactional | A seller asks for a sign-in link. | yes |
| `accounts_merged` | seller | transactional | An Admin joins two accounts of the same person into one. Sent to both addresses. | yes |
| `admin_digest` | staff_admin | transactional | Staff emails held for an Admin since the last summary (Settings, Emails to you). | yes |
| `bill_of_sale_ready` | seller | transactional | Staff ask the seller to sign the bill of sale again. | yes |
| `bill_of_sale_signed` | seller | transactional | The seller signs the bill of sale. | yes |
| `bulk_enquiry_received` | seller | transactional | A business sends the bulk enquiry form. | yes |
| `bulk_offer_ready` | seller | transactional | Sales send the bulk offer for a company device list. | yes |
| `bulk_statement_ready` | seller | transactional | Finance send the payout for a bulk deal. | yes |
| `call_booked` | seller | transactional | A lead books a call, or Sales book one for them. With a calendar invite. | yes |
| `call_cancelled` | seller | transactional | A booked call is cancelled. With a cancellation for the calendar. | yes |
| `call_link` | seller | transactional | Sales send the link to pick a time for a call. | yes |
| `call_moved` | seller | transactional | A booked call gets another time. With the updated invite. | yes |
| `call_soon` | seller | transactional | A day before a booked call, and about an hour before it. | yes |
| `chat_reply` | seller | transactional | Staff answer a chat after the visitor left the page and left an email address. | yes |
| `chat_still_waiting` | seller | transactional | A chat waits half an hour for a person and the visitor left an email address. | yes |
| `chat_transcript` | seller | transactional | A chat closes and the visitor left an email address in it. | yes |
| `comeback_1m` | seller | marketing | A month after a quote that did not become a sale, when the person may get marketing email. The last one. | yes |
| `comeback_1w` | seller | marketing | A week after a quote that did not become a sale, when the person may get marketing email. | yes |
| `contact_received` | seller | transactional | A visitor sends the contact form. | yes |
| `data_wipe_certificate` | seller | transactional | The sale is paid and every device we bought on it has a record of how it was erased. Once. | yes |
| `device_dropoff_booked` | seller | transactional | Staff book a drop-off time for an accepted sale. | yes |
| `device_inspected_ok` | seller | transactional | The inspection confirms the offered price. | yes |
| `device_label_ready` | seller | transactional | Intake record the prepaid label for an accepted sale. | yes |
| `device_received` | seller | transactional | Intake scan a device in. | yes |
| `device_return_started` | seller | transactional | A seller declines the final offer, or a device cannot be bought. | yes |
| `device_returned` | seller | transactional | Intake ship a device back. | yes |
| `device_self_test_received` | seller | transactional | The seller sends the results of the self-test run on the phone being sold. | yes |
| `final_offer_ready` | seller | transactional | The inspection finds a lower grade than the seller described. | yes |
| `final_offer_reminder` | seller | transactional | A final offer has had no answer half way through its window. | yes |
| `final_offer_signed` | seller | transactional | The seller signs for the price changes and accepts the final offer. | yes |
| `game_code` | seller | transactional | A visitor claims the prize they won in the game. | yes |
| `game_code_reminder` | seller | marketing | A prize code three days from its last day, not used yet, when the person agreed to marketing email. Once. | yes |
| `lead_staff_message` | seller | transactional | Our team answers a question or a request a person sent through a form. | yes |
| `holiday_greeting` | seller | marketing | A holiday from the list in Growth. Once a person and holiday, only with consent and our mailing address set. | yes |
| `marketing_campaign` | seller | marketing | An Admin sends a campaign to everyone who may get marketing email, paced by the daily cap. | yes |
| `invoice_sent` | seller | transactional | Finance or an Admin sends an invoice, its new version, or the same one again. | yes |
| `invoice_reminder` | seller | transactional | An invoice is not paid some days (setting) before or after its due date. At most the number of Settings. | yes |
| `invoice_receipt` | seller | transactional | Finance or an Admin records a payment on an invoice. | yes |
| `invoice_cancelled` | seller | transactional | Finance or an Admin voids an invoice that was emailed. | yes |
| `message_received` | seller | transactional | A seller answers by email on an open sale: it arrived. Once for each wait. | yes |
| `offer_expired` | seller | transactional | An offer passes its last day without an answer. | yes |
| `offer_ready` | seller | transactional | Sales send the offer for a sell request. | yes |
| `offer_reminder` | seller | transactional | An offer is still open a set number of hours before its last day. | yes |
| `offer_withdrawn` | seller | transactional | Staff cancel a sale before the device arrives. | yes |
| `partner_statement_ready` | seller | transactional | An Admin approves a partner's monthly statement. One to the partner, with what is paid, carried and waiting. | yes |
| `payout_failed` | seller | transactional | A payout cannot be sent or comes back. | yes |
| `payout_sent` | seller | transactional | Finance record a payout as sent. | yes |
| `review_reminder` | seller | transactional | A week (setting) after the review request, when no review came. Once only. | yes |
| `review_request` | seller | transactional | Some days after a seller is paid (setting), once, unless the sale was repriced down or the seller wrote to us lately. | yes |
| `rewards_bonus` | seller | transactional | A Platinum or Diamond seller's birthday, or the holiday season day (rewards). | yes |
| `rewards_tier_up` | seller | transactional | A seller reaches a higher rewards tier by devices sold in two years. | yes |
| `sell_continue_request` | seller | transactional | A visitor saved a quote with an email address and did not finish the sell request. | yes |
| `price_watch_confirm` | seller | transactional | Somebody asked for a price alert with an address that has not started one before. The alert starts with the button in this email. | yes |
| `price_watch_up` | seller | transactional | The price of a device a person asked us to watch went up by the amount in settings or more. One email for all of their devices, then quiet days. In the account and as a push too, for a signed-in seller. | yes |
| `sell_request_received` | seller | transactional | A visitor sends a sell request from the estimator or the offer form. | yes |
| `seller_account_created` | seller | transactional | A seller accepts their first offer. | yes |
| `seller_data_check` | seller | transactional | Staff remind a seller of details to check on the account or a sale (at most once a day). | yes |
| `seller_identity_approved` | seller | transactional | Finance approve an ID. | yes |
| `seller_identity_needed` | seller | transactional | A seller signs and has no approved ID check. | yes |
| `seller_identity_rejected` | seller | transactional | Finance ask for a new picture of an ID, and again after one day and three days while none came. | yes |
| `seller_staff_message` | seller | transactional | Staff write to the seller from the sale page. | yes |
| `staff_academy_nudge` | staff_sales | transactional | A staff member's academy path is not finished and nothing moved for a day or more. | yes |
| `staff_access_restored` | staff_sales | transactional | An Admin restored a suspended staff account. | yes |
| `staff_api_access` | staff_admin | transactional | Someone makes an API key or connects an assistant. | yes |
| `staff_approval_needed` | staff_admin | transactional | Finance prepare a payout above the Finance limit, or an Admin records a correction. | yes |
| `staff_bill_signed_again` | staff_sales | transactional | A seller signs the bill of sale again after staff asked for it. | yes |
| `staff_bulk_enquiry_new` | staff_sales | transactional | A bulk enquiry is saved. | yes |
| `staff_call_booked` | staff_sales | transactional | A lead books a call with this person, or a lead with a call is given to them. | yes |
| `staff_call_changed` | staff_sales | transactional | A booked call is moved or cancelled by the lead or a colleague. | yes |
| `staff_chat_waiting` | staff_sales | transactional | A chat needs a person: no table price, a question the FAQ does not cover, or the visitor asked for one. | yes |
| `staff_commission_statement` | staff_sales | transactional | An Admin locks a month of commissions. One to each person with commission that month. | yes |
| `staff_company_statement_ready` | staff_admin | transactional | The monthly job drafts last month's company statement. | yes |
| `staff_contact_new` | staff_sales | transactional | A contact form message is saved. | yes |
| `staff_device_test_differs` | staff_sales | transactional | The device test at the bench finds a different result from the seller's own test. | yes |
| `staff_digest_admin` | staff_admin | transactional | The morning digest for Admin, sent only when something is waiting. | yes |
| `staff_digest_evening` | staff_sales | transactional | The evening digest of each role (the hour is in Settings): what happened today and what is still open. Only when there is something to say. | yes |
| `staff_digest_weekly` | staff_sales | transactional | The Monday digest of each role (the hour is in Settings): last week in numbers and what is stuck. Only when there is something to say. | yes |
| `staff_digest_finance` | staff_finance | transactional | The morning digest for Finance, sent only when something is waiting. | yes |
| `staff_digest_intake` | staff_intake | transactional | The morning digest for Intake, sent only when something is waiting. | yes |
| `staff_digest_sales` | staff_sales | transactional | The morning digest for Sales, sent only when something is waiting. | yes |
| `document_to_sign` | seller | transactional | Staff send a document to be signed: each signer gets a private link. | yes |
| `document_reminder` | seller | transactional | Staff remind a signer. | yes |
| `document_signed` | seller | transactional | Everyone has signed and the signed PDF is ready. | yes |
| `document_withdrawn` | seller | transactional | Staff withdraw a document that somebody had signed: sent to the people who signed. | yes |
| `dropoff_reminder` | seller | transactional | A day (setting) before a booked drop-off. By text too when texts are on. | yes |
| `staff_document_signed` | staff_sales | transactional | Everyone has signed and the signed PDF is ready: sent to the staff member who made it. | yes |
| `staff_partner_ending` | staff_admin | transactional | A partner ends the partnership on their page. | yes |
| `staff_dispute_due` | staff_finance | transactional | A dispute answer is due soon. | yes |
| `staff_final_offer_declined` | staff_intake | transactional | A seller declines the final offer. | yes |
| `staff_final_offer_signed` | staff_finance | transactional | A seller signs for the price changes and accepts the final offer. | yes |
| `staff_identity_review` | staff_finance | transactional | A seller uploads an ID. | yes |
| `staff_inactive_warning` | staff_sales | transactional | A staff member has not used the portal for a few days. | yes |
| `staff_intake_records` | staff_intake | transactional | A received device still has no device test, inspection photos, IMEI check or erased record after the hours in settings. | yes |
| `staff_job_failed` | staff_admin | transactional | A minute-tick job fails. | yes |
| `staff_lead_email` | staff_sales | transactional | A person with an open lead emails one of our addresses. | yes |
| `staff_ledger_statement` | staff_admin | transactional | On the 1st, the books post last month and send Finance the result. | yes |
| `staff_member_suspended` | staff_admin | transactional | A staff account was suspended after days without the portal. | yes |
| `staff_offer_accepted` | staff_sales | transactional | A seller accepts an offer and signs. | yes |
| `staff_offer_declined` | staff_sales | transactional | A seller declines an offer. | yes |
| `staff_outside_review` | staff_sales | transactional | A new review shows on the business profile. Urgent tier for 1 or 2 stars. | yes |
| `staff_page_taken_down` | staff_sales | transactional | An Admin took down the page of a person in Sales. | yes |
| `staff_partner_statements` | staff_finance | transactional | The monthly partner statements are drafted (Finance), or a checked one waits for approval (Admins). | yes |
| `staff_payout_due` | staff_finance | transactional | The final price of a sale is settled. | yes |
| `staff_payout_late` | staff_finance | transactional | A payout passes the promised time with nothing blocking it. | yes |
| `staff_plan_ended` | staff_sales | transactional | The included Pro of a page reached its last day, or an Admin ended it. | yes |
| `staff_plan_granted` | staff_sales | transactional | An Admin included Pro for the page of a person in Sales. | yes |
| `staff_restore_requested` | staff_admin | transactional | A suspended staff member asked for access back. | yes |
| `staff_review_received` | staff_sales | transactional | A seller leaves a review. Urgent tier for 1 or 2 stars. | yes |
| `staff_payout_run` | staff_finance | transactional | The weekly payout run is collected, waits for approval (Admins), is approved, or a payment drops out of it. | yes |
| `staff_risk_hold` | staff_finance | transactional | A device is flagged on its IMEI check, or a payout day does not match the bank. | yes |
| `staff_self_test_done` | staff_intake | transactional | A seller sends the results of the self-test. | yes |
| `staff_sell_request_new` | staff_sales | transactional | A sell request is saved. | yes |
| `staff_sell_request_waiting` | staff_sales | transactional | A lead is unclaimed after the unassigned setting (minutes). | yes |
| `staff_seller_message` | staff_sales | transactional | A seller writes from their sale page. | yes |
| `staff_seller_renamed` | staff_sales | transactional | A seller changes the name on the account while a sale is open. | yes |
| `staff_site_alert` | staff_admin | transactional | A site health check fails. | yes |
| `staff_site_recovered` | staff_admin | transactional | A failing site health check passes again. | yes |
| `staff_suspended` | staff_sales | transactional | A staff account was suspended after days without the portal. | yes |
| `staff_texts_not_sending` | staff_admin | transactional | The shared line refused a text for lack of credits: texts pause and sellers get emails instead. | yes |
| `staff_usage_alert` | staff_admin | transactional | A service reaches its warning share or its limit for the day (usage guard). Once a day for each. | yes |
| `text_fell_back` | seller | transactional | A text to the seller could not be sent (the line refused it or was out of credits). | yes |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |
| `label_reminder` | seller | transactional | A prepaid label is not used after some days (setting), twice at most. | yes |
| `outreach_bulk` | seller | marketing | A company on the outreach list, once an Admin approved the text. Three messages at most, off as shipped. | yes |
| `outreach_partner` | seller | marketing | A shop on the outreach list, once an Admin approved the text. Three messages at most, off as shipped. | yes |
| `partner_commission_changed` | seller | transactional | An Admin changes the commission of a referral partner. A lower one some days (setting) before it starts. | yes |
| `lead_still_waiting` | seller | transactional | Staff press Write to everybody who waits, after they read who and what. | yes |
| `partner_terms_to_sign` | seller | transactional | An Admin approves the partner terms or a changed version, or adds a partner. One for each version. | yes |
| `partner_terms_reminder` | seller | transactional | A partner has not signed 3 and 7 days (settings) after they were asked. Two at most, then a To do for an Admin. | yes |
| `partner_terms_signed` | seller | transactional | A partner signed: the link to the signed PDF. | yes |
| `partner_ending` | seller | transactional | The partner or an Admin ends the partnership with notice, or an Admin keeps it. | yes |
| `request_declined` | seller | transactional | Sales tell a seller that we cannot buy the device. | yes |
| `request_needs_info` | seller | transactional | Sales ask a seller for a missing detail. | yes |
| `sale_cancelled_by_seller` | seller | transactional | A seller cancels a sale before sending the device. | yes |
| `sell_again` | seller | marketing | Some weeks (setting) after a payout, once, when the person may get marketing email. | yes |
| `shop_new_devices` | seller | marketing | New devices are for sale in the shop, of a kind this person asked to hear about. At most once a day, in the daytime, and only once the mailing address is in Settings. | yes |
| `shop_news_confirm` | seller | transactional | Somebody asked in the shop to hear about new devices. The emails start with the button in this one. | yes |
| `staff_sale_cancelled` | staff_sales | transactional | An accepted sale is cancelled, by the seller or by us. Sales, Intake and Finance get it. | yes |

## Gaps against the CarmaCars standard

- Verified Dec 5: BuyBack takes no payment from the seller, money goes out. The receipt is `payout_sent` and the failed payment is `payout_failed`, both wired. Not a gap.
- Guarded: emails/registry.test.mjs fails the build when a catalogue email has no registry row, a row has no template, or nothing queues a template (REQ-030).
- Candidate: a text to the seller when a payout is sent (texts today cover sale steps only)
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: No brand has the CarmaCars staff alert rule table (who, tier, topic, enabled) or per-role routing; staff mail goes to a generic staff list.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Done Dec 20: CI runs almash-check-notification-registry (REQ-030, kit 0.42.0): an email in the catalogue with no row here fails the build.
