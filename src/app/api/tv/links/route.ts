import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth";
import { ensureTitle, getMyServiceIds, parseTitleKey } from "@/lib/data";
import { getServiceLinks } from "@/lib/deeplinks";
import { isPrimeChannel, serviceKey, splitProviders, titleProviders } from "@/lib/services";
import type { ServiceKey } from "@/db/schema";

// channel: bought through Prime Video (e.g. HBO Max). Prime's TV app can't open those titles from a link.
export type TvLink = { service: ServiceKey; name: string; url: string | null; alt?: string; channel?: boolean };

// Play targets for a title: one per service of ours that has it, with a
// direct link when we know one.
export async function GET(request: NextRequest) {
  await getUserId();
  const key = parseTitleKey(request.nextUrl.searchParams.get("id") ?? "");
  if (!key) return NextResponse.json({ links: [] }, { status: 400 });

  const title = await ensureTitle(key.mediaType, key.tmdbId);
  const { mine } = splitProviders(titleProviders(title), await getMyServiceIds());
  // Movistar+ accepts no outside links, so don't count it as missing one.
  const expected = [...new Set(mine.map((p) => serviceKey(p.name)).filter((k) => k && k !== "movistar"))] as ServiceKey[];
  const direct = await getServiceLinks(title, expected);

  const links: TvLink[] = [];
  for (const p of mine) {
    const service = serviceKey(p.name);
    if (!service) continue;
    const channel = isPrimeChannel(p.name);
    const i = links.findIndex((l) => l.service === service);
    // On Prime itself and through a channel: the plain Prime link wins.
    if (i >= 0 && (channel || !links[i].channel)) continue;
    const d = direct.find((x) => x.service === service);
    const link: TvLink = { service, name: p.name, url: d?.url ?? null, alt: d?.alt, channel };
    if (i >= 0) links[i] = link;
    else links.push(link);
  }
  return NextResponse.json({ links, title: title.title });
}
