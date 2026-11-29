# Search page batches

Which families are live, how many addresses each can answer, and what lets a page be indexed. Every family is one
dynamic route reading one database function; nothing is pre-built. A page is in the sitemap only when it passes the gate.

| Batch | Family | Pattern | Indexed when | State |
| --- | --- | --- | --- | --- |
| 1 | BB3 worth | `/worth/<model>`, `/worth/<model>/<storage>/<condition>` | the model has a current price (the storage and condition pages stay out of the sitemap) | live |
| 1 | BB1 sell in a place | `/sell/<model>/<place>` | top models, current price, the place has its local signal (carrier days confirmed, 3 sellers paid there in 12 months) | live |
| 1 | BB6 business in a place | `/business/<place>` | the place has its local signal | live |
| 2 | BB7 compare | `/compare/sell-vs-<way>/<model>` | the model has a current price | live |
| 2 | BB8 guides | `/guides/<task>` | published | live |
| 3 | BB4 device type in a place | `/sell-<type>/<place>` | 3 or more models of the type priced, the place has its local signal | live (release 3, part 6) |
| 3 | BB5 industry | `/business/sell-<type>/<industry>` and `/<place>` | the pair makes sense (industry table), 3 or more models priced; place pages also need the local signal | live (release 3, part 6) |
| later | BB2 condition in a place | `/sell/<model>/<condition>/<place>` | only for Broken and Like new, once search data shows demand | not built |

Switches: Settings, Search (`seo_index_<family>`), the province switch on the Search page, and `place_quality_gate`.
New places come from the kit's place set; new models and prices from the price table, with no code change.
