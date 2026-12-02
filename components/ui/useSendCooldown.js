"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps a send button locked for a few seconds after a dispatch. Every WhatsApp
 * message is paid and cannot be recalled, so a second tap straight after the
 * first is the most expensive mistake on these screens. The lock starts when the
 * request finishes and counts down in the button label.
 *
 * Usage:
 *   const cooldown = useSendCooldown(5);
 *   <button disabled={sending || cooldown.locked} onClick={cooldown.start}>
 */
export default function useSendCooldown(seconds = 5) {
  const [remaining, setRemaining] = useState(0);
  const timer = useRef(null);

  const stop = useCallback(() => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
    setRemaining(0);
  }, []);

  const start = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    let left = Math.max(1, Math.round(seconds));
    setRemaining(left);
    timer.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(timer.current);
        timer.current = null;
        setRemaining(0);
      } else {
        setRemaining(left);
      }
    }, 1000);
  }, [seconds]);

  // A screen can unmount mid countdown, for example when the batch changes.
  useEffect(() => stop, [stop]);

  return { remaining, locked: remaining > 0, start, stop };
}
