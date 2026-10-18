import { posterUrl } from "@/lib/config";

// Deterministic gradient fallback when TMDB has no poster.
function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function Poster({
  path,
  title,
  size = "w342",
  className = "",
}: {
  path: string | null;
  title: string;
  size?: string;
  className?: string;
}) {
  const url = posterUrl(path, size);
  const h = hue(title);
  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden rounded-xl bg-surface-2 ${className}`}
      style={url ? undefined : { background: `linear-gradient(160deg, hsl(${h} 45% 28%), hsl(${(h + 40) % 360} 40% 12%))` }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={title} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-end p-3">
          <span className="text-sm font-semibold leading-tight text-white/90">{title}</span>
        </div>
      )}
    </div>
  );
}
