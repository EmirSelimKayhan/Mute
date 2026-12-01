import { describe, expect, it } from "vitest";
import { metniParcala } from "./metin";

describe("metniParcala", () => {
  it("düz metni tek parça döndürür", () => {
    expect(metniParcala("merhaba")).toEqual([
      { tur: "paragraf", parcalar: [{ tur: "metin", metin: "merhaba" }] },
    ]);
  });

  it("çitli kod bloğunu ayrı blok yapar, dil etiketini atar", () => {
    const sonuc = metniParcala("önce\n```ts\nconst a = 1;\n```\nsonra");
    expect(sonuc).toEqual([
      { tur: "paragraf", parcalar: [{ tur: "metin", metin: "önce" }] },
      { tur: "kod", metin: "const a = 1;" },
      { tur: "paragraf", parcalar: [{ tur: "metin", metin: "sonra" }] },
    ]);
  });

  it("kapanmamış kod bloğunu sonuna kadar kod sayar", () => {
    expect(metniParcala("```\nyarım")).toEqual([{ tur: "kod", metin: "yarım" }]);
  });

  it("satır içi kodu ayırır", () => {
    expect(metniParcala("çalıştır `npm test` lütfen")).toEqual([
      {
        tur: "paragraf",
        parcalar: [
          { tur: "metin", metin: "çalıştır " },
          { tur: "satirIciKod", metin: "npm test" },
          { tur: "metin", metin: " lütfen" },
        ],
      },
    ]);
  });

  it("http ve https bağlantılarını ayırır, sondaki noktalamayı dışarıda bırakır", () => {
    expect(metniParcala("bak: https://ornek.com/a?b=1.")).toEqual([
      {
        tur: "paragraf",
        parcalar: [
          { tur: "metin", metin: "bak: " },
          { tur: "baglanti", metin: "https://ornek.com/a?b=1" },
          { tur: "metin", metin: "." },
        ],
      },
    ]);
  });

  it("javascript: gibi http olmayan şemaları bağlantı yapmaz", () => {
    expect(metniParcala("javascript:alert(1)")).toEqual([
      { tur: "paragraf", parcalar: [{ tur: "metin", metin: "javascript:alert(1)" }] },
    ]);
  });
});
