"use client";
import { useState } from "react";
import { Check } from "lucide-react";

/**
 * Normalizes any pasted Indian mobile input (+91 98765-43210, 09876543210, etc.)
 * into clean 10 digits where possible.
 */
export function normalizeIndianPhoneDigits(raw) {
  if (!raw) return "";
  let digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length > 10) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length > 10) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function isValidIndianMobile(digits) {
  return /^[6-9]\d{9}$/.test(normalizeIndianPhoneDigits(digits));
}

export default function PhoneInputIN({
  id = "phone",
  name = "phone",
  label = "WhatsApp Mobile Number",
  value = "",
  onChange,
  onBlurValidate,
  error = "",
  helperText = "",
  required = false,
  placeholder = "e.g. 98765 43210",
  disabled = false,
}) {
  const [touched, setTouched] = useState(false);
  const digits = normalizeIndianPhoneDigits(value);
  const isValid = isValidIndianMobile(digits);

  function handleInputChange(e) {
    const cleaned = normalizeIndianPhoneDigits(e.target.value);
    onChange(cleaned);
  }

  function handleBlur() {
    setTouched(true);
    if (onBlurValidate) {
      onBlurValidate(digits);
    }
  }

  return (
    <div className="space-y-1.5 text-left">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-ink">
          {label}
          {required && <span className="text-terracotta-ink ml-0.5">*</span>}
        </label>
      )}

      <div
        className={`flex items-center rounded-md border bg-sheet transition-colors min-h-[44px] overflow-hidden ${
          error
            ? "border-terracotta ring-1 ring-terracotta/20"
            : "border-rule focus-within:border-stamp focus-within:ring-1 focus-within:ring-stamp/20"
        } ${disabled ? "bg-well opacity-70" : ""}`}
      >
        <span
          className="px-3 py-2.5 bg-well border-r border-rule text-xs font-mono font-medium text-ink-muted select-none shrink-0"
          aria-hidden="true"
        >
          +91
        </span>

        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          required={required}
          disabled={disabled}
          value={digits}
          onChange={handleInputChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : helperText ? `${id}-help` : undefined}
          className="w-full px-3 py-2 bg-transparent text-base sm:text-sm text-ink placeholder:text-ink-subtle font-sans tnum focus:outline-none"
        />

        {isValid && !error && (
          <span
            className="pr-3 text-stamp-ink shrink-0"
            title="Valid 10-digit Indian mobile number"
            aria-label="Valid mobile number"
          >
            <Check className="w-4 h-4" />
          </span>
        )}
      </div>

      {error ? (
        <p id={`${id}-error`} className="text-xs text-terracotta-ink font-medium" role="alert">
          {error}
        </p>
      ) : (
        helperText && (
          <p id={`${id}-help`} className="text-xs text-ink-muted leading-snug">
            {helperText}
          </p>
        )
      )}
    </div>
  );
}
