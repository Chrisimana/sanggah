import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Gambar pratinjau saat tautan dibagikan. Dibuat sekali saat build dari logo lengkap yang ada di public/logo. */
export const alt = "Sanggah: Uji bukti sebelum banding";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function GambarPratinjau() {
  const logo = await readFile(join(process.cwd(), "public/logo/logo-lengkap.svg"));
  const src = `data:image/svg+xml;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#E4E8E3",
        }}
      >
        <div
          style={{
            width: 1040,
            height: 470,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 72px",
            background: "#FBFCFA",
            border: "2px solid #C4CCC5",
            borderRadius: 2,
            color: "#1D2421",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse hanya menerima <img>, bukan next/image */}
          <img src={src} width={760} height={198} alt="" />
          <div style={{ marginTop: 36, fontSize: 38, lineHeight: 1.3 }}>
            Periksa bukti banding retur terhadap syarat, lalu lihat celahnya lebih dulu.
          </div>
          <div style={{ marginTop: 18, fontSize: 26, color: "#4A544F" }}>
            Untuk seller Shopee. Tidak berafiliasi dengan Shopee.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
