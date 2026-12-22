"use client";
import { useState } from "react";
import { Check } from "lucide-react";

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
  label = "WhatsApp mobile number",
  value = "",
  onChange,
  onBlurValidate,
  error = "",
  helperText = "",
  required = false,
  placeholder = "e.g. 98765 43210",
  disabled = false,
  variant = "dark",
  accentColor = "",
}) {
  const [, setTouched] = useState(false);
  const digits = normalizeIndianPhoneDigits(value);
  const isValid = isValidIndianMobile(digits);
  const light = variant === "light";

  function handleInputChange(e) {
    onChange(normalizeIndianPhoneDigits(e.target.value));
  }

  function handleBlur() {
    setTouched(true);
    if (onBlurValidate) {
      onBlurValidate(digits);
    }
  }

  const labelClass = light
    ? "block text-xs font-semibold text-[#0B0F0F]"
    : "block text-xs font-semibold text-light";
  const errorClass = light
    ? "text-xs font-medium text-[#B8262E]"
    : "text-xs font-medium text-danger";
  const helperClass = light
    ? "text-xs leading-snug text-[#4B5350]"
    : "text-xs leading-snug text-light-muted";
  const wrapClass = light
    ? `flex min-h-[52px] items-center overflow-hidden rounded-[6px] border bg-white ${
        error
          ? "border-[#B8262E]"
          : "border-black/20 focus-within:border-[var(--sheet-accent,#0b0f0f)] focus-within:shadow-[0_0_0_2px_var(--sheet-accent,#0b0f0f)]"
      } ${disabled ? "opacity-70" : ""}`
    : `flex min-h-[48px] items-center overflow-hidden rounded-[6px] border bg-surface-2 ${
        error
          ? "border-danger"
          : "border-light/15 focus-within:border-accent focus-within:shadow-[0_0_0_2px_var(--accent)]"
      } ${disabled ? "opacity-70" : ""}`;
  const prefixClass = light
    ? "shrink-0 select-none border-r border-black/15 bg-[#F2F3F1] px-3 py-2.5 text-sm font-semibold text-[#3F4644] tnum"
    : "shrink-0 select-none border-r border-light/15 bg-surface-3/60 px-3 py-2.5 text-sm font-semibold text-light-muted tnum";
  const inputClass = light
    ? "w-full min-h-[44px] bg-transparent px-3 py-2 text-base text-[#0B0F0F] placeholder:text-[#68706C] sm:text-sm tnum focus:outline-none"
    : "w-full min-h-[44px] bg-transparent px-3 py-2 text-base text-light placeholder:text-light-subtle sm:text-sm tnum focus:outline-none";

  return (
    <div
      className="space-y-1.5 text-left"
      style={light && accentColor ? { "--sheet-accent": accentColor } : undefined}
    >
      {label && (
        <label htmlFor={id} className={labelClass}>
          {label}
          {required && (
            <span className={`ml-0.5 ${light ? "text-[#B8262E]" : "text-danger"}`}>*</span>
          )}
        </label>
      )}

      <div className={wrapClass}>
        <span className={prefixClass} aria-hidden="true">
          +91
        </span>

        <input
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={20}
          required={required}
          disabled={disabled}
          value={digits}
          onChange={handleInputChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : helperText ? `${id}-help` : undefined}
          className={inputClass}
        />

        {isValid && !error && (
          <span
            className={`shrink-0 pr-3 ${light ? "text-[#0B0F0F]" : "text-accent"}`}
            title="Valid 10-digit Indian mobile number"
            aria-label="Valid mobile number"
          >
            <Check className="h-4 w-4" />
          </span>
        )}
      </div>

      {error ? (
        <p id={`${id}-error`} className={errorClass} role="alert">
          {error}
        </p>
      ) : (
        helperText && (
          <p id={`${id}-help`} className={helperClass}>
            {helperText}
          </p>
        )
      )}
    </div>
  );
}
