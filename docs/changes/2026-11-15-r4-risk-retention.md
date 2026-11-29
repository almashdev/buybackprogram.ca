# Device check, risk panel and retention (migrations 0038, 0039)

Migration `0038_risk_retention.sql`, guides in `0039_learn_content.sql`, DB test `30_risk_retention.sql`.

| Part | What changed |
| --- | --- |
| Device check | Adapter `src/integrations/imei` (fake for CI and local; `IMEI_PROVIDER=http` with `IMEI_CHECK_URL` and `IMEI_CHECK_KEY` for a real provider). The `imei` job (every 5 minutes) sends each recorded IMEI waiting for its check (`imei_auto_take`) and records the answer (`imei_auto_result`); a flag alerts Finance and Admin. Without a provider Intake records the check by hand, as before |
| Hold | A flagged device blocks the payout (as before). Lifting it is Admin only and now needs a reason, kept on the device (`cleared_reason`, `cleared_by`) and in the audit log (`risk_cleared`) |
| Risk panel | `/staff/risk` for Finance and Admin: holds, devices waiting for their check, holds lifted in 30 days |
| Retention | `retention_run` nightly at 03:45: a device we did not buy (returned or cancelled sale) loses its IMEI, serial, notes and checklist after `not_bought_keep_months` (6), and its photos are queued for the file purge; chats and unclaimed game plays after 13 months. Bought devices keep their record. Each run is in the audit log |
| Emails | Every seller email footer links the guides; every staff email links the staff guide |
