import { ImageResponse } from "next/og";

const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME || "CoachingPulse";

export const runtime = "edge";
export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#010303",
          borderRadius: 36,
          border: "4px solid #26302D",
          color: "#21CF44",
          fontSize: 108,
          fontWeight: 800,
          lineHeight: 1,
        }}
      >
        {PRODUCT_NAME.charAt(0).toUpperCase()}
      </div>
    ),
    { ...size }
  );
}
