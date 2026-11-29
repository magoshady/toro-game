import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { JUDGE_SYSTEM_PROMPT } from "./prompt";

export const JudgeSchema = z.object({
  is_bull: z.boolean(),
  kind: z.enum(["live_bull", "logo", "word", "artwork", "object", "none"]),
  identity: z.string(),
  matches_existing: z.string().nullable(),
  flags: z.object({
    screen_photo: z.boolean(),
    screenshot: z.boolean(),
    ai_generated: z.boolean(),
    cow_not_bull: z.boolean(),
    ambiguous: z.boolean(),
  }),
  confidence: z.number(),
  reason: z.string(),
});

export type JudgeResult = z.infer<typeof JudgeSchema>;
export type JudgeOutcome = { kind: "verdict"; result: JudgeResult } | { kind: "needs_review"; why: string };

export const JUDGE_MODEL = "claude-opus-5-5";

/** 90s × (1 + 1 retry) stays inside the 300s function limit, so a slow API ends in needs_review, not a killed request. */
export const makeJudgeClient = () => new Anthropic({ timeout: 90_000, maxRetries: 1 });

export async function judgePhoto(jpeg: Buffer, existingLabels: string[], client: Anthropic = makeJudgeClient()): Promise<JudgeOutcome> {
  try {
    const response = await client.messages.parse({
      model: JUDGE_MODEL,
      max_tokens: 16000,
      system: JUDGE_SYSTEM_PROMPT,
      output_config: { effort: "high", format: zodOutputFormat(JudgeSchema) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
            { type: "text", text: `Existing identity labels: ${JSON.stringify(existingLabels)}\n\nJudge this photo.` },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal") return { kind: "needs_review", why: "The AI judge declined to review this photo." };
    if (!response.parsed_output) return { kind: "needs_review", why: "The AI judge gave no usable verdict." };
    return { kind: "verdict", result: response.parsed_output };
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      return { kind: "needs_review", why: `The AI judge was unavailable (${err.status ?? "network"}).` };
    }
    return { kind: "needs_review", why: "The AI judge failed on this photo." };
  }
}
