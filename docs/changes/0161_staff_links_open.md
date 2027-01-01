# 0161: every link a staff list shows opens

Found by the full simulation (almash REQ-149).

- Intake: the page of a bulk sale broke. Intake now reads the device list there, and cannot change it.
- Sales: To dos and Unanswered left out nothing and linked to leads another rep holds, which are private, so the link answered "not found". Those leads are left out now. Business, Quotes and Activity keep the row without the link.
- A shop device without a price is refused with "Type the price", not with an error code.
- The app follows the same rule.
- Guide: none, no step changed. Test: db/tests/99_zz_staff_links_open.sql.
