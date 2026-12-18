/** Matches live credito-ya.apps.grok.bot fee model. */
export const MIN_AMOUNT = 100_000;
export const MAX_AMOUNT = 10_000_000;
export const AMOUNT_STEP = 100_000;
export const MIN_DAYS = 5;
export const MAX_DAYS = 150;
export const DEFAULT_AMOUNT = 400_000;
export const DEFAULT_DAYS = 30;

const DAILY_RATE = 0.0006;
const AVAL_RATE = 0.045;
const FIRMA_RATE = 0.01725;

export type Breakdown = {
  amount: number;
  days: number;
  interest: number;
  aval: number;
  firma: number;
  total: number;
};

export function computeBreakdown(amount: number, days: number): Breakdown {
  const interest = Math.round(amount * DAILY_RATE * days);
  const aval = Math.round(amount * AVAL_RATE);
  const firma = Math.round(amount * FIRMA_RATE);
  return {
    amount,
    days,
    interest,
    aval,
    firma,
    total: amount + interest + aval + firma,
  };
}
