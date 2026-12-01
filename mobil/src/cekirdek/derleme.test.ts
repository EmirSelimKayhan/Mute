import { describe, expect, it } from "vitest";
import { adresGecerli, derlemeDenetimi } from "../../app.config";
import { calismaModu } from "./mod";

const TAM = {
  EXPO_PUBLIC_API_ADRESI: "https://mute.ornek.workers.dev",
  EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID: "123.apps.googleusercontent.com",
};
const varOlan = (yollar: string[]) => (yol: string) => yollar.includes(yol);

describe("derlemeDenetimi", () => {
  it("EAS dışında (yerel geliştirme) eksik yapılandırma yalnızca uyarıdır", () => {
    const d = derlemeDenetimi({}, varOlan([]));
    expect(d.hatalar).toEqual([]);
    expect(d.uyarilar.length).toBeGreaterThan(0);
    expect(d.googleServices).toBeNull();
  });

  it("EAS development profilinde eksik yapılandırma yalnızca uyarıdır", () => {
    const d = derlemeDenetimi({ EAS_BUILD_PROFILE: "development" }, varOlan([]));
    expect(d.hatalar).toEqual([]);
  });

  it("EAS preview derlemesi API adresi olmadan durur (sessizce sahte API ile çıkmaz)", () => {
    const d = derlemeDenetimi(
      { EAS_BUILD_PROFILE: "preview", EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID: "x" },
      varOlan(["./google-services.json"]),
    );
    expect(d.hatalar.join("\n")).toMatch(/EXPO_PUBLIC_API_ADRESI/);
  });

  it("EAS preview derlemesi google-services.json olmadan durur", () => {
    const d = derlemeDenetimi({ EAS_BUILD_PROFILE: "preview", ...TAM }, varOlan([]));
    expect(d.hatalar.join("\n")).toMatch(/google-services\.json|GOOGLE_SERVICES_JSON/);
  });

  it("EAS preview derlemesi Google web istemci kimliği olmadan durur", () => {
    const d = derlemeDenetimi(
      { EAS_BUILD_PROFILE: "preview", EXPO_PUBLIC_API_ADRESI: TAM.EXPO_PUBLIC_API_ADRESI },
      varOlan(["./google-services.json"]),
    );
    expect(d.hatalar.join("\n")).toMatch(/EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID/);
  });

  it("geçersiz (https olmayan) adres her durumda hatadır", () => {
    const d = derlemeDenetimi(
      { EXPO_PUBLIC_API_ADRESI: "http://ornek.com" },
      varOlan(["./google-services.json"]),
    );
    expect(d.hatalar.join("\n")).toMatch(/https/);
  });

  it("EAS preview derlemesinde yerel ağ http adresi de reddedilir, yalnızca https (K8)", () => {
    for (const adres of ["http://192.168.1.5:8787", "http://10.0.2.2:8787", "http://localhost"]) {
      const d = derlemeDenetimi(
        { EAS_BUILD_PROFILE: "preview", ...TAM, EXPO_PUBLIC_API_ADRESI: adres },
        varOlan(["./google-services.json"]),
      );
      expect(d.hatalar.join("\n"), adres).toMatch(/https/);
    }
  });

  it("EAS development ve yerel derlemede yerel ağ http adresi kabul edilir", () => {
    for (const profil of [undefined, "development"]) {
      const d = derlemeDenetimi(
        { EAS_BUILD_PROFILE: profil, ...TAM, EXPO_PUBLIC_API_ADRESI: "http://10.0.2.2:8787" },
        varOlan(["./google-services.json"]),
      );
      expect(d.hatalar, String(profil)).toEqual([]);
    }
  });

  it("EAS dosya ortam değişkeni (GOOGLE_SERVICES_JSON) verilirse o yol kullanılır", () => {
    const yol = "/home/expo/workingdir/google-services.json";
    const d = derlemeDenetimi(
      { EAS_BUILD_PROFILE: "preview", GOOGLE_SERVICES_JSON: yol, ...TAM },
      varOlan([yol]),
    );
    expect(d).toEqual({ hatalar: [], uyarilar: [], googleServices: yol });
  });

  it("tam yapılandırmayla yerel dosya kullanılır, hata ve uyarı yoktur", () => {
    const d = derlemeDenetimi({ ...TAM }, varOlan(["./google-services.json"]));
    expect(d).toEqual({ hatalar: [], uyarilar: [], googleServices: "./google-services.json" });
  });
});

describe("adresGecerli", () => {
  it("src/cekirdek/mod.ts ile aynı adresleri kabul eder", () => {
    const adresler = [
      "https://mute.ornek.workers.dev",
      "http://10.0.2.2:8787",
      "http://192.168.1.5:8787/",
      "http://localhost",
      "http://127.0.0.1:8787",
      "http://ornek.com",
      "http://10.0.2.2.ornek.com",
      "ftp://ornek.com",
    ];
    for (const a of adresler) {
      const mod = calismaModu({ EXPO_PUBLIC_API_ADRESI: a }, { gelistirme: false });
      expect(adresGecerli(a), a).toBe(mod.tur === "gercek");
    }
  });
});
