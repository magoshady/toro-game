import { describe, it, expect } from "vitest";
import { locationCheck, timeCheck, editTraces, deviceCheck, shouldHold, collectChecks, legacyFlags } from "@/lib/game/tamper";
import { suggestWinner } from "@/lib/game/identities";

const at = (iso: string) => new Date(iso);
const fix = (lat: number, lng: number, iso: string, accuracyM = 20) => ({ lat, lng, accuracyM, at: iso });

describe("locationCheck", () => {
  it("flags photo GPS far from the phone sent at the same moment", () => {
    const r = locationCheck({ lat: -33.87, lng: 151.21 }, at("2027-03-01T01:00:00Z"), fix(-33.70, 150.95, "2027-03-01T01:01:00Z"));
    expect(r.flag).toBe(true);
    expect(r.distanceKm).toBeGreaterThan(25);
  });
  it("allows about 60 km/h of travel between taking and sending", () => {
    // ~30 km away, sent 40 minutes later: 2 km + 40 km allowance
    expect(locationCheck({ lat: -33.87, lng: 151.21 }, at("2027-03-01T01:00:00Z"), fix(-33.70, 150.95, "2027-03-01T01:40:00Z")).flag).toBe(false);
  });
  it("needs both the photo's GPS and a precise phone fix", () => {
    expect(locationCheck({ lat: null, lng: null }, at("2027-03-01T01:00:00Z"), fix(-33.7, 150.9, "2027-03-01T01:00:00Z")).flag).toBe(false);
    expect(locationCheck({ lat: -33.87, lng: 151.21 }, at("2027-03-01T01:00:00Z"), fix(-33.7, 150.9, "2027-03-01T01:00:00Z", 5000)).flag).toBe(false);
  });
});

describe("timeCheck", () => {
  const sent = at("2027-03-01T10:00:00Z");
  it("flags camera-roll photos over 3 h old and caps their head start at 3 h", () => {
    const r = timeCheck(at("2027-03-01T05:00:00Z"), sent, false);
    expect(r.flags).toEqual(["old_photo"]);
    expect(r.rankAt?.toISOString()).toBe("2027-03-01T07:00:00.000Z");
  });
  it("keeps a recent camera-roll date as is", () => {
    const r = timeCheck(at("2027-03-01T09:00:00Z"), sent, false);
    expect(r.flags).toEqual([]);
    expect(r.rankAt?.toISOString()).toBe("2027-03-01T09:00:00.000Z");
  });
  it("flags a date after it was sent", () => expect(timeCheck(at("2027-03-01T11:00:00Z"), sent, false).flags).toEqual(["future_time"]));
  it("never flags or moves a game-camera shot", () => {
    const r = timeCheck(at("2027-03-01T05:00:00Z"), sent, true);
    expect(r.flags).toEqual([]);
    expect(r.rankAt?.toISOString()).toBe("2027-03-01T05:00:00.000Z");
  });
});

describe("editTraces", () => {
  const base = { Make: "Apple", Model: "iPhone 15", DateTimeOriginal: "2027:03:01 10:00:00", CreateDate: "2027:03:01 10:00:00", ModifyDate: "2027:03:01 10:00:00" };
  it("passes an untouched iPhone photo", () => expect(editTraces({ ...base, Software: "18.2" }).flags).toEqual([]));
  it("flags metadata editors and desktop edit history", () => {
    expect(editTraces({ ...base, Software: "Exif Editor 3.1" })).toMatchObject({ flags: ["edit_app"], tool: "Exif Editor 3.1" });
    expect(editTraces({ ...base, History: "saved" }).flags).toEqual(["edit_app"]);
  });
  it("flags a date taken that disagrees with the file's other dates", () => {
    expect(editTraces({ ...base, DateTimeOriginal: "2027:02:28 10:00:00" }).flags).toEqual(["date_changed"]);
  });
  it("flags a date taken that disagrees with the GPS clock", () => {
    const r = editTraces({ DateTimeOriginal: "2027:03:01 10:00:00", OffsetTimeOriginal: "+11:00", GPSDateStamp: "2027:03:01", GPSTimeStamp: [5, 0, 0] });
    expect(r.flags).toEqual(["gps_time_mismatch"]);
    const ok = editTraces({ DateTimeOriginal: "2027:03:01 10:00:00", OffsetTimeOriginal: "+11:00", GPSDateStamp: "2027:02:28", GPSTimeStamp: [23, 0, 5] });
    expect(ok.flags).toEqual([]);
  });
});

describe("deviceCheck", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
  const samsung = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
  it("flags a Samsung photo sent from an iPhone, and the reverse", () => {
    expect(deviceCheck("samsung", iphone)).toEqual(["camera_mismatch"]);
    expect(deviceCheck("Apple", samsung)).toEqual(["camera_mismatch"]);
  });
  it("is fine when they match or the browser hides the model", () => {
    expect(deviceCheck("Apple", iphone)).toEqual([]);
    expect(deviceCheck("samsung", samsung)).toEqual([]);
    expect(deviceCheck("Xiaomi", "Mozilla/5.0 (Linux; Android 10; K) Chrome/131.0 Mobile Safari/537.36")).toEqual([]);
  });
  it("flags Windows but not a Mac (could be an iPad)", () => {
    expect(deviceCheck("Apple", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0")).toEqual(["sent_from_computer"]);
    expect(deviceCheck("Apple", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15")).toEqual([]);
  });
});

describe("shouldHold + collectChecks", () => {
  it("holds camera-roll photos with a tamper flag, never game-camera shots", () => {
    expect(shouldHold(["old_photo"], {})).toBe(true);
    expect(shouldHold(["old_photo"], { _capture: "in_app_camera" })).toBe(false);
    expect(shouldHold(["new_device_for_player"], {})).toBe(false);
  });
  it("puts all signs together", () => {
    const c = collectChecks({
      tags: { DateTimeOriginal: "2027:03:01 01:00:00", Software: "ExifTool 12" }, make: "samsung", file: { lat: -33.87, lng: 151.21 },
      takenAtUtc: at("2027-03-01T01:00:00Z"), fix: fix(-37.81, 144.96, "2027-03-01T05:00:00Z"), receivedAt: at("2027-03-01T05:00:00Z"),
      trusted: false, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)",
      dup: { flag: "same_image_as_rejected", id: 7, who: "tiara", rejected: true },
    });
    expect(c.flags.sort()).toEqual(["camera_mismatch", "edit_app", "far_from_phone", "old_photo", "same_image_as_rejected"]);
    expect(c.rankAt).toBe("2027-03-01T02:00:00.000Z");
  });
});

describe("legacyFlags", () => {
  it("reads what it can from older photos", () => {
    const r = legacyFlags({ metadata: { Software: "Exif Editor" }, takenAtUtc: at("2027-01-01T00:00:00Z"), createdAt: at("2027-01-01T08:00:00Z") });
    expect(r.flags).toEqual(["old_photo", "edit_app"]);
  });
});

describe("suggestWinner trust clash", () => {
  const c = (id: number, user: number, iso: string, trusted: boolean, checked = true) => ({ submissionId: id, userId: user, takenAtUtc: at(iso), trusted, checked });
  it("leaves it to the admin when a camera-roll photo is just ahead of another player's game-camera shot", () => {
    expect(suggestWinner([c(1, 10, "2027-03-01T10:00:00Z", false), c(2, 11, "2027-03-01T10:05:00Z", true)])).toEqual({ winner: null, tie: false, clash: true });
  });
  it("lets a game-camera shot win outright when it is first", () => {
    const cands = [c(1, 10, "2027-03-01T10:06:00Z", false), c(2, 11, "2027-03-01T10:05:00Z", true)];
    expect(suggestWinner(cands).winner).toBe(cands[1]);
  });
  it("doesn't clash for older photos or the same player", () => {
    expect(suggestWinner([c(1, 10, "2027-03-01T10:00:00Z", false, false), c(2, 11, "2027-03-01T10:05:00Z", true)]).winner?.submissionId).toBe(1);
    expect(suggestWinner([c(1, 10, "2027-03-01T10:00:00Z", false), c(2, 10, "2027-03-01T10:05:00Z", true)]).winner?.submissionId).toBe(1);
  });
});
