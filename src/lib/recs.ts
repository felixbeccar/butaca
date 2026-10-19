import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { HOUSEHOLD, REGION, userName } from "./config";
import { getMyServiceIds, getSetting, listEntries, setSetting, titleKey } from "./data";
import { isMyService } from "./services";
import {
  discoverOnProviders,
  getProviders,
  getRecommendations,
  listRegionProviders,
  type SearchResult,
} from "./tmdb";

const MODEL = "claude-opus-5-5";
const SEEDS = 12; // liked titles we expand into "similar" candidates
const MAX_CANDIDATES = 70;
const PICKS = 10;

export type Scope = "me" | "both";

export type Pick = { id: string; reason: string };

export type RecsResult = {
  generatedAt: string;
  mood: string;
  scope: Scope;
  summary: string;
  picks: Pick[];
};

export function recsKey(userId: string, scope: Scope) {
  return scope === "both" ? "recs:both" : `recs:${userId}`;
}

export async function getSavedRecs(userId: string, scope: Scope) {
  return getSetting<RecsResult>(recsKey(userId, scope));
}

const RATING_WORD = { 1: "disliked", 2: "ok", 3: "liked", 4: "loved" } as const;

async function resolveServiceIds() {
  const saved = await getMyServiceIds();
  if (saved) return saved;
  const all = await listRegionProviders();
  return all.filter((p) => isMyService(p, null)).map((p) => p.id);
}

type Candidate = SearchResult & { id: string; because?: string };

// Small concurrency pool so we don't fire 70 TMDB calls at once.
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export async function generateRecs(userId: string, scope: Scope, mood: string): Promise<RecsResult> {
  const userIds = scope === "both" ? HOUSEHOLD.map((u) => u.id) : [userId];
  const [entries, serviceIds] = await Promise.all([
    listEntries(userIds, ["watchlist", "watching", "watched", "dropped"]),
    resolveServiceIds(),
  ]);

  const known = new Set(entries.map((e) => e.titleId));
  const rated = entries.filter((e) => e.rating);
  const seeds = rated
    .filter((e) => (e.rating ?? 0) >= 3)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, SEEDS);

  // 1. Candidates: similar to what we liked (availability unknown yet) and
  //    well-rated titles already on our services.
  const candidates = new Map<string, Candidate>();
  const add = (r: SearchResult, because?: string) => {
    const id = titleKey(r.mediaType, r.tmdbId);
    if (known.has(id) || candidates.has(id)) return;
    candidates.set(id, { ...r, id, because });
  };

  const [similar, discovered] = await Promise.all([
    Promise.all(
      seeds.map((s) =>
        getRecommendations(s.title.mediaType, s.title.tmdbId)
          .then((rs) => rs.slice(0, 8).map((r) => ({ r, because: s.title.title })))
          .catch(() => []),
      ),
    ),
    Promise.all(
      (["movie", "tv"] as const).flatMap((t) =>
        [1, 2].map((page) => discoverOnProviders(t, serviceIds, page).catch(() => [])),
      ),
    ),
  ]);

  const onServices = new Set<string>();
  for (const r of discovered.flat()) {
    add(r);
    onServices.add(titleKey(r.mediaType, r.tmdbId));
  }
  // Interleave so each seed contributes, not just the first one.
  for (let i = 0; i < 8; i++) for (const list of similar) if (list[i]) add(list[i].r, list[i].because);

  // 2. Keep only what we can actually watch.
  const pool = [...candidates.values()].slice(0, MAX_CANDIDATES * 2);
  const available = (
    await mapLimit(pool, 8, async (c) => {
      if (onServices.has(c.id)) return c;
      try {
        const { providers } = await getProviders(c.mediaType, c.tmdbId);
        return providers.some((p) => serviceIds.includes(p.id)) ? c : null;
      } catch {
        return null;
      }
    })
  )
    .filter((c): c is Candidate => !!c)
    .slice(0, MAX_CANDIDATES);

  if (available.length === 0) {
    throw new Error("No candidates on your services yet. Rate a few more titles first.");
  }

  // 3. Let Claude rank against the household's taste.
  const ranked = await rank({ userId, scope, mood, rated, available });
  const validIds = new Set(available.map((c) => c.id));
  const result: RecsResult = {
    generatedAt: new Date().toISOString(),
    mood,
    scope,
    summary: ranked.summary,
    picks: ranked.picks.filter((p) => validIds.has(p.id)).slice(0, PICKS),
  };
  await setSetting(recsKey(userId, scope), result);
  return result;
}

type RankInput = {
  userId: string;
  scope: Scope;
  mood: string;
  rated: Awaited<ReturnType<typeof listEntries>>;
  available: Candidate[];
};

const SYSTEM = `You recommend movies and series for a household in Spain. You receive their rating history (with personal notes, which are the strongest signal) and a list of candidate titles that are all available on their streaming services. Pick the best ${PICKS} candidates for them.

Favour titles that match the specific qualities they praise in their notes and loved titles, not just the same genre. Avoid things resembling what they disliked. Mix movies and series unless the request says otherwise. If a mood or constraint is given, it overrides general taste.

For each pick, write one short sentence (max 25 words) explaining why, referring to titles they rated where relevant. Speak to them directly ("you"). No hype words. Only use ids from the candidate list.`;

async function rank({ userId, scope, mood, rated, available }: RankInput): Promise<{ summary: string; picks: Pick[] }> {
  if (process.env.TMDB_MOCK === "1" && !process.env.ANTHROPIC_API_KEY) {
    return {
      summary: "Mock ranking (no ANTHROPIC_API_KEY set).",
      picks: available.slice(0, PICKS).map((c) => ({
        id: c.id,
        reason: c.because ? `Similar to ${c.because}.` : "Highly rated on your services.",
      })),
    };
  }

  const who =
    scope === "both"
      ? `Recommend for ${HOUSEHOLD.map((u) => u.name).join(" and ")} to watch together.`
      : `Recommend for ${userName(userId)}.`;

  const history = rated
    .map((e) => {
      const person = scope === "both" ? `${userName(e.userId)}: ` : "";
      const note = e.note ? ` | note: "${e.note}"` : "";
      const genres = e.title.genres?.length ? ` [${e.title.genres.join(", ")}]` : "";
      return `- ${person}${e.title.title} (${e.title.mediaType === "tv" ? "series" : "movie"}, ${e.title.year ?? "?"})${genres}: ${RATING_WORD[e.rating as 1 | 2 | 3 | 4]}${note}`;
    })
    .join("\n");

  const list = available
    .map((c) => {
      const overview = (c.overview ?? "").slice(0, 220).replace(/\s+/g, " ");
      const because = c.because ? ` (similar to ${c.because})` : "";
      return `${c.id} | ${c.title} | ${c.mediaType === "tv" ? "series" : "movie"} | ${c.year ?? "?"}${because} | ${overview}`;
    })
    .join("\n");

  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "medium",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["summary", "picks"],
          properties: {
            summary: { type: "string", description: "One sentence describing their taste as you read it." },
            picks: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["id", "reason"],
                properties: { id: { type: "string" }, reason: { type: "string" } },
              },
            },
          },
        },
      },
    },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `${who} Region: ${REGION}.\n\nRequest: ${mood.trim() || "No specific mood, just our best options."}\n\nRating history:\n${history || "(none yet)"}\n\nCandidates (id | title | type | year | overview):\n${list}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("The recommender declined this request. Try rephrasing the mood.");
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("Empty response from recommender");
  return JSON.parse(text.text) as { summary: string; picks: Pick[] };
}
