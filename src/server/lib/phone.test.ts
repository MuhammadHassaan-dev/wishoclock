import { describe, expect, it } from "vitest";
import { normalizePhone, toWhatsAppId } from "./phone";

describe("normalizePhone", () => {
  it("accepts international format", () => {
    expect(normalizePhone("+92 300 1234567")?.e164).toBe("+923001234567");
    expect(normalizePhone("+1 (415) 555-2671")?.e164).toBe("+14155552671");
  });

  it("uses the default country for national numbers", () => {
    expect(normalizePhone("0300 1234567", "PK")?.e164).toBe("+923001234567");
    expect(normalizePhone("07911 123456", "GB")?.e164).toBe("+447911123456");
  });

  it("rejects garbage", () => {
    expect(normalizePhone("hello")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
  });

  it("strips the plus for WhatsApp ids", () => {
    expect(toWhatsAppId("+923001234567")).toBe("923001234567");
  });
});
