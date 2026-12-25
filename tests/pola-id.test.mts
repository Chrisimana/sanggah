// Tahap 9: ID asal-asalan di alamat route dijawab 404, bukan galat database (503).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { adalahUuid } from "../src/lib/pola-id";

function* routeBerId(d: string): Generator<string> {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* routeBerId(p);
    else if (n === "route.ts" && p.includes("[id]")) yield p;
  }
}

describe("adalahUuid", () => {
  it("menerima UUID dan menolak bentuk lain yang ditolak kolom uuid Postgres", () => {
    assert.equal(adalahUuid("f4c5ea8e-f8b6-40de-92b1-c6d7764a3cf6"), true);
    assert.equal(adalahUuid("F4C5EA8E-F8B6-40DE-92B1-C6D7764A3CF6"), true);
    for (const x of ["-".repeat(36), "f4c5ea8ef8b640de92b1c6d7764a3cf6abcd", "g4c5ea8e-f8b6-40de-92b1-c6d7764a3cf6", "f4c5ea8e-f8b6-40de-92b1-c6d7764a3cf6 ", "", "tutup-botol-hilang"]) {
      assert.equal(adalahUuid(x), false, JSON.stringify(x));
    }
  });
  it("semua route ber-[id] memakai adalahUuid, kecuali salin (alamat kasus contoh)", () => {
    for (const f of routeBerId("src/app/api")) {
      const s = readFileSync(f, "utf8");
      assert.ok(!/\[0-9a-f-\]\{36\}/.test(s), `${f}: pola longgar`);
      if (!f.includes("salin")) assert.match(s, /adalahUuid\(id\)/, f);
    }
  });
});
