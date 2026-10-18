// Parses Netflix viewing history exports into unique titles.
//
// Supports both formats:
//  - "NetflixViewingHistory.csv" from Account > Profile > Viewing activity (Title, Date)
//  - "ViewingActivity.csv" from the full data download (Profile Name, Start Time, Title, ...)

export type ImportItem = {
  key: string;
  name: string;
  kind: "tv" | "movie" | "unknown";
  plays: number;
  lastWatched: string | null; // ISO date
};

export type ParsedHistory = {
  profiles: string[]; // empty for the simple format
  items: ImportItem[];
};

const SERIES_MARKER =
  /:\s*(?:season|temporada|series|serie|limited series|miniserie|miniseries|part|parte|volume|volumen|vol\.|book|libro|chapter|cap[ií]tulo|episode|episodio|collection|colecci[oó]n)\b/i;

export function splitSeries(title: string): { show: string; isSeries: boolean } {
  const m = title.match(SERIES_MARKER);
  if (m && m.index !== undefined && m.index > 0) {
    return { show: title.slice(0, m.index).trim(), isSeries: true };
  }
  return { show: title.trim(), isSeries: false };
}

// Netflix's simple export uses the account locale. Spain is D/M/YY.
export function parseNetflixDate(s: string | undefined): string | null {
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!m) return null;
  let [a, b] = [Number(m[1]), Number(m[2])];
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  let day = a;
  let month = b;
  if (b > 12 && a <= 12) [month, day] = [a, b]; // clearly M/D
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  [a, b] = [month, day];
  return `${year}-${String(a).padStart(2, "0")}-${String(b).padStart(2, "0")}`;
}

function durationMinutes(s: string | undefined) {
  const m = s?.match(/^(\d+):(\d{2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) / 60 : null;
}

type Row = Record<string, string | undefined>;

export function parseHistory(rows: Row[], profile?: string): ParsedHistory {
  const isFull = rows.length > 0 && "Profile Name" in rows[0];
  const profiles = isFull
    ? [...new Set(rows.map((r) => r["Profile Name"]).filter((p): p is string => !!p))]
    : [];

  const views: { title: string; date: string | null }[] = [];
  for (const r of rows) {
    if (isFull) {
      if (profile && r["Profile Name"] !== profile) continue;
      if (r["Supplemental Video Type"]) continue; // trailers, hooks, teasers
      const mins = durationMinutes(r["Duration"]);
      if (mins !== null && mins < 3) continue;
      if (r["Title"]) views.push({ title: r["Title"], date: parseNetflixDate(r["Start Time"]) });
    } else if (r["Title"]) {
      views.push({ title: r["Title"], date: parseNetflixDate(r["Date"]) });
    }
  }

  // Titles like "Mission: Impossible" have a colon but no series marker. If the
  // same prefix shows up with several different suffixes, it's a series.
  const prefixCounts = new Map<string, Set<string>>();
  for (const v of views) {
    const i = v.title.indexOf(": ");
    if (i > 0) {
      const p = v.title.slice(0, i);
      if (!prefixCounts.has(p)) prefixCounts.set(p, new Set());
      prefixCounts.get(p)!.add(v.title);
    }
  }

  const byKey = new Map<string, ImportItem>();
  for (const v of views) {
    const split = splitSeries(v.title);
    const isSeries = split.isSeries;
    let show = split.show;
    let kind: ImportItem["kind"] = isSeries ? "tv" : "unknown";
    if (!isSeries) {
      const i = v.title.indexOf(": ");
      const prefix = i > 0 ? v.title.slice(0, i) : null;
      if (prefix && (prefixCounts.get(prefix)?.size ?? 0) >= 3) {
        show = prefix;
        kind = "tv";
      } else if (i < 0) {
        kind = "movie";
      }
    }
    const key = show.toLowerCase();
    const item = byKey.get(key);
    if (item) {
      item.plays++;
      if (kind === "tv") item.kind = "tv";
      if (v.date && (!item.lastWatched || v.date > item.lastWatched)) item.lastWatched = v.date;
    } else {
      byKey.set(key, { key, name: show, kind, plays: 1, lastWatched: v.date });
    }
  }

  const items = [...byKey.values()];
  // A "movie" watched in many sessions with no episode info is fine; a "movie"
  // seen 5+ times with distinct rows is more likely a series with odd naming.
  for (const it of items) if (it.kind === "movie" && it.plays >= 5) it.kind = "unknown";
  items.sort((a, b) => (b.lastWatched ?? "").localeCompare(a.lastWatched ?? ""));
  return { profiles, items };
}
