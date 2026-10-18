import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0b0f" }}>
        <svg width="120" height="120" viewBox="0 0 64 64">
          <path d="M18 40V24a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v16" fill="none" stroke="#f5b942" strokeWidth="5" strokeLinecap="round" />
          <rect x="13" y="34" width="38" height="10" rx="4" fill="#f5b942" />
          <path d="M19 44v6M45 44v6" stroke="#f5b942" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    size,
  );
}
