"use client";
import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import IconSwap from "@/components/ui/IconSwap";

/**
 * Two password inputs with live rule chips and 44px visibility toggles.
 * Minimum length is 8 characters everywhere in the auth family.
 */
export default function PasswordFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmChange,
  passwordId = "password",
  confirmId = "confirm-password",
  passwordLabel = "New password",
  confirmLabel = "Confirm password",
  error = "",
  onClearError,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const hasMinChars = password.length >= 8;
  const passwordsMatch = Boolean(password) && password === confirmPassword;

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={passwordId} className="block text-xs font-semibold text-light">
          {passwordLabel}
        </label>
        <div className="relative flex items-center">
          <input
            id={passwordId}
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => {
              onPasswordChange(e.target.value);
              if (error && onClearError) onClearError();
            }}
            placeholder="Minimum 8 characters"
            aria-invalid={Boolean(error)}
            className="field pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:text-light"
          >
            <IconSwap first={Eye} second={EyeOff} active={showPassword} size={18} />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={confirmId} className="block text-xs font-semibold text-light">
          {confirmLabel}
        </label>
        <div className="relative flex items-center">
          <input
            id={confirmId}
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => {
              onConfirmChange(e.target.value);
              if (error && onClearError) onClearError();
            }}
            placeholder="Repeat password"
            aria-invalid={Boolean(error)}
            className="field pr-12"
          />
          <button
            type="button"
            onClick={() => setShowConfirm((prev) => !prev)}
            aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
            className="absolute right-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:text-light"
          >
            <IconSwap first={Eye} second={EyeOff} active={showConfirm} size={18} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            hasMinChars
              ? "border-accent/30 bg-accent-soft text-accent"
              : "border-light/15 bg-surface-2 text-light-muted"
          }`}
        >
          {hasMinChars && <Check className="h-3 w-3" aria-hidden="true" />}
          <span>8+ characters</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            passwordsMatch
              ? "border-accent/30 bg-accent-soft text-accent"
              : "border-light/15 bg-surface-2 text-light-muted"
          }`}
        >
          {passwordsMatch && <Check className="h-3 w-3" aria-hidden="true" />}
          <span>Passwords match</span>
        </span>
      </div>
    </div>
  );
}
