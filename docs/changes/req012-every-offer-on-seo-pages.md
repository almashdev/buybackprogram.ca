# Change record: REQ-012, REQ-082, REQ-040 every offer on the search pages (no migration)

- A page per device type with no city: `/sell-iphone`, `/sell-ipad`, `/sell-macbook`, `/sell-samsung-galaxy`, `/sell-google-pixel`, `/sell-other-android`. Models and top prices come from the price table; a model with no price says "ask us". In search from three priced models.
- One page per "sell my X in city". `/sell/<model>/<place>` answers a permanent redirect to `/offer/<model>/in/<place>` when the grid has the place. The offer page wins because it covers all of Canada, is in the grid sitemap and is already counted under the page cap; the older page covers Ontario only and waits for local sellers. The mail days and local sales the older page showed are now on the offer page. Places the grid does not hold keep the older page and its gate.
- The FAQ answers blacklisted phones, parcel insurance (our terms include none) and what to put in the box. The chat answers these and "When do I get paid?" by code. A question about the visitor's own money still goes to a person.
- The offer bar is on every public page but home, the shop and private pages.
- The seller footer has no shop link. The shop and its devices moved from `sitemap.xml` to the buyers' sitemap.
- The terms and privacy pages say who runs the site, from one constant (`src/lib/company.ts`).
- The phone app shows the same pages, offer list, answers and company line.

## For sellers
- Pick your device type in the menu to see every model and what we pay today. Every page now ends with each way to sell to us.
