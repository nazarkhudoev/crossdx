import { randomUUID } from "node:crypto";
import type { ChargeRequest, ChargeResult, PaymentProvider, RefundRequest, RefundResult } from "./provider";

/** Cards ending in these digits are declined, so failures can be tried without a real provider. */
export const TEST_DECLINE_LAST4: Record<string, { reason: string; message: string }> = {
  "0002": { reason: "card_declined", message: "Your card was declined. Try another card." },
  "9995": { reason: "insufficient_funds", message: "Your card has insufficient funds. Try another card." },
};

/**
 * Test mode: nothing is charged. Every attempt succeeds except the decline
 * cards above. Replace with a real provider before taking real payments.
 */
export class TestPaymentProvider implements PaymentProvider {
  readonly name = "test";
  private readonly seen = new Map<string, ChargeResult>();

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    const previous = this.seen.get(request.idempotencyKey);
    if (previous?.ok) return previous;

    const decline = request.card ? TEST_DECLINE_LAST4[request.card.last4] : undefined;
    const result: ChargeResult = decline ? { ok: false, ...decline } : { ok: true, reference: `test_${randomUUID()}` };
    this.seen.set(request.idempotencyKey, result);
    return result;
  }

  private readonly refunds = new Map<string, RefundResult>();

  /** Test mode: every refund succeeds and nothing is paid out. */
  async refund(request: RefundRequest): Promise<RefundResult> {
    const previous = this.refunds.get(request.idempotencyKey);
    if (previous) return previous;
    const result: RefundResult = { ok: true, reference: `test_refund_${randomUUID()}` };
    this.refunds.set(request.idempotencyKey, result);
    return result;
  }
}
