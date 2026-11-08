import type { Provider, ServiceKey } from "@/db/schema";

// Used until the household picks services explicitly in Settings.
const DEFAULT_SERVICE_PATTERNS = [/netflix/i, /prime video/i, /^apple tv/i, /movistar/i];

export function isMyService(p: Provider, myIds: number[] | null) {
  if (myIds) return myIds.includes(p.id);
  if (/channel/i.test(p.name)) return false; // e.g. "Paramount+ Amazon Channel"
  return DEFAULT_SERVICE_PATTERNS.some((re) => re.test(p.name));
}

// TMDB's providers, minus any we've ruled out, plus any we've confirmed by hand.
export function titleProviders(t: {
  providers: Provider[] | null;
  manualProviders?: Provider[] | null;
  hiddenProviderIds?: number[] | null;
}) {
  const hidden = new Set(t.hiddenProviderIds ?? []);
  const fromTmdb = (t.providers ?? []).filter((p) => !hidden.has(p.id));
  const manual = (t.manualProviders ?? []).filter((m) => !fromTmdb.some((p) => p.id === m.id));
  return [...fromTmdb, ...manual];
}

export function splitProviders(providers: Provider[] | null, myIds: number[] | null) {
  const mine: Provider[] = [];
  const other: Provider[] = [];
  const seen = new Set<string>();
  for (const p of providers ?? []) {
    const label = serviceStyle(p.name).label;
    if (seen.has(label)) continue;
    seen.add(label);
    (isMyService(p, myIds) ? mine : other).push(p);
  }
  return { mine, other };
}

// Short label + brand colour for badges.
// "HBO Max Amazon Channel" etc.: a channel subscribed through Prime Video,
// watched inside the Prime Video app.
export function isPrimeChannel(name: string) {
  return /amazon channel/i.test(name);
}

export function serviceStyle(name: string): { label: string; className: string } {
  if (isPrimeChannel(name)) {
    return { label: `${name.replace(/\s*amazon channel/i, "")} (Prime)`, className: "bg-[#1399ff] text-white" };
  }
  if (/netflix/i.test(name)) return { label: "Netflix", className: "bg-[#e50914] text-white" };
  if (/prime video/i.test(name)) return { label: "Prime", className: "bg-[#1399ff] text-white" };
  if (/apple tv/i.test(name)) return { label: "Apple TV", className: "bg-white text-black" };
  if (/movistar/i.test(name)) return { label: "Movistar+", className: "bg-[#0b2739] text-[#5bc4f1] ring-1 ring-[#5bc4f1]/40" };
  if (/disney/i.test(name)) return { label: "Disney+", className: "bg-[#113ccf] text-white" };
  if (/hbo|max/i.test(name)) return { label: name, className: "bg-[#002be7] text-white" };
  return { label: name, className: "bg-white/10 text-white/80" };
}

// Best-effort "open in app" link. These are search URLs that the iOS apps
// handle as universal links; real per-title deep links come in a later phase.
export function serviceSearchUrl(name: string, title: string): string | null {
  const q = encodeURIComponent(title);
  if (isPrimeChannel(name)) return `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`;
  if (/netflix/i.test(name)) return `https://www.netflix.com/search?q=${q}`;
  if (/prime video/i.test(name)) return `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`;
  if (/apple tv/i.test(name)) return `https://tv.apple.com/es/search?term=${q}`;
  if (/movistar/i.test(name)) return `https://ver.movistarplus.es/busqueda/?q=${q}`;
  return null;
}

// Which of our four apps a provider name refers to (null for anything else).
export function serviceKey(name: string): ServiceKey | null {
  if (isPrimeChannel(name)) return "prime";
  if (/channel/i.test(name)) return null;
  if (/netflix/i.test(name)) return "netflix";
  if (/prime video|^prime$/i.test(name)) return "prime";
  if (/^apple( tv)?/i.test(name)) return "apple";
  if (/movistar/i.test(name)) return "movistar";
  return null;
}
