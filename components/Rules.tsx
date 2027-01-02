const scale: [number, string, string][] = [
  [1, "Everyday", "An Argentina or Messi shirt anywhere in Sydney: a café, the beach, the street. A fan at a match or watch party."],
  [2, "A bit unusual", "A toddler or a grandma in an Argentina kit. Argentina stickers on a car. A rare retro kit."],
  [3, "Fun find", "An Argentina mural. An Argentina tattoo on an Argentine. A dog in an Argentina shirt. Argentina gear at the office or in church."],
  [4, "Very random", "An Argentina tattoo on someone clearly not Argentine. A Messi cut-out in a Chinese restaurant."],
  [5, "Nobody will believe it", "The Messi-kissing-the-World-Cup tattoo on a Chinese guy. A monk in an Argentina shirt."],
];

const notCounting: [string, string][] = [
  ["🇦🇷 No football link", "A plain Argentine flag on a building, tango, asado, mate, Malbec. It has to be about la Selección."],
  ["🩵 Wrong sky blue", "Uruguay, Man City, Napoli, Lazio, Guatemala, Racing… Sky blue isn't enough."],
  ["⚽ Club shirts", "Boca, River, Barcelona, PSG, Inter Miami. Messi in a club kit alone doesn't count; it's the national team only."],
  ["📱 Your own screens", "Snapping something off your phone, laptop or TV. Billboards, pub screens and projections out in the world do count."],
];

const photoRules: string[] = [
  "Taken with your own phone, in 2027 (date on the photo, local time).",
  "Upload the ORIGINAL from your camera roll. Photos saved from WhatsApp or other chats, downloads and screenshots lose their metadata and get rejected automatically.",
  "No editing apps (Photoshop, Lightroom, Snapseed, Canva…) and nothing AI-generated.",
  "We check the photo's metadata: phone make and model, date and time taken, and location if it has one.",
  "iPhone: in the photo picker tap Options → Location so the photo keeps where it was taken. It isn't required, but it helps if there's a tie.",
  "RAW / ProRAW (DNG) files can't be judged. Use normal photos.",
  "🎬 Videos count too: the original clip from your camera roll, recorded in 2027, up to 90 seconds (500 MB). The judge looks at stills from across the clip, so the sighting just needs to show clearly at some point. Celebrating is allowed. A video scores like a photo.",
];

export function Rules({ opensLabel, closesLabel }: { opensLabel: string; closesLabel: string }) {
  return (
    <details className="group rounded-2xl bg-white border border-alb-navy/10 shadow-sm open:shadow-md">
      <summary className="cursor-pointer list-none flex items-center justify-between gap-3 p-4">
        <span className="font-display text-3xl leading-none">📜 THE RULES</span>
        <span className="text-sm text-black/50 group-open:hidden">Tap to read</span>
        <span className="text-sm text-black/50 hidden group-open:inline">Hide</span>
      </summary>
      <div className="px-4 pb-5 flex flex-col gap-5 text-sm leading-relaxed">
        <section>
          <h3 className="font-display text-2xl">WHAT COUNTS</h3>
          <p>
            Anything to do with the <strong>Argentina national football team</strong> that you spot out in the real world: shirts and kits
            (new or retro), scarves and caps, the AFA crest and the three stars, Messi, Maradona, Dibu and the rest in Argentina colours,
            tattoos, murals, stickers, flags at a match or watch party, shops and signs themed on la Selección.
          </p>
        </section>

        <section>
          <h3 className="font-display text-2xl">THE MORE RANDOM, THE MORE POINTS</h3>
          <p className="mb-2">
            Every sighting that counts scores <strong>1 to 5 points</strong>. The AI judge looks at <strong>who</strong> (an Argentine fan
            or someone you&apos;d never expect), <strong>where</strong> (we live in Sydney, so Sydney itself is the baseline; odd places score more) and{" "}
            <strong>what</strong> (a shirt or a full-back tattoo), and explains its score.
          </p>
          <ol className="flex flex-col gap-1.5">
            {scale.map(([n, title, text]) => (
              <li key={n} className="flex gap-3 items-start rounded-lg bg-alb-celeste/10 p-2">
                <span className="font-display text-3xl leading-none w-8 text-center text-alb-navy">{n}</span>
                <span><strong>{title}.</strong> {text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h3 className="font-display text-2xl">REPEATS</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1">
            <li><strong>People:</strong> every person is their own sighting. Two different strangers in Argentina shirts both score.</li>
            <li><strong>Things:</strong> the same mural, sign, statue or shop display scores once for the whole group. It goes to whoever <em>took</em> the photo first (time on the photo, not when you uploaded it).</li>
            <li>The same image twice (or re-saved) never scores twice.</li>
          </ul>
        </section>

        <section>
          <h3 className="font-display text-2xl">DOESN&apos;T COUNT</h3>
          <ul className="grid sm:grid-cols-2 gap-2">
            {notCounting.map(([title, text]) => (
              <li key={title} className="rounded-lg bg-black/5 p-2"><strong>{title}</strong><br />{text}</li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="font-display text-2xl">PHOTOS &amp; VIDEOS</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1">
            {photoRules.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </section>

        <section>
          <h3 className="font-display text-2xl">JUDGING</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1">
            <li>An AI judge checks every photo and video and <strong>always makes the call</strong>: points or no point, with the reason.</li>
            <li>The admin can change any score. Got <strong>NO POINT</strong> and think it&apos;s wrong? Hit <strong>APPEAL</strong> in My sightings.</li>
            <li>Uploads open <strong>{opensLabel}</strong> and close <strong>{closesLabel}</strong>. The Tally tab shows everyone&apos;s points as the game goes. Everyone&apos;s photos open when the results are announced.</li>
          </ul>
        </section>
      </div>
    </details>
  );
}
