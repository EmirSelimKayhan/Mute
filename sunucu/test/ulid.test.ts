import { UlidSema } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import { ulid } from "../src/ulid";

describe("ulid", () => {
  it("ortak şemaya uyan 26 karakter üretir", () => {
    expect(UlidSema.safeParse(ulid()).success).toBe(true);
  });

  it("aynı milisaniyede bile artan sırada üretir", () => {
    const zaman = 1_764_000_000_000;
    const idler = Array.from({ length: 50 }, () => ulid(zaman));
    expect([...idler].sort()).toEqual(idler);
    expect(new Set(idler).size).toBe(50);
  });

  it("ilk 10 karakter zamanı kodlar, sonraki zaman daha büyük sıralanır", () => {
    expect(ulid(1000) < ulid(2000)).toBe(true);
  });
});
