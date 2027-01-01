import { outcomeBadge, type Outcome } from "@/lib/game/outcome";
import type { Appeal } from "@/lib/db/schema";
import { formatSydney } from "@/lib/time";
import { AppealButton } from "./AppealButton";
import { MediaThumb } from "./MediaThumb";

const toneClass = { win: "bg-alb-gold text-alb-navy", lose: "bg-alb-red text-white", wait: "bg-amber-300 text-alb-navy" };

export function VerdictCard(props: {
  id: number; outcome: Outcome; reason: string; takenAtUtc: Date | null; label?: string | null; device?: string | null;
  appeal?: Pick<Appeal, "status" | "response"> | null; canAppeal?: boolean;
  media?: "photo" | "video"; durationS?: number | null;
}) {
  const { appeal } = props;
  return (
    <li className="min-w-0 rounded-xl bg-white shadow-sm overflow-hidden flex flex-col">
      <MediaThumb id={props.id} media={props.media} durationS={props.durationS} />
      <div className="p-3 flex flex-col gap-1.5 min-w-0 break-words">
        <span className={`self-start font-display text-lg px-3 py-0.5 rounded-full ${toneClass[props.outcome.tone]}`}>
          {outcomeBadge(props.outcome)}
        </span>
        {props.label && <span className="text-sm font-semibold">{props.label}</span>}
        <p className="text-sm text-black/70">{props.reason}</p>
        {props.outcome.note && <p className="text-sm text-black/70 italic">{props.outcome.note}</p>}
        <p className="text-xs text-black/40">
          {formatSydney(props.takenAtUtc)} {props.device ? `· ${props.device}` : ""}
        </p>
        {appeal ? (
          <div className="rounded-lg bg-black/5 p-2 text-sm">
            <strong>
              {appeal.status === "open" ? "⚖️ Appeal with the admin" : appeal.status === "upheld" ? "✅ Appeal upheld" : "❌ Appeal denied"}
            </strong>
            {appeal.response && <p className="text-black/70">{appeal.response}</p>}
          </div>
        ) : (
          props.canAppeal && props.outcome.label === "No point" && <AppealButton submissionId={props.id} />
        )}
      </div>
    </li>
  );
}
