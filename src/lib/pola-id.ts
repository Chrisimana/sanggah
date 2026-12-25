/**
 * ID baris (UUID) dari alamat route. Hanya bentuk yang diterima kolom uuid Postgres yang lolos, sehingga ID asal-asalan
 * (misalnya 36 tanda hubung) dijawab 404, bukan galat database 503.
 */
const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function adalahUuid(id: string): boolean {
  return POLA_UUID.test(id);
}
