# 0074: What's new pop-up for staff (almash REQ-068)

After a release, each staff member sees a short "What's new" pop-up once, and a link in the portal menu opens it again. The table `app.staff_release_seen` holds only who has seen which release (no browser role can read it). Door calls `staff_read:release_seen` and `staff_do:release_seen_mark`, for Sales, Intake and Finance (Admin is allowed by the door). The words live in `src/features/whats-new/notes.ts`, checked by a unit test. Ported from TokenRocket 0055; the kit `whatsnew` module draws the pop-up.
