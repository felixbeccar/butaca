"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { generateRecommendations, removeEntry, setStatus } from "@/app/actions";
import type { TvLink } from "@/app/api/tv/links/route";
import { TMDB_IMG } from "@/lib/config";
import { linkCandidates } from "@/lib/link-candidates";
import { serviceStyle } from "@/lib/services";

export type TvItem = {
  id: string;
  title: string;
  year: number | null;
  mediaType: "movie" | "tv";
  posterPath: string | null;
  backdropPath: string | null;
  overview: string | null;
  runtime: number | null;
  seasons: number | null;
  genres: string[];
  services: string[];
  status?: "watchlist" | "watching";
  reason?: string;
};

export type TvRow = { key: string; title: string; items: TvItem[]; refreshable?: boolean };

// Native bridge injected by the Android TV shell (absent in a normal browser).
type Bridge = {
  open(service: string, urls: string, title: string): string;
  search(title: string): string;
  version?(): string;
  copy?(text: string): string;
  canOpen?(service: string, url: string): string;
  openUrl?(service: string, url: string): string;
  packageFor?(service: string): string;
};
declare global {
  interface Window {
    ButacaTV?: Bridge;
    __butacaBack?: () => boolean;
  }
}

type Action =
  | { kind: "play"; link: TvLink }
  | { kind: "search" }
  | { kind: "status"; status: "watching" | "watched" }
  | { kind: "remove" }
  | { kind: "diag" }
  | { kind: "close" };

// "Check links": every candidate link and whether the installed app accepts it.
type Diag = { rows: { service: string; url: string; status: string }[]; focus: number; message: string | null };

type Overlay = { item: TvItem; links: TvLink[] | null; focus: number; message: string | null; diag?: Diag | null };

const REFRESH_ID = "__refresh";

// Titles we can only open the app for (tested on the Sony): Movistar+ ignores
// links from other apps, and Prime can't open titles bought as a channel (HBO
// Max via Prime). The title is copied to paste into the app's search.
const NO_LINK_SERVICES = new Set(["movistar"]);
const hasNoLink = (l: TvLink) => NO_LINK_SERVICES.has(l.service) || !!l.channel;

function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function Poster({ item, focused }: { item: TvItem; focused: boolean }) {
  const h = hue(item.title);
  return (
    <div
      className={`relative aspect-[2/3] w-[12rem] shrink-0 overflow-hidden rounded-[0.8rem] transition-transform duration-150 ${
        focused ? "z-10 scale-110 ring-[0.3rem] ring-accent shadow-2xl" : "opacity-80"
      }`}
      style={item.posterPath ? undefined : { background: `linear-gradient(160deg, hsl(${h} 45% 28%), hsl(${(h + 40) % 360} 40% 12%))` }}
    >
      {item.posterPath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${TMDB_IMG}/w342${item.posterPath}`} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-end p-[1rem] text-[1.4rem] font-semibold leading-tight">{item.title}</div>
      )}
    </div>
  );
}

export function TvApp({ rows: initialRows }: { rows: TvRow[] }) {
  const rows = initialRows;
  const [row, setRow] = useState(0);
  const [cols, setCols] = useState<Record<string, number>>({});
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const overlayRef = useRef<Overlay | null>(null);
  useEffect(() => {
    overlayRef.current = overlay;
  }, [overlay]);

  // Size everything in rem relative to the screen: the TV is 96rem x 54rem.
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.style.fontSize;
    el.style.fontSize = "calc(100vw / 96)";
    document.body.style.overflow = "hidden";
    return () => {
      el.style.fontSize = prev;
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const safeRow = Math.min(row, Math.max(rows.length - 1, 0));
  const current = rows[safeRow];
  const rowLength = (r: TvRow) => r.items.length + (r.refreshable ? 1 : 0);
  const colOf = (r: TvRow) => Math.min(cols[r.key] ?? 0, Math.max(rowLength(r) - 1, 0));
  const focusedItem = current ? current.items[colOf(current)] ?? null : null;

  const actionsFor = useCallback((o: Overlay): { label: string; hint?: string; action: Action }[] => {
    const list: { label: string; hint?: string; action: Action }[] = [];
    for (const link of o.links ?? []) {
      if (hasNoLink(link)) {
        const app = serviceStyle(link.name).label;
        list.push({
          label: `Open ${app}`,
          hint: window.ButacaTV?.copy
            ? `${app} doesn't allow direct links. The title is copied: paste it in its search`
            : `${app} doesn't allow direct links. Search “${o.item.title}” there (the remote's mic works)`,
          action: { kind: "play", link: { ...link, url: null } },
        });
        continue;
      }
      list.push({
        label: `Play on ${serviceStyle(link.name).label}`,
        hint: link.url ? "Opens the title directly" : "No direct link: opens the app's home screen",
        action: { kind: "play", link },
      });
    }
    if (window.ButacaTV) list.push({ label: "Find on Google TV", action: { kind: "search" } });
    if (window.ButacaTV?.canOpen && (o.links ?? []).some((l) => l.url && !hasNoLink(l))) {
      list.push({ label: "Check links", hint: "Shows which link formats each app accepts", action: { kind: "diag" } });
    }
    if (o.item.status !== "watching") list.push({ label: "Mark as watching", action: { kind: "status", status: "watching" } });
    list.push({ label: "We've watched it", action: { kind: "status", status: "watched" } });
    if (o.item.status) list.push({ label: "Remove from list", action: { kind: "remove" } });
    list.push({ label: "Back", action: { kind: "close" } });
    return list;
  }, []);

  const openDetails = useCallback(async (item: TvItem) => {
    setOverlay({ item, links: null, focus: 0, message: null });
    try {
      const res = await fetch(`/api/tv/links?id=${encodeURIComponent(item.id)}`);
      const { links } = (await res.json()) as { links: TvLink[] };
      setOverlay((o) => (o && o.item.id === item.id ? { ...o, links } : o));
    } catch {
      setOverlay((o) => (o && o.item.id === item.id ? { ...o, links: [], message: "Couldn't load where to watch." } : o));
    }
  }, []);

  const run = useCallback(
    async (o: Overlay, action: Action) => {
      const item = o.item;
      switch (action.kind) {
        case "close":
          setOverlay(null);
          return;
        case "play": {
          const { link } = action;
          let result = "opened";
          if (hasNoLink(link)) window.ButacaTV?.copy?.(item.title);
          if (window.ButacaTV) {
            result = window.ButacaTV.open(link.service, linkCandidates(link.service, link.url, link.alt).join("\n"), item.title);
          } else {
            window.open(link.url ?? `https://www.google.com/search?q=${encodeURIComponent(item.title + " " + link.name)}`, "_blank");
          }
          if (result === "not_installed") {
            setOverlay({ ...o, message: `${serviceStyle(link.name).label} isn't installed on this TV.` });
            return;
          }
          if (result === "error") {
            setOverlay({ ...o, message: "Couldn't open the app." });
            return;
          }
          if (result === "app") setToast(`Opened ${serviceStyle(link.name).label}. Search for “${item.title}”.`);
          setOverlay(null);
          if (item.status !== "watching") void setStatus(item.id, "watching");
          return;
        }
        case "search": {
          const result = window.ButacaTV?.search(item.title);
          if (result !== "opened") setOverlay({ ...o, message: "Google TV search isn't available here." });
          else setOverlay(null);
          return;
        }
        case "status":
          setOverlay(null);
          setToast(action.status === "watched" ? `Marked “${item.title}” as watched. Rate it on your phone.` : `“${item.title}” moved to Continue watching.`);
          await setStatus(item.id, action.status);
          return;
        case "diag": {
          const bridge = window.ButacaTV!;
          const rows = (o.links ?? []).flatMap((l) =>
            linkCandidates(l.service, l.url, l.alt).map((url) => ({ service: l.service, url, status: bridge.canOpen!(l.service, url) })),
          );
          setOverlay({ ...o, diag: { rows, focus: 0, message: null } });
          return;
        }
        case "remove":
          setOverlay(null);
          setToast(`Removed “${item.title}”.`);
          await removeEntry(item.id);
          return;
      }
    },
    [],
  );

  const refreshRecs = useCallback(async () => {
    setRefreshing(true);
    const fd = new FormData();
    fd.set("mood", "");
    const err = await generateRecommendations(null, fd);
    setRefreshing(false);
    setToast(err ?? "New picks are ready.");
  }, []);

  // Back button from the native shell: close the overlay if one is open.
  useEffect(() => {
    window.__butacaBack = () => {
      const o = overlayRef.current;
      if (o?.diag) {
        setOverlay({ ...o, diag: null });
        return true;
      }
      if (o) {
        setOverlay(null);
        return true;
      }
      return false;
    };
    return () => {
      delete window.__butacaBack;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const o = overlayRef.current;
      const key = e.key;
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape", "Backspace", " "].includes(key)) return;
      e.preventDefault();

      if (o?.diag) {
        const d = o.diag;
        if (key === "ArrowUp") setOverlay({ ...o, diag: { ...d, focus: Math.max(0, d.focus - 1), message: null } });
        else if (key === "ArrowDown") setOverlay({ ...o, diag: { ...d, focus: Math.min(d.rows.length - 1, d.focus + 1), message: null } });
        else if (key === "Escape" || key === "Backspace") setOverlay({ ...o, diag: null });
        else if (key === "Enter" || key === " ") {
          const row = d.rows[d.focus];
          const result = row ? window.ButacaTV?.openUrl?.(row.service, row.url) : undefined;
          setOverlay({ ...o, diag: { ...d, message: `Row ${d.focus + 1}: ${result ?? "unsupported"}` } });
        }
        return;
      }

      if (o) {
        const actions = actionsFor(o);
        if (key === "ArrowUp") setOverlay({ ...o, focus: Math.max(0, o.focus - 1), message: null });
        else if (key === "ArrowDown") setOverlay({ ...o, focus: Math.min(actions.length - 1, o.focus + 1), message: null });
        else if (key === "Escape" || key === "Backspace") setOverlay(null);
        else if (key === "Enter" || key === " ") {
          const a = actions[Math.min(o.focus, actions.length - 1)];
          if (a) void run(o, a.action);
        }
        return;
      }

      if (!current) return;
      const c = colOf(current);
      if (key === "ArrowUp") setRow(Math.max(0, safeRow - 1));
      else if (key === "ArrowDown") setRow(Math.min(rows.length - 1, safeRow + 1));
      else if (key === "ArrowLeft") setCols((m) => ({ ...m, [current.key]: Math.max(0, c - 1) }));
      else if (key === "ArrowRight") setCols((m) => ({ ...m, [current.key]: Math.min(rowLength(current) - 1, c + 1) }));
      else if (key === "Enter" || key === " ") {
        const item = current.items[c];
        if (item) void openDetails(item);
        else if (current.refreshable && !refreshing) void refreshRecs();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const hero = overlay?.item ?? focusedItem;
  const meta = hero
    ? [
        hero.mediaType === "tv" ? "Series" : "Movie",
        hero.year,
        hero.mediaType === "tv" && hero.seasons ? `${hero.seasons} season${hero.seasons > 1 ? "s" : ""}` : null,
        hero.runtime ? `${hero.runtime} min${hero.mediaType === "tv" ? " / ep" : ""}` : null,
        hero.genres.slice(0, 3).join(", ") || null,
      ].filter(Boolean)
    : [];

  return (
    <div className="fixed inset-0 z-40 select-none overflow-hidden bg-bg text-text">
      {hero?.backdropPath && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={hero.id}
          src={`${TMDB_IMG}/w1280${hero.backdropPath}`}
          alt=""
          className="absolute right-0 top-0 h-[30rem] w-[64rem] object-cover opacity-60 [mask-image:linear-gradient(to_left,black_40%,transparent),linear-gradient(to_bottom,black_60%,transparent)] [mask-composite:intersect]"
        />
      )}

      {/* Hero */}
      <div className="absolute left-[4rem] top-[2.5rem] w-[48rem] space-y-[0.9rem]">
        <p className="text-[1.6rem] font-semibold text-muted">
          <span className="text-accent">●</span> Butaca
        </p>
        {hero ? (
          <>
            <h1 className="line-clamp-2 text-[4rem] font-semibold leading-[1.05] tracking-tight">{hero.title}</h1>
            <p className="text-[1.5rem] text-muted">{meta.join(" · ")}</p>
            <div className="flex flex-wrap gap-[0.6rem]">
              {hero.services.map((s) => (
                <span key={s} className={`rounded-[0.4rem] px-[0.8rem] py-[0.3rem] text-[1.2rem] font-semibold ${serviceStyle(s).className}`}>
                  {serviceStyle(s).label}
                </span>
              ))}
            </div>
            {hero.reason ? (
              <p className="line-clamp-3 text-[1.6rem] leading-snug text-accent">{hero.reason}</p>
            ) : (
              <p className="line-clamp-3 text-[1.5rem] leading-snug text-text/80">{hero.overview}</p>
            )}
          </>
        ) : current?.refreshable ? (
          <h1 className="text-[3rem] font-semibold">{refreshing ? "Picking something for you…" : "Get new picks for tonight"}</h1>
        ) : (
          <h1 className="text-[3rem] font-semibold">Your list is empty. Add things from your phone.</h1>
        )}
      </div>

      {/* Rows: the focused row sits at a fixed position, the next one peeks below */}
      <div className="absolute inset-x-0 bottom-0 top-[25rem] overflow-hidden">
      <div className="pt-[1.5rem] transition-transform duration-200" style={{ transform: `translateY(-${safeRow * 23}rem)` }}>
        {rows.map((r, ri) => {
          const c = colOf(r);
          const offset = Math.max(0, c - 1) * 13.5;
          return (
            <section key={r.key} className={`h-[23rem] transition-opacity ${ri === safeRow ? "opacity-100" : "opacity-50"}`}>
              <h2 className="mb-[1rem] ml-[4rem] text-[1.6rem] font-semibold">{r.title}</h2>
              <div className="flex gap-[1.5rem] pl-[4rem] transition-transform duration-150" style={{ transform: `translateX(-${offset}rem)` }}>
                {r.items.map((it, ci) => (
                  <Poster key={it.id} item={it} focused={!overlay && ri === safeRow && ci === c} />
                ))}
                {r.refreshable && (
                  <div
                    className={`flex aspect-[2/3] w-[12rem] shrink-0 flex-col items-center justify-center gap-[1rem] rounded-[0.8rem] border-[0.2rem] border-dashed border-line text-center text-[1.4rem] transition-transform ${
                      !overlay && ri === safeRow && c === r.items.length ? "scale-110 border-accent text-accent" : "text-muted"
                    }`}
                    data-id={REFRESH_ID}
                  >
                    <span className="text-[3rem]">{refreshing ? "…" : "↻"}</span>
                    {refreshing ? "Thinking…" : "New picks"}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      </div>

      {/* Link diagnostics */}
      {overlay?.diag && (
        <div className="absolute inset-0 z-50 bg-bg p-[3rem]">
          <p className="text-[2rem] font-semibold">Check links: {overlay.item.title}</p>
          <p className="mb-[1.5rem] text-[1.2rem] text-muted">
            ✓ = the app says it accepts this link. Press OK on a row to try it, then come back with Back. Take a photo of this screen.
            {" "}Apps: {[...new Set(overlay.diag.rows.map((r) => r.service))].map((sv) => `${sv} = ${window.ButacaTV?.packageFor?.(sv) || "not found"}`).join(", ")}
          </p>
          <ul className="space-y-[0.4rem]">
            {overlay.diag.rows.map((r, i) => (
              <li
                key={i}
                className={`flex gap-[1rem] rounded-[0.6rem] px-[1rem] py-[0.5rem] font-mono text-[1.15rem] ${
                  i === overlay.diag!.focus ? "bg-accent text-accent-ink" : "bg-surface-2"
                }`}
              >
                <span className="w-[1.5rem]">{r.status === "yes" ? "✓" : "✗"}</span>
                <span className="w-[1.5rem]">{i + 1}</span>
                <span className="truncate">{r.url}</span>
              </li>
            ))}
          </ul>
          {overlay.diag.message && <p className="mt-[1rem] text-[1.4rem] text-accent">{overlay.diag.message}</p>}
        </div>
      )}

      {/* Details / play menu */}
      {overlay && !overlay.diag && (
        <div className="absolute inset-0 flex items-center justify-end bg-black/60">
          <div className="mr-[4rem] w-[36rem] space-y-[1rem] rounded-[1.2rem] bg-surface/95 p-[2rem]">
            <p className="line-clamp-2 text-[2rem] font-semibold">{overlay.item.title}</p>
            {overlay.links === null ? (
              <p className="text-[1.4rem] text-muted">Finding where to watch…</p>
            ) : (
              <ul className="space-y-[0.6rem]">
                {actionsFor(overlay).map((a, i) => (
                  <li
                    key={a.label}
                    className={`rounded-[0.8rem] px-[1.4rem] py-[1rem] text-[1.6rem] ${
                      i === overlay.focus ? "bg-accent font-semibold text-accent-ink" : "bg-surface-2 text-text"
                    }`}
                  >
                    {a.label}
                    {a.hint && <span className="block text-[1.1rem] font-normal opacity-70">{a.hint}</span>}
                  </li>
                ))}
              </ul>
            )}
            {overlay.message && <p className="text-[1.3rem] text-red-300">{overlay.message}</p>}
            {typeof window !== "undefined" && window.ButacaTV?.version && (
              <p className="text-right text-[1rem] text-muted">TV app {window.ButacaTV.version()}</p>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="absolute bottom-[3rem] left-1/2 -translate-x-1/2 rounded-full bg-surface-2 px-[2rem] py-[1rem] text-[1.5rem] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
