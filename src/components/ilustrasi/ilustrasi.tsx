import type { JenisIlustrasi } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Ilustrasi sederhana buatan sendiri sebagai pengganti foto bukti.
 * Warna diambil dari variabel --foto-* di globals.css.
 */

const v = (nama: string) => `var(--foto-${nama})`;

function Meja() {
  return (
    <>
      <rect width="320" height="240" fill={v("meja")} />
      <path d="M0 196 L320 182 L320 240 L0 240 Z" fill={v("meja-gelap")} opacity="0.55" />
    </>
  );
}

function Barcode({ x, y, w = 120, h = 26 }: { x: number; y: number; w?: number; h?: number }) {
  const batang = [3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1];
  const total = batang.reduce((a, b) => a + b + 1, 0);
  const skala = w / total;
  let pos = x;
  return (
    <g fill={v("garis")}>
      {batang.map((b, i) => {
        const el = <rect key={i} x={pos} y={y} width={b * skala} height={h} />;
        pos += (b + 1) * skala;
        return el;
      })}
    </g>
  );
}

function Botol({ x, y, tutup }: { x: number; y: number; tutup: boolean }) {
  return (
    <g>
      <rect x={x} y={y + 34} width="58" height="134" rx="14" fill={v("logam")} />
      <rect x={x + 8} y={y + 46} width="10" height="108" rx="5" fill="#ffffff" opacity="0.35" />
      <rect x={x} y={y + 92} width="58" height="34" fill={v("logam-gelap")} opacity="0.5" />
      <path d={`M${x + 10} ${y + 36} Q${x + 12} ${y + 18} ${x + 18} ${y + 16} L${x + 40} ${y + 16} Q${x + 46} ${y + 18} ${x + 48} ${y + 36} Z`} fill={v("logam")} />
      {tutup ? (
        <rect x={x + 15} y={y} width="28" height="20" rx="4" fill={v("tutup")} />
      ) : (
        <ellipse cx={x + 29} cy={y + 16} rx="11" ry="3.5" fill={v("garis")} />
      )}
    </g>
  );
}

function Mug({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x + 52} ${y + 18} q26 0 26 24 q0 24 -26 24`} fill="none" stroke={v("putih")} strokeWidth="9" />
      <rect x={x} y={y} width="56" height="74" rx="6" fill={v("putih")} />
      <ellipse cx={x + 28} cy={y + 2} rx="28" ry="6" fill="#e2e1da" />
      <rect x={x + 6} y={y + 10} width="6" height="56" rx="3" fill="#ffffff" />
    </g>
  );
}

function SepatuSamping({ x, y, balik = false }: { x: number; y: number; balik?: boolean }) {
  return (
    <g transform={balik ? `translate(${x * 2 + 130} 0) scale(-1 1)` : undefined}>
      <path
        d={`M${x} ${y + 40} Q${x} ${y + 6} ${x + 26} ${y + 4} L${x + 54} ${y + 2} Q${x + 70} ${y + 22} ${x + 96} ${y + 30} Q${x + 128} ${y + 38} ${x + 130} ${y + 52} L${x + 130} ${y + 58} L${x} ${y + 58} Z`}
        fill={v("kain")}
      />
      <rect x={x - 2} y={y + 54} width="134" height="10" rx="4" fill={v("putih")} />
      <path d={`M${x + 50} ${y + 12} l34 18 M${x + 46} ${y + 20} l34 16 M${x + 42} ${y + 28} l32 14`} stroke={v("putih")} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function Kardus({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <polygon points={`${x},${y} ${x + w},${y} ${x + w - 10},${y - 34} ${x + 10},${y - 34}`} fill={v("kardus-dalam")} />
      <polygon points={`${x},${y} ${x - 26},${y - 22} ${x + 8},${y - 30}`} fill={v("kardus-gelap")} />
      <polygon points={`${x + w},${y} ${x + w + 26},${y - 22} ${x + w - 8},${y - 30}`} fill={v("kardus-gelap")} />
      <rect x={x} y={y} width={w} height={h} fill={v("kardus")} />
    </g>
  );
}

function gambar(jenis: JenisIlustrasi, teksResi?: string) {
  switch (jenis) {
    case "botol-paket-retur":
      return (
        <>
          <Meja />
          <Kardus x={56} y={110} w={208} h={96} />
          <g transform="rotate(-78 160 112)">
            <Botol x={130} y={34} tutup={false} />
          </g>
          <rect x={74} y={132} width="84" height="54" fill={v("putih")} />
          <rect x={80} y={138} width="40" height="5" fill={v("garis")} />
          <Barcode x={80} y={150} w={70} h={20} />
          <path d="M150 110 l20 -6 l14 7 l18 -5" stroke="#e8d9ac" strokeWidth="6" fill="none" />
        </>
      );
    case "botol-isi-paket":
      return (
        <>
          <Meja />
          <Botol x={118} y={22} tutup={false} />
          <g fill={v("plastik")} opacity="0.9">
            <circle cx="232" cy="176" r="14" />
            <circle cx="252" cy="168" r="12" />
            <circle cx="246" cy="190" r="13" />
            <circle cx="268" cy="184" r="11" />
          </g>
        </>
      );
    case "botol-packing":
      return (
        <>
          <Meja />
          <Kardus x={70} y={118} w={180} h={92} />
          <Botol x={131} y={16} tutup />
          <rect x={70} y={150} width="180" height="60" fill={v("kardus")} />
          <g fill={v("plastik")} opacity="0.85">
            <circle cx="104" cy="120" r="13" />
            <circle cx="214" cy="122" r="12" />
          </g>
        </>
      );
    case "sepatu-paket-retur":
      return (
        <>
          <Meja />
          <path d="M60 70 Q160 40 262 72 L272 206 Q160 222 50 204 Z" fill={v("plastik")} />
          <rect x={86} y={96} width="150" height="88" fill={v("kardus")} />
          <rect x={86} y={96} width="150" height="18" fill={v("kardus-gelap")} />
          <rect x={150} y={128} width="70" height="40" fill={v("putih")} opacity="0.9" />
          <Barcode x={156} y={146} w={56} h={14} />
        </>
      );
    case "sepatu-sepasang":
      return (
        <>
          <Meja />
          <SepatuSamping x={30} y={110} />
          <SepatuSamping x={160} y={118} balik />
        </>
      );
    case "sepatu-sol":
      return (
        <>
          <Meja />
          <path d="M160 18 C210 18 222 70 214 120 C206 170 200 222 160 224 C120 222 114 170 106 120 C98 70 110 18 160 18 Z" fill={v("kain-gelap")} />
          <g stroke={v("kain")} strokeWidth="6" strokeLinecap="round">
            {Array.from({ length: 10 }, (_, i) => (
              <line key={i} x1="124" x2="196" y1={40 + i * 18} y2={40 + i * 18} />
            ))}
          </g>
          <g fill={v("tanah")}>
            <ellipse cx="146" cy="70" rx="16" ry="9" />
            <ellipse cx="178" cy="98" rx="12" ry="7" />
            <ellipse cx="152" cy="168" rx="18" ry="10" />
            <circle cx="186" cy="190" r="6" />
          </g>
          <path d="M132 34 q28 10 56 0" stroke={v("putih")} strokeWidth="3" fill="none" />
        </>
      );
    case "sepatu-packing":
      return (
        <>
          <Meja />
          <rect x={46} y={84} width="228" height="124" fill={v("putih")} />
          <rect x={46} y={84} width="228" height="12" fill="#dddcd4" />
          <SepatuSamping x={95} y={118} />
          <rect x={232} y={176} width="30" height="20" fill={v("tutup")} />
        </>
      );
    case "mug-packing":
      return (
        <>
          <Meja />
          <rect x={40} y={40} width="240" height="160" fill={v("kardus")} />
          <rect x={52} y={52} width="104" height="136" fill={v("kardus-dalam")} />
          <rect x={164} y={52} width="104" height="136" fill={v("kardus-dalam")} />
          <circle cx="104" cy="120" r="36" fill={v("putih")} />
          <circle cx="104" cy="120" r="27" fill="#e2e1da" />
          <rect x={136} y={112} width="18" height="16" rx="6" fill={v("putih")} />
        </>
      );
    case "mug-foto-pembeli":
      return (
        <>
          <Meja />
          <Kardus x={164} y={120} w={124} h={86} />
          <Mug x={60} y={118} />
        </>
      );
    case "catatan-stok":
      return (
        <>
          <rect width="320" height="240" fill="#e9ebe8" />
          <rect x={24} y={24} width="272" height="192" fill="#ffffff" stroke="#b8bdb9" />
          <rect x={24} y={24} width="272" height="30" fill="#d8dcd8" />
          <g fontFamily="Arial, sans-serif" fontSize="13" fill={v("garis")}>
            <text x="36" y="44" fontWeight="700">Barang</text>
            <text x="170" y="44" fontWeight="700">Tgl</text>
            <text x="240" y="44" fontWeight="700">Stok</text>
            <text x="36" y="82">Mug putih</text>
            <text x="170" y="82">14/12</text>
            <text x="240" y="82">+0</text>
            <rect x={28} y={98} width="264" height="30" fill="#fbefc2" />
            <text x="36" y="118">Mug putih</text>
            <text x="170" y="118">15/12</text>
            <text x="240" y="118" fontWeight="700">-2</text>
            <text x="36" y="154">Mug putih</text>
            <text x="170" y="154">16/12</text>
            <text x="240" y="154">+0</text>
          </g>
        </>
      );
    case "resi":
      return (
        <>
          <Meja />
          <g transform="rotate(-3 160 120)">
            <rect x={56} y={36} width="208" height="170" fill={v("putih")} />
            <rect x={56} y={36} width="208" height="28" fill={v("garis")} />
            <g fontFamily="Arial, sans-serif" fill={v("garis")}>
              <text x="68" y="55" fontSize="13" fontWeight="700" fill={v("putih")}>RESI SIMULASI</text>
              <text x="68" y="88" fontSize="11">No. resi</text>
              <text x="68" y="108" fontSize="17" fontWeight="700">{teksResi ?? "SIM-000"}</text>
            </g>
            <Barcode x={68} y={124} w={184} h={44} />
            <rect x={68} y={180} width="120" height="6" fill={v("kain")} />
            <rect x={68} y={192} width="80" height="6" fill={v("kain")} />
          </g>
        </>
      );
  }
}

export function Ilustrasi({
  jenis,
  label,
  teksResi,
  buram = false,
  className,
}: {
  jenis: JenisIlustrasi;
  label: string;
  teksResi?: string;
  buram?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 320 240"
      role="img"
      aria-label={label}
      className={cn("block h-auto w-full", className)}
      style={buram ? { filter: "blur(3px)" } : undefined}
      preserveAspectRatio="xMidYMid slice"
    >
      {gambar(jenis, teksResi)}
    </svg>
  );
}
