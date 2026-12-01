// .githooks/pre-commit kancasının testleri (G2, G3). Geçici bir git deposunda gerçek kancayı çalıştırır.
// Gizli değer örnekleri çalışma anında birleştirilir; bu dosyanın kendisi kancaya takılmasın diye.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

// Her test gerçek git ve sh süreçleri başlatır; yük altında Windows'ta 5 sn yetmeyebiliyor.
vi.setConfig({ testTimeout: 30_000 });

const KANCA = join(dirname(fileURLToPath(import.meta.url)), "..", ".githooks", "pre-commit");

// Ekrana basılmaması gereken satırları tanımak için her gizli satıra eklenen işaret.
const ISARET = "SATIR_ICERIGI_SIZDI";

const ORNEKLER = {
  mute: `anahtar = "mute_ada_${"A".repeat(43)}"`,
  pem: `${"-----BEGIN "}RSA PRIVATE KEY-----`,
  servis: `  "private_${"key"}": "-----BEGIN ${"PRIVATE"} KEY-----\\nMIIE"`,
  google: `token: ya29${"."}${"b".repeat(40)}`,
  jwt: `Authorization: Bearer eyJ${"h".repeat(16)}.eyJ${"p".repeat(24)}.${"s".repeat(20)}`,
  cloudflare: `CLOUDFLARE_API_TOKEN=${"c".repeat(40)}`,
  anthropic: `ANTHROPIC_KEY=sk-ant-${"api03-"}${"k".repeat(40)}`,
  github: `token ghp_${"G".repeat(36)}`,
  "github pat": `token github_pat_${"P".repeat(30)}`,
  "google api": `apiKey: "AIza${"z".repeat(35)}"`,
  expo: `EXPO_TOKEN=${"e".repeat(40)}`,
  aws: `aws_access_key_id = AKIA${"Q".repeat(16)}`,
  pgp: `-----BEGIN PGP ${"PRIVATE"} KEY BLOCK-----`,
};

/** Çıktıdaki tür adında aranacak parça (küçük harf). */
const ETIKET = { servis: "private_key alan", "github pat": "github", "google api": "google api" };

/** @type {string[]} */
const klasorler = [];

function git(depo, ...arg) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...arg], {
    cwd: depo,
    encoding: "utf8",
    env: temizOrtam(),
  });
  if (r.status !== 0) throw new Error(`git ${arg.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

/** Üst süreçten gelebilecek GIT_* değişkenleri geçici depoyu bozmasın. */
function temizOrtam() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith("GIT_")) delete env[k];
  return env;
}

function depoKur() {
  const depo = mkdtempSync(join(tmpdir(), "mute-kanca-"));
  klasorler.push(depo);
  git(depo, "init", "-q");
  return depo;
}

/** @param {string} depo @param {Record<string, string | Buffer>} dosyalar */
function hazirla(depo, dosyalar) {
  for (const [yol, icerik] of Object.entries(dosyalar)) {
    mkdirSync(dirname(join(depo, yol)), { recursive: true });
    writeFileSync(join(depo, yol), icerik);
    git(depo, "add", "-f", "--", yol);
  }
}

function kancaCalistir(depo) {
  const r = spawnSync("sh", [KANCA], { cwd: depo, encoding: "utf8", env: temizOrtam() });
  return { kod: r.status, cikti: `${r.stdout}${r.stderr}` };
}

afterEach(() => {
  for (const k of klasorler.splice(0)) rmSync(k, { recursive: true, force: true });
});

describe("pre-commit kancası: içerik taraması", () => {
  it("temiz değişiklikte geçer", () => {
    const depo = depoKur();
    hazirla(depo, { "a.txt": "merhaba\n" });
    expect(kancaCalistir(depo).kod).toBe(0);
  });

  it.each(Object.entries(ORNEKLER))(
    "%s türünü yakalar, satırı basmaz, dosya:satır ve türü söyler (G2, G3, G11)",
    (tur, satir) => {
      const depo = depoKur();
      hazirla(depo, { "src/ayar.txt": `bir\niki\n${satir} ${ISARET}\ndort\n` });
      const { kod, cikti } = kancaCalistir(depo);
      expect(kod).toBe(1);
      expect(cikti).toContain("src/ayar.txt:3");
      expect(cikti).not.toContain(ISARET);
      expect(cikti).not.toContain(satir.slice(-20));
      expect(cikti.toLowerCase()).toContain(ETIKET[tur] ?? tur);
    },
  );

  it("değiştirilen dosyada yeni dosyadaki satır numarasını verir", () => {
    const depo = depoKur();
    hazirla(depo, { "b.txt": "1\n2\n3\n4\n5\n" });
    git(depo, "commit", "-q", "--no-verify", "-m", "ilk");
    hazirla(depo, { "b.txt": `1\n2\n3\n4\n${ORNEKLER.google}\n5\n` });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain("b.txt:5");
  });

  it("NUL içeren (ikili sayılan) dosyadaki anahtarı da yakalar (G12)", () => {
    const depo = depoKur();
    hazirla(depo, {
      "veri.dat": Buffer.concat([
        Buffer.from([0, 1, 2, 0, 10]),
        Buffer.from(`${ORNEKLER.mute} ${ISARET}\n`),
      ]),
    });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain("veri.dat");
    expect(cikti).not.toContain(ISARET);
  });

  it(".gitattributes ile -diff işaretli dosyayı da tarar (G12)", () => {
    const depo = depoKur();
    hazirla(depo, {
      ".gitattributes": "*.bin -diff\n",
      "gizli.bin": `${ORNEKLER.mute}\n`,
    });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain("gizli.bin");
  });

  it("kancanın kendisi de taranır: içine yazılan anahtar yakalanır (G14)", () => {
    const depo = depoKur();
    hazirla(depo, {
      ".githooks/pre-commit": `${readFileSync(KANCA, "utf8")}\n# ${ORNEKLER.mute}\n`,
    });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain(".githooks/pre-commit");
  });

  it("kancanın değiştirilmemiş hali kendi desenlerine takılmaz (G14)", () => {
    const depo = depoKur();
    hazirla(depo, { ".githooks/pre-commit": readFileSync(KANCA) });
    const { kod, cikti } = kancaCalistir(depo);
    expect(cikti).toBe("");
    expect(kod).toBe(0);
  });
});

/** Diskte oluşturulamayan yolları (Windows'ta `"` gibi) doğrudan indekse ekler. */
function indekseEkle(depo, yol, icerik) {
  const gecici = join(depo, ".gecici-blob");
  writeFileSync(gecici, icerik);
  const sha = git(depo, "hash-object", "-w", gecici).trim();
  rmSync(gecici);
  git(
    depo,
    "-c",
    "core.protectNTFS=false",
    "update-index",
    "--add",
    "--cacheinfo",
    `100644,${sha},${yol}`,
  );
}

describe("pre-commit kancası: dosya adı (G3)", () => {
  it.each([
    "google-services.json",
    "mobil/google-services.json",
    ".dev.vars",
    "sunucu/.dev.vars",
    ".dev.vars.uretim",
    ".env",
    "mobil/.env.local",
    "anahtarlar.json",
    "imza.jks",
    "mobil/upload.keystore",
    "sertifika.p12",
    "ozel.pem",
    "ozel.key",
    "credentials.json",
    "service-account-prod.json",
    "mute-firebase-adminsdk-abc12.json",
    "GoogleService-Info.plist",
    ".ENV",
    "prod.PEM",
    "Credentials.json",
    "Mobil/Google-Services.json",
    "sunucu/.Dev.Vars",
  ])("%s eklenirse reddeder ve dosya adını söyler (G3, G9)", (yol) => {
    const depo = depoKur();
    hazirla(depo, { [yol]: Buffer.from([0, 1, 2, 3, 255, 0, 10]) });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain(yol);
  });

  it.each(['d"q/.env', "t\tab/.dev.vars", 'q"/google-services.json'])(
    "tırnaklanan yol %j da reddedilir (G13)",
    (yol) => {
      const depo = depoKur();
      indekseEkle(depo, yol, "X=1\n");
      const { kod, cikti } = kancaCalistir(depo);
      expect(kod).toBe(1);
      expect(cikti).toContain(yol.split("/").at(-1));
    },
  );

  it.each([".env.example", ".Env.Example", "sunucu/.dev.vars.example", "docs/anahtarlar.md"])(
    "%s serbest",
    (yol) => {
      const depo = depoKur();
      hazirla(depo, { [yol]: "ORNEK=deger\n" });
      expect(kancaCalistir(depo).kod).toBe(0);
    },
  );

  it("gizli dosyayı repodan silmek engellenmez", () => {
    const depo = depoKur();
    hazirla(depo, { ".dev.vars": "X=1\n" });
    git(depo, "commit", "-q", "--no-verify", "-m", "yanlislikla");
    git(depo, "rm", "-q", "--cached", ".dev.vars");
    expect(kancaCalistir(depo).kod).toBe(0);
  });
});
