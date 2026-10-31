export const REGION = process.env.WATCH_REGION ?? "ES";
export const LANGUAGE = process.env.TMDB_LANGUAGE ?? "en-US";

// One shared account for the household. Everything (lists, ratings,
// recommendations) is "ours".
export const HOME = { id: "home", name: "Felix & Ceci" } as const;
export const HOUSEHOLD = [HOME] as const;

export type UserId = typeof HOME.id;

// Before the merge each of us had an account; their sessions still work.
export const LEGACY_USER_IDS = ["felix", "ceci"];

export const TMDB_IMG = "https://image.tmdb.org/t/p";

export function posterUrl(path: string | null | undefined, size = "w342") {
  return path ? `${TMDB_IMG}/${size}${path}` : null;
}
