import { logger } from "@/lib/logger";
import type { PaymentProvider } from "./provider";
import { TestPaymentProvider } from "./test-provider";

const globalForPayments = globalThis as unknown as { crossdxPaymentProvider?: PaymentProvider };

/** Select the provider with PAYMENT_PROVIDER. Only "test" exists so far. */
export function getPaymentProvider(): PaymentProvider {
  if (globalForPayments.crossdxPaymentProvider) return globalForPayments.crossdxPaymentProvider;
  const name = process.env.PAYMENT_PROVIDER ?? "test";
  if (name !== "test") throw new Error(`Unknown PAYMENT_PROVIDER "${name}"`);
  if (process.env.NODE_ENV === "production") {
    logger.warn("PAYMENT_PROVIDER=test in production: payments are recorded but nothing is charged");
  }
  globalForPayments.crossdxPaymentProvider = new TestPaymentProvider();
  return globalForPayments.crossdxPaymentProvider;
}

export function isTestMode(): boolean {
  return (process.env.PAYMENT_PROVIDER ?? "test") === "test";
}

export type { ChargeRequest, ChargeResult, PaymentProvider, RefundRequest, RefundResult } from "./provider";
