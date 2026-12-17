import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { JUDGE_SYSTEM_PROMPT } from "./prompt";

export const JudgeSchema = z.object({
  counts: z.boolean(),
  kind: z.enum(["person", "thing", "none"]),
  identity: z.string(),
  matches_existing: z.string().nullable(),
  /** 1–5 for how random the sighting is; 0 when it doesn't count. */
  points: z.number(),
  flags: z.object({
    screen_photo: z.boolean(),
    screenshot: z.boolean(),
    ai_generated: z.boolean(),
    not_football: z.boolean(),
    ambiguous: z.boolean(),
  }),
  confidence: z.number(),
  reason: z.string(),
});

/** Same verdict, plus which still (0-based) shows the sighting best — used as the video's thumbnail. */
export const VideoJudgeSchema = JudgeSchema.extend({ best_frame: z.number() });

export type JudgeResult = z.infer<typeof JudgeSchema>;
export type VideoJudgeResult = z.infer<typeof VideoJudgeSchema>;
export type JudgeOutcome<R = JudgeResult> = { kind: "verdict"; result: R } | { kind: "needs_review"; why: string };

export const JUDGE_MODEL = "claude-opus-5-5";

/** 90s × (1 + 1 retry) stays inside the 300s function limit, so a slow API ends in needs_review, not a killed request. */
export const makeJudgeClient = () => new Anthropic({ timeout: 90_000, maxRetries: 1 });

const image = (jpeg: Buffer): Anthropic.ImageBlockParam => ({
  type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") },
});

async function ask<S extends typeof JudgeSchema | typeof VideoJudgeSchema>(
  client: Anthropic, schema: S, content: Anthropic.ContentBlockParam[],
): Promise<JudgeOutcome<z.infer<S>>> {
  try {
    const response = await client.messages.parse({
      model: JUDGE_MODEL,
      max_tokens: 16000,
      system: JUDGE_SYSTEM_PROMPT,
      output_config: { effort: "high", format: zodOutputFormat(schema) },
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") return { kind: "needs_review", why: "The AI judge declined to review this." };
    if (!response.parsed_output) return { kind: "needs_review", why: "The AI judge gave no usable verdict." };
    return { kind: "verdict", result: response.parsed_output as z.infer<S> };
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      return { kind: "needs_review", why: `The AI judge was unavailable (${err.status ?? "network"}).` };
    }
    return { kind: "needs_review", why: "The AI judge failed on this one." };
  }
}

export function judgePhoto(jpeg: Buffer, existingLabels: string[], client: Anthropic = makeJudgeClient()): Promise<JudgeOutcome> {
  return ask(client, JudgeSchema, [
    image(jpeg),
    { type: "text", text: `Existing thing labels: ${JSON.stringify(existingLabels)}\n\nJudge this photo.` },
  ]);
}

export function judgeVideo(frames: Buffer[], existingLabels: string[], client: Anthropic = makeJudgeClient()): Promise<JudgeOutcome<VideoJudgeResult>> {
  return ask(client, VideoJudgeSchema, [
    ...frames.map(image),
    {
      type: "text",
      text:
        `These are ${frames.length} stills taken evenly, in order, from one phone video (often friends celebrating a sighting). ` +
        `Judge the video as ONE submission: it scores if a valid Argentina-football sighting appears clearly in any still. ` +
        `Pick identity and points from the clearest view, and set best_frame to the 0-based index of the still that shows it best ` +
        `(or the most relevant still if there's nothing). Judge the sighting, not the celebration: the players filming themselves don't count as the sighting.\n\n` +
        `Existing thing labels: ${JSON.stringify(existingLabels)}`,
    },
  ]);
}
