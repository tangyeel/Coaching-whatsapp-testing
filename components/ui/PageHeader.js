/**
 * PageHeader: the huge clear header every route opens with.
 * Eyebrow, large title (56px desktop / 34px mobile), one sentence,
 * and at most one primary action.
 */
export default function PageHeader({
  eyebrow,
  title,
  sentence,
  actions,
  className = "",
}) {
  return (
    <header
      className={`flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-2 font-extrabold leading-[1.02] tracking-[-0.03em] text-light text-[34px] sm:text-[56px]">
          {title}
        </h1>
        {sentence ? (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-light-muted">
            {sentence}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>
      ) : null}
    </header>
  );
}
