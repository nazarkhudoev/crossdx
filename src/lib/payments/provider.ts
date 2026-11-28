import type { CardSummary, PaymentMethod } from "@/lib/domain/payments";

export type ChargeRequest = {
  /** The same key for the same invoice, so a retried request is never charged twice. */
  idempotencyKey: string;
  amountCents: number;
  currency: string;
  method: PaymentMethod;
  card: CardSummary | null;
  receiptEmail: string;
};

export type ChargeResult =
  | { ok: true; reference: string }
  | { ok: false; reason: string; message: string };

export type RefundRequest = {
  /** The same key for the same payment, so a retried refund is never paid out twice. */
  idempotencyKey: string;
  /** The provider's reference for the original charge. */
  chargeReference: string;
  amountCents: number;
  currency: string;
};

export type RefundResult = { ok: true; reference: string } | { ok: false; message: string };

export interface PaymentProvider {
  readonly name: string;
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(request: RefundRequest): Promise<RefundResult>;
}
