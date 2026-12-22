/**
 * Uji pembatas kuota di database sungguhan dengan nama model tiruan (unik per jalan).
 * Menambah baris kecil di pemakaian_model_harian dan pembatas_model_menit; tidak menghapus apa pun.
 *   node --conditions=react-server --import tsx scripts/uji-kuota-db.mts
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
const { ambilGiliranMenit, ambilJatahHarian, sisaHarian } = await import("../src/lib/server/kuota-ai");

const akhiran = Date.now().toString(36);
const mMenit = `uji-tiruan-menit-${akhiran}`;
const mHarian = `uji-tiruan-harian-${akhiran}`;

const menit = await Promise.all(Array.from({ length: 12 }, () => ambilGiliranMenit(mMenit)));
const dapat = menit.filter((t) => t === 0).length;
console.log(`Per menit (batas 5, 12 serentak): dapat ${dapat}, ditolak ${12 - dapat}, tunggu terkecil ${Math.min(...menit.filter((t) => t > 0))} ms`);

const harian = await Promise.all(Array.from({ length: 25 }, () => ambilJatahHarian(mHarian)));
const ok = harian.filter(Boolean).length;
console.log(`Harian (batas 18, 25 serentak): dapat ${ok}, ditolak ${25 - ok}, sisa ${await sisaHarian(mHarian)}`);
const lulus = dapat === 5 && ok === 18;
console.log(lulus ? "SESUAI" : "TIDAK SESUAI");
process.exit(lulus ? 0 : 1);
