/**
 * Shared form-control styling. Kept in one module so the portal keeps a single
 * definition of the input and select treatment (44px touch target, base text on
 * mobile) instead of every screen carrying its own copy.
 */
export const INPUT_CLASS =
  "w-full bg-paper border border-rule-strong rounded-lg px-3.5 min-h-[44px] text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp transition-colors";

export const SELECT_CLASS =
  "bg-paper border border-rule-strong rounded-lg px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp transition-colors";
