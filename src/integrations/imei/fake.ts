// The fake device check: deterministic and free, for CI and local runs only. An IMEI ending in 0000 is "reported
// lost or stolen"; every other IMEI has no record.
export type ImeiResult = { result: 'clear' | 'flagged' | 'retry'; note: string };
export const fakeCheck = (imei: string): ImeiResult => (imei.endsWith('0000') ? { result: 'flagged', note: 'Reported lost or stolen (test provider)' } : { result: 'clear', note: 'No blacklist, financing or lock record (test provider)' });
