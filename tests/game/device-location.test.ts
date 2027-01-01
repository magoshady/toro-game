import { describe, expect, it } from "vitest";
import { chooseLocation, parseDeviceFix } from "@/lib/game/device-location";

const now = new Date("2027-01-01T01:00:00Z");
const fix = { lat: -33.85, lng: 151.2, accuracyM: 12, at: "2027-01-01T00:59:30.000Z" };

describe("parseDeviceFix", () => {
  it("keeps a sane fix", () => expect(parseDeviceFix(fix, now)).toEqual(fix));
  it("drops junk, out-of-range and stale fixes", () => {
    expect(parseDeviceFix(null, now)).toBeNull();
    expect(parseDeviceFix({ ...fix, lat: 123 }, now)).toBeNull();
    expect(parseDeviceFix({ ...fix, lat: 0, lng: 0 }, now)).toBeNull();
    expect(parseDeviceFix({ ...fix, at: "2026-12-31T20:00:00Z" }, now)).toBeNull();
    expect(parseDeviceFix({ ...fix, at: "nope" }, now)).toBeNull();
  });
});

describe("chooseLocation", () => {
  const taken = new Date("2027-01-01T00:59:20Z");
  it("prefers the photo's own GPS", () => {
    expect(chooseLocation({ lat: -34, lng: 151 }, taken, fix)).toMatchObject({ lat: -34, lng: 151, source: "file" });
  });
  it("uses the phone's location for a fresh shot with no GPS", () => {
    expect(chooseLocation({ lat: null, lng: null }, taken, fix)).toMatchObject({ lat: -33.85, lng: 151.2, source: "device" });
  });
  it("ignores the phone's location for an older photo from the library", () => {
    const r = chooseLocation({ lat: null, lng: null }, new Date("2027-01-01T00:30:00Z"), fix);
    expect(r).toMatchObject({ lat: null, lng: null, source: null });
    expect(r.note.ignored).toBeTruthy();
  });
  it("ignores a vague fix", () => {
    expect(chooseLocation({ lat: null, lng: null }, taken, { ...fix, accuracyM: 5000 })).toMatchObject({ lat: null, source: null });
  });
  it("has nothing when the phone gave nothing", () => {
    expect(chooseLocation({ lat: null, lng: null }, taken, null)).toMatchObject({ lat: null, source: null, note: { device: "none" } });
  });
});
