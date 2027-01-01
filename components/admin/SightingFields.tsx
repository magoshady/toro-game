const field = "rounded-lg border border-black/15 px-2 h-11 sm:h-9 text-sm bg-white w-full min-w-0";

/** Label + kind + points inputs used when the admin accepts a sighting (review, rejected, appeals). */
export function SightingFields({ label, kind, points, required }: { label?: string; kind?: string; points?: number; required?: boolean }) {
  return (
    <>
      <input name="label" defaultValue={label ?? ""} required={required} placeholder="What is it? e.g. Messi World Cup mural, Bondi" className={field} />
      <div className="flex gap-2 min-w-0">
        <select name="kind" defaultValue={kind === "person" ? "person" : "thing"} className={field}>
          <option value="person">On a person (each scores)</option>
          <option value="thing">A thing (scores once)</option>
        </select>
        <PointsSelect points={points} />
      </div>
    </>
  );
}

export function PointsSelect({ points, className = field }: { points?: number; className?: string }) {
  const value = points != null && Number.isInteger(points) && points >= 0 && points <= 5 ? String(points) : "";
  return (
    <select name="points" defaultValue={value} className={`${className} !w-auto shrink-0`} aria-label="Points">
      <option value="">AI pts</option>
      {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} pt{n === 1 ? "" : "s"}</option>)}
    </select>
  );
}
