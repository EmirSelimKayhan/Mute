/** ULID üretici (Crockford base32, 26 karakter). Aynı milisaniyede monoton artar. */
const ALFABE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

let sonZaman = -1;
let sonRastgele: number[] = [];

function zamanKodla(zaman: number): string {
  let kalan = zaman;
  let metin = "";
  for (let i = 0; i < 10; i++) {
    metin = ALFABE[kalan % 32] + metin;
    kalan = Math.floor(kalan / 32);
  }
  return metin;
}

function rastgeleUret(): number[] {
  const baytlar = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(baytlar, (b) => b % 32);
}

/** Rastgele kısmı bir artırır; taşma olursa (pratikte olmaz) yeni rastgele değer üretir. */
function artir(dizi: number[]): number[] {
  const yeni = [...dizi];
  for (let i = yeni.length - 1; i >= 0; i--) {
    const deger = (yeni[i] ?? 0) + 1;
    if (deger < 32) {
      yeni[i] = deger;
      return yeni;
    }
    yeni[i] = 0;
  }
  return rastgeleUret();
}

export function ulid(zaman: number = Date.now()): string {
  if (zaman <= sonZaman) {
    sonRastgele = artir(sonRastgele);
    zaman = sonZaman;
  } else {
    sonZaman = zaman;
    sonRastgele = rastgeleUret();
  }
  return zamanKodla(zaman) + sonRastgele.map((n) => ALFABE[n]).join("");
}
