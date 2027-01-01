export const ERROR_TEXT = {
  SEAT_TAKEN: 'Someone is using this seat.',
  SEAT_NOT_AVAILABLE: 'This seat is reserved and has not been released.',
  SEAT_BLOCKED: 'This seat is closed for maintenance.',
  OPEN_SEATS_FIRST: 'Regular seats are still free. Please take one of those first.',
  BAD_QR: 'This QR code is not valid. Scan the code on the seat again.',
  ALREADY_SEATED: 'You already have a seat. Check out of it first.',
  NO_PLAN: 'You need an active plan, a day pass or points for this.',
  PLAN_ENDS_FIRST: 'Your plan ends before then. Renew it to lend your seat for this time.',
  NO_SEAT: 'You do not have a reserved seat yet. Ask the study room to give you one.',
  NOT_ENOUGH_POINTS: 'There are not enough points for this.',
  NOT_APPROVED: 'The study room has not approved your account yet.',
  SUSPENDED: 'Your account is suspended. Please speak to the study room.',
  CLOSED_NOW: 'The study room is closed right now.',
  BAD_TIME: 'Choose a time within opening hours, on the hour or half hour, up to 7 days ahead.',
  OVERLAP: 'You have already released the seat for part of this time.',
  RELEASE_CLAIMED: 'Someone is using your seat until the return time. The study room can help.',
  ALREADY_HAS_SEAT: 'This student already has a reserved seat.',
  WRONG_CATEGORY: 'This is not available for this type of student.',
  ALREADY_HAVE_PASS: 'You are already covered for today.',
  PASSES_SOLD_OUT: 'Flexible monthly plans are sold out right now.',
  UNSAFE_SETTINGS: 'These settings cannot be saved.',
  NOT_ALLOWED: 'You are not allowed to do this.',
  NOT_FOUND: 'This no longer exists.',
  BAD_INPUT: 'Some details are missing or not valid.',
  BUSY: 'Several people are doing this at once. Please try again.',
  AMOUNT_CHANGED: 'The amount has changed since you opened this. Check the new amount and record it again.',
} as const;
export type ErrorCode = keyof typeof ERROR_TEXT;
export class AppError extends Error {
  constructor(public readonly code: ErrorCode, public readonly data: Record<string, unknown> = {}) {
    super(ERROR_TEXT[code]); this.name = 'AppError';
  }
}
