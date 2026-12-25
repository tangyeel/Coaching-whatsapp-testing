import { ImageResponse } from "next/og";

const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME || "CoachingPulse";

export const runtime = "edge";
export const alt = `${PRODUCT_NAME} - WhatsApp Operations OS for Indian Coaching Institutes`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "#010303",
          color: "#F9F9EF",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "8px",
              backgroundColor: "#21CF44",
              color: "#010303",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "30px",
              fontWeight: 800,
            }}
          >
            {PRODUCT_NAME.charAt(0).toUpperCase()}
          </div>
          <div style={{ fontSize: "30px", fontWeight: 800 }}>{PRODUCT_NAME}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "980px" }}>
          <div style={{ fontSize: "64px", lineHeight: 1.02, fontWeight: 800, letterSpacing: "-0.03em" }}>
            Attendance and fees, handled on WhatsApp.
          </div>
          <div style={{ fontSize: "24px", color: "#ADB3A9" }}>
            Classroom roll-call, absent notices, fee reminders, and printable A4 stationery.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "20px",
            color: "#ADB3A9",
            borderTop: "1px solid #26302D",
            paddingTop: "24px",
          }}
        >
          <span>Plans from ₹14,999/yr + GST</span>
          <span>Meta Cloud API · PostgreSQL RLS</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
