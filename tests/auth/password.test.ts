import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("password", () => {
  it("verifies the right password", async () => {
    expect(await verifyPassword("toro", await hashPassword("toro"))).toBe(true);
  });
  it("rejects the wrong password", async () => {
    expect(await verifyPassword("vaca", await hashPassword("toro"))).toBe(false);
  });
});
