import { describe, it, expect, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { judgePhoto, type JudgeResult } from "@/lib/judge/ai";

const verdict: JudgeResult = {
  counts: true, kind: "thing", identity: "Messi World Cup mural — Bondi", matches_existing: null, points: 3,
  flags: { screen_photo: false, screenshot: false, ai_generated: false, not_football: false, ambiguous: false },
  confidence: 0.95, reason: "A Messi World Cup mural in Bondi — a fun find: 3 points.",
};

function stubClient(impl: (params: Record<string, unknown>) => unknown) {
  const parse = vi.fn(async (params: Record<string, unknown>) => impl(params));
  return { client: { messages: { parse } } as unknown as Anthropic, parse };
}

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

describe("judgePhoto", () => {
  it("returns the parsed verdict", async () => {
    const { client } = stubClient(() => ({ stop_reason: "end_turn", parsed_output: verdict }));
    expect(await judgePhoto(jpeg, [], client)).toEqual({ kind: "verdict", result: verdict });
  });

  it("asks Opus 5.5 at high effort with the image and existing labels", async () => {
    const { client, parse } = stubClient(() => ({ stop_reason: "end_turn", parsed_output: verdict }));
    await judgePhoto(jpeg, ["Messi mural", "El Gaucho flag"], client);
    const params = parse.mock.calls[0][0] as {
      model: string; output_config: { effort: string }; messages: { content: { type: string; source?: { media_type: string; data: string }; text?: string }[] }[];
    };
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.effort).toBe("high");
    expect(params).not.toHaveProperty("thinking");
    const [img, text] = params.messages[0].content;
    expect(img.source).toEqual({ type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") });
    expect(text.text).toContain('["Messi mural","El Gaucho flag"]');
  });

  it("sends refusals to admin review", async () => {
    const { client } = stubClient(() => ({ stop_reason: "refusal", parsed_output: null }));
    expect(await judgePhoto(jpeg, [], client)).toMatchObject({ kind: "needs_review" });
  });

  it("sends unparseable output to admin review", async () => {
    const { client } = stubClient(() => ({ stop_reason: "max_tokens", parsed_output: null }));
    expect(await judgePhoto(jpeg, [], client)).toMatchObject({ kind: "needs_review" });
  });

  it("sends API errors to admin review instead of rejecting", async () => {
    const { client } = stubClient(() => {
      throw new Anthropic.APIConnectionError({ message: "down" });
    });
    expect(await judgePhoto(jpeg, [], client)).toMatchObject({ kind: "needs_review" });
  });
});

describe("judge client limits (review #5)", () => {
  it("gives up fast enough to land in the admin queue before the function is killed", async () => {
    const { makeJudgeClient } = await import("@/lib/judge/ai");
    const c = makeJudgeClient();
    expect(c.timeout).toBe(90_000);
    expect(c.maxRetries).toBe(1);
  });
});

describe("judgeVideo", () => {
  it("sends every still as an image, tells Claude it's one clip, and returns the best frame", async () => {
    const { judgeVideo } = await import("@/lib/judge/ai");
    const { client, parse } = stubClient(() => ({ stop_reason: "end_turn", parsed_output: { ...verdict, best_frame: 3 } }));
    const frames = [jpeg, jpeg, jpeg, jpeg];
    const r = await judgeVideo(frames, ["Messi mural"], client);
    expect(r).toEqual({ kind: "verdict", result: { ...verdict, best_frame: 3 } });
    const content = (parse.mock.calls[0][0] as { messages: { content: { type: string; text?: string }[] }[] }).messages[0].content;
    expect(content.filter((c) => c.type === "image")).toHaveLength(4);
    expect(content.at(-1)!.text).toMatch(/4 stills.*one phone video/);
  });

  it("sends a refused video to admin review", async () => {
    const { judgeVideo } = await import("@/lib/judge/ai");
    const { client } = stubClient(() => ({ stop_reason: "refusal", parsed_output: null }));
    expect(await judgeVideo([jpeg], [], client)).toMatchObject({ kind: "needs_review" });
  });
});
