import { renewalDiscount, type EarnedLot, type Settings } from '@ekagrata/core';
/** What a reserved student owes for the next month. The server works it out again when it is recorded. */
export function reservedFee(lots: EarnedLot[], settings: Settings, now: number) {
  const usable = lots.filter((l) => l.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt), balance = usable.reduce((n, l) => n + l.remaining, 0);
  const discount = renewalDiscount(balance, settings.reservedFee, settings.discountCapPercent);
  return { balance, next: usable[0], discount, total: settings.reservedFee - discount.rupees };
}
