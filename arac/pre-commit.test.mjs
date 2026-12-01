// .githooks/pre-commit kancasının testleri (G2, G3). Geçici bir git deposunda gerçek kancayı çalıştırır.
// Gizli değer örnekleri çalışma anında birleştirilir; bu dosyanın kendisi kancaya takılmasın diye.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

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
};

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
    "%s türünü yakalar, satırı basmaz, dosya:satır ve türü söyler (G2, G3)",
    (tur, satir) => {
      const depo = depoKur();
      hazirla(depo, { "src/ayar.txt": `bir\niki\n${satir} ${ISARET}\ndort\n` });
      const { kod, cikti } = kancaCalistir(depo);
      expect(kod).toBe(1);
      expect(cikti).toContain("src/ayar.txt:3");
      expect(cikti).not.toContain(ISARET);
      expect(cikti).not.toContain(satir.slice(-20));
      expect(cikti.toLowerCase()).toContain(tur === "servis" ? "private_key alan" : tur);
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
});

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
  ])("%s eklenirse reddeder ve dosya adını söyler", (yol) => {
    const depo = depoKur();
    hazirla(depo, { [yol]: Buffer.from([0, 1, 2, 3, 255, 0, 10]) });
    const { kod, cikti } = kancaCalistir(depo);
    expect(kod).toBe(1);
    expect(cikti).toContain(yol);
  });

  it.each([".env.example", "sunucu/.dev.vars.example", "docs/anahtarlar.md"])(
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
