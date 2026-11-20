// The dispute kit's words for each kind and reason (release 5).
export const KIND: Record<string, string> = { payout: 'Payout question from a seller', chargeback: 'Card chargeback on a shop sale', small_claims: 'Small claims court' };
export const REASON: Record<string, string> = { not_received: 'Says it was not received', deduction: 'Disputes a price change', wrong_amount: 'Wrong amount', fraud: 'Fraud', not_recognized: 'Not recognised',
  not_as_described: 'Not as described', credit_not_processed: 'Credit not processed', duplicate: 'Charged twice', other: 'Other' };
