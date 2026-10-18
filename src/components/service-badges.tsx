import { serviceStyle } from "@/lib/services";

export function ServiceBadge({ name, dim = false }: { name: string; dim?: boolean }) {
  const s = serviceStyle(name);
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
        dim ? "bg-white/5 text-muted" : s.className
      }`}
    >
      {s.label}
    </span>
  );
}

export function ServiceBadges({ mine, other }: { mine: string[]; other?: string[] }) {
  if (mine.length === 0 && (!other || other.length === 0)) {
    return <span className="text-[11px] text-muted">Not streaming in Spain</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {mine.map((n) => (
        <ServiceBadge key={n} name={n} />
      ))}
      {mine.length === 0 && other && other.slice(0, 2).map((n) => <ServiceBadge key={n} name={n} dim />)}
    </div>
  );
}
