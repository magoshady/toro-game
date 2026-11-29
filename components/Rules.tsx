const notBulls: [string, string][] = [
  ["🐄 Cows", "Lots of cows have horns (Highland, Longhorn, Ankole…). Udders, a slimmer build and no nose ring give them away."],
  ["🦬 Highland cattle", "Shaggy coat, long horns ('Highland cows'): never a point in this game, live or on a magnet, toy or logo."],
  ["🐂 Steers & oxen", "Castrated males: big, often horned, but not bulls. Working oxen with yokes are steers."],
  ["🐃 Water buffalo", "Wide, swept-back ridged horns that curve down and back. Not a bull."],
  ["🦬 Bison", "Shaggy hump and beard. Even a 'bull bison' doesn't count."],
  ["🐂 Yaks", "Long skirt of hair down to the ground."],
  ["🐐 Goats, rams & sheep", "Curled or back-swept horns on a much smaller animal."],
  ["🦌 Deer, elk & moose", "Antlers (branched, shed every year), not horns."],
  ["🦏 Antelope, ibex, rhinos…", "Horned, but not cattle."],
];

const photoRules: string[] = [
  "Taken with your own phone, in 2026 (date on the photo, local time).",
  "Upload the ORIGINAL from your camera roll. Photos saved from WhatsApp or other chats, downloads and screenshots lose their metadata and get rejected automatically.",
  "No editing apps (Photoshop, Lightroom, Snapseed, Canva…) and nothing AI-generated.",
  "It has to be something you saw out in the world. Digital billboards, venue screens, projections and art installations count. Snapping a bull off your own phone, laptop or TV doesn't.",
  "We check the photo's metadata: phone make and model, date and time taken, and location if it has one.",
  "iPhone: in the photo picker tap Options → Location so the photo keeps where it was taken. It isn't required, but it helps if there's a tie.",
  "RAW / ProRAW (DNG) files can't be judged. Use normal photos.",
  "🎬 Videos count too: the original clip from your camera roll, recorded in 2026, up to 90 seconds (500 MB). The judge looks at stills from across the clip, so the bull just needs to show clearly at some point. Celebrating is allowed. A video scores like a photo: one point per bull.",
];

export function Rules({ closesLabel }: { closesLabel: string }) {
  return (
    <details className="group rounded-2xl bg-white border border-black/10 shadow-sm open:shadow-md">
      <summary className="cursor-pointer list-none flex items-center justify-between gap-3 p-4">
        <span className="font-display text-3xl leading-none">📜 THE RULES</span>
        <span className="text-sm text-black/50 group-open:hidden">Tap to read</span>
        <span className="text-sm text-black/50 hidden group-open:inline">Hide</span>
      </summary>
      <div className="px-4 pb-5 flex flex-col gap-5 text-sm leading-relaxed">
        <section>
          <h3 className="font-display text-2xl">1 POINT PER BULL</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1">
            <li><strong>Live bulls:</strong> every different photo of a real bull scores. The same image twice doesn&apos;t.</li>
            <li><strong>Logos &amp; brands:</strong> each brand scores once for the whole group. Osborne on a red shirt and on a blue shirt is the same bull, so only one point.</li>
            <li><strong>Words:</strong> &quot;TORO&quot;, &quot;TOROS&quot;, &quot;BULL&quot; or &quot;BULLS&quot; as a whole word, on a real sign or product. Each different business or product counts separately (El Toro Bar ≠ Toro beer). Bulldog, bulletin or Toronto don&apos;t count.</li>
            <li><strong>Art, statues &amp; objects:</strong> each different piece scores once.</li>
            <li><strong>Same bull, two players?</strong> The point goes to whoever <em>took</em> the photo first (time on the photo, not when you uploaded it). Disagree? Appeal.</li>
          </ul>
        </section>

        <section>
          <h3 className="font-display text-2xl">WHAT IS A BULL?</h3>
          <p>
            An adult male of domestic cattle that hasn&apos;t been castrated: fighting bulls (toros bravos), farm bulls, zebu and Brahman bulls.
            Look for a <strong>massive neck and shoulders</strong> (often a hump of muscle), a broad head, a heavy front end,
            a <strong>visible scrotum</strong>, and often a <strong>nose ring</strong>. Horns alone prove nothing: plenty of bulls are hornless,
            and plenty of cows have horns.
          </p>
          <p className="mt-2">
            <strong>Logos &amp; drawings</strong> are judged the same way: the AI awards the point when it&apos;s clearly a bull
            (a bull&apos;s build, a charging pose, a nose ring, or a known bull brand like Osborne, Red Bull, Chicago Bulls or Lamborghini).
            For a plain horned head the AI makes its best call. If you think it got it wrong, <strong>appeal</strong>.
          </p>
        </section>

        <section>
          <h3 className="font-display text-2xl">HORNS, BUT NOT A BULL</h3>
          <ul className="grid sm:grid-cols-2 gap-2">
            {notBulls.map(([title, text]) => (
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
            <li>An AI judge checks every photo and video and <strong>always makes the call</strong>: point or no point, with the reason.</li>
            <li>Got <strong>NO POINT</strong> and think it&apos;s wrong? Hit <strong>APPEAL</strong> in My photos and the admin will take a look.</li>
            <li>Uploads close <strong>{closesLabel}</strong>. The scoreboard stays secret until the results are announced.</li>
          </ul>
        </section>
      </div>
    </details>
  );
}
