// Kabul kriterleri 1-9 için uçtan uca testler (Murphy). docs/gereksinimler.md Bölüm 6.
// Gerçek bir `wrangler dev` sürecine ve gerçek `arac/mute.mjs` CLI'sine karşı çalışır; taklit yoktur.
// Cihaz ve FCM gerektiren adımlar burada denenemez (bkz. dosya sonundaki "cihazda denenmeli" notu).
//
// Çalıştırma (Windows, Git Bash):
//   cd sunucu && npx wrangler d1 migrations apply mute --local --persist-to <klasor>
//   npx wrangler dev --persist-to <klasor> --port 8799 --ip 127.0.0.1
//   node --test e2e/kabul.e2e.mjs
// Ortam: MUTE_E2E_SUNUCU (varsayılan http://127.0.0.1:8799). YONETIM_ANAHTARI ve
// YEREL_TEST_KULLANICI ortamdan, yoksa sunucu/.dev.vars dosyasından okunur ve hiçbir yere yazdırılmaz.
// CLI gerçek ~/.mute klasörüne dokunmaz: USERPROFILE/HOME geçici klasöre çevrilir.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const KOK = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(KOK, "arac", "mute.mjs");
const SUNUCU = (process.env.MUTE_E2E_SUNUCU ?? "http://127.0.0.1:8799").replace(/\/+$/, "");
const AJANLAR = ["sef", "saul", "ada", "mira", "atlas", "murphy", "kerberos", "bulut"];

function devVarsOku() {
  try {
    const satirlar = readFileSync(join(KOK, "sunucu", ".dev.vars"), "utf8").split(/\r?\n/);
    return Object.fromEntries(
      satirlar
        .filter((s) => /^[A-Z_]+=/.test(s))
        .map((s) => [s.slice(0, s.indexOf("=")), s.slice(s.indexOf("=") + 1).trim()]),
    );
  } catch {
    return {};
  }
}
const devVars = devVarsOku();
const YONETIM = process.env.YONETIM_ANAHTARI ?? devVars.YONETIM_ANAHTARI;
const YEREL = process.env.YEREL_TEST_KULLANICI ?? devVars.YEREL_TEST_KULLANICI;
const KULLANICI = `yerel_test_${YEREL}`;

/** HTTP isteği. govde dize ise ham gönderilir. */
async function api(yol, { yontem, token, govde, basliklar = {} } = {}) {
  const h = { ...basliklar };
  if (token !== undefined) h.Authorization = `Bearer ${token}`;
  let body;
  if (typeof govde === "string") body = govde;
  else if (govde !== undefined) body = JSON.stringify(govde);
  if (body !== undefined) h["Content-Type"] = "application/json; charset=utf-8";
  const yanit = await fetch(`${SUNUCU}/v1${yol}`, {
    method: yontem ?? (body === undefined ? "GET" : "POST"),
    headers: h,
    body,
  });
  const metin = await yanit.text();
  let veri = null;
  try {
    veri = metin ? JSON.parse(metin) : null;
  } catch {
    veri = metin;
  }
  return { durum: yanit.status, veri };
}

const kullanici = (yol, s = {}) => api(yol, { token: KULLANICI, ...s });

/** CLI'yi ayrı süreçte çalıştırır. */
function cli(argv, { env = {}, ev, zamanAsimiMs } = {}) {
  return new Promise((coz) => {
    let zamanlayici;
    const ortam = { ...process.env, USERPROFILE: ev, HOME: ev, ...env };
    if (!("MUTE_SUNUCU" in env)) delete ortam.MUTE_SUNUCU;
    if (!("MUTE_ANAHTAR" in env)) delete ortam.MUTE_ANAHTAR;
    const surec = spawn(process.execPath, [CLI, ...argv], { env: ortam });
    let cikti = "";
    let hata = "";
    surec.stdout.on("data", (d) => {
      cikti += d;
    });
    surec.stderr.on("data", (d) => {
      hata += d;
    });
    // Zaman aşımında süreç öldürülür; yoksa node --test çocuk süreci bitene kadar (9 dk) bekler.
    if (zamanAsimiMs)
      zamanlayici = setTimeout(() => {
        surec.kill();
        coz({ kod: "zaman_asimi", cikti, hata });
      }, zamanAsimiMs);
    surec.on("close", (kod) => {
      clearTimeout(zamanlayici);
      coz({ kod, cikti, hata });
    });
  });
}

const bekle = (ms) => new Promise((c) => setTimeout(c, ms));

let EV;
/** Ajan → düz anahtar (yalnızca bellek; yazdırılmaz). */
let anahtarlar = {};

function anahtarlariOku() {
  return JSON.parse(readFileSync(join(EV, ".mute", "anahtarlar.json"), "utf8")).anahtarlar;
}

before(async () => {
  assert.ok(YONETIM, "YONETIM_ANAHTARI bulunamadı (ortam veya sunucu/.dev.vars)");
  assert.ok(YEREL, "YEREL_TEST_KULLANICI bulunamadı (ortam veya sunucu/.dev.vars)");
  const saglik = await api("/saglik");
  assert.equal(saglik.durum, 200, `sunucu ayakta değil: ${SUNUCU}`);
  EV = mkdtempSync(join(tmpdir(), "mute-e2e-"));
  mkdirSync(join(EV, ".mute"));
  writeFileSync(
    join(EV, ".mute", "anahtarlar.json"),
    JSON.stringify({ sunucu: SUNUCU, yonetim_anahtari: YONETIM, anahtarlar: {} }),
  );
  for (const ajan of AJANLAR) {
    const s = await cli(["yonetim", "anahtar-uret", ajan], { ev: EV });
    assert.equal(s.kod, 0, `anahtar-uret ${ajan}: ${s.hata}`);
    assert.ok(!s.cikti.includes(anahtarlariOku()[ajan]), "anahtar ekrana basılmamalı");
  }
  anahtarlar = anahtarlariOku();
  // Push yolunun da çalışması için sahte bir cihaz kaydedilir (yerelde FCM yok; push atlanır).
  const cihaz = await kullanici("/cihazlar", { govde: { fcm_belirteci: `e2e-${randomUUID()}` } });
  assert.equal(cihaz.durum, 201);
});

after(() => {
  if (EV) rmSync(EV, { recursive: true, force: true });
});

async function sohbetMesajlari(ajan, limit = 100) {
  const r = await kullanici(`/mesajlar?ajan=${ajan}&limit=${limit}`);
  assert.equal(r.durum, 200);
  return r.veri.mesajlar;
}

async function mesajBul(ajan, id) {
  return (await sohbetMesajlari(ajan)).find((m) => m.id === id);
}

async function kullaniciYazar(govde) {
  return kullanici("/mesajlar", { govde: { istemci_id: randomUUID(), ...govde } });
}

// ---------------------------------------------------------------------------------------------
describe("Kriter 1-4: onay isteği, red notu, bekliyor -> alındı", () => {
  let onayId;

  it("K1: ajan tek CLI çağrısıyla onay-gerekiyor gönderir (çıkış 0)", async () => {
    const s = await cli(["onay", "--ben", "ada", "D1 yerine KV kullanılsın mı? ğüşiöç"], {
      ev: EV,
    });
    assert.equal(s.kod, 0, s.hata);
    onayId = s.cikti.match(/[0-9A-HJKMNP-TV-Z]{26}/)?.[0];
    assert.ok(onayId, `kimlik yazdırılmadı: ${s.cikti}`);
    const m = await mesajBul("ada", onayId);
    assert.equal(m.tip, "onay-gerekiyor");
    assert.equal(m.yon, "ajandan");
    assert.equal(m.karar, null);
    assert.equal(m.metin, "D1 yerine KV kullanılsın mı? ğüşiöç");
  });

  it("K2 (sunucu tarafı): sohbet listesinde ada okunmamış 1 ve son mesaj bu onay isteği", async () => {
    const r = await kullanici("/sohbetler");
    const ada = r.veri.sohbetler.find((s) => s.ajan === "ada");
    assert.equal(ada.son_mesaj.id, onayId);
    assert.ok(ada.okunmamis >= 1);
  });

  it("K3: kullanıcı Reddet + not yazar; mesaj bekliyor, onay isteğinde karar red", async () => {
    // Aynı veritabanında tekrar çalıştırılabilsin diye bekleyen sayısı göreli karşılaştırılır.
    const bekleyenAda = async () =>
      (await kullanici("/sohbetler")).veri.sohbetler.find((s) => s.ajan === "ada").bekleyen;
    const onceki = await bekleyenAda();
    const r = await kullaniciYazar({
      ajan: "ada",
      tip: "red",
      metin: "Önce maliyeti göster 💸",
      yanit_id: onayId,
    });
    assert.equal(r.durum, 201, JSON.stringify(r.veri));
    assert.equal(r.veri.mesaj.alinma, null, "bekliyor olmalı");
    const onay = await mesajBul("ada", onayId);
    assert.equal(onay.karar.tip, "red");
    assert.equal(onay.karar.mesaj_id, r.veri.mesaj.id);
    assert.equal(await bekleyenAda(), onceki + 1);
  });

  it("K4: ajan `mute gelen` ile cevabı çeker; önce yazdırır, sonra alındı olur", async () => {
    const s = await cli(["gelen", "--ben", "ada"], { ev: EV });
    assert.equal(s.kod, 0, s.hata);
    assert.match(s.cikti, /Önce maliyeti göster 💸/);
    assert.match(s.cikti, /\(red -> /);
    const mesajlar = await sohbetMesajlari("ada");
    const red = mesajlar.find((m) => m.yanit_id === onayId && m.tip === "red");
    assert.notEqual(red.alinma, null, "alındı olmalı");
    const sohbet = (await kullanici("/sohbetler")).veri.sohbetler.find((s) => s.ajan === "ada");
    assert.equal(sohbet.bekleyen, 0);
    const ikinci = await cli(["gelen", "--ben", "ada"], { ev: EV });
    assert.match(ikinci.cikti, /Bekleyen mesaj yok/);
  });

  it("K1+K4: `mute onay --bekle 30s` kararı bekler, gelince yazdırır ve alındı yapar", async () => {
    const surec = cli(["onay", "--ben", "atlas", "--bekle", "30s", "Göç uygulansın mı?"], {
      ev: EV,
    });
    let istek;
    for (let i = 0; i < 20 && !istek; i++) {
      await bekle(500);
      istek = (await sohbetMesajlari("atlas")).find(
        (m) => m.tip === "onay-gerekiyor" && m.metin === "Göç uygulansın mı?" && !m.karar,
      );
    }
    assert.ok(istek, "onay isteği sunucuya düşmedi");
    const karar = await kullaniciYazar({
      ajan: "atlas",
      tip: "onay",
      metin: "",
      yanit_id: istek.id,
    });
    assert.equal(karar.durum, 201);
    const s = await surec;
    assert.equal(s.kod, 0, s.hata);
    assert.match(s.cikti, /Karar: ONAY/);
    const kayit = (await sohbetMesajlari("atlas")).find((m) => m.id === karar.veri.mesaj.id);
    assert.notEqual(kayit.alinma, null);
  });

  it("`mute onay --bekle 10m` reddedilir (çıkış 1), mesaj gönderilmez", async () => {
    const once = (await sohbetMesajlari("mira")).length;
    const s = await cli(["onay", "--ben", "mira", "--bekle", "10m", "uzun bekleme"], { ev: EV });
    assert.equal(s.kod, 1);
    assert.equal((await sohbetMesajlari("mira")).length, once);
  });

  it("`mute onay --bekle 12s` süre dolunca çıkış 4 ve mesaj kimliği yazdırılır", async () => {
    const s = await cli(["onay", "--ben", "mira", "--bekle", "12s", "kimse cevap vermeyecek"], {
      ev: EV,
    });
    assert.equal(s.kod, 4, s.hata);
    assert.match(s.hata, /Süre doldu.*[0-9A-HJKMNP-TV-Z]{26}/);
  });
});

// ---------------------------------------------------------------------------------------------
describe("Kriter 5: Bulut Claude aynı yolla (ortam değişkenleri) mesaj gönderir", () => {
  it("MUTE_SUNUCU + MUTE_ANAHTAR ile --ben olmadan gönderir; bulut sohbetinde görünür", async () => {
    const metin = `Bulut raporu ${randomUUID()}`;
    const env = { MUTE_SUNUCU: SUNUCU, MUTE_ANAHTAR: anahtarlar.bulut };
    const bosEv = mkdtempSync(join(tmpdir(), "mute-e2e-bulut-"));
    try {
      const s = await cli(["gonder", "--tip", "tamamlandi", metin], { env, ev: bosEv });
      assert.equal(s.kod, 0, s.hata);
      const m = (await sohbetMesajlari("bulut")).find((x) => x.metin === metin);
      assert.equal(m?.tip, "tamamlandi");
      const ben = await cli(["ben"], { env, ev: bosEv });
      assert.match(ben.cikti, /\(bulut\)/);
      assert.ok(!ben.cikti.includes(anahtarlar.bulut), "anahtar yazdırılmamalı");
      const yanlis = await cli(["gonder", "--ben", "mira", "x"], { env, ev: bosEv });
      assert.equal(yanlis.kod, 2);
    } finally {
      rmSync(bosEv, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe("Kriter 6: anahtar doğrulama ve ajan kimliği", () => {
  const gonder = (token, govde = { tip: "bilgi", metin: "deneme" }) =>
    api("/ajan/mesajlar", { token, govde });

  it("bilinmeyen anahtar 401", async () => {
    const r = await gonder(`mute_ada_${"A".repeat(43)}`);
    assert.equal(r.durum, 401);
    assert.equal(r.veri.hata.kod, "kimlik_yok");
  });

  it("öneki değiştirilmiş anahtar (mira gizlisi, ada öneki) 401", async () => {
    const r = await gonder(anahtarlar.mira.replace(/^mute_mira_/, "mute_ada_"));
    assert.equal(r.durum, 401);
  });

  it("mira anahtarıyla gövdede ajan:ada yazılan mesaj mira sohbetine düşer", async () => {
    const metin = `kimlik taklidi ${randomUUID()}`;
    const r = await gonder(anahtarlar.mira, { tip: "bilgi", metin, ajan: "ada" });
    assert.equal(r.durum, 201);
    assert.equal(r.veri.mesaj.ajan, "mira");
    assert.ok(!(await sohbetMesajlari("ada")).some((m) => m.metin === metin));
  });

  it("yanlış uçta kullanılan kimlik 403", async () => {
    assert.equal((await api("/sohbetler", { token: anahtarlar.ada })).durum, 403);
    assert.equal((await api("/yonetim/cihazlar", { token: anahtarlar.ada })).durum, 403);
    assert.equal((await gonder(KULLANICI)).durum, 403);
    assert.equal((await gonder(YONETIM)).durum, 403);
    assert.equal((await api("/ajan/ozet", { token: anahtarlar.ada })).durum, 403);
  });

  it("başlıksız istek 401, küçük harf 'bearer' kabul", async () => {
    assert.equal((await api("/ajan/ben")).durum, 401);
    const r = await api("/ajan/ben", { basliklar: { Authorization: `bearer ${anahtarlar.ada}` } });
    assert.equal(r.durum, 200);
  });

  it("anahtar yenilenince eskisi 401; iptal edilince CLI çıkış 2 ve önek dışında anahtar görünmez", async () => {
    const eski = anahtarlar.kerberos;
    const yenile = await cli(["yonetim", "anahtar-uret", "kerberos"], { ev: EV });
    assert.equal(yenile.kod, 0);
    assert.equal((await gonder(eski)).durum, 401);
    const yeni = anahtarlariOku().kerberos;
    assert.equal((await gonder(yeni)).durum, 201);

    const iptal = await cli(["yonetim", "anahtar-iptal", "kerberos"], { ev: EV });
    assert.equal(iptal.kod, 0);
    assert.equal((await gonder(yeni)).durum, 401);
    const env = { MUTE_SUNUCU: SUNUCU, MUTE_ANAHTAR: yeni };
    const s = await cli(["gonder", "iptal sonrası"], { env, ev: EV });
    assert.equal(s.kod, 2);
    assert.ok(!`${s.cikti}${s.hata}`.includes(yeni), "anahtar hata mesajında görünmemeli");
    assert.match(s.hata, /mute_kerbero/);
    // Sonraki testler için yeniden üret.
    assert.equal((await cli(["yonetim", "anahtar-uret", "kerberos"], { ev: EV })).kod, 0);
    anahtarlar = anahtarlariOku();
  });
});

// ---------------------------------------------------------------------------------------------
describe("Kriter 7 (sunucu tarafı): geçmiş eksiksiz geri gelir", () => {
  it("yeni kurulum gibi sıfırdan sayfalayarak bütün mesajlar tekrarsız ve sıralı alınır", async () => {
    // Sayfa sınırını aşmak için murphy sohbetine 7 mesaj yazılır, 3'erli sayfalanır.
    for (let i = 0; i < 7; i++) {
      const r = await gonder7(`geçmiş ${i}`);
      assert.equal(r.durum, 201);
    }
    const hepsi = [];
    let once;
    for (let sayfa = 0; sayfa < 50; sayfa++) {
      const q = `/mesajlar?ajan=murphy&limit=3${once ? `&once=${once}` : ""}`;
      const r = await kullanici(q);
      assert.equal(r.durum, 200);
      hepsi.push(...r.veri.mesajlar);
      if (!r.veri.devami) break;
      once = r.veri.mesajlar.at(-1).id;
    }
    const tek = await kullanici("/mesajlar?ajan=murphy&limit=100");
    assert.deepEqual(
      hepsi.map((m) => m.id),
      tek.veri.mesajlar.map((m) => m.id),
    );
    const idler = hepsi.map((m) => m.id);
    assert.deepEqual(idler, [...idler].sort().reverse(), "yeniden eskiye olmalı");
    assert.equal(new Set(idler).size, idler.length, "tekrar olmamalı");
  });

  const gonder7 = (metin) =>
    api("/ajan/mesajlar", { token: anahtarlar.murphy, govde: { tip: "bilgi", metin } });
});

// ---------------------------------------------------------------------------------------------
describe("Kriter 8 (sunucu tarafı): ilerleme mesajı kaydedilir", () => {
  it("ilerleme tipindeki mesajlar 201 ile kaydedilir (ses/kanal birim testte ve cihazda)", async () => {
    for (let i = 0; i < 3; i++) {
      const r = await api("/ajan/mesajlar", {
        token: anahtarlar.saul,
        govde: { tip: "ilerleme", metin: `adım ${i}` },
      });
      assert.equal(r.durum, 201);
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe("Kriter 9: Şef sohbeti", () => {
  it("kullanıcı Şef'e yazar (bekliyor); şef oturum başında okur (alındı); özet doğru", async () => {
    const metin = `Yeni iş: e2e ${randomUUID()}`;
    const r = await kullaniciYazar({ ajan: "sef", tip: "metin", metin });
    assert.equal(r.durum, 201);
    assert.equal(r.veri.mesaj.alinma, null);

    const ozet = await cli(["ozet", "--ben", "sef", "--json"], { ev: EV });
    assert.equal(ozet.kod, 0, ozet.hata);
    const o = JSON.parse(ozet.cikti);
    assert.ok(o.bekleyen.sef >= 1);
    assert.deepEqual(Object.keys(o.bekleyen).sort(), [...AJANLAR].sort());

    const gelen = await cli(["gelen", "--ben", "sef"], { ev: EV });
    assert.equal(gelen.kod, 0, gelen.hata);
    assert.ok(gelen.cikti.includes(metin));
    const m = await mesajBul("sef", r.veri.mesaj.id);
    assert.notEqual(m.alinma, null);
  });

  it("sohbetler: 8 sohbet, mesajlılar son mesaja göre yeniden eskiye, mesajsızlar sira'ya göre", async () => {
    const r = await kullanici("/sohbetler");
    assert.equal(r.durum, 200);
    const liste = r.veri.sohbetler;
    assert.equal(liste.length, 8);
    const mesajli = liste.filter((s) => s.son_mesaj);
    const idler = mesajli.map((s) => s.son_mesaj.id);
    assert.deepEqual(idler, [...idler].sort().reverse());
    assert.ok(
      liste.slice(0, mesajli.length).every((s) => s.son_mesaj),
      "mesajsızlar sonda olmalı",
    );
    const okunmamis = liste.reduce((t, s) => t + s.okunmamis, 0);
    assert.equal(r.veri.toplam_okunmamis, okunmamis);
    // Not: Şef'in en üstte sabit durması mobil katmanda (mobil/src/cekirdek/sohbet.ts) yapılır.
  });
});

// ---------------------------------------------------------------------------------------------
describe("Kurallar: karar, tekrar koruması, kuyruk, okundu", () => {
  async function onayIstegi(ajan) {
    const r = await api("/ajan/mesajlar", {
      token: anahtarlar[ajan],
      govde: { tip: "onay-gerekiyor", metin: `karar? ${randomUUID()}` },
    });
    assert.equal(r.durum, 201);
    return r.veri.mesaj;
  }

  it("başka sohbetteki onay isteğine karar 400; onay-gerekiyor olmayana 400; olmayana 400", async () => {
    const istek = await onayIstegi("ada");
    const baska = await kullaniciYazar({
      ajan: "mira",
      tip: "onay",
      metin: "",
      yanit_id: istek.id,
    });
    assert.equal(baska.durum, 400);
    const bilgi = await api("/ajan/mesajlar", {
      token: anahtarlar.ada,
      govde: { tip: "bilgi", metin: "bilgi" },
    });
    const yanlisTip = await kullaniciYazar({
      ajan: "ada",
      tip: "onay",
      metin: "",
      yanit_id: bilgi.veri.mesaj.id,
    });
    assert.equal(yanlisTip.durum, 400);
    const yok = await kullaniciYazar({
      ajan: "ada",
      tip: "red",
      metin: "",
      yanit_id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6C",
    });
    assert.equal(yok.durum, 400);
  });

  it("ikinci karar 409; aynı istemci_id tekrarı 200", async () => {
    const istek = await onayIstegi("ada");
    const istemci_id = randomUUID();
    const govde = { ajan: "ada", tip: "onay", metin: "tamam", yanit_id: istek.id, istemci_id };
    const ilk = await kullanici("/mesajlar", { govde });
    assert.equal(ilk.durum, 201);
    const tekrar = await kullanici("/mesajlar", { govde });
    assert.equal(tekrar.durum, 200);
    assert.equal(tekrar.veri.mesaj.id, ilk.veri.mesaj.id);
    const ikinci = await kullaniciYazar({ ajan: "ada", tip: "red", metin: "", yanit_id: istek.id });
    assert.equal(ikinci.durum, 409);
    assert.equal(ikinci.veri.hata.kod, "karar_zaten_verildi");
  });

  it("aynı anda gelen iki farklı karardan biri 201, diğeri 409 (çift dokunuş)", async () => {
    const istek = await onayIstegi("ada");
    const [a, b] = await Promise.all([
      kullaniciYazar({ ajan: "ada", tip: "onay", metin: "", yanit_id: istek.id }),
      kullaniciYazar({ ajan: "ada", tip: "red", metin: "", yanit_id: istek.id }),
    ]);
    assert.deepEqual([a.durum, b.durum].sort(), [201, 409]);
  });

  it("aynı istemci_id ile eşzamanlı iki ajan isteği tek kayıt üretir", async () => {
    const istemci_id = randomUUID();
    const govde = { tip: "bilgi", metin: `eşzamanlı ${istemci_id}`, istemci_id };
    const sonuc = await Promise.all(
      [1, 2, 3].map(() => api("/ajan/mesajlar", { token: anahtarlar.atlas, govde })),
    );
    assert.deepEqual(
      sonuc.map((s) => s.durum).sort(),
      [200, 200, 201],
      JSON.stringify(sonuc.map((s) => s.veri)),
    );
    assert.equal(new Set(sonuc.map((s) => s.veri.mesaj.id)).size, 1);
    const kayit = (await sohbetMesajlari("atlas")).filter((m) => m.metin === govde.metin);
    assert.equal(kayit.length, 1);
  });

  it("farklı ajanlarda aynı istemci_id çakışmaz", async () => {
    const istemci_id = randomUUID();
    const a = await api("/ajan/mesajlar", {
      token: anahtarlar.saul,
      govde: { tip: "bilgi", metin: "s", istemci_id },
    });
    const b = await api("/ajan/mesajlar", {
      token: anahtarlar.ada,
      govde: { tip: "bilgi", metin: "a", istemci_id },
    });
    assert.equal(a.durum, 201);
    assert.equal(b.durum, 201);
    assert.notEqual(a.veri.mesaj.id, b.veri.mesaj.id);
  });

  it("gelen durumu değiştirmez, eskiden yeniye; alindi başka sohbeti ve alınmışı atlar", async () => {
    const yazilan = [];
    for (let i = 0; i < 3; i++) {
      const r = await kullaniciYazar({ ajan: "murphy", tip: "metin", metin: `kuyruk ${i}` });
      yazilan.push(r.veri.mesaj.id);
    }
    const baska = await kullaniciYazar({ ajan: "saul", tip: "metin", metin: "saul'a" });
    const g1 = await api("/ajan/gelen", { token: anahtarlar.murphy });
    const g2 = await api("/ajan/gelen", { token: anahtarlar.murphy });
    assert.deepEqual(g1.veri, g2.veri, "gelen durumu değiştirmemeli");
    const idler = g1.veri.mesajlar.map((m) => m.id);
    assert.deepEqual(idler.slice(-3), yazilan);
    assert.deepEqual(idler, [...idler].sort());
    const alindi = await api("/ajan/gelen/alindi", {
      token: anahtarlar.murphy,
      govde: { idler: [...idler, baska.veri.mesaj.id] },
    });
    assert.equal(alindi.veri.guncellenen, idler.length);
    const tekrar = await api("/ajan/gelen/alindi", {
      token: anahtarlar.murphy,
      govde: { idler },
    });
    assert.equal(tekrar.veri.guncellenen, 0);
    assert.equal((await mesajBul("saul", baska.veri.mesaj.id)).alinma, null);
  });

  it("alindi: 100 kimlik kabul, 101 kimlik 400", async () => {
    const yuz = Array.from(
      { length: 100 },
      (_, i) => `01JE7Q8M3K9V0T1X2Y3Z4A${String(i).padStart(4, "0")}`,
    );
    const r100 = await api("/ajan/gelen/alindi", {
      token: anahtarlar.ada,
      govde: { idler: yuz },
    });
    assert.equal(r100.durum, 200, JSON.stringify(r100.veri));
    const r101 = await api("/ajan/gelen/alindi", {
      token: anahtarlar.ada,
      govde: { idler: [...yuz, yuz[0]] },
    });
    assert.equal(r101.durum, 400);
  });

  it("okundu son_id dahil; ajan verilmezse tümüne uygulanır", async () => {
    const m1 = await api("/ajan/mesajlar", {
      token: anahtarlar.mira,
      govde: { tip: "bilgi", metin: "o1" },
    });
    const m2 = await api("/ajan/mesajlar", {
      token: anahtarlar.mira,
      govde: { tip: "bilgi", metin: "o2" },
    });
    await kullanici("/mesajlar/okundu", { govde: { ajan: "mira", son_id: m1.veri.mesaj.id } });
    assert.notEqual((await mesajBul("mira", m1.veri.mesaj.id)).okunma, null);
    assert.equal((await mesajBul("mira", m2.veri.mesaj.id)).okunma, null);
    const sonTum = (await kullanici("/mesajlar?limit=1")).veri.mesajlar[0].id;
    await kullanici("/mesajlar/okundu", { govde: { son_id: sonTum } });
    const r = await kullanici("/sohbetler");
    assert.equal(r.veri.toplam_okunmamis, 0);
  });
});

// ---------------------------------------------------------------------------------------------
describe("Hatalı girdi ve sınırlar", () => {
  const ajanGonder = (govde) => api("/ajan/mesajlar", { token: anahtarlar.ada, govde });

  it("bozuk JSON 400", async () => {
    assert.equal((await ajanGonder("{tip:")).durum, 400);
    assert.equal((await kullanici("/mesajlar", { govde: "[" })).durum, 400);
  });

  it("64 KB üstü gövde 400", async () => {
    const r = await ajanGonder(JSON.stringify({ tip: "bilgi", metin: "x".repeat(70_000) }));
    assert.equal(r.durum, 400);
  });

  it("8000 karakter kabul, 8001 karakter 400 (Türkçe çok baytlı karakterle)", async () => {
    assert.equal((await ajanGonder({ tip: "bilgi", metin: "ş".repeat(8000) })).durum, 201);
    assert.equal((await ajanGonder({ tip: "bilgi", metin: "ş".repeat(8001) })).durum, 400);
  });

  it("boş metin ajan için 400, bilinmeyen tip 400", async () => {
    assert.equal((await ajanGonder({ tip: "bilgi", metin: "" })).durum, 400);
    assert.equal((await ajanGonder({ tip: "acil", metin: "x" })).durum, 400);
  });

  it("sayfalama parametreleri: limit=0, 101, abc, ajan=yok, once=kotu 400", async () => {
    for (const q of ["limit=0", "limit=101", "limit=abc", "ajan=yok", "once=kotu", "ajan=Ada"]) {
      const r = await kullanici(`/mesajlar?${q}`);
      assert.equal(r.durum, 400, q);
    }
    assert.equal((await kullanici("/mesajlar?limit=100")).durum, 200);
  });

  it("kullanıcı metin mesajı yalnızca boşluksa 400", async () => {
    const r = await kullaniciYazar({ ajan: "ada", tip: "metin", metin: "   " });
    assert.equal(r.durum, 400);
  });
});

// ---------------------------------------------------------------------------------------------
describe("CLI kenar durumları (Murphy)", () => {
  // Ulaşılamayan sunucu: CLI isteği yerelde reddederse çıkış 1, sunucuya gitmeye kalkarsa çıkış 3.
  const OLU_SUNUCU = "http://127.0.0.1:9";

  it("B1: 8001 UTF-16 birimi (4000 emoji + 1 harf) sunucuya gitmeden yerelde reddedilir", async () => {
    const env = { MUTE_SUNUCU: OLU_SUNUCU, MUTE_ANAHTAR: anahtarlar.ada };
    const s = await cli(["gonder", `${"😀".repeat(4000)}x`], { env, ev: EV });
    assert.equal(s.kod, 1, `çıkış ${s.kod}: ${s.hata}`);
    assert.match(s.hata, /8000/);
    const emoji = await cli(["gonder", "😀".repeat(8000)], { env, ev: EV });
    assert.equal(emoji.kod, 1, "8000 emoji (16000 birim) yerelde reddedilmeli");
  });

  it("B1: 4000 emoji (tam 8000 UTF-16 birimi) CLI ile gönderilir ve kaydedilir", async () => {
    const metin = "😀".repeat(4000);
    const s = await cli(["gonder", "--ben", "ada", metin], { ev: EV });
    assert.equal(s.kod, 0, s.hata);
    const m = (await sohbetMesajlari("ada")).find((x) => x.metin === metin);
    assert.ok(m, "mesaj kaydedilmedi");
    assert.equal(m.metin.length, 8000);
  });

  for (const sure of ["1h", "1.5m", "5ms", "9M", "3x"]) {
    it(`B2: --bekle ${sure} kullanım hatası (çıkış 1), mesaj gönderilmez`, async () => {
      const metin = `süre biçimi ${sure} ${randomUUID()}`;
      const s = await cli(["onay", "--ben", "mira", "--bekle", sure, metin], {
        ev: EV,
        zamanAsimiMs: 15_000,
      });
      assert.equal(s.kod, 1, `\`--bekle ${sure}\` kullanım hatası vermeli`);
      const gonderilen = (await sohbetMesajlari("mira")).filter((m) => m.metin.includes(metin));
      assert.equal(gonderilen.length, 0, "mesaj gönderilmemeli");
    });
  }

  it("B3: --bekle 5s süre sonunda sorgular; karar 2. sn'de gelirse yakalanır (çıkış 0)", async () => {
    const metin = `kısa bekleme ${randomUUID()}`;
    const surec = cli(["onay", "--ben", "mira", "--bekle", "5s", metin], { ev: EV });
    let istek;
    for (let i = 0; i < 8 && !istek; i++) {
      await bekle(250);
      istek = (await sohbetMesajlari("mira")).find((m) => m.metin === metin);
    }
    assert.ok(istek, "onay isteği sunucuya düşmedi");
    const karar = await kullaniciYazar({
      ajan: "mira",
      tip: "onay",
      metin: "",
      yanit_id: istek.id,
    });
    assert.equal(karar.durum, 201);
    const s = await surec;
    assert.equal(s.kod, 0, `çıkış ${s.kod}: ${s.hata}`);
    assert.match(s.cikti, /Karar: ONAY/);
  });

  it("B3: --bekle 5s karar yoksa yaklaşık 5 sn sonra çıkış 4", async () => {
    const baslangic = Date.now();
    const s = await cli(["onay", "--ben", "mira", "--bekle", "5s", "kimse cevap vermeyecek"], {
      ev: EV,
    });
    const sure = Date.now() - baslangic;
    assert.equal(s.kod, 4, s.hata);
    assert.ok(sure >= 4_500, `${sure} ms sonra süre doldu dedi`);
  });

  it("B3: --bekle 12s 10. sn'den sonra gelen kararı 12. sn'deki son sorguda yakalar", async () => {
    const metin = `on iki saniye ${randomUUID()}`;
    const baslangic = Date.now();
    const surec = cli(["onay", "--ben", "mira", "--bekle", "12s", metin], { ev: EV });
    let istek;
    for (let i = 0; i < 8 && !istek; i++) {
      await bekle(250);
      istek = (await sohbetMesajlari("mira")).find((m) => m.metin === metin);
    }
    assert.ok(istek, "onay isteği sunucuya düşmedi");
    await bekle(Math.max(0, 10_800 - (Date.now() - baslangic)));
    const karar = await kullaniciYazar({ ajan: "mira", tip: "red", metin: "", yanit_id: istek.id });
    assert.equal(karar.durum, 201);
    const s = await surec;
    assert.equal(s.kod, 0, `çıkış ${s.kod}: ${s.hata}`);
    assert.match(s.cikti, /Karar: RED/);
  });

  it("G6: --disa-aktar yönlendirilmiş çıktıda çıkış 1, anahtar üretilmez, dosya değişmez", async () => {
    const dosya = join(EV, ".mute", "anahtarlar.json");
    const once = readFileSync(dosya, "utf8");
    const s = await cli(["yonetim", "anahtar-uret", "saul", "--disa-aktar"], { ev: EV });
    assert.equal(s.kod, 1);
    assert.ok(!/mute_saul_[A-Za-z0-9_-]{43}/.test(`${s.cikti}${s.hata}`), "anahtar basılmamalı");
    assert.equal(readFileSync(dosya, "utf8"), once, "anahtarlar.json değişmemeli");
    const r = await api("/ajan/ben", { token: anahtarlar.saul });
    assert.equal(r.durum, 200, "eski saul anahtarı hâlâ geçerli olmalı");
  });
});

// Cihazda denenmeli (bu dosya kapsamaz): K1 bildirimin 10 sn içinde, uygulama kapalıyken gelmesi;
// K2 bildirime dokununca sohbetin açılıp mesajın vurgulanması; K3/K4/K9 ekranda bekliyor -> alındı
// geçişi; K7 yeniden kurulumdan sonra geçmiş; K8 sessiz kanalın ses çıkarmaması.
