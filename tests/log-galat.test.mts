// Tahap 9: log server tidak memuat isi kasus, parameter kueri, atau rahasia.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { ringkasGalatLog } from "../src/lib/ringkas-galat";

describe("ringkasGalatLog", () => {
  it("galat kueri: tanpa teks SQL dan nilai parameter, hanya kode Postgres dan constraint", () => {
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "kasus_slug_unique"'), { code: "23505", constraint: "kasus_slug_unique" });
    const e = new DrizzleQueryError('insert into "kasus" ("judul", "klaim_seller") values ($1, $2)', ["Botol rahasia", "Klaim pribadi seller 0812345678"], pg);
    const r = ringkasGalatLog(e);
    assert.match(r, /kueri gagal \(Error 23505 kasus_slug_unique\)/);
    for (const bocor of ["Botol rahasia", "Klaim pribadi", "0812345678", "insert into", "params"]) assert.ok(!r.includes(bocor), bocor);
  });
  it("galat kueri karena jaringan: pesan penyebab disamarkan", () => {
    const e = new DrizzleQueryError("select 1", ["x"], new Error("connect ECONNREFUSED postgresql://pengguna:sandi@host/db"));
    const r = ringkasGalatLog(e);
    assert.match(r, /ECONNREFUSED \[url-db\]/);
    assert.ok(!r.includes("sandi"));
  });
  it("galat lain: URL database, Bearer, kunci API, dan tanda tangan URL disamarkan; panjang dibatasi", () => {
    const e = new Error(
      "gagal postgres://u:rahasia@h/db Bearer abcdefrahasia AIzaSyA1234567890abcdefghijklmnop https://b/x?X-Amz-Signature=deadbeef&X-Amz-Credential=AKIA123 " + "x".repeat(500),
    );
    const r = ringkasGalatLog(e);
    for (const bocor of ["rahasia", "AIzaSyA", "deadbeef", "AKIA123"]) assert.ok(!r.includes(bocor), bocor);
    assert.ok(r.length <= 301);
  });
  it("bukan Error: hanya jenisnya, bukan isinya", () => {
    assert.equal(ringkasGalatLog("isi chat pembeli"), "galat (teks)");
    assert.equal(ringkasGalatLog({ isi: "rahasia" }), "galat (object)");
  });
  it("catatGalat memakai peringkas ini, bukan e.message mentah", () => {
    const sumber = readFileSync("src/lib/server/galat-dasar.ts", "utf8");
    assert.match(sumber, /\$\{ringkasGalatLog\(e\)\}/);
    assert.ok(!/e\.message/.test(sumber));
  });
});
