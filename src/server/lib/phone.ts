import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

/**
 * Normalises user input to E.164 (e.g. "+923001234567"). Returns null when the
 * number is not a valid, dialable number. `defaultCountry` is used when the
 * input has no international prefix.
 */
export function normalizePhone(
  input: string,
  defaultCountry?: string | null,
): { e164: string; country?: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parsed = parsePhoneNumberFromString(
    trimmed,
    (defaultCountry?.toUpperCase() as CountryCode | undefined) ?? undefined,
  );
  if (!parsed || !parsed.isValid()) return null;
  return { e164: parsed.number, country: parsed.country };
}

/** Meta's API wants digits only, without the leading "+". */
export const toWhatsAppId = (e164: string) => e164.replace(/^\+/, "");
