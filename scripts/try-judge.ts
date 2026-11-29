import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });
import fs from "node:fs";
import { preparePreview } from "../lib/judge/prepare";
import { judgePhoto } from "../lib/judge/ai";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: npx tsx scripts/try-judge.ts <photo>");
  const preview = await preparePreview(fs.readFileSync(file));
  console.log(JSON.stringify(await judgePhoto(preview, []), null, 2));
}

main();
