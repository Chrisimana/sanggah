export function PitaSimulasi() {
  return (
    <div className="bg-tinta text-kertas print:hidden">
      <p className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-1.5 text-kecil">
        <strong>Mode simulasi.</strong> Semua kasus di situs ini memakai data buatan. Hasil kasus contoh adalah
        simulasi; hasil pada kasus Anda dibuat layanan AI Google.
      </p>
      <div aria-hidden className="pita-simulasi h-1" />
    </div>
  );
}
