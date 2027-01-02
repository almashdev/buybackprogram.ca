/** Cents as whole dollars, for the portal and the app: "$1,250", "-$20" for money taken back, "$0", and nothing for no amount. No imports. */
export const cad = (cents: number | null | undefined): string => {
  if (cents === null || cents === undefined) return '';
  const d = Math.round(cents / 100);
  return `${d < 0 ? '-' : ''}$${Math.abs(d).toLocaleString('en-CA')}`;
};
/** Money one person is paid or owed (a payout, a tip): the cents show when there are any, "$284.99", and "$285" when there are none. */
export const exact = (cents: number | null | undefined): string => (cents === null || cents === undefined || cents % 100 === 0 ? cad(cents)
  : `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
/** Cents as they are, for a bill or a payment: "$1,250.00", "-$0.50". */
export const cadExact = (cents: number): string => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
