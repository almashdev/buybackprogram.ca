# The resale shop (migration 0030)

Migration `db/migrations/0030_resale_shop.sql`, DB test `db/tests/25_resale_shop.sql`. Ported from the earlier GitHub branch `claude/update-contact-info-7Wnbx` (its `bbp_resale_inventory` and `bbp_resale_orders` tables, `/admin/resale` pages and the public `/shop`), rebuilt on this platform's door, storage and lead flow. Not in the reference platform.

| Part | What changed |
| --- | --- |
| Shop list | `app.resale_item` (number `S1001` up, title, storage, condition grade, colour, description, price, status draft, listed, reserved or sold) and `app.resale_photo` (JPEG or PNG, key built by the server, at most `shop_photos_max`, 8). RLS on, nothing for browser roles |
| Rules | A bought device goes on sale only after its seller is paid out, it is wiped and its IMEI check is clear, and only once. Listing or reserving needs a photo; a listed device keeps at least one. Sold is final |
| Staff | Door names `resale_list`, `resale_save`, `resale_status`, `resale_photo_add`, `resale_photo_remove`: Sales, Intake and Admin (Finance refused). Page `/staff/shop`, live on topic `shop`, in the menu for those three roles |
| Public | `app.shop_list`, `app.shop_item`, `app.shop_photo` (a photo is public only while its device is listed or reserved). Pages `/shop` and `/shop/<number>` with Product data, in the sitemap and the footer |
| Buying | Lead kind `buy` (`lead_capture` patched): the device and price come from the shop row, never from the form; the buyer gets the contact confirmation, Sales the new-contact alert naming the device. Payment and hand-over are arranged by Sales |
| Not ported | The branch's card checkout and shipping orders (OPEN_QUESTIONS 7), its "free shipping across Canada" line (not a set policy), the admin password login and the service-key table reads |
