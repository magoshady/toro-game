/** Thumbnail for a photo or video submission. Videos show ▶ and open the original clip. */
export function MediaThumb({ id, media, durationS }: { id: number; media?: "photo" | "video"; durationS?: number | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={`/api/photos/${id}`} alt="" loading="lazy" className="aspect-square w-full object-cover bg-black/5" />;
  if (media !== "video") return img;
  return (
    <a href={`/api/photos/${id}?v=original`} target="_blank" rel="noreferrer" className="relative block group" aria-label="Play video">
      {img}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="h-14 w-14 rounded-full bg-black/60 text-white text-2xl flex items-center justify-center group-active:scale-95 transition">▶</span>
      </span>
      {durationS != null && (
        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 text-xs text-white tabular-nums">
          {Math.floor(durationS / 60)}:{String(Math.round(durationS % 60)).padStart(2, "0")}
        </span>
      )}
    </a>
  );
}
