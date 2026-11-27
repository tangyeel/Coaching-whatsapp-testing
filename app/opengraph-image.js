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
          backgroundColor: "#FBF9F5",
          color: "#181715",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          border: "12px solid #E5E0D5",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "8px",
              backgroundColor: "#1F4E3D",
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
          <div style={{ fontSize: "58px", lineHeight: 1.12, color: "#181715" }}>
            WhatsApp Attendance, Fee Reminders &amp; Report Cards for Indian Coaching Institutes.
          </div>
          <div style={{ fontSize: "24px", fontFamily: "sans-serif", color: "#5C5852" }}>
            Classroom roll-call, Meta Cloud Utility alerts, and printable A4 stationery.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "20px",
            fontFamily: "sans-serif",
            color: "#1F4E3D",
            borderTop: "2px solid #E5E0D5",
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
