// Lens (REQ-112): BuyBack's private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
export const LENS_SKIP = /^\/(my-request|call|offer|portal|sale|invoice|sign|certificate|test|oauth|app|investor|staff|admin|sso)(\/|$)/i;
