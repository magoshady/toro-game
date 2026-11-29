export function MapLink({ lat, lng }: { lat: number | null; lng: number | null }) {
  if (lat == null || lng == null) return <span className="text-black/40">no location</span>;
  return (
    <a className="underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}>
      📍 {lat.toFixed(4)}, {lng.toFixed(4)}
    </a>
  );
}
