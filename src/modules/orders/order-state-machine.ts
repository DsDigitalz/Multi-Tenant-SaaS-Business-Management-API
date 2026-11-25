// Valid order state machine transitions
// DRAFT -> PENDING_PAYMENT -> PAID -> PROCESSING -> COMPLETED
//                          -> CANCELLED
//               PAID/COMPLETED -> REFUNDED
export const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PENDING_PAYMENT', 'CANCELLED'],
  PENDING_PAYMENT: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'REFUNDED'],
  PROCESSING: ['COMPLETED'],
  COMPLETED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: []
};

export function isValidTransition(from: string, to: string): boolean {
  return (VALID_ORDER_TRANSITIONS[from] ?? []).includes(to);
}
