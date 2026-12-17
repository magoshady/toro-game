import { describe, it, expect } from "vitest";
import { BRAND } from "@/lib/brand";

describe("smoke", () => {
  it("exposes the brand palette", () => {
    expect(BRAND.celeste).toBe("#75aadb");
  });
});
