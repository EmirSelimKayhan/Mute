/**
 * Mesaj kayıtları ve kuralları (D1). Sözleşme: docs/api.md Bölüm 2-3, docs/veri-modeli.md.
 * Not: D1 sorgu başına en fazla 100 bağlı parametre kabul eder; kimlik listeleri tek bir
 * JSON parametresiyle (json_each) gönderilir.
 */
import {
  AJAN_GORUNEN_AD,
  AJANLAR,
  type Ajan,
  type AjanMesajGonderIstek,
  type KullaniciMesajGonderIstek,
  type Mesaj,
  type Sohbet,
} from "@mute/ortak";
import { gecersizIstek, kararZatenVerildi } from "./hata";
import { ulid } from "./ulid";

const GELEN_AZAMI = 100;

const MESAJ_SECIMI = `
SELECT m.id, m.ajan_id, m.yon, m.tip, m.metin, m.yanit_id, m.olusturma, m.alinma, m.okunma,
       k.id AS karar_id, k.tip AS karar_tip, k.olusturma AS karar_olusturma
FROM mesajlar m
LEFT JOIN mesajlar k
  ON m.tip = 'onay-gerekiyor' AND k.yanit_id = m.id AND k.tip IN ('onay', 'red')`;

type MesajSatiri = {
  id: string;
  ajan_id: string;
  yon: string;
  tip: string;
  metin: string;
  yanit_id: string | null;
  olusturma: string;
  alinma: string | null;
  okunma: string | null;
  karar_id: string | null;
  karar_tip: string | null;
  karar_olusturma: string | null;
};

export function satirdanMesaj(s: MesajSatiri): Mesaj {
  const mesaj: Mesaj = {
    id: s.id,
    ajan: s.ajan_id as Ajan,
    yon: s.yon as Mesaj["yon"],
    tip: s.tip as Mesaj["tip"],
    metin: s.metin,
    yanit_id: s.yanit_id,
    olusturma: s.olusturma,
    alinma: s.alinma,
    okunma: s.okunma,
  };
  if (s.tip === "onay-gerekiyor") {
    mesaj.karar =
      s.karar_id && s.karar_tip && s.karar_olusturma
        ? {
            tip: s.karar_tip as "onay" | "red",
            mesaj_id: s.karar_id,
            olusturma: s.karar_olusturma,
          }
        : null;
  }
  return mesaj;
}

const iso = (ms: number) => new Date(ms).toISOString();

function benzersizlikHatasi(hata: unknown): string | null {
  const metin = String((hata as Error)?.message ?? hata);
  if (!metin.includes("UNIQUE constraint failed")) return null;
  return metin;
}

async function istemciIdIleBul(
  db: D1Database,
  ajan: Ajan,
  yon: "ajandan" | "kullanicidan",
  istemciId: string,
): Promise<Mesaj | null> {
  const s = await db
    .prepare(`${MESAJ_SECIMI} WHERE m.ajan_id = ? AND m.yon = ? AND m.istemci_id = ?`)
    .bind(ajan, yon, istemciId)
    .first<MesajSatiri>();
  return s ? satirdanMesaj(s) : null;
}

async function mesajEkle(db: D1Database, m: Mesaj, istemciId: string | null): Promise<void> {
  await db
    .prepare(
      `INSERT INTO mesajlar (id, ajan_id, yon, tip, metin, yanit_id, istemci_id, olusturma)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(m.id, m.ajan, m.yon, m.tip, m.metin, m.yanit_id, istemciId, m.olusturma)
    .run();
}

export type KayitSonucu = { mesaj: Mesaj; yeni: boolean };

/** POST /ajan/mesajlar. Gönderen ajan kimlikten gelir; gövdede ajan alanı yoktur. */
export async function ajanMesajiKaydet(
  db: D1Database,
  ajan: Ajan,
  istek: AjanMesajGonderIstek,
  simdi: number,
): Promise<KayitSonucu> {
  const istemciId = istek.istemci_id ?? null;
  if (istemciId) {
    const var_ = await istemciIdIleBul(db, ajan, "ajandan", istemciId);
    if (var_) return { mesaj: var_, yeni: false };
  }
  const yanitId = istek.yanit_id ?? null;
  if (yanitId) {
    const hedef = await db
      .prepare("SELECT ajan_id, yon FROM mesajlar WHERE id = ?")
      .bind(yanitId)
      .first<{ ajan_id: string; yon: string }>();
    if (!hedef || hedef.ajan_id !== ajan || hedef.yon !== "kullanicidan") {
      throw gecersizIstek("yanit_id bu sohbetteki bir kullanıcı mesajını göstermeli", {
        yanit_id: "geçersiz",
      });
    }
  }
  const mesaj: Mesaj = {
    id: ulid(simdi),
    ajan,
    yon: "ajandan",
    tip: istek.tip,
    metin: istek.metin,
    yanit_id: yanitId,
    olusturma: iso(simdi),
    alinma: null,
    okunma: null,
    ...(istek.tip === "onay-gerekiyor" ? { karar: null } : {}),
  };
  try {
    await mesajEkle(db, mesaj, istemciId);
  } catch (hata) {
    // Aynı istemci_id ile eşzamanlı iki istek: kaybeden mevcut kaydı döndürür.
    if (istemciId && benzersizlikHatasi(hata)?.includes("istemci_id")) {
      const var_ = await istemciIdIleBul(db, ajan, "ajandan", istemciId);
      if (var_) return { mesaj: var_, yeni: false };
    }
    throw hata;
  }
  return { mesaj, yeni: true };
}

/** POST /mesajlar (kullanıcı). Karar kuralları: aynı sohbet, hedef onay-gerekiyor, tek karar. */
export async function kullaniciMesajiKaydet(
  db: D1Database,
  istek: KullaniciMesajGonderIstek,
  simdi: number,
): Promise<KayitSonucu> {
  const var_ = await istemciIdIleBul(db, istek.ajan, "kullanicidan", istek.istemci_id);
  if (var_) return { mesaj: var_, yeni: false };

  const yanitId = istek.yanit_id ?? null;
  const kararMi = istek.tip === "onay" || istek.tip === "red";
  if (yanitId) {
    const hedef = await db
      .prepare(
        `SELECT m.ajan_id, m.yon, m.tip,
                EXISTS (SELECT 1 FROM mesajlar k WHERE k.yanit_id = m.id AND k.tip IN ('onay','red')) AS karar_var
         FROM mesajlar m WHERE m.id = ?`,
      )
      .bind(yanitId)
      .first<{ ajan_id: string; yon: string; tip: string; karar_var: number }>();
    if (kararMi) {
      if (!hedef || hedef.ajan_id !== istek.ajan || hedef.tip !== "onay-gerekiyor") {
        throw gecersizIstek("yanit_id bu sohbetteki bir onay isteğini göstermeli", {
          yanit_id: "geçersiz",
        });
      }
      if (hedef.karar_var) throw kararZatenVerildi();
    } else if (!hedef || hedef.ajan_id !== istek.ajan || hedef.yon !== "ajandan") {
      throw gecersizIstek("yanit_id bu sohbetteki bir ajan mesajını göstermeli", {
        yanit_id: "geçersiz",
      });
    }
  }
  const mesaj: Mesaj = {
    id: ulid(simdi),
    ajan: istek.ajan,
    yon: "kullanicidan",
    tip: istek.tip,
    metin: istek.metin,
    yanit_id: yanitId,
    olusturma: iso(simdi),
    alinma: null,
    okunma: null,
  };
  try {
    await mesajEkle(db, mesaj, istek.istemci_id);
  } catch (hata) {
    const benzersiz = benzersizlikHatasi(hata);
    if (benzersiz?.includes("istemci_id")) {
      const tekrar = await istemciIdIleBul(db, istek.ajan, "kullanicidan", istek.istemci_id);
      if (tekrar) return { mesaj: tekrar, yeni: false };
    }
    if (benzersiz?.includes("yanit_id")) throw kararZatenVerildi();
    throw hata;
  }
  return { mesaj, yeni: true };
}

/** GET /ajan/gelen: bekleyen kullanıcı mesajları, eskiden yeniye. Durumu değiştirmez. */
export async function gelenler(db: D1Database, ajan: Ajan, yanitId?: string): Promise<Mesaj[]> {
  const kosul = yanitId ? " AND m.yanit_id = ?" : "";
  const degerler: unknown[] = yanitId ? [ajan, yanitId] : [ajan];
  const { results } = await db
    .prepare(
      `${MESAJ_SECIMI} WHERE m.ajan_id = ? AND m.yon = 'kullanicidan' AND m.alinma IS NULL${kosul}
       ORDER BY m.id ASC LIMIT ${GELEN_AZAMI}`,
    )
    .bind(...degerler)
    .all<MesajSatiri>();
  return results.map(satirdanMesaj);
}

/** POST /ajan/gelen/alindi: başka sohbetteki veya zaten alınmış kimlikler sessizce atlanır. */
export async function alindiIsaretle(
  db: D1Database,
  ajan: Ajan,
  idler: string[],
  simdi: number,
): Promise<number> {
  const sonuc = await db
    .prepare(
      `UPDATE mesajlar SET alinma = ?
       WHERE ajan_id = ? AND yon = 'kullanicidan' AND alinma IS NULL
         AND id IN (SELECT value FROM json_each(?))`,
    )
    .bind(iso(simdi), ajan, JSON.stringify(idler))
    .run();
  return sonuc.meta.changes ?? 0;
}

/** GET /ajan/ozet: ajan başına bekleyen kullanıcı mesajı sayısı; sekiz ajan da listelenir. */
export async function bekleyenOzeti(
  db: D1Database,
): Promise<{ bekleyen: Record<Ajan, number>; toplam: number }> {
  const { results } = await db
    .prepare(
      `SELECT ajan_id, COUNT(*) AS n FROM mesajlar
       WHERE yon = 'kullanicidan' AND alinma IS NULL GROUP BY ajan_id`,
    )
    .all<{ ajan_id: string; n: number }>();
  const bekleyen = Object.fromEntries(AJANLAR.map((a) => [a, 0])) as Record<Ajan, number>;
  let toplam = 0;
  for (const s of results) {
    if (s.ajan_id in bekleyen) {
      bekleyen[s.ajan_id as Ajan] = s.n;
      toplam += s.n;
    }
  }
  return { bekleyen, toplam };
}

/** GET /sohbetler: sekiz sohbet; son mesajı olanlar yeniden eskiye, olmayanlar sira'ya göre sonda. */
export async function sohbetler(
  db: D1Database,
): Promise<{ sohbetler: Sohbet[]; toplam_okunmamis: number }> {
  const { results: ozet } = await db
    .prepare(
      `SELECT a.id, a.gorunen_ad, a.sira,
         (SELECT MAX(id) FROM mesajlar WHERE ajan_id = a.id) AS son_id,
         (SELECT COUNT(*) FROM mesajlar WHERE ajan_id = a.id AND yon = 'ajandan' AND okunma IS NULL) AS okunmamis,
         (SELECT COUNT(*) FROM mesajlar WHERE ajan_id = a.id AND yon = 'kullanicidan' AND alinma IS NULL) AS bekleyen
       FROM ajanlar a`,
    )
    .all<{
      id: string;
      gorunen_ad: string;
      sira: number;
      son_id: string | null;
      okunmamis: number;
      bekleyen: number;
    }>();
  const sonIdler = ozet.map((s) => s.son_id).filter((x): x is string => x !== null);
  const sonMesajlar = new Map<string, Mesaj>();
  if (sonIdler.length > 0) {
    const { results } = await db
      .prepare(`${MESAJ_SECIMI} WHERE m.id IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(sonIdler))
      .all<MesajSatiri>();
    for (const s of results) sonMesajlar.set(s.id, satirdanMesaj(s));
  }
  const liste = ozet
    .filter((s) => (AJANLAR as readonly string[]).includes(s.id))
    .map((s) => ({
      sira: s.sira,
      sohbet: {
        ajan: s.id as Ajan,
        gorunen_ad: s.gorunen_ad || AJAN_GORUNEN_AD[s.id as Ajan],
        son_mesaj: (s.son_id && sonMesajlar.get(s.son_id)) || null,
        okunmamis: s.okunmamis,
        bekleyen: s.bekleyen,
      } satisfies Sohbet,
    }));
  liste.sort((a, b) => {
    const x = a.sohbet.son_mesaj?.id;
    const y = b.sohbet.son_mesaj?.id;
    if (x && y) return x < y ? 1 : x > y ? -1 : 0;
    if (x) return -1;
    if (y) return 1;
    return a.sira - b.sira;
  });
  return {
    sohbetler: liste.map((l) => l.sohbet),
    toplam_okunmamis: liste.reduce((t, l) => t + l.sohbet.okunmamis, 0),
  };
}

/** GET /mesajlar: yeniden eskiye, `once` imleciyle sayfalı. ajan yoksa Tümü akışı. */
export async function mesajSayfasi(
  db: D1Database,
  sorgu: { ajan?: Ajan; once?: string; limit: number },
): Promise<{ mesajlar: Mesaj[]; devami: boolean }> {
  const kosullar: string[] = [];
  const degerler: unknown[] = [];
  if (sorgu.ajan) {
    kosullar.push("m.ajan_id = ?");
    degerler.push(sorgu.ajan);
  }
  if (sorgu.once) {
    kosullar.push("m.id < ?");
    degerler.push(sorgu.once);
  }
  const nerede = kosullar.length ? ` WHERE ${kosullar.join(" AND ")}` : "";
  const { results } = await db
    .prepare(`${MESAJ_SECIMI}${nerede} ORDER BY m.id DESC LIMIT ?`)
    .bind(...degerler, sorgu.limit + 1)
    .all<MesajSatiri>();
  return {
    mesajlar: results.slice(0, sorgu.limit).map(satirdanMesaj),
    devami: results.length > sorgu.limit,
  };
}

/** POST /mesajlar/okundu: son_id dahil ona kadarki ajan mesajlarını okundu yapar. */
export async function okunduIsaretle(
  db: D1Database,
  ajan: Ajan | undefined,
  sonId: string,
  simdi: number,
): Promise<number> {
  const ajanKosulu = ajan ? " AND ajan_id = ?" : "";
  const sonuc = await db
    .prepare(
      `UPDATE mesajlar SET okunma = ?
       WHERE yon = 'ajandan' AND okunma IS NULL AND id <= ?${ajanKosulu}`,
    )
    .bind(iso(simdi), sonId, ...(ajan ? [ajan] : []))
    .run();
  return sonuc.meta.changes ?? 0;
}
