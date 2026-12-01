/**
 * ULID üretici: 10 karakter zaman + 16 karakter rastgele, Crockford base32.
 * `istemci_id` için kullanılır; güvenlik amaçlı değildir, yalnızca çakışmasız olması yeter.
 */
const ALFABE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function rastgeleBaytlar(adet: number): Uint8Array {
  const baytlar = new Uint8Array(adet);
  const kripto = (globalThis as { crypto?: { getRandomValues?: (d: Uint8Array) => Uint8Array } })
    .crypto;
  if (kripto?.getRandomValues) {
    kripto.getRandomValues(baytlar);
  } else {
    for (let i = 0; i < adet; i++) baytlar[i] = Math.floor(Math.random() * 256);
  }
  return baytlar;
}

export function ulidUret(an: number = Date.now()): string {
  let zaman = "";
  let kalan = an;
  for (let i = 0; i < 10; i++) {
    zaman = ALFABE[kalan % 32] + zaman;
    kalan = Math.floor(kalan / 32);
  }
  let rastgele = "";
  for (const bayt of rastgeleBaytlar(16)) rastgele += ALFABE[bayt % 32];
  return zaman + rastgele;
}
