import { describe, expect, it } from "vitest";
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  invoiceTotalCents,
  passesLuhn,
  summarizeCard,
  validateCard,
} from "@/lib/domain/payments";
import { formatMoney } from "@/lib/format";
import { TestPaymentProvider } from "@/lib/payments/test-provider";
import { paymentSchema } from "@/lib/validation";

const now = new Date(2026, 10, 17);
const card = { name: "Shukhrat N", number: "4242 4242 4242 4242", expiry: "04 / 29", cvc: "123", postalCode: "100000" };

describe("card rules", () => {
  it("detects Visa and Mastercard, and nothing else", () => {
    expect(detectCardBrand("4242")).toBe("visa");
    expect(detectCardBrand("5555 5555")).toBe("mastercard");
    expect(detectCardBrand("2223 0031")).toBe("mastercard");
    expect(detectCardBrand("3782 822463 10005")).toBeNull(); // American Express
    expect(detectCardBrand("6011 1111")).toBeNull(); // Discover
  });

  it("checks the Luhn digit", () => {
    expect(passesLuhn("4242424242424242")).toBe(true);
    expect(passesLuhn("4242424242424241")).toBe(false);
  });

  it("formats as the patient types", () => {
    expect(formatCardNumber("42424242424242429999")).toBe("4242 4242 4242 4242 999");
    expect(formatExpiry("0429")).toBe("04 / 29");
    expect(formatExpiry("1")).toBe("1");
  });

  it("accepts a valid card", () => {
    expect(validateCard(card, now)).toEqual({});
  });

  it("explains each problem", () => {
    const errors = validateCard({ name: "", number: "4242 4242 4242 4241", expiry: "13 / 29", cvc: "12", postalCode: "" }, now);
    expect(Object.keys(errors).sort()).toEqual(["cvc", "expiry", "name", "number", "postalCode"]);
    expect(validateCard({ ...card, number: "3782 822463 10005" }, now).number).toBe("Only Visa and Mastercard are accepted");
  });

  it("treats a card as valid through its expiry month", () => {
    expect(validateCard({ ...card, expiry: "11 / 26" }, now).expiry).toBeUndefined();
    expect(validateCard({ ...card, expiry: "10 / 26" }, now).expiry).toBe("This card has expired");
  });

  it("sends only brand, last four digits and expiry", () => {
    expect(summarizeCard(card)).toEqual({ brand: "visa", last4: "4242", expMonth: 4, expYear: 2029 });
  });
});

describe("money", () => {
  it("adds fees and formats cents", () => {
    expect(invoiceTotalCents({ serviceAmountCents: 25000, feesCents: 150 })).toBe(25150);
    expect(formatMoney(25000)).toBe("$250.00");
    expect(formatMoney(0)).toBe("$0.00");
  });
});

describe("checkout form", () => {
  const base = { method: "card", receiptEmail: "a@b.co", cardName: "A N", cardBrand: "visa", cardLast4: "4242", cardExpMonth: "4", cardExpYear: "2029", postalCode: "100000" };

  it("accepts a card summary and ignores anything else", () => {
    const parsed = paymentSchema.safeParse({ ...base, cardNumber: "4242424242424242", cvc: "123" });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).not.toHaveProperty("cardNumber");
      expect(parsed.data).not.toHaveProperty("cvc");
    }
  });

  it("requires card details only for card payments", () => {
    expect(paymentSchema.safeParse({ ...base, cardLast4: undefined }).success).toBe(false);
    expect(paymentSchema.safeParse({ method: "apple_pay", receiptEmail: "a@b.co", cardName: "", postalCode: "" }).success).toBe(true);
    expect(paymentSchema.safeParse({ ...base, receiptEmail: "nope" }).success).toBe(false);
  });
});

describe("test provider", () => {
  const request = { amountCents: 25000, currency: "USD", method: "card" as const, receiptEmail: "a@b.co" };

  it("succeeds, declines the test decline cards, and repeats a result for the same key", async () => {
    const provider = new TestPaymentProvider();
    const ok = await provider.charge({ ...request, idempotencyKey: "k1", card: { brand: "visa", last4: "4242", expMonth: 4, expYear: 2029 } });
    expect(ok.ok).toBe(true);
    expect(await provider.charge({ ...request, idempotencyKey: "k1", card: null })).toEqual(ok);
    const declined = await provider.charge({ ...request, idempotencyKey: "k2", card: { brand: "visa", last4: "0002", expMonth: 4, expYear: 2029 } });
    expect(declined).toMatchObject({ ok: false, reason: "card_declined" });
  });
});
