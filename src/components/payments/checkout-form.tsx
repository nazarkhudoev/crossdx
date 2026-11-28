"use client";

import { FlaskConical, LockKeyhole } from "lucide-react";
import { useActionState, useState } from "react";
import { payInvoiceAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";
import {
  type CardErrors,
  type CardInput,
  detectCardBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod,
  summarizeCard,
  validateCard,
} from "@/lib/domain/payments";

type Props = {
  invoiceId: string;
  totalLabel: string;
  testMode: boolean;
  defaultEmail: string;
};

const label = "text-[14px] leading-[20px] font-medium text-ink";
const box = (error?: string) =>
  `flex h-[46px] items-center gap-[10px] rounded-[8px] border bg-white px-[13px] focus-within:border-[1.5px] focus-within:border-action ${
    error ? "border-danger" : "border-line-strong"
  }`;
const input = "field-reset h-full w-full flex-1 text-[15px] leading-[22px] text-ink";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-[12px] leading-[18px] text-danger">
      {message}
    </p>
  );
}

/**
 * The checkout form. The card number and security code inputs have no `name`,
 * so the browser never sends them: only the brand, last four digits and
 * expiry go to the server, through the hidden fields below.
 */
export function CheckoutForm({ invoiceId, totalLabel, testMode, defaultEmail }: Props) {
  const [state, action, pending] = useActionState(payInvoiceAction.bind(null, invoiceId), undefined);
  const [method, setMethod] = useState<PaymentMethod>((state?.values?.method as PaymentMethod) ?? "card");
  const [card, setCard] = useState<CardInput>({
    name: state?.values?.cardName ?? "",
    number: "",
    expiry: "",
    cvc: "",
    postalCode: state?.values?.postalCode ?? "",
  });
  const [email, setEmail] = useState(state?.values?.receiptEmail ?? defaultEmail);
  const [errors, setErrors] = useState<CardErrors & { email?: string }>({});

  const brand = detectCardBrand(card.number);
  const summary = summarizeCard(card);
  const serverErrors = state?.fieldErrors ?? {};

  function update<K extends keyof CardInput>(key: K, value: string) {
    setCard((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const next: CardErrors & { email?: string } = method === "card" ? validateCard(card) : {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email for your receipt";
    if (Object.values(next).some(Boolean)) {
      event.preventDefault();
      setErrors(next);
      const first = Object.keys(next)[0];
      document.getElementById(`pay-${first}`)?.focus();
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="flex w-full flex-col">
      <input type="hidden" name="method" value={method} />
      {method === "card" && summary && (
        <>
          <input type="hidden" name="cardBrand" value={summary.brand} />
          <input type="hidden" name="cardLast4" value={summary.last4} />
          <input type="hidden" name="cardExpMonth" value={summary.expMonth} />
          <input type="hidden" name="cardExpYear" value={summary.expYear} />
        </>
      )}

      {testMode && (
        <p className="mb-[24px] flex items-start gap-[10px] rounded-[10px] bg-teal-surface px-[14px] py-[11px] text-[12px] leading-[18px] text-teal">
          <FlaskConical size={16} strokeWidth={1.75} className="mt-[1px] shrink-0" />
          <span>
            Test mode: nothing is charged. Use card <strong className="font-semibold">4242 4242 4242 4242</strong> with
            any future date and any 3-digit code. A card ending in 0002 is declined.
          </span>
        </p>
      )}

      <fieldset>
        <legend className="text-[17px] leading-[24px] font-semibold text-ink">Payment method</legend>
        <div className="mt-[16px] grid grid-cols-2 gap-[16px] sm:grid-cols-4">
          {PAYMENT_METHODS.map((value) => {
            const selected = method === value;
            return (
              <label
                key={value}
                className={`relative flex h-[84px] cursor-pointer flex-col justify-between rounded-[10px] px-[13px] py-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action ${
                  selected ? "border-[1.5px] border-action bg-selected" : "border border-line bg-white hover:bg-subtle"
                }`}
              >
                <input
                  type="radio"
                  name="methodChoice"
                  value={value}
                  checked={selected}
                  onChange={() => setMethod(value)}
                  className="sr-only"
                />
                <span className="pr-[22px] text-[16px] leading-[22px] font-semibold text-ink">{PAYMENT_METHOD_LABELS[value].name}</span>
                <span className="text-[12px] leading-[18px] text-body">{PAYMENT_METHOD_LABELS[value].hint}</span>
                <span
                  aria-hidden
                  className={`absolute top-[11px] right-[16px] flex size-[14px] items-center justify-center rounded-full border ${
                    selected ? "border-action" : "border-[#c4ccc7]"
                  }`}
                >
                  {selected && <span className="size-[6px] rounded-full bg-action" />}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {method === "card" ? (
        <div className="mt-[28px] flex flex-col gap-[16px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Card details</h2>

          <div className="flex flex-col gap-[8px]">
            <label htmlFor="pay-name" className={label}>
              Name on card
            </label>
            <div className={box(errors.name ?? serverErrors.cardName)}>
              <input
                id="pay-name"
                name="cardName"
                autoComplete="cc-name"
                placeholder="Full name as shown on card"
                value={card.name}
                onChange={(e) => update("name", e.target.value)}
                maxLength={120}
                className={input}
              />
            </div>
            <FieldError message={errors.name ?? serverErrors.cardName} />
          </div>

          <div className="flex flex-col gap-[8px]">
            <label htmlFor="pay-number" className={label}>
              Card number
            </label>
            <div className={box(errors.number)}>
              <input
                id="pay-number"
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder="1234  5678  9012  3456"
                value={formatCardNumber(card.number)}
                onChange={(e) => update("number", digitsOnly(e.target.value).slice(0, 16))}
                aria-invalid={Boolean(errors.number)}
                className={`${input} tracking-[0.5px]`}
              />
              <span className="shrink-0 text-[13px] leading-[20px] font-medium text-ink sm:hidden">{brand === "visa" ? "VISA" : brand === "mastercard" ? "Mastercard" : ""}</span>
              <span className="shrink-0 text-[13px] leading-[20px] font-medium whitespace-pre max-sm:hidden" aria-label={brand ? `Detected ${brand}` : "Visa or Mastercard"}>
                <span className={brand === "mastercard" ? "text-muted/50" : "text-ink"}>VISA</span>
                <span className="text-muted">{"   /   "}</span>
                <span className={brand === "visa" ? "text-muted/50" : "text-ink"}>Mastercard</span>
              </span>
            </div>
            <FieldError message={errors.number} />
          </div>

          <div className="grid grid-cols-2 gap-[16px] sm:grid-cols-3 sm:gap-[24px]">
            <div className="flex flex-col gap-[8px]">
              <label htmlFor="pay-expiry" className={label}>
                Expiry date
              </label>
              <div className={box(errors.expiry)}>
                <input
                  id="pay-expiry"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  placeholder="MM / YY"
                  value={formatExpiry(card.expiry)}
                  onChange={(e) => update("expiry", digitsOnly(e.target.value).slice(0, 4))}
                  aria-invalid={Boolean(errors.expiry)}
                  className={input}
                />
              </div>
              <FieldError message={errors.expiry} />
            </div>
            <div className="flex flex-col gap-[8px]">
              <label htmlFor="pay-cvc" className={label}>
                Security code
              </label>
              <div className={box(errors.cvc)}>
                <input
                  id="pay-cvc"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  placeholder="CVC"
                  type="password"
                  value={card.cvc}
                  onChange={(e) => update("cvc", digitsOnly(e.target.value).slice(0, 3))}
                  aria-invalid={Boolean(errors.cvc)}
                  className={input}
                />
              </div>
              <FieldError message={errors.cvc} />
            </div>
            <div className="col-span-2 flex flex-col gap-[8px] sm:col-span-1">
              <label htmlFor="pay-postalCode" className={label}>
                Billing ZIP / postal code
              </label>
              <div className={box(errors.postalCode ?? serverErrors.postalCode)}>
                <input
                  id="pay-postalCode"
                  name="postalCode"
                  autoComplete="postal-code"
                  placeholder="ZIP / postal code"
                  value={card.postalCode}
                  onChange={(e) => update("postalCode", e.target.value.slice(0, 10))}
                  className={input}
                />
              </div>
              <FieldError message={errors.postalCode ?? serverErrors.postalCode} />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-[28px] flex flex-col gap-[8px] rounded-[10px] border border-line bg-subtle px-[16px] py-[14px]">
          <p className="text-[14px] leading-[20px] font-medium text-ink">{PAYMENT_METHOD_LABELS[method].name}</p>
          <p className="text-[13px] leading-[20px] text-body">
            {testMode
              ? `In test mode ${PAYMENT_METHOD_LABELS[method].name} is simulated: no wallet or account opens, and the payment is recorded as a test.`
              : `You'll confirm the payment with ${PAYMENT_METHOD_LABELS[method].name} after selecting Pay.`}
          </p>
          <input type="hidden" name="cardName" value="" />
          <input type="hidden" name="postalCode" value="" />
        </div>
      )}

      <div className="mt-[16px] flex flex-col gap-[8px]">
        <label htmlFor="pay-email" className={label}>
          Email for receipt
        </label>
        <div className={box(errors.email ?? serverErrors.receiptEmail)}>
          <input
            id="pay-email"
            name="receiptEmail"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            className={input}
          />
        </div>
        <p
          role={errors.email ?? serverErrors.receiptEmail ? "alert" : undefined}
          className={`text-[12px] leading-[18px] ${errors.email ?? serverErrors.receiptEmail ? "text-danger" : "text-body"}`}
        >
          {errors.email ?? serverErrors.receiptEmail ?? "A payment receipt will be sent to this email address."}
        </p>
      </div>

      <div className="mt-[26px] flex flex-col gap-[14px]">
        <FormError message={state?.error ?? serverErrors.card} />
        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] w-full items-center justify-center rounded-[8px] bg-action px-[16px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-70"
        >
          {pending ? "Processing payment…" : `Pay ${totalLabel}`}
        </button>
        <p className="flex items-center gap-[7px] text-[12px] leading-[18px] text-body">
          <LockKeyhole size={13} strokeWidth={1.75} className="shrink-0" />
          Your payment details are encrypted and kept private.
        </p>
      </div>
    </form>
  );
}
