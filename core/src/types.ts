/** All times are epoch milliseconds (UTC). Points are whole numbers; 10 points = ₹1. */
export type Category = 'reserved' | 'flexible';
export type StudentStatus = 'pending' | 'active' | 'suspended';
export type PlanUsed = 'monthly' | 'dayPass' | 'hourly';

export interface Student {
  id: string; name: string; phone: string; category: Category; status: StudentStatus;
  /** Their reserved seat, copied from the seat record so they can see it. */
  seatId: string | null;
  planEndsAt: number | null;
  /** The Indian calendar day a day pass is valid for, as YYYY-MM-DD. */
  dayPassDate: string | null;
  earnedPoints: number; boughtPoints: number; heldPoints: number;
  /** Points used on two payments at once. Repaid from new points or added to the next fee. */
  owedPoints: number;
  activeSessionId: string | null; fcmTokens: string[]; createdAt: number;
}
/** Private: holds the QR token and the owner. Only admins can read it. */
export interface Seat {
  id: string; section: string; ownerId: string | null; blocked: boolean; qrToken: string;
  sessionId: string | null; occupiedUntil: number; updatedAt: number;
}
/** What every signed-in student may see. Status is worked out from these facts and the time. */
export interface PublicSeat {
  id: string; section: string; reserved: boolean; blocked: boolean; busyUntil: number;
  releaseStartsAt: number | null; releaseEndsAt: number | null;
}
export interface Release {
  id: string; seatId: string; ownerId: string; startsAt: number; endsAt: number;
  status: 'active' | 'cancelled' | 'ended'; endedAt: number | null;
}
export interface Session {
  id: string; seatId: string; studentId: string; releaseId: string | null; planUsed: PlanUsed;
  startsAt: number; endsAt: number; endedAt: number | null;
  hourlyPoints: number; earnRate: number;
  heldPoints: number; chargedPoints: number; earnedPoints: number;
  status: 'active' | 'closed' | 'overstayed';
}
export interface EarnedLot { id: string; studentId: string; remaining: number; expiresAt: number; open: boolean }
export type LedgerReason = 'earn' | 'topUp' | 'hold' | 'charge' | 'refund' | 'dayPass' | 'discount' | 'discountReturned' | 'expire' | 'adjust' | 'repay';
export interface LedgerEntry {
  id: string; studentId: string; balance: 'earned' | 'bought' | 'held'; delta: number;
  reason: LedgerReason; refId: string; at: number; by: string;
}
export type Purpose = 'reservedPlan' | 'flexiblePlan' | 'topUp';
export interface Payment {
  id: string; studentId: string; purpose: Purpose; amountRupees: number;
  discountPoints: number; owedPoints: number; lotUse: { lotId: string; points: number }[];
  status: 'created' | 'paid' | 'expired'; method: 'razorpay' | 'cash';
  orderId: string | null; razorpayPaymentId: string | null; createdAt: number; paidAt: number | null;
}
export interface Attendance { id: string; date: string; studentId: string; seatId: string; firstAt: number }
export interface AuditEntry { id: string; action: string; targetId: string; reason: string; by: string; at: number; before: unknown; after: unknown;
  /** True until an admin has looked at it. */
  flag: boolean }
export interface Admin { id: string; fcmTokens: string[] }
export interface Settings {
  reservedFee: number; flexibleFee: number; hourlyPoints: number; dayPassPoints: number;
  earnPointsPerHour: number; discountCapPercent: number; earnedExpiryDays: number;
  minTopUpRupees: number; flexiblePassCap: number;
  /** Minutes after midnight in India. */
  openMinute: number; closeMinute: number;
}
