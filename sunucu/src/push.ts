/**
 * FCM HTTP v1 push gönderimi. Sözleşme: docs/api.md Bölüm 5.
 * - Erişim belirteci servis hesabıyla RS256 JWT imzalanarak alınır (Web Crypto, jose) ve
 *   sistem_degerleri tablosunda süresi dolana kadar önbelleğe konur.
 * - ilerleme mesajları için ajan başına 10 dakikada en fazla bir push.
 * - UNREGISTERED veya belirteç kaynaklı INVALID_ARGUMENT dönen cihaz iptal edilir.
 * Hatalar yutulur ve loglanır: push başarısız olsa da mesaj kaydı geçerlidir.
 */
import {
  AJAN_GORUNEN_AD,
  type Ajan,
  type AjanMesajTipi,
  ILERLEME_PUSH_ARALIGI_MS,
  type Mesaj,
  TIP_KANAL,
} from "@mute/ortak";
import { importPKCS8, SignJWT } from "jose";
import type { Bagimliliklar, Ortam } from "./ortam";

type PushBag = Pick<Bagimliliklar, "fetch" | "simdi">;

const BELIRTEC_ANAHTARI = "fcm_erisim_belirteci";
const FCM_KAPSAMI = "https://www.googleapis.com/auth/firebase.messaging";
const VARSAYILAN_TOKEN_ADRESI = "https://oauth2.googleapis.com/token";
/** Workers Free: istek başına 50 alt istek. 1'i OAuth için ayrılır, pay bırakılır. */
const AZAMI_CIHAZ = 45;
const GOVDE_AZAMI = 200;

type ServisHesabi = { client_email: string; private_key: string; token_uri?: string };

function servisHesabiOku(ortam: Ortam): ServisHesabi | null {
  try {
    const h = JSON.parse(ortam.FCM_SERVIS_HESABI || "{}") as Partial<ServisHesabi>;
    if (typeof h.client_email === "string" && typeof h.private_key === "string") {
      return h as ServisHesabi;
    }
  } catch {
    // aşağıda loglanır
  }
  return null;
}

const iso = (ms: number) => new Date(ms).toISOString();

/** Önbellekteki erişim belirtecini döner, yoksa yenisini alır. */
export async function erisimBelirteci(
  ortam: Ortam,
  bag: PushBag,
  hesap: ServisHesabi,
): Promise<string> {
  const simdi = bag.simdi();
  const onbellek = await ortam.DB.prepare(
    "SELECT deger FROM sistem_degerleri WHERE anahtar = ? AND gecerlilik_sonu > ?",
  )
    .bind(BELIRTEC_ANAHTARI, iso(simdi + 60_000))
    .first<{ deger: string }>();
  if (onbellek) return onbellek.deger;

  const tokenAdresi = hesap.token_uri || VARSAYILAN_TOKEN_ADRESI;
  const saniye = Math.floor(simdi / 1000);
  const anahtar = await importPKCS8(hesap.private_key, "RS256");
  const iddia = await new SignJWT({ scope: FCM_KAPSAMI })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(hesap.client_email)
    .setSubject(hesap.client_email)
    .setAudience(tokenAdresi)
    .setIssuedAt(saniye)
    .setExpirationTime(saniye + 3600)
    .sign(anahtar);
  const yanit = await bag.fetch(tokenAdresi, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: iddia,
    }).toString(),
  });
  if (!yanit.ok) throw new Error(`OAuth belirteci alınamadı: HTTP ${yanit.status}`);
  const govde = (await yanit.json()) as { access_token?: string; expires_in?: number };
  if (!govde.access_token) throw new Error("OAuth yanıtında access_token yok");
  const sure = (govde.expires_in ?? 3600) * 1000;
  await ortam.DB.prepare(
    `INSERT INTO sistem_degerleri (anahtar, deger, gecerlilik_sonu) VALUES (?, ?, ?)
     ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger, gecerlilik_sonu = excluded.gecerlilik_sonu`,
  )
    .bind(BELIRTEC_ANAHTARI, govde.access_token, iso(simdi + sure - 5 * 60_000))
    .run();
  return govde.access_token;
}

/**
 * İlerleme sınırı: ajan için son push 10 dakikadan eskiyse yuvayı atomik olarak alır.
 * Tek bir UPSERT'in koşullu güncellemesiyle yarış durumu olmaz.
 */
export async function ilerlemeIzniAl(db: D1Database, ajan: Ajan, simdi: number): Promise<boolean> {
  const sonuc = await db
    .prepare(
      `INSERT INTO sistem_degerleri (anahtar, deger) VALUES (?, ?)
       ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger
       WHERE sistem_degerleri.deger <= ?`,
    )
    .bind(`son_ilerleme_push:${ajan}`, iso(simdi), iso(simdi - ILERLEME_PUSH_ARALIGI_MS))
    .run();
  return (sonuc.meta.changes ?? 0) > 0;
}

function ilkKarakterler(metin: string, n: number): string {
  const karakterler = Array.from(metin);
  return karakterler.length <= n ? metin : karakterler.slice(0, n).join("");
}

/** FCM v1 `message` nesnesi (belirteç hariç). Saf fonksiyon; testlerde doğrudan denetlenir. */
export function bildirimMesaji(mesaj: Mesaj) {
  const tip = mesaj.tip as AjanMesajTipi;
  const kanal = TIP_KANAL[tip];
  const ad = AJAN_GORUNEN_AD[mesaj.ajan];
  return {
    data: { tur: "yeni_mesaj", ajan: mesaj.ajan, mesaj_id: mesaj.id },
    android: {
      priority: kanal === "sessiz" ? "NORMAL" : "HIGH",
      notification: {
        title: tip === "onay-gerekiyor" ? `${ad} · Onay gerekiyor` : ad,
        body: ilkKarakterler(mesaj.metin, GOVDE_AZAMI),
        channel_id: kanal,
        tag: tip === "ilerleme" ? `ilerleme-${mesaj.ajan}` : mesaj.id,
        ...(kanal === "sessiz" ? {} : { default_sound: true }),
        ...(kanal === "onemli" ? { notification_priority: "PRIORITY_HIGH" } : {}),
      },
    },
  };
}

export function durumDegistiMesaji(ajan: Ajan) {
  return { data: { tur: "durum_degisti", ajan }, android: { priority: "NORMAL" } };
}

type FcmHata = {
  error?: { status?: string; message?: string; details?: { errorCode?: string }[] };
};

function belirtecGecersizMi(govde: FcmHata): boolean {
  const kodlar = [govde.error?.status, ...(govde.error?.details ?? []).map((d) => d.errorCode)];
  if (kodlar.includes("UNREGISTERED")) return true;
  // INVALID_ARGUMENT yük hatasından da gelebilir; yalnızca belirteçle ilgiliyse cihaz iptal edilir.
  return (
    kodlar.includes("INVALID_ARGUMENT") && /registration token/i.test(govde.error?.message ?? "")
  );
}

/** İptal edilmemiş bütün cihazlara gönderir. */
async function herkeseGonder(
  ortam: Ortam,
  bag: PushBag,
  mesajGovdesi: Record<string, unknown>,
): Promise<void> {
  const { results: cihazlar } = await ortam.DB.prepare(
    `SELECT id, fcm_belirteci FROM cihazlar WHERE iptal IS NULL ORDER BY son_gorulme DESC LIMIT ${AZAMI_CIHAZ}`,
  ).all<{ id: string; fcm_belirteci: string }>();
  if (cihazlar.length === 0) return;

  const hesap = servisHesabiOku(ortam);
  if (!hesap) {
    console.warn("FCM_SERVIS_HESABI tanımlı değil veya geçersiz; push atlandı");
    return;
  }
  const belirtec = await erisimBelirteci(ortam, bag, hesap);
  const adres = `https://fcm.googleapis.com/v1/projects/${ortam.FIREBASE_PROJE_ID}/messages:send`;

  const sonuclar = await Promise.allSettled(
    cihazlar.map(async (cihaz) => {
      const yanit = await bag.fetch(adres, {
        method: "POST",
        headers: { Authorization: `Bearer ${belirtec}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: { token: cihaz.fcm_belirteci, ...mesajGovdesi } }),
      });
      if (yanit.ok) return;
      const govde = (await yanit.json().catch(() => ({}))) as FcmHata;
      if (yanit.status === 401) {
        await ortam.DB.prepare("DELETE FROM sistem_degerleri WHERE anahtar = ?")
          .bind(BELIRTEC_ANAHTARI)
          .run();
      }
      if (belirtecGecersizMi(govde)) {
        await ortam.DB.prepare("UPDATE cihazlar SET iptal = ? WHERE id = ? AND iptal IS NULL")
          .bind(iso(bag.simdi()), cihaz.id)
          .run();
        return;
      }
      throw new Error(`FCM HTTP ${yanit.status}: ${govde.error?.status ?? "bilinmiyor"}`);
    }),
  );
  for (const s of sonuclar) {
    if (s.status === "rejected") console.error("push gönderilemedi", s.reason);
  }
}

/** Yeni ajan mesajı için bildirim. Hata fırlatmaz. */
export async function yeniMesajPush(ortam: Ortam, bag: PushBag, mesaj: Mesaj): Promise<void> {
  try {
    if (mesaj.tip === "ilerleme" && !(await ilerlemeIzniAl(ortam.DB, mesaj.ajan, bag.simdi()))) {
      return;
    }
    await herkeseGonder(ortam, bag, bildirimMesaji(mesaj));
  } catch (hata) {
    console.error("push hatası", hata);
  }
}

/** Kullanıcı mesajları alındı olunca sessiz yenileme sinyali. Hata fırlatmaz. */
export async function durumDegistiPush(ortam: Ortam, bag: PushBag, ajan: Ajan): Promise<void> {
  try {
    await herkeseGonder(ortam, bag, durumDegistiMesaji(ajan));
  } catch (hata) {
    console.error("sessiz push hatası", hata);
  }
}
