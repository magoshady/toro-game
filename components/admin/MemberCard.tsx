import { formatSydney } from "@/lib/time";
import { MapLink } from "./MapLink";
import type { Submission } from "@/lib/db/schema";

export function MemberCard({ s, who, highlight, children }: { s: Submission; who: string; highlight?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`rounded-xl bg-white overflow-hidden shadow-sm flex flex-col ${highlight ? "ring-4 ring-toro-neon" : ""}`}>
      <a href={`/api/photos/${s.id}?v=original`} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/photos/${s.id}`} alt="" loading="lazy" className="aspect-square w-full object-cover bg-black/5" />
      </a>
      <div className="p-3 text-sm flex flex-col gap-1">
        <strong>{who}</strong>
        <span>{formatSydney(s.takenAtUtc)} Sydney</span>
        <span className="text-xs text-black/50">{s.takenAtUtc ? new Date(s.takenAtUtc).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "no time"}</span>
        <span className="text-xs">{s.make} {s.model}</span>
        <span className="text-xs"><MapLink lat={s.lat} lng={s.lng} /></span>
        {s.flags.length > 0 && <span className="text-xs text-toro-rec">⚑ {s.flags.join(", ").replaceAll("_", " ")}</span>}
        <p className="text-xs text-black/60">AI: {s.reason}</p>
        {children}
      </div>
    </div>
  );
}
