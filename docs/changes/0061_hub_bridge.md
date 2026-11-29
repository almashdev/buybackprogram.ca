# Change record: the hub's admin bridge (migration 0061)

| Migration | What | Source |
|---|---|---|
| 0061_hub_bridge | `app.hub_door_allow` (the door names the Almash hub may call, by area), `app.hub_door` (one door call as the signed-in staff member, audited with `via: hub`), `app.hub_catalog`, `app.internal_approvals` and `app.internal_approval_decide`. BuyBack Program feeds: seller reviews and SEO intro drafts (decided in the hub); guide rewrites, photo touch-ups and marketing photos (need the page or the picture), ID checks and seller payouts (listed; decided here). Money is never moved from the hub (hub spec D7). | New (not in the CarmaCars inventory): kit `sql/hub-bridge.sql.tmpl` and `internal/bridge.ts`, hub release "one Admin inbox" |

Internal API v1, additive (spec 7.2): `GET /approvals`, `GET /door/catalog`, `POST /door`, the `approvals` list in `GET /changes`, and the actions `approval.approve` and `approval.decline` (a decline needs a reason).
