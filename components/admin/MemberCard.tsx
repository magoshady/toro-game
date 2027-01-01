import { formatSydney } from "@/lib/time";
import { MapLink } from "./MapLink";
import { MediaThumb } from "../MediaThumb";
import type { Submission } from "@/lib/db/schema";
import { ActionForm } from "./ActionForm";
import { PointsSelect } from "./SightingFields";
import { setPointsAction } from "@/app/admin/actions";
import { describeFlag, isTamperFlag, legacyFlags, type Checks } from "@/lib/game/tamper";

/**
 * One photo in the admin screens. On a phone it is a row (small thumbnail beside the facts, actions full
 * width underneath) so a list stays readable; from the sm breakpoint up it is the usual card.
 */
export function MemberCard({ s, who, highlight, outscored, children }: { s: Submission; who: string; highlight?: boolean; outscored?: boolean; children?: React.ReactNode }) {
  const thumb = (
    <MediaThumb id={s.id} media={s.media === "video" ? "video" : undefined} durationS={s.durationS}
      sizes="(min-width: 768px) 25vw, (min-width: 640px) 50vw, 112px" className="rounded-lg sm:rounded-none" />
  );
  return (
    <div className={`min-w-0 rounded-xl bg-white overflow-hidden shadow-sm flex flex-col ${highlight ? "ring-4 ring-alb-gold" : ""}`}>
      <div className="flex gap-3 p-3 sm:p-0 sm:flex-col sm:gap-0">
        <div className="w-28 shrink-0 sm:w-full">
          {s.media === "video" ? thumb : (
            <a href={`/api/photos/${s.id}?v=original`} target="_blank" rel="noreferrer" className="block">{thumb}</a>
          )}
        </div>
        <div className="min-w-0 flex-1 text-sm flex flex-col gap-1 sm:px-3 sm:pt-3 break-words">
        <div className="flex items-center justify-between gap-2">
          <strong className="truncate">{who}</strong>
          {s.status === "accepted" && (outscored
            ? <span className="shrink-0 font-display text-xl rounded-full bg-black/10 px-2 leading-tight" title="An earlier photo of the same thing got the points">0 PTS</span>
            : <span className="shrink-0 font-display text-xl rounded-full bg-alb-gold px-2 leading-tight">{s.points ?? 1} PTS</span>)}
        </div>
        <span>{s.takenAtUtc ? `${formatSydney(s.takenAtUtc)} Sydney` : "no time"}</span>
        {s.takenAtUtc && <span className="text-xs text-black/50">{new Date(s.takenAtUtc).toISOString().replace("T", " ").slice(0, 19)} UTC</span>}
        <span className="text-xs">{s.metadata?._capture === "in_app_camera" ? "📸 Taken with the game's camera" : ([s.make, s.model].filter(Boolean).join(" ") || "unknown camera")}</span>
        <span className="text-xs"><MapLink lat={s.lat} lng={s.lng} /> <LocationSource meta={s.metadata} /></span>
        <Flags s={s} />
        </div>
      </div>
      <div className="px-3 pb-3 sm:pt-1 text-sm flex flex-col gap-1.5 break-words">
        {s.status === "accepted" && (
          <ActionForm action={setPointsAction} className="flex flex-wrap gap-2 items-center">
            <input type="hidden" name="submissionId" value={s.id} />
            <PointsSelect points={s.points ?? undefined} className="h-10 sm:h-8 rounded-lg border border-black/15 px-2 text-sm bg-white" />
            <button className="h-10 sm:h-8 rounded-lg border border-alb-navy/30 px-3 text-sm font-semibold active:scale-95 transition">Set points</button>
          </ActionForm>
        )}
        <p className="text-xs text-black/60">AI: {s.reason}</p>
        {s.aiResult && <AiDetails ai={s.aiResult} />}
        {s.metadata && <FileMetadata meta={s.metadata} />}
        {children}
      </div>
    </div>
  );
}

/**
 * The photo's flags in plain words. Signs of edited data (red) are what hold a camera-roll photo for your check.
 * Photos sent before the checks existed show what can still be read from their saved data (grey, never held).
 */
function Flags({ s }: { s: Submission }) {
  const checks = s.metadata?._checks as Partial<Checks> | undefined;
  const flags = s.flags ?? [];
  const legacy = checks ? null : legacyFlags(s);
  if (flags.length === 0 && !legacy?.flags.length) return null;
  return (
    <ul className="text-xs flex flex-col gap-0.5">
      {flags.map((f) => (
        <li key={f} className={isTamperFlag(f) || f === "held_for_review" ? "text-alb-red font-semibold" : "text-alb-red"}>⚑ {describeFlag(f, checks)}</li>
      ))}
      {legacy?.flags.filter((f) => !flags.includes(f)).map((f) => (
        <li key={f} className="text-black/50" title="Sent before these checks, so shown only">⚑ {describeFlag(f, legacy.checks)} (older photo, shown only)</li>
      ))}
    </ul>
  );
}

/** Where the location came from: the photo's own GPS, or the phone's location when it was sent. */
function LocationSource({ meta }: { meta: Record<string, unknown> | null }) {
  const loc = meta?._location as { source?: string | null; device?: { accuracyM?: number } | string; ignored?: string } | undefined;
  if (!loc) return null;
  const acc = typeof loc.device === "object" && loc.device?.accuracyM != null ? ` ±${loc.device.accuracyM} m` : "";
  if (loc.source === "file") return <span className="text-black/40">(from photo)</span>;
  if (loc.source === "device") return <span className="text-black/40">(phone location when sent{acc})</span>;
  if (loc.ignored) return <span className="text-black/40">(phone location not used: {loc.ignored})</span>;
  if (loc.device === "none") return <span className="text-black/40">(phone gave no location)</span>;
  return null;
}

function AiDetails({ ai }: { ai: Record<string, unknown> }) {
  const r = ai as { counts?: boolean; kind?: string; identity?: string; matches_existing?: string | null; points?: number; confidence?: number; flags?: Record<string, boolean> };
  const raised = Object.entries(r.flags ?? {}).filter(([, v]) => v).map(([k]) => k.replaceAll("_", " "));
  return (
    <details className="text-xs text-black/60">
      <summary className="cursor-pointer py-1.5">AI details</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2">
        <dt>Counts?</dt><dd>{r.counts ? "yes" : "no"}</dd>
        <dt>AI points</dt><dd>{r.points ?? "—"}</dd>
        <dt>Kind</dt><dd>{r.kind}</dd>
        <dt>Identified as</dt><dd>{r.identity}</dd>
        {r.matches_existing && (<><dt>Matched group</dt><dd>{r.matches_existing}</dd></>)}
        <dt>Confidence</dt><dd>{typeof r.confidence === "number" ? `${Math.round(r.confidence * 100)}%` : "—"}</dd>
        <dt>Flags</dt><dd>{raised.length ? raised.join(", ") : "none"}</dd>
      </dl>
    </details>
  );
}

const HIDDEN_META = /^(_|thumbnail|MakerNote|ImageWidth|ImageHeight|ExifImage|ComponentsConfiguration|FlashpixVersion|ExifVersion|SceneType|PrintIM)/;

function FileMetadata({ meta }: { meta: Record<string, unknown> }) {
  const rows = Object.entries(meta)
    .filter(([k, v]) => !HIDDEN_META.test(k) && v != null && typeof v !== "object")
    .slice(0, 60);
  return (
    <details className="text-xs text-black/60">
      <summary className="cursor-pointer py-1.5">File metadata ({rows.length})</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 break-all">
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-black/40">{k}</dt><dd>{String(v)}</dd></div>
        ))}
      </dl>
    </details>
  );
}
