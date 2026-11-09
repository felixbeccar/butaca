import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth";
import { ensureTitle, getMyServiceIds, parseTitleKey } from "@/lib/data";
import { getServiceLinks } from "@/lib/deeplinks";
import { serviceKey, splitProviders, titleProviders } from "@/lib/services";
import type { ServiceKey } from "@/db/schema";

export type TvLink = { service: ServiceKey; name: string; url: string | null; alt?: string };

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
    if (!service || links.some((l) => l.service === service)) continue;
    const d = direct.find((x) => x.service === service);
    links.push({ service, name: p.name, url: d?.url ?? null, alt: d?.alt });
  }
  return NextResponse.json({ links, title: title.title });
}
