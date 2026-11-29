import { describe, it, expect } from "vitest";
import { BRAND } from "@/lib/brand";

describe("smoke", () => {
  it("exposes the brand palette", () => {
    expect(BRAND.neon).toBe("#5fe36b");
  });
});
