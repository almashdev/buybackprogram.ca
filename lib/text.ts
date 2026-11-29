// Control characters (CR, LF, tab, NUL, C1, line and paragraph separators)
// never belong in a single-line field: they allow email header injection.
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]+", "g")

/** Replaces each run of control characters with one space. */
export function stripControl(value: string): string {
  return value.replace(CONTROL, " ")
}
