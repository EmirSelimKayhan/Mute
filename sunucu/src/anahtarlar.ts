/** Ajan anahtarı yönetimi. Sunucu yalnızca SHA-256 özetini saklar. */
import type { Ajan } from "@mute/ortak";
import { anahtarUret, ozetle } from "./anahtar";
import { ulid } from "./ulid";

/** Yeni anahtar üretir, eskisini aynı işlemde (D1 batch = tek işlem) iptal eder. */
export async function anahtarYenile(
  db: D1Database,
  ajan: Ajan,
  simdi: number,
): Promise<{ ajan: Ajan; anahtar: string; onek: string }> {
  const { anahtar, onek } = anahtarUret(ajan);
  const zaman = new Date(simdi).toISOString();
  await db.batch([
    db
      .prepare("UPDATE ajan_anahtarlari SET iptal = ? WHERE ajan_id = ? AND iptal IS NULL")
      .bind(zaman, ajan),
    db
      .prepare(
        "INSERT INTO ajan_anahtarlari (id, ajan_id, ozet, onek, olusturma) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(ulid(simdi), ajan, await ozetle(anahtar), onek, zaman),
  ]);
  return { ajan, anahtar, onek };
}

export async function anahtarIptal(db: D1Database, ajan: Ajan, simdi: number): Promise<void> {
  await db
    .prepare("UPDATE ajan_anahtarlari SET iptal = ? WHERE ajan_id = ? AND iptal IS NULL")
    .bind(new Date(simdi).toISOString(), ajan)
    .run();
}
