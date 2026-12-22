/**
 * Field: label above, control in the middle, hint or error below.
 * Pair with the `.field` input class and `fieldA11y` for aria wiring.
 */
export default function Field({
  id,
  label,
  hint,
  error,
  required = false,
  optional = false,
  className = "",
  children,
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label ? (
        <label htmlFor={id} className="block text-[13px] font-semibold text-light">
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          ) : optional ? (
            <span className="ml-1.5 text-xs font-medium text-light-subtle">
              Optional
            </span>
          ) : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-snug text-light-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function fieldA11y(id, error, hint) {
  return {
    "aria-invalid": error ? "true" : undefined,
    "aria-describedby": error
      ? `${id}-error`
      : hint
      ? `${id}-hint`
      : undefined,
  };
}
