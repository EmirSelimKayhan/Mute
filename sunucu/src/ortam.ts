/** Worker bağlamları ve gizli değerler. Bkz. sunucu/wrangler.toml ve docs/veri-modeli.md. */
import type { JWTVerifyGetKey } from "jose";
import type { Kimlik } from "./kimlik";

export interface Ortam {
  DB: D1Database;
  YONETIM_ANAHTARI: string;
  IZINLI_EPOSTA: string;
  FIREBASE_PROJE_ID: string;
  /** Firebase servis hesabı JSON'u (metin). */
  FCM_SERVIS_HESABI: string;
  /**
   * YALNIZCA YEREL GELİŞTİRME: tanımlıysa ve istek localhost'a geliyorsa, Bearer değeri
   * "yerel_test_<bu değer>" olan istekler kullanıcı sayılır (Firebase olmadan deneme için).
   * Üretimde tanımlanmaz; tanımlansa bile localhost dışındaki isteklerde çalışmaz.
   */
  YEREL_TEST_KULLANICI?: string;
}

/** Dışa bağımlılıklar; testlerde taklit edilir. */
export interface Bagimliliklar {
  /** Firebase ID token imzalarını doğrulayan anahtar kaynağı (securetoken JWKS). */
  firebaseAnahtarlari: JWTVerifyGetKey;
  /** FCM ve Google OAuth çağrıları için. */
  fetch: typeof fetch;
  /** Şimdiki zaman (ms). */
  simdi: () => number;
}

export type HonoOrtam = {
  Bindings: Ortam;
  Variables: { kimlik: Kimlik; bag: Bagimliliklar };
};
