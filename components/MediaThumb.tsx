/** Thumbnail widths the photo route will make. Keep in step with THUMB_WIDTHS in app/api/photos/[id]/route.ts. */
const WIDTHS = [320, 640, 960];

/**
 * Thumbnail for a photo or video submission. Videos show ▶ and open the original clip.
 * Loads a small WebP sized to the card (not the 1568px judged JPEG), so grids load fast on a phone.
 */
export function MediaThumb({
  id, media, durationS, sizes = "(min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw", className = "",
}: { id: number; media?: "photo" | "video"; durationS?: number | null; sizes?: string; className?: string }) {
  const src = (w: number) => `/api/photos/${id}?v=thumb&w=${w}`;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src(640)}
      srcSet={WIDTHS.map((w) => `${src(w)} ${w}w`).join(", ")}
      sizes={sizes}
      width={640}
      height={640}
      alt=""
      loading="lazy"
      decoding="async"
      className={`aspect-square w-full h-auto object-cover bg-black/5 ${className}`}
    />
  );
  if (media !== "video") return img;
  return (
    <a href={`/api/photos/${id}?v=original`} target="_blank" rel="noreferrer" className="relative block group" aria-label="Play video">
      {img}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-black/60 text-white text-xl sm:text-2xl flex items-center justify-center group-active:scale-95 transition">▶</span>
      </span>
      {durationS != null && (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 text-xs text-white tabular-nums">
          {Math.floor(durationS / 60)}:{String(Math.round(durationS % 60)).padStart(2, "0")}
        </span>
      )}
    </a>
  );
}
