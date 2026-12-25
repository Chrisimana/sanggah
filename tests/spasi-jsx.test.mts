// Tahap 9: JSX membuang spasi di akhir baris bila baris berikutnya diawali {ekspresi} (atau sebaliknya), sehingga
// "dari\n{teks}" tampil "darifoto". Pemindai ini membaca semua berkas .tsx di src/ dan menolak pola itu, kecuali
// ekspresinya sendiri membawa spasi (misalnya `{" "}` atau string yang diawali/diakhiri spasi).
// Batas antar elemen inline yang hanya dipisah margin CSS diperiksa di browser (scripts/uji-tampilan/spasi-teks.mjs).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import ts from "typescript";

function* berkasTsx(d: string): Generator<string> {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* berkasTsx(p);
    else if (p.endsWith(".tsx")) yield p;
  }
}

export function cariSpasiJsx(nama: string, isi: string): string[] {
  const src = ts.createSourceFile(nama, isi, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const temuan: string[] = [];
  const lihat = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      const ch = n.children;
      for (let i = 0; i < ch.length; i++) {
        const c = ch[i];
        if (!ts.isJsxText(c) || !c.text.includes("\n")) continue;
        const prev = ch[i - 1];
        const next = ch[i + 1];
        // Kata lalu baris baru lalu {ekspresi} yang tidak diawali spasi.
        const akhir = /[\p{L}\p{N}]\s*\n\s*$/u.test(c.text) && next && ts.isJsxExpression(next) && !/^\{\s*(["'`]\s|[\s\S]*\?\s*["'`]\s)/.test(next.getText());
        // {ekspresi} yang tidak diakhiri spasi lalu baris baru lalu kata.
        const awal = /^\s*\n\s*[\p{L}\p{N}]/u.test(c.text) && prev && ts.isJsxExpression(prev) && !/\s["'`]\s*\}$|\s["'`]\s*(:|\))/.test(prev.getText());
        if (akhir || awal) {
          const { line } = src.getLineAndCharacterOfPosition(c.getStart());
          temuan.push(`${nama}:${line + 1}`);
        }
      }
    }
    ts.forEachChild(n, lihat);
  };
  lihat(src);
  return temuan;
}

describe("spasi di JSX", () => {
  it("pemindai mengenali pola yang membuat kata menempel", () => {
    assert.equal(cariSpasiJsx("a.tsx", 'const x = <p>dibuat dari\n  {y ? "foto" : "data"} ini</p>;').length, 1);
    assert.equal(cariSpasiJsx("a.tsx", "const x = <p>\n  {nama}\n  dan teks</p>;").length, 1);
    assert.equal(cariSpasiJsx("a.tsx", 'const x = <p>dibuat dari{" "}\n  {y}</p>;').length, 0);
    assert.equal(cariSpasiJsx("a.tsx", "const x = <p>dibuat dari {y}</p>;").length, 0);
    assert.equal(cariSpasiJsx("a.tsx", 'const x = <p>{y ? "Foto. " : ""}\n  Pilih foto</p>;').length, 0);
  });
  it("tidak ada kata yang menempel ke {ekspresi} di src/", () => {
    const semua = [...berkasTsx("src")].flatMap((f) => cariSpasiJsx(f, readFileSync(f, "utf8")));
    assert.deepEqual(semua, []);
  });
});
