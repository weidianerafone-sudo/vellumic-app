import { describe, expect, it } from "vitest";
import { cleanCode, groupSecret, isFullCode, mfaErrorKey } from "./mfa";

describe("mfa helpers", () => {
  it("cleans pasted codes", () => {
    expect(cleanCode("123 456")).toBe("123456");
    expect(cleanCode("12-34-56-78")).toBe("123456");
    expect(cleanCode("abc")).toBe("");
  });
  it("knows a full code", () => {
    expect(isFullCode("123456")).toBe(true);
    expect(isFullCode("12345")).toBe(false);
  });
  it("groups the secret", () => {
    expect(groupSecret("ABCDEFGHIJ")).toBe("ABCD EFGH IJ");
    expect(groupSecret("ABCD")).toBe("ABCD");
  });
  it("maps errors to friendly text", () => {
    expect(mfaErrorKey("Invalid TOTP code entered")).toMatch(/didn't work/);
    expect(mfaErrorKey("Challenge has expired")).toMatch(/expired/);
    expect(mfaErrorKey("Too many requests")).toMatch(/Too many/);
    expect(mfaErrorKey("MFA enroll is disabled for TOTP")).toMatch(/isn't switched on/);
    expect(mfaErrorKey(undefined)).toMatch(/went wrong/);
  });
});
