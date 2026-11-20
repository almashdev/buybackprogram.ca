# Security audit fixes (migration 0057)

Migration `0057_security_audit.sql`, DB test `40_security_audit.sql`, unit tests `src/lib/request-safety.test.ts` and `src/lib/password.test.ts`, smoke section 22. The findings, their severity and what remains are in `docs/security/AUDIT-2026-11-20.md`.

| Fix | Where |
| --- | --- |
| Signing an offer cannot rewrite the payout details of an existing account | `app.sale_accept`, `app.seller_act` |
| A wrong sign-in code is counted, and guesses are limited per number as well as per connection | `app.phone_code_verify`, `src/features/seller/actions.ts` |
| The seller's private link goes to Admin and Sales only | `app.sale_get`, the staff sale page |
| Hub actions run through the door | `app.internal_action` |
| A photo is filed only under a device of its own sale | `app.document_add` |
| One normal form for email addresses | `app.email_norm`, `emailForm` |
| Self-test screenshots follow the photo retention rule | `app.retention_run` |
| The visitor address comes only from the proxy's header in production | `clientIp` in `src/lib/request-safety.ts` |
| The beacon has an hourly limit; the connector limit counts each call of a batch | `/api/t`, `/api/mcp` |
| The error log caps its input before masking; a too long password is never hashed | `/api/client-error`, `src/lib/password.ts` |
| The Meta verify token is compared whole; prototype keys are dropped from forms and answers | `src/integrations/meta`, `safeKey` |

Behaviour to know: a returning seller who signs from the emailed link must choose the payout details already on the account, or sign in and accept from the account to change them. Intake and Finance no longer see the "Open the seller's page" link.
