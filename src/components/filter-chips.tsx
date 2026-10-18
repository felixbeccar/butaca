import Link from "next/link";

export function FilterChips({
  basePath,
  params,
  name,
  options,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  name: string;
  options: { value: string; label: string }[];
}) {
  const current = params[name] ?? options[0].value;
  return (
    <div className="flex gap-1 rounded-full bg-surface p-1">
      {options.map((o) => {
        const next = { ...params, [name]: o.value === options[0].value ? undefined : o.value };
        const qs = new URLSearchParams(
          Object.entries(next).filter((e): e is [string, string] => !!e[1]),
        ).toString();
        return (
          <Link
            key={o.value}
            href={qs ? `${basePath}?${qs}` : basePath}
            scroll={false}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              current === o.value ? "bg-surface-2 text-text shadow" : "text-muted hover:text-text"
            }`}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}
