import "server-only";
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";

export type ExtractedTitle = {
  title: string;
  year: number | null;
  type: "movie" | "tv" | "unknown";
  recommendedBy: string | null;
  note: string | null;
};

export type ExtractImage = { mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string };

const SYSTEM = `You read forwarded messages, links and screenshots (WhatsApp chats, articles, social posts, streaming app screens, lists) and pull out the movies and TV series being recommended or mentioned as worth watching.

Rules:
- Only real, released or announced films and series. Ignore actors, directors, books, podcasts and apps unless they are clearly the title of a show.
- Use the title as commonly listed (original or English/Spanish release title). Include the year if shown or certain.
- recommendedBy: the person or source recommending it if visible (a contact name in a chat, a publication), otherwise null.
- note: a short phrase capturing why it was recommended, in the message's language, otherwise null.
- If nothing qualifies, return an empty list.`;

// Pulls movie/series titles out of free text and images.
export async function extractTitles(text: string, images: ExtractImage[]): Promise<ExtractedTitle[]> {
  if (process.env.TMDB_MOCK === "1" && !process.env.ANTHROPIC_API_KEY) {
    // Offline: one title per non-empty line.
    return text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((title) => ({ title, year: null, type: "unknown", recommendedBy: null, note: null }));
  }

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map(
      (img): Anthropic.Beta.BetaContentBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: img.mediaType, data: img.data },
      }),
    ),
    { type: "text", text: `Forwarded message:\n\n${text.slice(0, 20000) || "(no text, see images)"}` },
  ];

  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["titles"],
          properties: {
            titles: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["title", "year", "type", "recommendedBy", "note"],
                properties: {
                  title: { type: "string" },
                  year: { type: ["integer", "null"] },
                  type: { type: "string", enum: ["movie", "tv", "unknown"] },
                  recommendedBy: { type: ["string", "null"] },
                  note: { type: ["string", "null"] },
                },
              },
            },
          },
        },
      },
    },
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") return [];
  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") return [];
  return (JSON.parse(block.text) as { titles: ExtractedTitle[] }).titles.slice(0, 20);
}
