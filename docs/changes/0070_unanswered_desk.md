# 0070 Unanswered desk (REQ-068)

From CarmaCars 1061 (Unanswered). New door read `staff_read:unanswered_list` (Sales and Admin): every lead with no first reply and every chat waiting for a person, longest wait first, late ones marked. Chat late limit is the setting `chat_late_minutes` (10). Page `/staff/unanswered`, menu entry under Sales. Texts and missed calls are not listed: calls and texts run through the shared line in the hub, which owns their unanswered list. Tests: `db/tests/46_unanswered.sql`, `src/features/unanswered/model.test.ts`.
