import { describe, expect, it } from "vitest";
import { calismaModu } from "./mod";

describe("calismaModu", () => {
  it("API adresi yoksa sahte modda çalışır", () => {
    expect(calismaModu({})).toEqual({ tur: "sahte" });
    expect(calismaModu({ EXPO_PUBLIC_API_ADRESI: "  " })).toEqual({ tur: "sahte" });
  });

  it("https adresi verilirse gerçek modda çalışır", () => {
    expect(
      calismaModu({
        EXPO_PUBLIC_API_ADRESI: "https://mute.ornek.workers.dev",
        EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID: "123.apps.googleusercontent.com",
      }),
    ).toEqual({
      tur: "gercek",
      adres: "https://mute.ornek.workers.dev",
      googleWebIstemciId: "123.apps.googleusercontent.com",
    });
  });

  it("yerel geliştirme için http yalnızca localhost ve özel ağ adreslerinde kabul edilir", () => {
    expect(calismaModu({ EXPO_PUBLIC_API_ADRESI: "http://10.0.2.2:8787" }).tur).toBe("gercek");
    expect(calismaModu({ EXPO_PUBLIC_API_ADRESI: "http://ornek.com" })).toMatchObject({
      tur: "hata",
    });
  });
});
