import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/BrandMark";

export const alt = "LendLoop — Borrow what you need. Lend what you don't.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 68px",
          backgroundColor: "#0a0b0d",
          backgroundImage: "radial-gradient(circle at 82% 45%, rgba(23, 164, 243, 0.20), rgba(10, 11, 13, 0) 55%)",
          color: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 28,
            borderBottom: "1px solid #1f2330",
          }}
        >
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, letterSpacing: "-0.03em" }}>LendLoop</div>
          <div style={{ display: "flex", fontSize: 20, letterSpacing: "0.12em", textTransform: "uppercase", color: "#17a4f3" }}>
            Neighborhood Tool Lending Board
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 72, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.06 }}>
            <div style={{ display: "flex" }}>Borrow what</div>
            <div style={{ display: "flex" }}>you need.</div>
            <div style={{ display: "flex", color: "#7ad4ff" }}>Lend what you</div>
            <div style={{ display: "flex", color: "#7ad4ff" }}>don&apos;t.</div>
          </div>
          <BrandMark size={340} />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            paddingTop: 24,
            borderTop: "1px solid #1f2330",
            color: "#c8cdd6",
            fontSize: 20,
          }}
        >
          <div style={{ display: "flex" }}>Owners decide who borrows their tools</div>
          <div style={{ display: "flex", color: "#7e8694" }}>Shelf index · Loans · Returns</div>
        </div>
      </div>
    ),
    size,
  );
}
