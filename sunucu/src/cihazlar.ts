/** Cihaz (FCM belirteci) kayıtları. Cihazlar silinmez; iptal zamanı doldurulur. */
import { bulunamadi } from "./hata";
import { ulid } from "./ulid";

const iso = (ms: number) => new Date(ms).toISOString();

/** Belirteç kayıtlıysa son_gorulme güncellenir ve iptal temizlenir. */
export async function cihazKaydet(
  db: D1Database,
  belirtec: string,
  simdi: number,
): Promise<{ id: string; yeni: boolean }> {
  const guncelle = async () => {
    const s = await db
      .prepare(
        "UPDATE cihazlar SET son_gorulme = ?, iptal = NULL WHERE fcm_belirteci = ? RETURNING id",
      )
      .bind(iso(simdi), belirtec)
      .first<{ id: string }>();
    return s ? { id: s.id, yeni: false } : null;
  };
  const mevcut = await guncelle();
  if (mevcut) return mevcut;
  const id = ulid(simdi);
  try {
    await db
      .prepare(
        "INSERT INTO cihazlar (id, fcm_belirteci, olusturma, son_gorulme) VALUES (?, ?, ?, ?)",
      )
      .bind(id, belirtec, iso(simdi), iso(simdi))
      .run();
  } catch (hata) {
    // Eşzamanlı aynı belirteç kaydı: kaybeden mevcut kaydı günceller.
    const tekrar = String((hata as Error)?.message).includes("UNIQUE") ? await guncelle() : null;
    if (tekrar) return tekrar;
    throw hata;
  }
  return { id, yeni: true };
}

/** Cihazı iptal eder (zaten iptalse ilk iptal zamanı korunur). Yoksa 404. */
export async function cihazIptal(db: D1Database, id: string, simdi: number): Promise<void> {
  const sonuc = await db
    .prepare("UPDATE cihazlar SET iptal = COALESCE(iptal, ?) WHERE id = ?")
    .bind(iso(simdi), id)
    .run();
  if ((sonuc.meta.changes ?? 0) === 0) throw bulunamadi("cihaz bulunamadı");
}

/** Yönetim listesi: belirteç dönmez. */
export async function cihazListesi(db: D1Database) {
  const { results } = await db
    .prepare("SELECT id, olusturma, son_gorulme, iptal FROM cihazlar ORDER BY id")
    .all<{ id: string; olusturma: string; son_gorulme: string; iptal: string | null }>();
  return results;
}
