import type { Mesaj, Sohbet } from "@mute/ortak";
import { AJAN_GORUNEN_AD } from "@mute/ortak";

/** Testler için geçerli bir Mesaj üretir; yalnızca değişen alanlar verilir. */
export function mesajYap(alanlar: Partial<Mesaj> & Pick<Mesaj, "id">): Mesaj {
  return {
    ajan: "ada",
    yon: "ajandan",
    tip: "bilgi",
    metin: "metin",
    yanit_id: null,
    olusturma: "2026-12-01T10:00:00.000Z",
    alinma: null,
    okunma: null,
    ...alanlar,
  };
}

export function sohbetYap(alanlar: Partial<Sohbet> & Pick<Sohbet, "ajan">): Sohbet {
  return {
    gorunen_ad: AJAN_GORUNEN_AD[alanlar.ajan],
    son_mesaj: null,
    okunmamis: 0,
    bekleyen: 0,
    ...alanlar,
  };
}

/** Sıralı, şemaya uyan ULID'ler: 01JE000000000000000000000A, ...0B gibi. */
export function idYap(sira: number): string {
  const alfabe = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let son = "";
  let kalan = sira;
  for (let i = 0; i < 4; i++) {
    son = alfabe[kalan % 32] + son;
    kalan = Math.floor(kalan / 32);
  }
  return `01JE0000000000000000000${son}`.slice(-26);
}
