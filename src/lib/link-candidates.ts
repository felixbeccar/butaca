// Link formats each streaming app's TV version might accept for a title,
// best first. The TV shell uses the first one the installed app handles.
export function linkCandidates(service: string, url: string | null, alt?: string): string[] {
  if (!url) return [];
  const out: string[] = [];

  if (service === "netflix") {
    const id = url.match(/(?:title|watch)\/(\d+)/)?.[1];
    if (id) {
      out.push(
        `https://www.netflix.com/watch/${id}`,
        `https://www.netflix.com/title/${id}`,
        `nflx://www.netflix.com/watch/${id}`,
        `nflx://www.netflix.com/title/${id}`,
        `netflix://title/${id}`,
        `http://www.netflix.com/watch/${id}`,
      );
    }
  } else if (service === "prime") {
    const gti = url.match(/gti=([^&]+)/)?.[1];
    const asin = url.match(/\/detail\/(?:[^/?]+\/)?([A-Z0-9]{10,})/i)?.[1] ?? url.match(/asin=([A-Z0-9]+)/i)?.[1];
    out.push(url);
    if (gti) out.push(`https://app.primevideo.com/detail?gti=${gti}`, `https://watch.amazon.com/detail?gti=${gti}`);
    if (asin) {
      out.push(
        `https://app.primevideo.com/detail?asin=${asin}`,
        `https://watch.amazon.com/detail?asin=${asin}`,
        `aiv://aiv/detail?asin=${asin}`,
        `https://www.primevideo.com/detail/${asin}`,
        `https://www.amazon.com/gp/video/detail/${asin}`,
      );
    }
  }

  if (service === "movistar") {
    const id = url.match(/[?&]id=(\d+)/)?.[1] ?? url.match(/ficha\/(\d+)/)?.[1];
    if (id) {
      out.push(
        `https://ver.movistarplus.es/ficha?id=${id}`,
        `https://ver.movistarplus.es/ficha/?id=${id}`,
        `https://wl.movistarplus.es/ficha/?id=${id}`,
        `https://www.movistarplus.es/ficha?id=${id}`,
        `movistarplus://ficha?id=${id}`,
        `movistarplus://ficha/${id}`,
        `yomvi://ficha?id=${id}`,
      );
    }
  }

  out.push(url);
  if (alt) out.push(alt);
  return [...new Set(out)];
}
