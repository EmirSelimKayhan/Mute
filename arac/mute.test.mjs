import { describe, expect, it } from "vitest";
import { argumanlariAyir, CIKIS, calistir, sureCoz } from "./mute.mjs";

// Anahtarlar çalışma anında üretilir (pre-commit taraması düz anahtar görmesin).
const ADA = `mute_ada_${"G".repeat(43)}`;
const SEF = `mute_sef_${"S".repeat(43)}`;
const YONETIM = `mute_yonetim_${"Y".repeat(43)}`;
const SUNUCU = "https://mute.ornek.workers.dev";
const ULID = "01JE7Q8M3K9V0T1X2Y3Z4A5B6C";

function mesaj(ek = {}) {
  return {
    id: ULID,
    ajan: "ada",
    yon: "ajandan",
    tip: "bilgi",
    metin: "x",
    yanit_id: null,
    olusturma: "2026-12-01T10:15:30.123Z",
    alinma: null,
    okunma: null,
    ...ek,
  };
}

/**
 * Sahte ortam. `yanitlar`: "YÖNTEM /yol" -> (istek) => { durum, govde } veya dizi (sırayla).
 */
function ortamKur({ env = {}, dosya, yanitlar = {}, agHatasi = false, etkilesimli = false } = {}) {
  const cikti = [];
  const hata = [];
  const istekler = [];
  const yazilanlar = [];
  let zaman = 1_764_000_000_000;
  let dosyaIcerigi = dosya === undefined ? undefined : JSON.stringify(dosya);
  const sayac = {};
  const ortam = {
    env,
    etkilesimli,
    yaz: (s) => cikti.push(s),
    hataYaz: (s) => hata.push(s),
    dosyaYolu: "/ev/.mute/anahtarlar.json",
    dosyaOku: () => {
      if (dosyaIcerigi === undefined) throw Object.assign(new Error("yok"), { code: "ENOENT" });
      return dosyaIcerigi;
    },
    dosyaYaz: (icerik) => {
      dosyaIcerigi = icerik;
      yazilanlar.push(icerik);
    },
    simdi: () => zaman,
    bekle: async (ms) => {
      zaman += ms;
    },
    fetch: async (url, init = {}) => {
      if (agHatasi) throw new TypeError("fetch failed");
      const u = new URL(url);
      const anahtar = `${init.method ?? "GET"} ${u.pathname}`;
      const govde = init.body ? JSON.parse(init.body) : undefined;
      istekler.push({ anahtar, url, init, govde, sorgu: Object.fromEntries(u.searchParams) });
      let y = yanitlar[anahtar];
      if (Array.isArray(y)) {
        sayac[anahtar] = (sayac[anahtar] ?? 0) + 1;
        y = y[Math.min(sayac[anahtar], y.length) - 1];
      }
      const r = typeof y === "function" ? y({ govde }) : y;
      if (!r)
        return new Response(JSON.stringify({ hata: { kod: "bulunamadi", mesaj: "yok" } }), {
          status: 404,
        });
      if (r instanceof Error) throw r;
      return new Response(r.govde === undefined ? null : JSON.stringify(r.govde), {
        status: r.durum ?? 200,
      });
    },
  };
  return {
    ortam,
    cikti,
    hata,
    istekler,
    yazilanlar,
    dosya: () => (dosyaIcerigi === undefined ? undefined : JSON.parse(dosyaIcerigi)),
    tumCikti: () => [...cikti, ...hata].join("\n"),
  };
}

const envOrtami = { MUTE_SUNUCU: SUNUCU, MUTE_ANAHTAR: ADA };
const dosyaOrtami = {
  sunucu: SUNUCU,
  yonetim_anahtari: YONETIM,
  anahtarlar: { ada: ADA, sef: SEF },
};

describe("argumanlariAyir", () => {
  it("konumsal argümanları ve değerli bayrakları ayırır", () => {
    expect(argumanlariAyir(["gonder", "--ben", "ada", "--tip", "soru", "merhaba"])).toEqual({
      konum: ["gonder", "merhaba"],
      bayraklar: { ben: "ada", tip: "soru" },
    });
  });

  it("--json ve --disa-aktar değer almaz", () => {
    expect(argumanlariAyir(["--json", "ben", "--disa-aktar", "x"])).toEqual({
      konum: ["ben", "x"],
      bayraklar: { json: true, "disa-aktar": true },
    });
  });

  it("--bekle yalnızca süreye benzeyen değeri alır", () => {
    expect(argumanlariAyir(["onay", "--bekle", "soru"]).bayraklar.bekle).toBe(true);
    expect(argumanlariAyir(["onay", "--bekle", "5m", "soru"])).toEqual({
      konum: ["onay", "soru"],
      bayraklar: { bekle: "5m" },
    });
  });

  it("--bekle rakamla başlayan değeri süre olarak alır, metne katmaz (B2)", () => {
    expect(argumanlariAyir(["onay", "--bekle", "1h", "soru"])).toEqual({
      konum: ["onay", "soru"],
      bayraklar: { bekle: "1h" },
    });
  });
});

describe("sureCoz", () => {
  it.each([
    ["9m", 540_000],
    ["30s", 30_000],
    ["90", 90_000],
    [true, 540_000],
  ])("%s -> %i ms", (girdi, ms) => expect(sureCoz(girdi)).toBe(ms));

  it("9 dakikadan uzun veya bozuk süre reddedilir", () => {
    expect(() => sureCoz("10m")).toThrow();
    expect(() => sureCoz("0s")).toThrow();
  });

  it.each(["1h", "1.5m", "5ms", "9M"])(
    "desteklenmeyen biçim %s birimleri anlatan hatayla reddedilir",
    (g) => {
      expect(() => sureCoz(g)).toThrow(/saniye.*dakika.*en fazla 9m/);
    },
  );
});

describe("yapılandırma", () => {
  it("yapılandırma yoksa çıkış 1", async () => {
    const o = ortamKur();
    expect(await calistir(["ben", "--ben", "ada"], o.ortam)).toBe(CIKIS.KULLANIM);
  });

  it("dosya yolunda --ben zorunlu", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["ben"], o.ortam)).toBe(CIKIS.KULLANIM);
  });

  it("ortam değişkeni yolunda --ben gerekmez; verilirse anahtar sahibiyle karşılaştırılır", async () => {
    const o = ortamKur({
      env: envOrtami,
      yanitlar: { "GET /v1/ajan/ben": { govde: { ajan: "ada", gorunen_ad: "Ada" } } },
    });
    expect(await calistir(["ben"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(await calistir(["ben", "--ben", "mira"], o.ortam)).toBe(CIKIS.KIMLIK);
  });

  it("şifresiz http yalnızca localhost'a izinli", async () => {
    const o = ortamKur({ env: { MUTE_SUNUCU: "http://ornek.com", MUTE_ANAHTAR: ADA } });
    expect(await calistir(["ben"], o.ortam)).toBe(CIKIS.KULLANIM);
    expect(o.istekler).toHaveLength(0);
  });

  it("sunucu adresinin sonundaki / ve /v1 kırpılır, Bearer başlığı gönderilir", async () => {
    const o = ortamKur({
      env: { MUTE_SUNUCU: `${SUNUCU}/v1/`, MUTE_ANAHTAR: ADA },
      yanitlar: { "GET /v1/ajan/ben": { govde: { ajan: "ada", gorunen_ad: "Ada" } } },
    });
    await calistir(["ben"], o.ortam);
    expect(o.istekler[0].url).toBe(`${SUNUCU}/v1/ajan/ben`);
    expect(o.istekler[0].init.headers.Authorization).toBe(`Bearer ${ADA}`);
  });
});

describe("gonder", () => {
  it("varsayılan tip bilgi, istemci_id üretilir, çıkış 0", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": ({ govde }) => ({ durum: 201, govde: { mesaj: mesaj(govde) } }),
      },
    });
    expect(await calistir(["gonder", "--ben", "ada", "Merhaba", "dünya"], o.ortam)).toBe(
      CIKIS.TAMAM,
    );
    const g = o.istekler[0].govde;
    expect(g.tip).toBe("bilgi");
    expect(g.metin).toBe("Merhaba dünya");
    expect(g.istemci_id).toMatch(/^.{8,64}$/);
    expect(o.istekler[0].init.headers.Authorization).toBe(`Bearer ${ADA}`);
  });

  it("--tip doğrulanır", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["gonder", "--ben", "ada", "--tip", "yanlis", "x"], o.ortam)).toBe(
      CIKIS.KULLANIM,
    );
    expect(o.istekler).toHaveLength(0);
  });

  it("metin yoksa çıkış 1", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["gonder", "--ben", "ada"], o.ortam)).toBe(CIKIS.KULLANIM);
  });

  it("8000 sınırı UTF-16 birimiyle sayılır: 4001 emoji yerelde reddedilir (B1)", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["gonder", "--ben", "ada", "😀".repeat(4001)], o.ortam)).toBe(
      CIKIS.KULLANIM,
    );
    expect(o.istekler).toHaveLength(0);
    expect(o.tumCikti()).toContain("8000");
  });

  it.each([
    ["4000 emoji", "😀".repeat(4000)],
    ["8000 ş", "ş".repeat(8000)],
  ])("8000 UTF-16 birimine kadar gönderilir (%s)", async (_ad, metin) => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": ({ govde }) => ({ durum: 201, govde: { mesaj: mesaj(govde) } }),
      },
    });
    expect(await calistir(["gonder", "--ben", "ada", metin], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler[0].govde.metin).toBe(metin);
  });

  it("geçici sunucu hatasında aynı istemci_id ile tekrar dener", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": [
          { durum: 503, govde: { hata: { kod: "sunucu_hatasi", mesaj: "x" } } },
          ({ govde }) => ({ durum: 201, govde: { mesaj: mesaj(govde) } }),
        ],
      },
    });
    expect(await calistir(["gonder", "--ben", "ada", "x"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler).toHaveLength(2);
    expect(o.istekler[1].govde.istemci_id).toBe(o.istekler[0].govde.istemci_id);
  });

  it("ağ hatası tekrarlar tükenince çıkış 3", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, agHatasi: true });
    expect(await calistir(["gonder", "--ben", "ada", "x"], o.ortam)).toBe(CIKIS.AG);
  });

  it("401 çıkış 2, anahtar yazdırılmaz ama önek görünür", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": {
          durum: 401,
          govde: { hata: { kod: "kimlik_yok", mesaj: "anahtar geçersiz" } },
        },
      },
    });
    expect(await calistir(["gonder", "--ben", "ada", "x"], o.ortam)).toBe(CIKIS.KIMLIK);
    expect(o.tumCikti()).not.toContain(ADA);
    expect(o.tumCikti()).toContain(ADA.slice(0, 12));
  });

  it("400 çıkış 1 ve sunucunun mesajı gösterilir", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": {
          durum: 400,
          govde: { hata: { kod: "gecersiz_istek", mesaj: "metin çok uzun" } },
        },
      },
    });
    expect(await calistir(["gonder", "--ben", "ada", "x"], o.ortam)).toBe(CIKIS.KULLANIM);
    expect(o.tumCikti()).toContain("metin çok uzun");
  });

  it("--json makinece okunur çıktı verir", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": ({ govde }) => ({ durum: 201, govde: { mesaj: mesaj(govde) } }),
      },
    });
    await calistir(["gonder", "--ben", "ada", "--json", "x"], o.ortam);
    expect(JSON.parse(o.cikti.join("\n")).mesaj.id).toBe(ULID);
  });
});

describe("gelen", () => {
  it("önce yazdırır, sonra alındı işaretler", async () => {
    const gelen = [
      mesaj({
        id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6D",
        yon: "kullanicidan",
        tip: "metin",
        metin: "Selam Ada",
      }),
    ];
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "GET /v1/ajan/gelen": { govde: { mesajlar: gelen } },
        "POST /v1/ajan/gelen/alindi": { govde: { guncellenen: 1 } },
      },
    });
    expect(await calistir(["gelen", "--ben", "ada"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.cikti.join("\n")).toContain("Selam Ada");
    expect(o.istekler.map((i) => i.anahtar)).toEqual([
      "GET /v1/ajan/gelen",
      "POST /v1/ajan/gelen/alindi",
    ]);
    expect(o.istekler[1].govde).toEqual({ idler: [gelen[0].id] });
  });

  it("bekleyen yoksa alındı çağrılmaz", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: { "GET /v1/ajan/gelen": { govde: { mesajlar: [] } } },
    });
    expect(await calistir(["gelen", "--ben", "ada"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler).toHaveLength(1);
  });

  it("alındı işaretlenemezse mesajlar kaybolmaz: çıkış 3", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "GET /v1/ajan/gelen": {
          govde: { mesajlar: [mesaj({ yon: "kullanicidan", tip: "metin" })] },
        },
        "POST /v1/ajan/gelen/alindi": {
          durum: 500,
          govde: { hata: { kod: "sunucu_hatasi", mesaj: "x" } },
        },
      },
    });
    expect(await calistir(["gelen", "--ben", "ada"], o.ortam)).toBe(CIKIS.AG);
  });
});

describe("onay", () => {
  const onayIstegi = ({ govde }) => ({
    durum: 201,
    govde: { mesaj: mesaj({ ...govde, karar: null }) },
  });

  it("--bekle olmadan onay-gerekiyor gönderir ve kimliği yazdırır", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, yanitlar: { "POST /v1/ajan/mesajlar": onayIstegi } });
    expect(await calistir(["onay", "--ben", "ada", "Devam?"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler[0].govde.tip).toBe("onay-gerekiyor");
    expect(o.cikti.join("\n")).toContain(ULID);
  });

  it("--bekle 10 saniyede bir sorgular, karar gelince yazdırır ve alındı yapar", async () => {
    const karar = mesaj({
      id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6E",
      yon: "kullanicidan",
      tip: "red",
      metin: "Önce maliyet",
      yanit_id: ULID,
    });
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": [
          { govde: { mesajlar: [] } },
          { govde: { mesajlar: [] } },
          { govde: { mesajlar: [karar] } },
        ],
        "POST /v1/ajan/gelen/alindi": { govde: { guncellenen: 1 } },
      },
    });
    const basla = o.ortam.simdi();
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "9m", "Devam?"], o.ortam)).toBe(
      CIKIS.TAMAM,
    );
    const sorgular = o.istekler.filter((i) => i.anahtar === "GET /v1/ajan/gelen");
    expect(sorgular).toHaveLength(3);
    expect(sorgular[0].sorgu).toEqual({ yanit_id: ULID });
    expect(o.ortam.simdi() - basla).toBe(30_000);
    expect(o.cikti.join("\n")).toMatch(/red/i);
    expect(o.cikti.join("\n")).toContain("Önce maliyet");
    expect(o.istekler.at(-1).govde).toEqual({ idler: [karar.id] });
  });

  it("süre dolarsa çıkış 4 ve mesaj kimliği yazdırılır", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": { govde: { mesajlar: [] } },
      },
    });
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "1m", "Devam?"], o.ortam)).toBe(
      CIKIS.ZAMAN_ASIMI,
    );
    expect(o.tumCikti()).toContain(ULID);
    expect(o.istekler.filter((i) => i.anahtar === "GET /v1/ajan/gelen").length).toBeLessThanOrEqual(
      7,
    );
  });

  it("--bekle 5s süre dolarken bir kez sorgular, sonra çıkış 4 (B3)", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": { govde: { mesajlar: [] } },
      },
    });
    const basla = o.ortam.simdi();
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "5s", "x"], o.ortam)).toBe(
      CIKIS.ZAMAN_ASIMI,
    );
    expect(o.istekler.filter((i) => i.anahtar === "GET /v1/ajan/gelen")).toHaveLength(1);
    expect(o.ortam.simdi() - basla).toBe(5_000);
  });

  it("--bekle 5s içinde gelen karar yakalanır (B3)", async () => {
    const karar = mesaj({
      id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6E",
      yon: "kullanicidan",
      tip: "onay",
      metin: "",
      yanit_id: ULID,
    });
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": { govde: { mesajlar: [karar] } },
        "POST /v1/ajan/gelen/alindi": { govde: { guncellenen: 1 } },
      },
    });
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "5s", "x"], o.ortam)).toBe(
      CIKIS.TAMAM,
    );
  });

  it("--bekle 12s 10. saniyede ve süre dolduğu anda sorgular (B3)", async () => {
    const zamanlar = [];
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": () => {
          zamanlar.push(o.ortam.simdi());
          return { govde: { mesajlar: [] } };
        },
      },
    });
    const basla = o.ortam.simdi();
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "12s", "x"], o.ortam)).toBe(
      CIKIS.ZAMAN_ASIMI,
    );
    expect(zamanlar.map((z) => z - basla)).toEqual([10_000, 12_000]);
  });

  it("beklerken geçici ağ hatası beklemeyi bozmaz", async () => {
    const karar = mesaj({
      id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6E",
      yon: "kullanicidan",
      tip: "onay",
      metin: "",
      yanit_id: ULID,
    });
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "POST /v1/ajan/mesajlar": onayIstegi,
        "GET /v1/ajan/gelen": [new TypeError("fetch failed"), { govde: { mesajlar: [karar] } }],
        "POST /v1/ajan/gelen/alindi": { govde: { guncellenen: 1 } },
      },
    });
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "Devam?"], o.ortam)).toBe(
      CIKIS.TAMAM,
    );
  });

  it("--bekle 1h kullanım hatası verir, mesaj gönderilmez (B2)", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, yanitlar: { "POST /v1/ajan/mesajlar": onayIstegi } });
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "1h", "süre biçimi"], o.ortam)).toBe(
      CIKIS.KULLANIM,
    );
    expect(o.istekler).toHaveLength(0);
    expect(o.tumCikti()).toContain("1h");
  });

  it("9 dakikadan uzun bekleme reddedilir", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["onay", "--ben", "ada", "--bekle", "10m", "x"], o.ortam)).toBe(
      CIKIS.KULLANIM,
    );
    expect(o.istekler).toHaveLength(0);
  });
});

describe("ozet ve ben", () => {
  it("ozet bekleyen sayılarını yazdırır", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: { "GET /v1/ajan/ozet": { govde: { bekleyen: { sef: 0, ada: 2 }, toplam: 2 } } },
    });
    expect(await calistir(["ozet", "--ben", "sef"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler[0].init.headers.Authorization).toBe(`Bearer ${SEF}`);
    expect(o.cikti.join("\n")).toMatch(/ada.*2/);
  });

  it("ben önek gösterir, anahtarı göstermez", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: { "GET /v1/ajan/ben": { govde: { ajan: "ada", gorunen_ad: "Ada" } } },
    });
    expect(await calistir(["ben", "--ben", "ada"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.tumCikti()).toContain("Ada");
    expect(o.tumCikti()).not.toContain(ADA);
  });

  it("403 çıkış 2", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "GET /v1/ajan/ozet": {
          durum: 403,
          govde: { hata: { kod: "yetki_yok", mesaj: "yalnızca sef" } },
        },
      },
    });
    expect(await calistir(["ozet", "--ben", "ada"], o.ortam)).toBe(CIKIS.KIMLIK);
  });
});

describe("yonetim", () => {
  const YENI = `mute_mira_${"N".repeat(43)}`;
  const uret = {
    "POST /v1/yonetim/ajanlar/mira/anahtar": {
      durum: 201,
      govde: { ajan: "mira", anahtar: YENI, onek: YENI.slice(0, 12) },
    },
  };

  it("anahtar-uret dosyaya yazar, ekrana yazmaz, diğer alanları korur", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, yanitlar: uret });
    expect(await calistir(["yonetim", "anahtar-uret", "mira"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.istekler[0].init.headers.Authorization).toBe(`Bearer ${YONETIM}`);
    expect(o.dosya().anahtarlar).toEqual({ ada: ADA, sef: SEF, mira: YENI });
    expect(o.dosya().yonetim_anahtari).toBe(YONETIM);
    expect(o.tumCikti()).not.toContain(YENI);
    expect(o.tumCikti()).toContain(YENI.slice(0, 12));
  });

  it("--disa-aktar ile anahtar etkileşimli terminalde bir kez ekrana basılır", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, yanitlar: uret, etkilesimli: true });
    expect(await calistir(["yonetim", "anahtar-uret", "mira", "--disa-aktar"], o.ortam)).toBe(
      CIKIS.TAMAM,
    );
    expect(o.cikti.join("\n").split(YENI)).toHaveLength(2);
  });

  it.each([
    ["düz", []],
    ["--json", ["--json"]],
  ])(
    "--disa-aktar çıktı terminal değilse reddedilir, anahtar üretilmez (G6, %s)",
    async (_ad, ek) => {
      const o = ortamKur({ dosya: dosyaOrtami, yanitlar: uret, etkilesimli: false });
      expect(
        await calistir(["yonetim", "anahtar-uret", "mira", "--disa-aktar", ...ek], o.ortam),
      ).toBe(CIKIS.KULLANIM);
      expect(o.istekler).toHaveLength(0);
      expect(o.yazilanlar).toHaveLength(0);
      expect(o.tumCikti()).not.toContain(YENI);
      expect(o.tumCikti()).toMatch(/etkileşimli terminal/);
    },
  );

  it("ortam değişkenindeki ajan anahtarı yönetim için kullanılmaz", async () => {
    const o = ortamKur({ env: envOrtami, dosya: dosyaOrtami, yanitlar: uret });
    await calistir(["yonetim", "anahtar-uret", "mira"], o.ortam);
    expect(o.istekler[0].init.headers.Authorization).toBe(`Bearer ${YONETIM}`);
  });

  it("dosya yazılamazsa sunucu çağrılmaz (eski anahtar boşuna iptal olmasın)", async () => {
    const o = ortamKur({ dosya: dosyaOrtami, yanitlar: uret });
    o.ortam.dosyaYaz = () => {
      throw new Error("EACCES");
    };
    expect(await calistir(["yonetim", "anahtar-uret", "mira"], o.ortam)).toBe(CIKIS.KULLANIM);
    expect(o.istekler).toHaveLength(0);
  });

  it("bilinmeyen ajan çıkış 1", async () => {
    const o = ortamKur({ dosya: dosyaOrtami });
    expect(await calistir(["yonetim", "anahtar-uret", "kimse"], o.ortam)).toBe(CIKIS.KULLANIM);
  });

  it("anahtar-iptal sunucuda iptal eder ve dosyadan siler", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: { "DELETE /v1/yonetim/ajanlar/ada/anahtar": { durum: 204 } },
    });
    expect(await calistir(["yonetim", "anahtar-iptal", "ada"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.dosya().anahtarlar).toEqual({ sef: SEF });
  });

  it("cihazlar ve cihaz-iptal", async () => {
    const o = ortamKur({
      dosya: dosyaOrtami,
      yanitlar: {
        "GET /v1/yonetim/cihazlar": {
          govde: { cihazlar: [{ id: ULID, olusturma: "a", son_gorulme: "b", iptal: null }] },
        },
        [`DELETE /v1/yonetim/cihazlar/${ULID}`]: { durum: 204 },
      },
    });
    expect(await calistir(["yonetim", "cihazlar"], o.ortam)).toBe(CIKIS.TAMAM);
    expect(o.cikti.join("\n")).toContain(ULID);
    expect(await calistir(["yonetim", "cihaz-iptal", ULID], o.ortam)).toBe(CIKIS.TAMAM);
  });
});

describe("genel", () => {
  it("bilinmeyen komut çıkış 1", async () => {
    expect(await calistir(["uc"], ortamKur({ dosya: dosyaOrtami }).ortam)).toBe(CIKIS.KULLANIM);
  });

  it("yardım çıkış 0", async () => {
    expect(await calistir([], ortamKur().ortam)).toBe(CIKIS.TAMAM);
  });
});
