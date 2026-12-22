/**
 * LedgerStrip: real numbers on hairlines, not cards. Numbers render at a
 * large size in tabular numerals; labels are uppercase micro.
 */
export default function LedgerStrip({ items = [], className = "" }) {
  const count = items.length;
  const cols =
    count >= 4
      ? "grid-cols-2 lg:grid-cols-4"
      : count === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : count === 2
      ? "grid-cols-2"
      : "grid-cols-1";

  function cellBorder(index) {
    if (count <= 2) {
      return index === 1 ? "border-l border-light/10 pl-5 sm:pl-7" : "pr-4 sm:pr-6";
    }
    if (count === 3) {
      const base = index > 0 ? "border-t border-light/10 pt-5 sm:border-t-0 sm:pt-5" : "";
      const left = index > 0 ? "sm:border-l sm:border-light/10 sm:pl-7" : "";
      const right = index < 2 ? "sm:pr-6" : "";
      return `${base} ${left} ${right}`.trim();
    }
    const row = Math.floor(index / 2);
    const col = index % 2;
    const parts = [];
    if (row > 0) parts.push("border-t border-light/10 pt-5 lg:border-t-0 lg:pt-5");
    if (col === 0) parts.push("pr-4 sm:pr-6");
    if (col === 1) parts.push("border-l border-light/10 pl-5 sm:pl-7 lg:pr-6");
    if (count === 4 && index >= 2) parts.push("lg:border-l lg:border-light/10 lg:pl-7");
    if (index === count - 1) parts.push("lg:pr-0");
    return parts.join(" ");
  }

  return (
    <dl className={`grid ${cols} border-y border-light/10 ${className}`}>
      {items.map((item, index) => (
        <div key={item.label || index} className={`min-w-0 py-5 ${cellBorder(index)}`}>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            {item.label}
          </dt>
          <dd
            className={`tnum mt-2 text-[32px] font-extrabold leading-none tracking-[-0.03em] sm:text-[40px] ${
              item.tone === "danger"
                ? "text-danger"
                : item.tone === "accent"
                ? "text-accent"
                : item.tone === "muted"
                ? "text-light-muted"
                : "text-light"
            }`}
          >
            {item.value}
          </dd>
          {item.hint ? (
            <dd className="mt-2 text-[13px] leading-snug text-light-muted">{item.hint}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
