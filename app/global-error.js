"use client";

import { useEffect } from "react";

// Catches a failure in the root layout, so it renders its own <html> and <body>
// and cannot rely on the app stylesheet.
export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error("[CoachingPulse] root error", error);
    fetch("/api/monitor/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: String(error?.message || "Unknown root error").slice(0, 400),
        digest: error?.digest || null,
        path: typeof window !== "undefined" ? window.location.pathname : null,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#010303",
          color: "#F9F9EF",
          fontFamily:
            "'Gabarito', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <main style={{ width: "100%", maxWidth: "36rem" }}>
          <p
            style={{
              margin: 0,
              fontSize: "11px",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#21CF44",
              fontWeight: 600,
            }}
          >
            Something broke
          </p>
          <h1
            style={{
              margin: "12px 0 0",
              fontSize: "40px",
              lineHeight: 1.02,
              letterSpacing: "-0.02em",
              fontWeight: 800,
            }}
          >
            The portal could not start.
          </h1>
          <p style={{ margin: "16px 0 0", fontSize: "16px", lineHeight: 1.6, color: "#ADB3A9" }}>
            The operator has been notified automatically. Reload in a moment; if it keeps failing,
            send this reference and the time it broke to your administrator.
          </p>
          {error?.digest ? (
            <p
              style={{
                margin: "14px 0 0",
                fontSize: "11px",
                letterSpacing: "0.04em",
                color: "#7E867F",
              }}
            >
              Reference: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: "24px",
              minHeight: "48px",
              padding: "0 24px",
              borderRadius: "6px",
              border: "1px solid transparent",
              background: "#F9F9EF",
              color: "#010303",
              fontSize: "14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
