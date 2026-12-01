/**
 * Bearer değerinin türünü ayırır ve doğrular. Sıra (docs/api.md "Genel"):
 *   1. mute_yonetim_ ile başlıyorsa yönetim anahtarı (sabit zamanlı karşılaştırma)
 *   2. mute_ ile başlıyorsa ajan anahtarı (SHA-256 özetiyle aranır)
 *   3. Diğer her şey Firebase ID token (securetoken JWKS, aud/iss, email_verified, IZINLI_EPOSTA)
 * Tür uca uymuyorsa doğrulama yapılmadan 403 döner (gereksiz CPU ve sorgu harcanmaz).
 */
import {
  AJAN_GORUNEN_AD,
  AJANLAR,
  type Ajan,
  ANAHTAR_ONEKI,
  YONETIM_ANAHTAR_ONEKI,
} from "@mute/ortak";
import type { Context, MiddlewareHandler } from "hono";
import { jwtVerify } from "jose";
import { ozetle, sabitZamanliEsit } from "./anahtar";
import { kimlikYok, yetkiYok } from "./hata";
import type { Bagimliliklar, HonoOrtam, Ortam } from "./ortam";

export type Kimlik =
  | { tur: "yonetim" }
  | { tur: "ajan"; ajan: Ajan; anahtarId: string }
  | { tur: "kullanici"; eposta: string };
export type KimlikTuru = Kimlik["tur"];

export const FIREBASE_JWKS_ADRESI =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const SON_KULLANIM_ARALIGI_MS = 60_000;
const YEREL_TEST_ONEKI = "yerel_test_";

export function turAyir(deger: string): KimlikTuru {
  if (deger.startsWith(YONETIM_ANAHTAR_ONEKI)) return "yonetim";
  if (deger.startsWith(ANAHTAR_ONEKI)) return "ajan";
  return "kullanici";
}

function bearerAl(baslik: string | undefined): string {
  const eslesme = baslik?.match(/^Bearer\s+(\S+)\s*$/i);
  if (!eslesme?.[1]) throw kimlikYok("Authorization: Bearer başlığı gerekli");
  return eslesme[1];
}

function arkaPlanda(c: Context<HonoOrtam>, is: Promise<unknown>): Promise<unknown> | undefined {
  const guvenli = is.catch((hata) => console.error("arka plan işi başarısız", hata));
  try {
    c.executionCtx.waitUntil(guvenli);
    return undefined;
  } catch {
    return guvenli; // executionCtx yoksa (ör. birim test) beklenir
  }
}

async function ajanDogrula(c: Context<HonoOrtam>, anahtar: string): Promise<Kimlik> {
  const db = c.env.DB;
  const satir = await db
    .prepare("SELECT id, ajan_id FROM ajan_anahtarlari WHERE ozet = ? AND iptal IS NULL")
    .bind(await ozetle(anahtar))
    .first<{ id: string; ajan_id: string }>();
  if (!satir || !(AJANLAR as readonly string[]).includes(satir.ajan_id)) {
    throw kimlikYok("anahtar geçersiz veya iptal edilmiş");
  }
  const simdi = c.get("bag").simdi();
  // Yazma kotasını korumak için en fazla dakikada bir güncellenir.
  const bekle = arkaPlanda(
    c,
    db
      .prepare(
        "UPDATE ajan_anahtarlari SET son_kullanim = ? WHERE id = ? AND (son_kullanim IS NULL OR son_kullanim < ?)",
      )
      .bind(
        new Date(simdi).toISOString(),
        satir.id,
        new Date(simdi - SON_KULLANIM_ARALIGI_MS).toISOString(),
      )
      .run(),
  );
  if (bekle) await bekle;
  return { tur: "ajan", ajan: satir.ajan_id as Ajan, anahtarId: satir.id };
}

function yerelAdresMi(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

async function kullaniciDogrula(
  c: Context<HonoOrtam>,
  token: string,
  ortam: Ortam,
  bag: Bagimliliklar,
): Promise<Kimlik> {
  // KERBEROS İNCELEMESİ: yalnızca yerel test kısayolu. Ortam değişkeni tanımlı DEĞİLSE veya
  // istek localhost'a gelmiyorsa bu dal hiç çalışmaz.
  const yerelGizli = ortam.YEREL_TEST_KULLANICI;
  if (yerelGizli && token.startsWith(YEREL_TEST_ONEKI) && yerelAdresMi(c.req.url)) {
    if (await sabitZamanliEsit(token.slice(YEREL_TEST_ONEKI.length), yerelGizli)) {
      return { tur: "kullanici", eposta: ortam.IZINLI_EPOSTA.toLowerCase() };
    }
    throw kimlikYok("yerel test değeri yanlış");
  }

  const proje = ortam.FIREBASE_PROJE_ID;
  if (!proje) throw new Error("FIREBASE_PROJE_ID tanımlı değil");
  let yuk: Record<string, unknown>;
  try {
    ({ payload: yuk } = await jwtVerify(token, bag.firebaseAnahtarlari, {
      issuer: `https://securetoken.google.com/${proje}`,
      audience: proje,
      algorithms: ["RS256"],
      currentDate: new Date(bag.simdi()),
    }));
  } catch (hata) {
    const kod = (hata as { code?: string }).code;
    const iddia = (hata as { claim?: string }).claim;
    if (kod === "ERR_JWT_CLAIM_VALIDATION_FAILED" && (iddia === "aud" || iddia === "iss")) {
      throw yetkiYok("token bu projeye ait değil");
    }
    if (kod === "ERR_JWKS_TIMEOUT") throw hata;
    if (kod?.startsWith("ERR_J")) throw kimlikYok("token geçersiz veya süresi dolmuş");
    throw hata; // JWKS'e ulaşılamadı vb.: 500
  }
  const simdiSn = bag.simdi() / 1000;
  if (typeof yuk.sub !== "string" || yuk.sub.length === 0) throw kimlikYok("token'da sub yok");
  if (typeof yuk.auth_time !== "number" || yuk.auth_time > simdiSn + 60) {
    throw kimlikYok("token'da auth_time geçersiz");
  }
  const eposta = typeof yuk.email === "string" ? yuk.email.toLowerCase() : "";
  const izinli = ortam.IZINLI_EPOSTA.trim().toLowerCase();
  if (yuk.email_verified !== true) throw yetkiYok("e-posta doğrulanmamış");
  if (!izinli || eposta !== izinli) throw yetkiYok("bu hesap izinli değil");
  return { tur: "kullanici", eposta };
}

/** Uç için izinli kimlik türlerini belirleyen ara katman. */
export function kimlikGerekli(...izinli: KimlikTuru[]): MiddlewareHandler<HonoOrtam> {
  return async (c, next) => {
    const deger = bearerAl(c.req.header("Authorization"));
    const tur = turAyir(deger);
    if (!izinli.includes(tur)) throw yetkiYok();
    let kimlik: Kimlik;
    if (tur === "yonetim") {
      if (!(await sabitZamanliEsit(deger, c.env.YONETIM_ANAHTARI ?? ""))) {
        throw kimlikYok("yönetim anahtarı geçersiz");
      }
      kimlik = { tur: "yonetim" };
    } else if (tur === "ajan") {
      kimlik = await ajanDogrula(c, deger);
    } else {
      kimlik = await kullaniciDogrula(c, deger, c.env, c.get("bag"));
    }
    c.set("kimlik", kimlik);
    await next();
  };
}

export function ajanKimligi(c: Context<HonoOrtam>): { ajan: Ajan; gorunen_ad: string } {
  const k = c.get("kimlik");
  if (k.tur !== "ajan") throw yetkiYok();
  return { ajan: k.ajan, gorunen_ad: AJAN_GORUNEN_AD[k.ajan] };
}

