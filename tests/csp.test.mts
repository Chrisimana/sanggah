// Tahap 9: CSP situs. Foto (URL bertanda tangan) dan unggah (PUT) ke origin bucket harus tetap diizinkan.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { originPenyimpanan, susunCsp } from "../src/lib/csp";

const arahan = (csp: string) => Object.fromEntries(csp.split("; ").map((a) => [a.split(" ")[0], a.split(" ").slice(1)]));

describe("susunCsp", () => {
  const ENDPOINT = "https://penyimpanan.contoh.test/jalur";
  it("produksi: tanpa unsafe-eval dan ws:, dengan upgrade-insecure-requests", () => {
    const a = arahan(susunCsp({ dev: false, storageEndpoint: ENDPOINT }));
    assert.deepEqual(a["script-src"], ["'self'", "'unsafe-inline'"]);
    assert.ok(!a["connect-src"].some((x: string) => x.startsWith("ws")));
    assert.ok("upgrade-insecure-requests" in a);
  });
  it("gambar dan koneksi hanya ke situs ini dan origin bucket (bukan seluruh https:)", () => {
    const a = arahan(susunCsp({ dev: false, storageEndpoint: ENDPOINT }));
    assert.deepEqual(a["img-src"], ["'self'", "data:", "blob:", "https://penyimpanan.contoh.test"]);
    assert.deepEqual(a["connect-src"], ["'self'", "https://penyimpanan.contoh.test"]);
  });
  it("larangan dibingkai, plugin, base, dan form ke domain lain tetap ada", () => {
    const a = arahan(susunCsp({ dev: false, storageEndpoint: ENDPOINT }));
    assert.deepEqual(a["frame-ancestors"], ["'none'"]);
    assert.deepEqual(a["object-src"], ["'none'"]);
    assert.deepEqual(a["base-uri"], ["'self'"]);
    assert.deepEqual(a["form-action"], ["'self'"]);
    assert.deepEqual(a["default-src"], ["'self'"]);
  });
  it("pengembangan: unsafe-eval dan ws: untuk React dan HMR", () => {
    const a = arahan(susunCsp({ dev: true, storageEndpoint: ENDPOINT }));
    assert.ok(a["script-src"].includes("'unsafe-eval'"));
    assert.ok(a["connect-src"].includes("ws:"));
    assert.ok(!("upgrade-insecure-requests" in a));
  });
  it("origin bucket tidak terbaca: foto dan unggah tidak rusak (https:)", () => {
    assert.equal(originPenyimpanan(undefined), null);
    assert.equal(originPenyimpanan("bukan url"), null);
    assert.equal(originPenyimpanan("javascript:alert(1)"), null);
    const a = arahan(susunCsp({ dev: false }));
    assert.ok(a["img-src"].includes("https:") && a["connect-src"].includes("https:"));
  });
});
