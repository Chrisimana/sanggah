// Pelanggaran Content-Security-Policy muncul di konsol halaman (bukan pageerror). Pasang pada browser: setiap halaman
// baru di konteks mana pun ikut dipantau, dan setiap pelanggaran dicatat ke daftar galat uji.
const POLA_CSP = /Content Security Policy|Refused to (load|connect|execute|apply|frame)/i;

/** @param {import("puppeteer-core").Browser} browser @param {string[]} galat */
export function pantauCsp(browser, galat) {
  const pasang = (p) =>
    p.on("console", (m) => {
      if (m.type() === "error" && POLA_CSP.test(m.text())) galat.push(`[CSP] ${m.text().slice(0, 240)}`);
    });
  browser.on("targetcreated", async (t) => {
    if (t.type() !== "page") return;
    const p = await t.page().catch(() => null);
    if (p) pasang(p);
  });
  return pasang;
}
