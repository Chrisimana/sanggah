// Pemeriksa spasi antar elemen inline di halaman yang sudah dirender (dipakai uji browser, berjalan di dalam halaman).
// Mencari batas antara elemen inline dan tetangganya yang tidak dipisah spasi sungguhan, padahal di layar terpisah
// (misalnya hanya oleh margin CSS). Pembaca layar dan salin teks akan menggabungkan kata itu: "darifoto",
// "botol(disebut di klaim Anda)", "P1Lemah". Anak flex/grid tidak diperiksa karena browser memisahkannya sendiri.
//
// Mengembalikan daftar { kiri, kanan, jalur } untuk setiap batas yang menempel.
export function cariSpasiHilang() {
  const TANDA_BOLEH_KANAN = /^[,.;:!?)\]%…/-]/; // tanda baca boleh menempel ke kata sebelumnya
  const TANDA_BOLEH_KIRI = /[(\[/-]$/; // dan kata boleh menempel ke tanda buka
  const tampil = (el) => {
    const s = getComputedStyle(el);
    return s.display !== "none" && s.visibility !== "hidden";
  };
  const inline = (el) => getComputedStyle(el).display.startsWith("inline");
  const teks = (n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && tampil(n) ? n.textContent : "") ?? "";
  const jalur = (el) => {
    const bagian = [];
    for (let x = el; x && x !== document.body && bagian.length < 4; x = x.parentElement) {
      bagian.unshift(x.tagName.toLowerCase() + (x.id ? `#${x.id}` : ""));
    }
    return bagian.join(">");
  };
  const temuan = [];
  const periksa = (kiri, kanan, el) => {
    const a = teks(kiri);
    const b = teks(kanan);
    if (!a || !b || /\s$/.test(a) || /^\s/.test(b)) return;
    if (TANDA_BOLEH_KANAN.test(b) || TANDA_BOLEH_KIRI.test(a)) return;
    temuan.push({ kiri: a.slice(-30), kanan: b.slice(0, 30), jalur: jalur(el) });
  };
  // Setiap pasangan anak bersebelahan di induk yang tidak flex/grid: teks+teks (React memecah "dari" dan "{ekspresi}"),
  // teks+elemen inline, elemen inline+teks, dan elemen inline+elemen inline.
  const ikut = (n) => n.nodeType === 3 || (n.nodeType === 1 && tampil(n) && inline(n) && !n.matches("svg, img, br, input, textarea, select, [data-lewati-spasi]"));
  for (const induk of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "TEXTAREA"].includes(induk.tagName.toUpperCase())) continue;
    if (induk.closest("svg, [data-lewati-spasi]") || !tampil(induk)) continue;
    if (/^(inline-)?(flex|grid)$/.test(getComputedStyle(induk).display)) continue;
    const anak = [...induk.childNodes].filter((n) => n.nodeType !== 8 && !(n.nodeType === 3 && n.textContent === "") && !(n.nodeType === 1 && !tampil(n)));
    for (let i = 1; i < anak.length; i++) {
      const [x, y] = [anak[i - 1], anak[i]];
      if (ikut(x) && ikut(y)) periksa(x, y, y.nodeType === 1 ? y : induk);
    }
  }
  return temuan;
}
