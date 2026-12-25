// Pemeriksaan aksesibilitas dasar di halaman yang sudah dirender (berjalan di dalam halaman, dipakai uji browser):
// - kontrol formulir yang terlihat punya label (label[for], label pembungkus, aria-label, atau aria-labelledby),
//   kecuali yang aria-hidden dan tidak bisa difokus;
// - tombol dan tautan punya nama yang bisa dibaca (teks, aria-label, aria-labelledby, atau alt gambar di dalamnya);
// - setiap <img> punya atribut alt (boleh kosong untuk gambar hiasan);
// - satu <h1> per halaman dan bahasa halaman diisi;
// - id yang dirujuk aria-labelledby/aria-describedby/label[for] memang ada.
// Mengembalikan daftar masalah { jenis, info }.
export function cariMasalahA11y() {
  const masalah = [];
  const tampil = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && (r.width > 0 || r.height > 0 || el.closest("details:not([open])"));
  };
  const nama = (el) => {
    const label = el.getAttribute("aria-label")?.trim();
    if (label) return label;
    const ref = el.getAttribute("aria-labelledby");
    if (ref) return ref.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    const teks = (el.innerText ?? el.textContent ?? "").trim();
    if (teks) return teks;
    const sr = [...el.querySelectorAll(".sr-only")].map((x) => x.textContent).join(" ").trim();
    if (sr) return sr;
    return [...el.querySelectorAll("img[alt], svg[aria-label]")].map((x) => x.getAttribute("alt") ?? x.getAttribute("aria-label")).join(" ").trim();
  };
  const ringkas = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.getAttribute("name") ? `[name=${el.getAttribute("name")}]` : ""} "${(el.outerHTML ?? "").slice(0, 90)}"`;

  for (const el of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
    if (!tampil(el) && el.type !== "file" && el.type !== "checkbox") continue;
    // Di luar pohon aksesibilitas DAN tidak bisa difokus (misalnya input file tersembunyi yang dibuka lewat tombol
    // bernama): tidak perlu label. Tersembunyi tetapi masih bisa difokus tetap dilaporkan.
    if (el.closest('[aria-hidden="true"]') && el.tabIndex < 0) continue;
    const id = el.id;
    const punya = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label") || (id && document.querySelector(`label[for="${CSS.escape(id)}"]`));
    if (!punya) masalah.push({ jenis: "kontrol tanpa label", info: ringkas(el) });
  }
  for (const el of document.querySelectorAll("button, a[href], [role=button]")) {
    if (!tampil(el)) continue;
    if (!nama(el)) masalah.push({ jenis: "tombol/tautan tanpa nama", info: ringkas(el) });
  }
  for (const el of document.querySelectorAll("img")) {
    if (!el.hasAttribute("alt")) masalah.push({ jenis: "gambar tanpa alt", info: ringkas(el) });
  }
  const h1 = document.querySelectorAll("h1").length;
  if (h1 !== 1) masalah.push({ jenis: "jumlah h1", info: String(h1) });
  if (!document.documentElement.lang) masalah.push({ jenis: "bahasa halaman kosong", info: "" });
  for (const el of document.querySelectorAll("[aria-labelledby], [aria-describedby], label[for]")) {
    for (const atr of ["aria-labelledby", "aria-describedby", "for"]) {
      const v = el.getAttribute(atr);
      if (!v) continue;
      for (const id of v.split(/\s+/)) if (!document.getElementById(id)) masalah.push({ jenis: `${atr} merujuk id yang tidak ada`, info: `${id} pada ${ringkas(el)}` });
    }
  }
  return masalah;
}
