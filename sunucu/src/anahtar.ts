/** Ajan anahtarı üretimi, özetleme ve sabit zamanlı karşılaştırma (Web Crypto). */
import type { Ajan } from "@mute/ortak";

const ONEK_UZUNLUGU = 12;

function base64url(baytlar: Uint8Array): string {
  let ikili = "";
  for (const b of baytlar) ikili += String.fromCharCode(b);
  return btoa(ikili).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function onaltilik(tampon: ArrayBuffer): string {
  return Array.from(new Uint8Array(tampon), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** mute_<ajan>_<32 rastgele bayt, base64url, 43 karakter> */
export function anahtarUret(ajan: Ajan): { anahtar: string; onek: string } {
  const anahtar = `mute_${ajan}_${base64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  return { anahtar, onek: anahtar.slice(0, ONEK_UZUNLUGU) };
}

export async function ozetle(metin: string): Promise<string> {
  return onaltilik(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(metin)));
}

/**
 * Uzunluktan bağımsız sabit zamanlı karşılaştırma: iki değerin SHA-256 özetleri bayt bayt
 * XOR'lanır. Boş beklenen değer (secret tanımlanmamış) hiçbir zaman eşleşmez.
 */
export async function sabitZamanliEsit(gelen: string, beklenen: string): Promise<boolean> {
  const kodlayici = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", kodlayici.encode(gelen)),
    crypto.subtle.digest("SHA-256", kodlayici.encode(beklenen)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let fark = 0;
  for (let i = 0; i < x.length; i++) fark |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return fark === 0 && beklenen.length > 0;
}
