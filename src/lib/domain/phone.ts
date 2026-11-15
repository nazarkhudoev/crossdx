export type Country = { code: string; name: string; dialCode: string; example: string };

export const COUNTRIES: readonly Country[] = [
  { code: "TJ", name: "Tajikistan", dialCode: "+992", example: "00 000 0000" },
  { code: "UZ", name: "Uzbekistan", dialCode: "+998", example: "00 000 0000" },
  { code: "KZ", name: "Kazakhstan", dialCode: "+7", example: "700 000 0000" },
  { code: "KG", name: "Kyrgyzstan", dialCode: "+996", example: "000 000 000" },
  { code: "TM", name: "Turkmenistan", dialCode: "+993", example: "00 000000" },
  { code: "RU", name: "Russia", dialCode: "+7", example: "900 000 0000" },
  { code: "TR", name: "Türkiye", dialCode: "+90", example: "500 000 0000" },
  { code: "AE", name: "United Arab Emirates", dialCode: "+971", example: "50 000 0000" },
  { code: "IN", name: "India", dialCode: "+91", example: "00000 00000" },
  { code: "DE", name: "Germany", dialCode: "+49", example: "1500 0000000" },
  { code: "GB", name: "United Kingdom", dialCode: "+44", example: "7000 000000" },
  { code: "US", name: "United States", dialCode: "+1", example: "000 000 0000" },
];

export const DEFAULT_COUNTRY = COUNTRIES[0]!;

/** Joins a dialing code and a typed national number into E.164 form. */
export function toE164(dialCode: string, national: string): string {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  return `${dialCode}${digits}`;
}

/** E.164: a plus sign, then 8 to 15 digits, not starting with zero. */
export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

/** "+992000000000" -> "+992 00 000 0000" when the country is known. */
export function formatPhone(phone: string): string {
  const country = [...COUNTRIES]
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => phone.startsWith(c.dialCode));
  if (!country) return phone;
  const rest = phone.slice(country.dialCode.length);
  const groups = rest.length > 7 ? [rest.slice(0, -7), rest.slice(-7, -4), rest.slice(-4)] : [rest];
  return `${country.dialCode} ${groups.filter(Boolean).join(" ")}`;
}
