/** Test yardımcıları: uygulamayı bağımlılıkları taklit edilerek kurar, istek atar, veri hazırlar. */

import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { Ajan } from "@mute/ortak";
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { anahtarUret, ozetle } from "../src/anahtar";
import type { Bagimliliklar } from "../src/ortam";
import { ulid } from "../src/ulid";
import { uygulamaOlustur } from "../src/uygulama";

export const PROJE = "mute-test";
export const YONETIM = "mute_yonetim_testanahtari";

const anahtarCifti = await generateKeyPair("RS256", { extractable: true });
const acikJwk = { ...(await exportJWK(anahtarCifti.publicKey)), kid: "test-anahtar", alg: "RS256" };

/** Google'ın securetoken anahtarları yerine testte üretilen açık anahtar. */
export const firebaseAnahtarlari = createLocalJWKSet({ keys: [acikJwk] });

export async function firebaseTokeni(degisiklik: JWTPayload = {}, sureSn = 3600): Promise<string> {
  const simdi = Math.floor(Date.now() / 1000);
  return new SignJWT({
    email: "sahip@example.com",
    email_verified: true,
    auth_time: simdi - 10,
    ...degisiklik,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-anahtar" })
    .setIssuer((degisiklik.iss as string | undefined) ?? `https://securetoken.google.com/${PROJE}`)
    .setAudience((degisiklik.aud as string | undefined) ?? PROJE)
    .setSubject("kullanici-1")
    .setIssuedAt(simdi - 10)
    .setExpirationTime(simdi + sureSn)
    .sign(anahtarCifti.privateKey);
}

export type Cagri = { url: string; init: RequestInit };

/** Dış fetch'i taklit eder; çağrıları kaydeder. Varsayılan yanıt 200 {}. */
export function sahteFetch(yanitla?: (url: string, init: RequestInit) => Response | undefined) {
  const cagrilar: Cagri[] = [];
  const fn = (async (girdi: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof girdi === "string" ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
    cagrilar.push({ url, init });
    return yanitla?.(url, init) ?? new Response("{}", { status: 200 });
  }) as typeof fetch;
  return { fn, cagrilar };
}

export function uygulamaKur(bag: Partial<Bagimliliklar> = {}) {
  return uygulamaOlustur({ firebaseAnahtarlari, fetch: sahteFetch().fn, ...bag });
}

type IstekSecenek = {
  yontem?: string;
  govde?: unknown;
  token?: string;
  hamGovde?: string;
  ortam?: Record<string, unknown>;
  adres?: string;
};

export async function istek(
  uygulama: ReturnType<typeof uygulamaKur>,
  yol: string,
  secenek: IstekSecenek = {},
) {
  const basliklar: Record<string, string> = {};
  if (secenek.token !== undefined) basliklar.Authorization = `Bearer ${secenek.token}`;
  let body: string | undefined;
  if (secenek.hamGovde !== undefined) body = secenek.hamGovde;
  else if (secenek.govde !== undefined) body = JSON.stringify(secenek.govde);
  if (body !== undefined) basliklar["Content-Type"] = "application/json";
  const ctx = createExecutionContext();
  const yanit = await uygulama.fetch(
    new Request(`${secenek.adres ?? "http://localhost"}/v1${yol}`, {
      method: secenek.yontem ?? (body === undefined ? "GET" : "POST"),
      headers: basliklar,
      body,
    }),
    { ...env, ...secenek.ortam },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  const metin = await yanit.text();
  return { durum: yanit.status, govde: metin ? JSON.parse(metin) : null };
}

/** Veritabanına doğrudan geçerli bir ajan anahtarı ekler, düz anahtarı döner. */
export async function ajanAnahtariEkle(ajan: Ajan, iptal: string | null = null): Promise<string> {
  const { anahtar, onek } = anahtarUret(ajan);
  await env.DB.prepare(
    "INSERT INTO ajan_anahtarlari (id, ajan_id, ozet, onek, olusturma, iptal) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(ulid(), ajan, await ozetle(anahtar), onek, new Date().toISOString(), iptal)
    .run();
  return anahtar;
}
