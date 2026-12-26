# Offers from the app work on every request, and a form shows what was saved (REQ-120, almash REQ-135)

Found by selling a phone in the app from the price to the payout, as the seller and as each staff role. No migration.

- **Make the offer** in the app failed with "Fill in: Model." on every request that came with a quote or a list of devices. The app now sends such a request without a model, as the website does.
- After **Change the grade** the form went back to the old grade and an empty IMEI. It now shows what was saved (kit 0.99.10, `useSavedFields`).
- The reason of a lower final offer starts with what the inspector wrote about the phone, on the site and in the app, so nobody types it twice.
- "At least one is needed" goes away once a photo is in, and "Enter the final offer below" once the offer was sent.
- The work chats card shows a group only when it has its invite link. An Admin still sees where to add it.
- A lead without a value no longer shows $0.

Needs kit 0.99.10 or later in the site and the app.

Guide: none, no step changed. Test: `src/lib/found-words.test.ts`, `src/features/mobile/modules/staff-sales-shape.test.ts`. Undo: put the previous version back.
