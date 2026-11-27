import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "CoachingPulse - WhatsApp Operations OS for Indian Coaching Institutes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "#F6F7FC",
          color: "#0D1224",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          border: "12px solid #E2E5F1",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "8px",
              backgroundColor: "#4F46E5",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
            }}
          >
            C
          </div>
          <div style={{ fontSize: "28px", fontWeight: 600 }}>CoachingPulse</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div style={{ fontSize: "58px", lineHeight: 1.12, color: "#0D1224" }}>
            WhatsApp Attendance, Fee Reminders &amp; Report Cards for Indian Coaching Institutes.
          </div>
          <div style={{ fontSize: "24px", fontFamily: "sans-serif", color: "#4B5369" }}>
            Classroom roll-call, Meta Cloud Utility alerts, and printable A4 stationery.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "20px",
            fontFamily: "sans-serif",
            color: "#4F46E5",
            borderTop: "2px solid #E2E5F1",
            paddingTop: "24px",
          }}
        >
          <span>Plans from ₹1,499/mo + GST</span>
          <span>Meta Cloud API · PostgreSQL RLS</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
