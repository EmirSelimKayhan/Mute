import { describe, expect, it } from "vitest";
import { anahtarUret, ozetle, sabitZamanliEsit } from "../src/anahtar";

describe("anahtarUret", () => {
  it("mute_<ajan>_<43 karakter base64url> biçiminde ve 12 karakterlik önekle", () => {
    const { anahtar, onek } = anahtarUret("ada");
    expect(anahtar).toMatch(/^mute_ada_[A-Za-z0-9_-]{43}$/);
    expect(onek).toBe(anahtar.slice(0, 12));
  });

  it("her seferinde farklı anahtar üretir", () => {
    expect(anahtarUret("ada").anahtar).not.toBe(anahtarUret("ada").anahtar);
  });
});

describe("ozetle", () => {
  it("SHA-256 onaltılık özet döner", async () => {
    expect(await ozetle("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("sabitZamanliEsit", () => {
  it("eşit değerlerde doğru, farklı veya farklı uzunlukta yanlış döner", async () => {
    expect(await sabitZamanliEsit("mute_yonetim_a", "mute_yonetim_a")).toBe(true);
    expect(await sabitZamanliEsit("mute_yonetim_a", "mute_yonetim_b")).toBe(false);
    expect(await sabitZamanliEsit("mute_yonetim_a", "mute_yonetim_ab")).toBe(false);
    expect(await sabitZamanliEsit("", "")).toBe(false);
  });
});
