/** The keyboard of a number field on an iPhone. The number keys have no point, and the keys with a point have no minus. */
export const moneyKeys = (label: string) => (/\bminus\b/i.test(label) ? 'numbers-and-punctuation' : 'decimal-pad') as 'numbers-and-punctuation' | 'decimal-pad';
