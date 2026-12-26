# 0138 Documents to sign: any PDF, one or more people, one signed copy (almash REQ-112)

From the reference platform (REQ-1339) through kit 0.89.0 (`sign-docs`). The bill of sale and the bulk sale agreement stay as they are.

- **Staff, Documents to sign** (Devices in the menu): upload a PDF, check the places to fill in, name 1 to 10 people, send. Each person gets a private link by email, reads, fills in and signs, typed or drawn, on a phone or a computer. When everyone has signed, each person and the sender get the PDF with its certificate.
- Who sees what: Sales, Intake and Finance have their own desk, an Admin sees all. Sellers are offered to every desk; the companies of bulk enquiries to Sales (the leads they may open) and Admin; partners to an Admin. A phone number is filled in for an Admin only, as on a lead.
- What was sent never changes. A signature is append only, with the time of the database. A signed document is never withdrawn or replaced: a new one for a longer period stands beside it. A withdrawal after one signature needs a reason, and those who signed are told.
- The link is only in the email: no notice in the account, no alert on a phone, and the outbox forgets it once the email is on its way (`app.outbox_result`). An address that bounced gets nothing, and staff see it at once.
- A deleted account (`app.seller_delete`): what nobody signed is withdrawn and its PDF goes; what somebody else signed waits for the desk with a To-do; what is signed stays. Merged accounts and leads: their documents follow.
- Settings, Documents to sign: `sign_link_days` 14, `sign_daily_emails` 60 for each staff member; an Admin has no limit.
- Emails: `document_to_sign`, `document_reminder`, `document_signed`, `document_withdrawn`, `staff_document_signed` (with an alert that opens the document). Jobs: `sign_copies` every minute, `sign_files` every hour, `sign_check` once a day.
- The phone app has the list and the page of each document, with a reminder and a withdrawal; the upload and the places are on the website. A signer's link opens in the browser.
- pdf.js is served from the site itself (`public/vendor/pdfjs`, made before each build).
- Test: `db/tests/99_zzz_documents_to_sign.sql`, `tests/e2e/documents.spec.ts`, `src/features/mobile/modules/staff-ops-pages.test.ts`; the rules and the PDFs in the kit.
- Undo: put the previous site version back; it does not use these tables. Signed documents stay in the database and the storage. Migration 0139 brings the guide text.
