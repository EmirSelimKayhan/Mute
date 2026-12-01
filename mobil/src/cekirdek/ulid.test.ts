import { UlidSema } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import { ulidUret } from "./ulid";

describe("ulidUret", () => {
  it("ortak ULID şemasına uyan 26 karakter üretir", () => {
    expect(UlidSema.safeParse(ulidUret()).success).toBe(true);
  });

  it("zaman önekini verilen andan üretir", () => {
    // 0 ms: zaman kısmı tamamen sıfır
    expect(ulidUret(0).slice(0, 10)).toBe("0000000000");
  });

  it("sonraki an için sözlük sırasında daha büyük kimlik üretir", () => {
    const once = ulidUret(1_700_000_000_000);
    const sonra = ulidUret(1_700_000_000_001);
    expect(sonra > once).toBe(true);
  });

  it("aynı anda üretilen iki kimlik farklıdır", () => {
    expect(ulidUret(5)).not.toBe(ulidUret(5));
  });
});
