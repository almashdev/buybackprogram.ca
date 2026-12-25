/** Cents as whole dollars, for the portal and the app: "$1,250", "-$20" for money taken back, "$0", and nothing for no amount. No imports. */
export const cad = (cents: number | null | undefined): string => {
  if (cents === null || cents === undefined) return '';
  const d = Math.round(cents / 100);
  return `${d < 0 ? '-' : ''}$${Math.abs(d).toLocaleString('en-CA')}`;
};
