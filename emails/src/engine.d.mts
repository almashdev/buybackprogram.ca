export function escapeHtml(v: unknown): string;
export function render(src: string, values: Record<string, unknown>, opts?: { html?: boolean; strict?: boolean }): string;
export function renderText(src: string, values: Record<string, unknown>, opts?: { strict?: boolean }): string;
export function usedNames(src: string, sample: Record<string, unknown>): Set<string>;
