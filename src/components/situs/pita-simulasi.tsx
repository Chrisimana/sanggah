export function PitaSimulasi() {
  return (
    <div className="bg-tinta text-kertas">
      <p className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-1.5 text-kecil">
        <strong>Mode simulasi.</strong> Semua kasus dan hasil agen di situs ini
        adalah contoh buatan, bukan data asli dan bukan keluaran AI.
      </p>
      <div aria-hidden className="pita-simulasi h-1" />
    </div>
  );
}
