import type { ServiceLink } from "@/db/schema";
import { serviceKey } from "./services";

export const isUrl = (s: unknown): s is string => typeof s === "string" && /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(s);

type SaOption = { service?: { id?: string; name?: string }; type?: string; link?: string; videoLink?: string };

// Streaming Availability API: show.streamingOptions[country][].
export function parseStreamingAvailability(show: unknown, region: string): ServiceLink[] {
  const options = (show as { streamingOptions?: Record<string, SaOption[]> })?.streamingOptions?.[region.toLowerCase()] ?? [];
  const out: ServiceLink[] = [];
  for (const o of options) {
    // "addon" = a channel bought through the service (e.g. HBO Max inside Prime Video).
    if (o.type !== "subscription" && o.type !== "free" && o.type !== "addon") continue;
    const key = serviceKey(o.service?.name ?? "") ?? serviceKey(o.service?.id ?? "");
    const url = isUrl(o.videoLink) ? o.videoLink : isUrl(o.link) ? o.link : null;
    if (!key || !url || out.some((l) => l.service === key)) continue;
    const link: ServiceLink = { service: key, name: o.service?.name ?? key, url };
    if (isUrl(o.link) && o.link !== url) link.alt = o.link;
    out.push(link);
  }
  return out;
}

type WatchmodeSource = { name?: string; type?: string; region?: string; web_url?: string | null; android_url?: string | null };

// Watchmode /sources. The free plan puts "Deeplinks available for paid plans only." in the URL fields.
export function parseWatchmode(sources: unknown, region: string): ServiceLink[] {
  const out: ServiceLink[] = [];
  for (const s of Array.isArray(sources) ? (sources as WatchmodeSource[]) : []) {
    if (s.region && s.region !== region) continue;
    if (s.type && s.type !== "sub" && s.type !== "free") continue;
    const key = s.name ? serviceKey(s.name) : null;
    const link = isUrl(s.android_url) ? s.android_url : isUrl(s.web_url) ? s.web_url : null;
    if (!key || !link || out.some((o) => o.service === key)) continue;
    out.push({ service: key, name: s.name!, url: link });
  }
  return out;
}
