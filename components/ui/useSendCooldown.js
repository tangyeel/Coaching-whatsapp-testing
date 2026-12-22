"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_PREFIX = "cp_send_cooldown:";
const expiryByKey = new Map();

function readExpiry(scopeKey) {
  if (!scopeKey) return 0;
  const inMemory = expiryByKey.get(scopeKey) || 0;
  if (inMemory > Date.now()) return inMemory;
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${scopeKey}`);
    const parsed = Number(raw || 0);
    if (Number.isFinite(parsed) && parsed > Date.now()) {
      expiryByKey.set(scopeKey, parsed);
      return parsed;
    }
    if (raw) window.sessionStorage.removeItem(`${STORAGE_PREFIX}${scopeKey}`);
  } catch {
    // Ignore storage access errors in private/restricted contexts
  }
  return 0;
}

function writeExpiry(scopeKey, expiresAt) {
  if (!scopeKey) return;
  if (expiresAt > Date.now()) {
    expiryByKey.set(scopeKey, expiresAt);
    try {
      window.sessionStorage.setItem(`${STORAGE_PREFIX}${scopeKey}`, String(expiresAt));
    } catch {
      // Ignore storage quota/access errors
    }
  } else {
    expiryByKey.delete(scopeKey);
    try {
      window.sessionStorage.removeItem(`${STORAGE_PREFIX}${scopeKey}`);
    } catch {
      // Ignore
    }
  }
}

/**
 * Keeps a send button locked for a few seconds after a dispatch so a second tap
 * cannot bill the same parents twice. When `scopeKey` is provided (for example
 * `attendance:<batchId>:<date>` or `marks:<assessmentId>`), the expiry timestamp
 * survives batch switches and page refreshes via memory + sessionStorage.
 */
export default function useSendCooldown(seconds = 10, scopeKey = null) {
  const [remaining, setRemaining] = useState(0);
  const timer = useRef(null);
  const expiryRef = useRef(0);
  const activeKeyRef = useRef(scopeKey);
  activeKeyRef.current = scopeKey;

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  const syncCountdown = useCallback(() => {
    const expiresAt = expiryRef.current;
    const msLeft = expiresAt - Date.now();
    if (msLeft <= 0) {
      clearTimer();
      expiryRef.current = 0;
      if (activeKeyRef.current) writeExpiry(activeKeyRef.current, 0);
      setRemaining(0);
      return;
    }
    setRemaining(Math.ceil(msLeft / 1000));
  }, [clearTimer]);

  const scheduleFrom = useCallback(
    (expiresAt) => {
      clearTimer();
      expiryRef.current = expiresAt;
      const msLeft = expiresAt - Date.now();
      if (msLeft <= 0) {
        setRemaining(0);
        return;
      }
      setRemaining(Math.ceil(msLeft / 1000));
      timer.current = setInterval(syncCountdown, 250);
    },
    [clearTimer, syncCountdown]
  );

  useEffect(() => {
    if (!scopeKey) {
      clearTimer();
      expiryRef.current = 0;
      setRemaining(0);
      return;
    }
    const storedExpiry = readExpiry(scopeKey);
    scheduleFrom(storedExpiry);
  }, [scopeKey, clearTimer, scheduleFrom]);

  const stop = useCallback(() => {
    clearTimer();
    expiryRef.current = 0;
    if (activeKeyRef.current) writeExpiry(activeKeyRef.current, 0);
    setRemaining(0);
  }, [clearTimer]);

  const start = useCallback(
    (overrideSeconds) => {
      const duration =
        Number.isFinite(Number(overrideSeconds)) && Number(overrideSeconds) > 0
          ? Number(overrideSeconds)
          : seconds;
      const expiresAt = Date.now() + Math.max(1, Math.round(duration)) * 1000;
      if (activeKeyRef.current) writeExpiry(activeKeyRef.current, expiresAt);
      scheduleFrom(expiresAt);
    },
    [seconds, scheduleFrom]
  );

  useEffect(() => clearTimer, [clearTimer]);

  return { remaining, locked: remaining > 0, start, stop };
}
