export const REGION = process.env.WATCH_REGION ?? "ES";
export const LANGUAGE = process.env.TMDB_LANGUAGE ?? "en-US";

export const HOUSEHOLD = [
  { id: "felix", name: "Felix" },
  { id: "ceci", name: "Ceci" },
] as const;

export type UserId = (typeof HOUSEHOLD)[number]["id"];

export function otherUser(id: string) {
  return HOUSEHOLD.find((u) => u.id !== id)!;
}

export function userName(id: string) {
  return HOUSEHOLD.find((u) => u.id === id)?.name ?? id;
}

export const TMDB_IMG = "https://image.tmdb.org/t/p";

export function posterUrl(path: string | null | undefined, size = "w342") {
  return path ? `${TMDB_IMG}/${size}${path}` : null;
}
