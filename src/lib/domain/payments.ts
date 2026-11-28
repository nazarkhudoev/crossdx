export const PAYMENT_METHODS = ["card", "apple_pay", "google_pay", "paypal"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { name: string; hint: string }> = {
  card: { name: "Card", hint: "Visa / Mastercard" },
  apple_pay: { name: "Apple Pay", hint: "Fast checkout" },
  google_pay: { name: "Google Pay", hint: "Fast checkout" },
  paypal: { name: "PayPal", hint: "Pay with your account" },
};

export type CardBrand = "visa" | "mastercard";

export const CARD_BRAND_LABELS: Record<CardBrand, string> = { visa: "Visa", mastercard: "Mastercard" };

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Visa starts with 4; Mastercard with 51–55 or 2221–2720. Other networks are not accepted. */
export function detectCardBrand(cardNumber: string): CardBrand | null {
  const n = digitsOnly(cardNumber);
  if (/^4/.test(n)) return "visa";
  if (/^5[1-5]/.test(n)) return "mastercard";
  const four = Number(n.slice(0, 4));
  if (n.length >= 4 && four >= 2221 && four <= 2720) return "mastercard";
  return null;
}

/** The Luhn checksum every Visa and Mastercard number satisfies. */
export function passesLuhn(cardNumber: string): boolean {
  const n = digitsOnly(cardNumber);
  if (n.length === 0) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let digit = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** "4242424242424242" -> "4242 4242 4242 4242" */
export function formatCardNumber(value: string): string {
  return digitsOnly(value).slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** "0429" -> "04 / 29" */
export function formatExpiry(value: string): string {
  const n = digitsOnly(value).slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)} / ${n.slice(2)}` : n;
}

export function parseExpiry(value: string): { month: number; year: number } | null {
  const n = digitsOnly(value);
  if (n.length !== 4) return null;
  const month = Number(n.slice(0, 2));
  const year = 2000 + Number(n.slice(2));
  if (month < 1 || month > 12) return null;
  return { month, year };
}

export type CardInput = { name: string; number: string; expiry: string; cvc: string; postalCode: string };
export type CardErrors = Partial<Record<keyof CardInput, string>>;

/** Validates card fields in the browser. A card is valid through the last day of its expiry month. */
export function validateCard(input: CardInput, now: Date = new Date()): CardErrors {
  const errors: CardErrors = {};
  if (input.name.trim().length < 2) errors.name = "Enter the name shown on the card";

  const number = digitsOnly(input.number);
  if (number.length === 0) errors.number = "Enter your card number";
  else if (!detectCardBrand(number)) errors.number = "Only Visa and Mastercard are accepted";
  else if (number.length !== 16 || !passesLuhn(number)) errors.number = "Check your card number";

  const expiry = parseExpiry(input.expiry);
  if (!expiry) errors.expiry = "Enter a valid date (MM / YY)";
  else if (expiry.year * 12 + expiry.month < now.getFullYear() * 12 + now.getMonth() + 1) errors.expiry = "This card has expired";

  if (!/^\d{3}$/.test(input.cvc)) errors.cvc = "Enter the 3-digit code";

  const postal = input.postalCode.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(postal)) errors.postalCode = "Enter your billing ZIP or postal code";
  return errors;
}

/** What is sent to the server in place of the card: no full number, no security code. */
export type CardSummary = { brand: CardBrand; last4: string; expMonth: number; expYear: number };

export function summarizeCard(input: CardInput): CardSummary | null {
  const number = digitsOnly(input.number);
  const brand = detectCardBrand(number);
  const expiry = parseExpiry(input.expiry);
  if (!brand || !expiry) return null;
  return { brand, last4: number.slice(-4), expMonth: expiry.month, expYear: expiry.year };
}

export function invoiceTotalCents(invoice: { serviceAmountCents: number; feesCents: number }): number {
  return invoice.serviceAmountCents + invoice.feesCents;
}
