import { describe, expect, it } from "vitest";
import { calismaModu } from "./mod";

describe("calismaModu", () => {
  it("geliştirme derlemesinde API adresi yoksa sahte modda çalışır", () => {
    expect(calismaModu({}, { gelistirme: true })).toEqual({ tur: "sahte" });
    expect(calismaModu({ EXPO_PUBLIC_API_ADRESI: "  " }, { gelistirme: true })).toEqual({
      tur: "sahte",
    });
  });

  it("geliştirme dışı derlemede API adresi yoksa sahteye düşmez, hata verir (G1)", () => {
    const m = calismaModu({ EXPO_PUBLIC_API_ADRESI: " " }, { gelistirme: false });
    expect(m.tur).toBe("hata");
    expect(m).toMatchObject({ mesaj: expect.stringMatching(/sunucu adresi/i) });
  });

  it("https adresi verilirse gerçek modda çalışır", () => {
    expect(
      calismaModu(
        {
          EXPO_PUBLIC_API_ADRESI: "https://mute.ornek.workers.dev",
          EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID: "123.apps.googleusercontent.com",
        },
        { gelistirme: false },
      ),
    ).toEqual({
      tur: "gercek",
      adres: "https://mute.ornek.workers.dev",
      googleWebIstemciId: "123.apps.googleusercontent.com",
    });
  });

  it("yerel geliştirme için http yalnızca localhost ve özel ağ adreslerinde kabul edilir", () => {
    expect(
      calismaModu({ EXPO_PUBLIC_API_ADRESI: "http://10.0.2.2:8787" }, { gelistirme: true }).tur,
    ).toBe("gercek");
    expect(
      calismaModu({ EXPO_PUBLIC_API_ADRESI: "http://ornek.com" }, { gelistirme: true }),
    ).toMatchObject({
      tur: "hata",
    });
  });
});
