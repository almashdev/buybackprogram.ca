// A field real visitors never see. A bot that fills it gets a success
// answer and nothing is saved or sent.
export const HONEYPOT_FIELD = "contact_hp"

export function isHoneypotFilled(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false
  const value = (body as Record<string, unknown>)[HONEYPOT_FIELD]
  return typeof value === "string" && value.trim().length > 0
}

/** Browser side: the honeypot value of a submitted form. */
export function honeypotValue(form: HTMLFormElement | null): string {
  const field = form?.elements.namedItem(HONEYPOT_FIELD)
  return field instanceof HTMLInputElement ? field.value : ""
}
