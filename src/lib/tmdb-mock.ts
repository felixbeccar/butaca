// Offline fixtures used when TMDB_MOCK=1 (local dev and screenshots without network).
const P = {
  netflix: { provider_id: 8, provider_name: "Netflix", logo_path: null },
  prime: { provider_id: 119, provider_name: "Amazon Prime Video", logo_path: null },
  apple: { provider_id: 350, provider_name: "Apple TV", logo_path: null },
  movistar: { provider_id: 149, provider_name: "Movistar Plus+", logo_path: null },
  disney: { provider_id: 337, provider_name: "Disney Plus", logo_path: null },
  hbo: { provider_id: 1899, provider_name: "HBO Max", logo_path: null },
  sky: { provider_id: 1773, provider_name: "SkyShowtime", logo_path: null },
  hboPrime: { provider_id: 1899119, provider_name: "HBO Max Amazon Channel", logo_path: null },
};

type Fixture = {
  id: number;
  type: "movie" | "tv";
  name: string;
  date: string;
  genres: string[];
  runtime: number;
  seasons?: number;
  vote: number;
  providers: (typeof P)[keyof typeof P][];
  overview: string;
};

const FIXTURES: Fixture[] = [
  { id: 1396, type: "tv", name: "Breaking Bad", date: "2008-01-20", genres: ["Drama", "Crime"], runtime: 47, seasons: 5, vote: 8.9, providers: [P.netflix], overview: "A chemistry teacher diagnosed with cancer turns to manufacturing meth to secure his family's future." },
  { id: 95480, type: "tv", name: "Slow Horses", date: "2022-04-01", genres: ["Drama", "Crime"], runtime: 45, seasons: 5, vote: 8.1, providers: [P.apple], overview: "Disgraced MI5 agents are exiled to Slough House, where they keep finding trouble." },
  { id: 95396, type: "tv", name: "Severance", date: "2022-02-17", genres: ["Drama", "Mystery", "Sci-Fi & Fantasy"], runtime: 50, seasons: 2, vote: 8.4, providers: [P.apple], overview: "Office workers have their work and personal memories surgically divided." },
  { id: 65494, type: "tv", name: "The Crown", date: "2016-11-04", genres: ["Drama"], runtime: 58, seasons: 6, vote: 8.2, providers: [P.netflix], overview: "The reign of Queen Elizabeth II from the 1940s onwards." },
  { id: 71446, type: "tv", name: "Money Heist", date: "2017-05-02", genres: ["Crime", "Drama"], runtime: 50, seasons: 3, vote: 8.2, providers: [P.netflix], overview: "Eight thieves take hostages in the Royal Mint of Spain." },
  { id: 108978, type: "tv", name: "Reacher", date: "2022-02-03", genres: ["Action & Adventure", "Crime"], runtime: 50, seasons: 3, vote: 8.1, providers: [P.prime], overview: "Jack Reacher, a veteran military police investigator, enters civilian life." },
  { id: 136315, type: "tv", name: "The Bear", date: "2022-06-23", genres: ["Comedy", "Drama"], runtime: 32, seasons: 4, vote: 8.1, providers: [P.disney], overview: "A young chef returns to Chicago to run his family's sandwich shop." },
  { id: 76331, type: "tv", name: "Succession", date: "2018-06-03", genres: ["Drama"], runtime: 60, seasons: 4, vote: 8.4, providers: [P.hbo], overview: "The Roy family controls one of the biggest media conglomerates in the world." },
  { id: 872585, type: "movie", name: "Oppenheimer", date: "2023-07-19", genres: ["Drama", "History"], runtime: 181, vote: 8.1, providers: [P.prime, P.movistar], overview: "The story of J. Robert Oppenheimer and the atomic bomb." },
  { id: 693134, type: "movie", name: "Dune: Part Two", date: "2024-02-27", genres: ["Science Fiction", "Adventure"], runtime: 167, vote: 8.1, providers: [P.movistar, P.sky], overview: "Paul Atreides unites with the Fremen on a path of revenge." },
  { id: 915935, type: "movie", name: "Anatomy of a Fall", date: "2023-08-23", genres: ["Drama", "Mystery"], runtime: 152, vote: 7.6, providers: [P.movistar], overview: "A woman is suspected of her husband's murder." },
  { id: 545611, type: "movie", name: "Everything Everywhere All at Once", date: "2022-03-24", genres: ["Action", "Adventure", "Science Fiction"], runtime: 140, vote: 7.8, providers: [P.prime], overview: "A laundromat owner is swept into an insane multiverse adventure." },
  { id: 1022789, type: "movie", name: "Inside Out 2", date: "2024-06-11", genres: ["Animation", "Family", "Comedy"], runtime: 97, vote: 7.6, providers: [P.disney], overview: "Riley's mind headquarters is being demolished to make room for new Emotions." },
  { id: 777001, type: "tv", name: "The Flores Massacre", date: "2024-05-01", genres: ["Drama"], runtime: 50, seasons: 1, vote: 7.2, providers: [P.hboPrime], overview: "A series available through HBO Max on Prime Video." },
  { id: 376867, type: "movie", name: "Moonlight", date: "2016-10-21", genres: ["Drama"], runtime: 111, vote: 7.4, providers: [], overview: "A young man's coming of age in Miami, told in three chapters." },
];

function raw(f: Fixture) {
  const base = {
    id: f.id,
    media_type: f.type,
    overview: f.overview,
    poster_path: null,
    backdrop_path: null,
    popularity: 100,
    vote_average: f.vote,
  };
  return f.type === "movie"
    ? { ...base, title: f.name, original_title: f.name, release_date: f.date }
    : { ...base, name: f.name, original_name: f.name, first_air_date: f.date };
}

function providersOf(f: Fixture) {
  // TMDB_MOCK_ARRIVED=376867,... puts those titles on Movistar+ (to test arrivals)
  const arrived = (process.env.TMDB_MOCK_ARRIVED ?? "").split(",").includes(String(f.id));
  const flatrate = arrived ? [...f.providers, P.movistar] : f.providers;
  return { results: { ES: { link: `https://www.themoviedb.org/${f.type}/${f.id}/watch?locale=ES`, flatrate } } };
}

function matches(f: Fixture, q: string) {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");
  return norm(f.name).includes(norm(q)) || (q.length > 2 && norm(q).includes(norm(f.name)));
}

export function mockTmdb(path: string, params: Record<string, string>): unknown {
  let m: RegExpMatchArray | null;
  if (path === "/search/multi") {
    return { results: FIXTURES.filter((f) => matches(f, params.query)).map(raw) };
  }
  if ((m = path.match(/^\/search\/(movie|tv)$/))) {
    return { results: FIXTURES.filter((f) => f.type === m![1] && matches(f, params.query)).map(raw) };
  }
  if ((m = path.match(/^\/(movie|tv)\/(\d+)(\/watch\/providers)?$/))) {
    const f = FIXTURES.find((x) => x.type === m![1] && x.id === Number(m![2]));
    if (!f) throw new Error(`TMDB 404 on ${path}`);
    if (m[3]) return providersOf(f);
    return {
      ...raw(f),
      genres: f.genres.map((name) => ({ name })),
      runtime: f.type === "movie" ? f.runtime : undefined,
      episode_run_time: f.type === "tv" ? [f.runtime] : undefined,
      number_of_seasons: f.seasons,
      "watch/providers": providersOf(f),
    };
  }
  if ((m = path.match(/^\/(movie|tv)\/(\d+)\/recommendations$/))) {
    return { results: FIXTURES.filter((f) => f.type === m![1] && f.id !== Number(m![2])).map(raw) };
  }
  if ((m = path.match(/^\/discover\/(movie|tv)$/))) {
    const ids = (params.with_watch_providers ?? "").split("|").map(Number);
    if (params.page !== "1") return { results: [] };
    return {
      results: FIXTURES.filter((f) => f.type === m![1] && f.providers.some((p) => ids.includes(p.provider_id))).map(raw),
    };
  }
  if (path.startsWith("/watch/providers/")) {
    return { results: Object.values(P).map((p, i) => ({ ...p, display_priorities: { ES: i } })) };
  }
  throw new Error(`No mock for ${path}`);
}
