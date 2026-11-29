// Fails the Vercel build if the ffmpeg binary wasn't downloaded (npm can skip install scripts),
// instead of letting every video upload fail at runtime.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";

const path = ffmpeg as unknown as string | null;
if (!path || !fs.existsSync(path)) {
  console.error(`check-ffmpeg: binary missing at ${path} — approve ffmpeg-static's install script (package.json "allowScripts").`);
  process.exit(process.env.VERCEL ? 1 : 0);
}
console.log("check-ffmpeg:", execFileSync(path, ["-version"]).toString().split("\n")[0]);
