"use client";

import { useEffect } from "react";

// `app/error.js` catches render errors inside the layout. This one catches a
// failure in the root layout itself, which replaces the whole document, so it
// must render its own <html> and <body> and cannot rely on the app stylesheet.
// The report is the point: an operator hears about the break even when the page
// cannot draw itself.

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
          background: "#f4f1ea",
          color: "#1c1a17",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "32rem",
            background: "#fffdf8",
            border: "1px solid #d8d2c4",
            borderRadius: "14px",
            padding: "32px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "11px",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#8a5a44",
              fontWeight: 600,
            }}
          >
            Something broke
          </p>
          <h1 style={{ margin: "10px 0 0", fontSize: "24px", lineHeight: 1.25, fontWeight: 500 }}>
            The portal could not start.
          </h1>
          <p style={{ margin: "12px 0 0", fontSize: "14px", lineHeight: 1.6, color: "#5c554a" }}>
            The operator has been notified automatically. Reload in a moment; if it keeps
            failing, send this reference and the time it broke to your administrator.
          </p>
          {error?.digest ? (
            <p
              style={{
                margin: "14px 0 0",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "11px",
                color: "#8b8578",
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
              padding: "0 22px",
              borderRadius: "10px",
              border: "1px solid #1c1a17",
              background: "#1c1a17",
              color: "#fffdf8",
              fontSize: "14px",
              fontWeight: 600,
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
