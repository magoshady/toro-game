import { formatSydney } from "@/lib/time";
import { MapLink } from "./MapLink";
import { MediaThumb } from "../MediaThumb";
import type { Submission } from "@/lib/db/schema";
import { ActionForm } from "./ActionForm";
import { PointsSelect } from "./SightingFields";
import { setPointsAction } from "@/app/admin/actions";

export function MemberCard({ s, who, highlight, children }: { s: Submission; who: string; highlight?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`rounded-xl bg-white overflow-hidden shadow-sm flex flex-col ${highlight ? "ring-4 ring-alb-gold" : ""}`}>
      {s.media === "video" ? (
        <MediaThumb id={s.id} media="video" durationS={s.durationS} />
      ) : (
        <a href={`/api/photos/${s.id}?v=original`} target="_blank" rel="noreferrer">
          <MediaThumb id={s.id} />
        </a>
      )}
      <div className="p-3 text-sm flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <strong>{who}</strong>
          {s.status === "accepted" && <span className="font-display text-xl rounded-full bg-alb-gold px-2 leading-tight">{s.points ?? 1} PTS</span>}
        </div>
        {s.status === "accepted" && (
          <ActionForm action={setPointsAction} className="flex gap-1 items-center text-xs">
            <input type="hidden" name="submissionId" value={s.id} />
            <PointsSelect points={s.points ?? undefined} className="rounded border border-black/15 px-1 py-0.5 text-xs bg-white" />
            <button className="underline">Set points</button>
          </ActionForm>
        )}
        <span>{formatSydney(s.takenAtUtc)} Sydney</span>
        <span className="text-xs text-black/50">{s.takenAtUtc ? new Date(s.takenAtUtc).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "no time"}</span>
        <span className="text-xs">{s.metadata?._capture === "in_app_camera" ? "📸 Taken with the game's camera" : `${s.make} ${s.model}`}</span>
        <span className="text-xs"><MapLink lat={s.lat} lng={s.lng} /> <LocationSource meta={s.metadata} /></span>
        {s.flags.length > 0 && <span className="text-xs text-alb-red">⚑ {s.flags.join(", ").replaceAll("_", " ")}</span>}
        <p className="text-xs text-black/60">AI: {s.reason}</p>
        {s.aiResult && <AiDetails ai={s.aiResult} />}
        {s.metadata && <FileMetadata meta={s.metadata} />}
        {children}
      </div>
    </div>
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
      <summary className="cursor-pointer">AI details</summary>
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
      <summary className="cursor-pointer">File metadata ({rows.length})</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 break-all">
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-black/40">{k}</dt><dd>{String(v)}</dd></div>
        ))}
      </dl>
    </details>
  );
}
