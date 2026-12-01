// 10 ms CPU sınırı için ölçüm (Murphy). Workers Free planında istek başına CPU sınırı 10 ms'dir.
// Workers içinde zaman ölçülemez (Date.now/performance.now senkron kod sırasında ilerlemez),
// bu yüzden iki yaklaşım kullanılır:
//   1. Mikro ölçüm: en ağır CPU işleri (Firebase RS256 doğrulaması, ilk push'taki RS256 imzası,
//      PKCS8 içe aktarma, ajan anahtarı SHA-256 özeti) Node'da aynı kütüphaneyle (jose, Web Crypto)
//      ölçülür. process.cpuUsage() ile kullanıcı+sistem CPU süresi alınır.
//   2. Üst sınır: MUTE_E2E_SUNUCU verilirse çalışan `wrangler dev`'e karşı uçtan uca duvar saati
//      süresi ölçülür. Duvar saati CPU süresini (ve D1 G/Ç'sini, ağ yolunu) içerir; bu yüzden
//      CPU süresi için üst sınırdır.
// Sınırlar: Node OpenSSL, workerd BoringSSL kullanır; Cloudflare donanımı bu makineden farklıdır.
// Sonuçlar mertebe tahminidir, kesin üretim değeri değildir.
// Çalıştırma: node e2e/cpu-olcum.mjs
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KOK = join(dirname(fileURLToPath(import.meta.url)), "..");
const gerekli = createRequire(join(KOK, "sunucu", "package.json"));
const jose = await import(pathToFileURL(gerekli.resolve("jose")).href);
const {
  createLocalJWKSet,
  exportJWK,
  exportPKCS8,
  generateKeyPair,
  importPKCS8,
  jwtVerify,
  SignJWT,
} = jose;

// Not: Windows'ta process.cpuUsage() ~15,6 ms adımla ilerler; tek çağrı bununla ölçülemez.
// Bu yüzden ilk (soğuk) çağrı duvar saatiyle (üst sınır), ortalama ise uzun bir döngünün toplam
// CPU süresinden hesaplanır (döngü en az ~2 sn sürecek kadar tekrarlanır).
async function olc(ad, fn, tekrar = 200) {
  const t0 = performance.now();
  await fn();
  const ilk = performance.now() - t0;
  const toplamOnce = process.cpuUsage();
  const d0 = performance.now();
  for (let i = 0; i < tekrar; i++) await fn();
  const duvar = (performance.now() - d0) / tekrar;
  const t = process.cpuUsage(toplamOnce);
  const ort = (t.user + t.system) / 1000 / tekrar;
  console.log(
    `${ad.padEnd(52)} ilk(duvar) ${ilk.toFixed(2).padStart(6)} ms  ort. CPU ${ort.toFixed(3).padStart(6)} ms  ort. duvar ${duvar.toFixed(3).padStart(6)} ms  (n=${tekrar})`,
  );
  return { ilk, ort };
}

console.log(`Node ${process.version}, jose ${gerekli("jose/package.json").version}\n`);

// --- Firebase ID token doğrulaması (kullanıcı uçları) ---
const firebase = await generateKeyPair("RS256", { extractable: true });
const jwk = { ...(await exportJWK(firebase.publicKey)), kid: "k1", alg: "RS256" };
const simdi = Math.floor(Date.now() / 1000);
const token = await new SignJWT({ email: "a@b.c", email_verified: true, auth_time: simdi })
  .setProtectedHeader({ alg: "RS256", kid: "k1" })
  .setIssuer("https://securetoken.google.com/p")
  .setAudience("p")
  .setSubject("u")
  .setIssuedAt(simdi)
  .setExpirationTime(simdi + 3600)
  .sign(firebase.privateKey);
const dogrulamaSecenek = {
  issuer: "https://securetoken.google.com/p",
  audience: "p",
  algorithms: ["RS256"],
};

// Soğuk: her seferinde yeni JWKS kümesi (izolat yeni başladı, JWK içe aktarılır + doğrulanır).
await olc(
  "Firebase JWT doğrulama (soğuk, JWK içe aktarma dahil)",
  async () => {
    await jwtVerify(token, createLocalJWKSet({ keys: [jwk] }), dogrulamaSecenek);
  },
  5000,
);
// Sıcak: aynı küme (createRemoteJWKSet izolat içinde önbelleğe alır).
const kume = createLocalJWKSet({ keys: [jwk] });
await olc(
  "Firebase JWT doğrulama (sıcak, anahtar önbellekte)",
  async () => {
    await jwtVerify(token, kume, dogrulamaSecenek);
  },
  5000,
);

// --- İlk push: servis hesabı PKCS8 içe aktarma + RS256 JWT imzası ---
const servis = await generateKeyPair("RS256", { extractable: true });
const pem = await exportPKCS8(servis.privateKey);
await olc(
  "FCM OAuth: importPKCS8 + RS256 imza (ilk push)",
  async () => {
    const anahtar = await importPKCS8(pem, "RS256");
    await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer("x@y.iam.gserviceaccount.com")
      .setSubject("x@y.iam.gserviceaccount.com")
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt(simdi)
      .setExpirationTime(simdi + 3600)
      .sign(anahtar);
  },
  1500,
);

// --- Ajan anahtarı SHA-256 özeti (her ajan isteği) ---
const ajanAnahtari = `mute_ada_${"A".repeat(43)}`;
await olc(
  "Ajan anahtarı SHA-256 özeti",
  async () => {
    await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(ajanAnahtari));
  },
  20000,
);

// --- Uçtan uca duvar saati (üst sınır) ---
const SUNUCU = process.env.MUTE_E2E_SUNUCU;
if (SUNUCU && process.env.MUTE_E2E_AJAN_ANAHTARI) {
  console.log(`\nUçtan uca duvar saati (${SUNUCU}; D1 G/Ç ve yerel ağ dahil, CPU için üst sınır):`);
  const yollar = [
    ["GET /ajan/ben", "/v1/ajan/ben", undefined],
    [
      "POST /ajan/mesajlar (bilgi, push yolu)",
      "/v1/ajan/mesajlar",
      { tip: "bilgi", metin: "cpu ölçümü" },
    ],
    ["GET /ajan/gelen", "/v1/ajan/gelen", undefined],
  ];
  for (const [ad, yol, govde] of yollar) {
    const sureler = [];
    for (let i = 0; i < 30; i++) {
      const t0 = performance.now();
      const y = await fetch(`${SUNUCU}${yol}`, {
        method: govde ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${process.env.MUTE_E2E_AJAN_ANAHTARI}`,
          ...(govde ? { "Content-Type": "application/json" } : {}),
        },
        body: govde ? JSON.stringify(govde) : undefined,
      });
      await y.text();
      sureler.push(performance.now() - t0);
    }
    sureler.sort((a, b) => a - b);
    const p = (q) =>
      sureler[Math.min(sureler.length - 1, Math.floor(q * sureler.length))].toFixed(1);
    console.log(`${ad.padEnd(52)} medyan ${p(0.5).padStart(6)} ms   p90 ${p(0.9).padStart(6)} ms`);
  }
}
