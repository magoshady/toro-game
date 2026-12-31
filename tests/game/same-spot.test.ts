import { describe, it, expect } from "vitest";
import { distanceMetres, sameSpot } from "@/lib/game/identities";
import { evaluateMetadata } from "@/lib/judge/metadata";

const at = (lat: number | null, lng: number | null, iso: string) => ({ lat, lng, takenAtUtc: new Date(iso) });

describe("sameSpot", () => {
  it("groups photos a few metres and seconds apart (three players at one party)", () => {
    expect(sameSpot(at(-35.83031, 150.21907, "2026-12-31T13:00:02Z"), at(-35.830307, 150.21902, "2026-12-31T13:00:33Z"))).toBe(true);
  });
  it("keeps photos apart when they are more than 100 m apart", () => {
    expect(distanceMetres(-35.8303, 150.2190, -35.8303, 150.2210)).toBeGreaterThan(100);
    expect(sameSpot(at(-35.8303, 150.2190, "2027-01-01T00:00:00Z"), at(-35.8303, 150.2210, "2027-01-01T00:01:00Z"))).toBe(false);
  });
  it("keeps photos apart when they are more than 15 minutes apart", () => {
    expect(sameSpot(at(-35.8303, 150.2190, "2027-01-01T00:00:00Z"), at(-35.8303, 150.2190, "2027-01-01T00:16:00Z"))).toBe(false);
  });
  it("never groups a photo with no location", () => {
    expect(sameSpot(at(null, null, "2027-01-01T00:00:00Z"), at(-35.8303, 150.2190, "2027-01-01T00:00:00Z"))).toBe(false);
    expect(sameSpot(at(NaN, NaN, "2027-01-01T00:00:00Z"), at(-35.8303, 150.2190, "2027-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("GPS block with no coordinates", () => {
  it("saves no location instead of NaN", () => {
    const r = evaluateMetadata(
      { Make: "samsung", Model: "Galaxy S24+", DateTimeOriginal: "2027:01:01 00:00:16", OffsetTimeOriginal: "+11:00", GPSAltitudeRef: 0, latitude: NaN, longitude: NaN },
      { playerKnownModels: [] },
    );
    expect(r).toMatchObject({ ok: true, lat: null, lng: null });
  });
});
