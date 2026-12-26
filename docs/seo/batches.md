# Search page batches

Which families are live, how many addresses each can answer, and what a page needs to exist. Every family is one
dynamic route reading one database function; nothing is pre-built. Every page is in a sitemap (almash REQ-134).

| Batch | Family | Pattern | A page exists when | State |
| --- | --- | --- | --- | --- |
| 1 | BB3 worth | `/worth/<model>`, `/worth/<model>/<storage>/<condition>` | we buy the model; with a price for the storage and condition | live |
| 1 | BB1 sell in a place | `/sell/<model>/<place>` | we buy the model; only for places the grid does not hold, the others move to `/offer` | live |
| 1 | BB6 business in a place | `/business/<place>` | every Ontario place | live |
| 2 | BB7 compare | `/compare/sell-vs-<way>/<model>` | we buy the model | live |
| 2 | BB8 guides | `/guides/<task>` | published | live |
| 3 | BB4 device type in a place | `/sell-<type>/<place>` | every type and Ontario place | live (release 3, part 6) |
| 3 | BB5 industry | `/business/sell-<type>/<industry>` and `/<place>` | the pair makes sense (industry table) | live (release 3, part 6) |
| later | BB2 condition in a place | `/sell/<model>/<condition>/<place>` | only for Broken and Like new, once search data shows demand | not built |

Switches: Settings, Search (`seo_index_<family>`) and the province switch on the Search page.
New places come from the kit's place set; new models and prices from the price table, with no code change.
