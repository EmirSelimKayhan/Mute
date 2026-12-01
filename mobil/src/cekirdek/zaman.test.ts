import { describe, expect, it } from "vitest";
import { mesajSaati, zamanEtiketi } from "./zaman";

// Testler yerel saat dilimine bağlı olmasın diye Date nesneleri yerel bileşenlerle kurulur.
const yerel = (y: number, ay: number, g: number, s: number, d: number) =>
  new Date(y, ay - 1, g, s, d).toISOString();

describe("zamanEtiketi", () => {
  const simdi = new Date(2026, 11, 1, 15, 0);

  it("bugünse saat:dakika", () => {
    expect(zamanEtiketi(yerel(2026, 12, 1, 9, 5), simdi)).toBe("09:05");
  });

  it("dünse 'Dün'", () => {
    expect(zamanEtiketi(yerel(2026, 11, 30, 23, 59), simdi)).toBe("Dün");
  });

  it("daha eskiyse gün.ay", () => {
    expect(zamanEtiketi(yerel(2026, 11, 20, 8, 0), simdi)).toBe("20.11");
  });

  it("başka yıldaysa gün.ay.yıl", () => {
    expect(zamanEtiketi(yerel(2025, 3, 4, 8, 0), simdi)).toBe("04.03.2025");
  });
});

describe("mesajSaati", () => {
  const simdi = new Date(2026, 11, 1, 15, 0);

  it("bugünse yalnızca saat", () => {
    expect(mesajSaati(yerel(2026, 12, 1, 9, 5), simdi)).toBe("09:05");
  });

  it("dünse gün etiketi ve saat", () => {
    expect(mesajSaati(yerel(2026, 11, 30, 7, 30), simdi)).toBe("Dün 07:30");
  });
});
