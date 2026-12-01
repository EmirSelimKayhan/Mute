/**
 * Expo yapılandırması. google-services.json git dışındadır ve kullanıcı sağlar (docs/gorevler.md);
 * EAS Build'de GOOGLE_SERVICES_JSON dosya ortam değişkeniyle gelir.
 * Yerel geliştirmede dosya veya EXPO_PUBLIC_* değişkenleri yoksa yalnızca uyarı verilir: uygulama
 * sahte API ile çalışır. development dışındaki EAS profillerinde (ör. preview) eksik yapılandırma
 * derlemeyi durdurur (docs/guvenlik.md G1). `derlemeDenetimi` src/cekirdek/derleme.test.ts ile testlidir.
 *
 * Not: Expo yapılandırma yükleyicisi buradan başka .ts dosyası içe aktaramaz; bu yüzden denetim ve
 * adres kuralı bu dosyada, kural src/cekirdek/mod.ts ile aynı olmak zorunda (testte karşılaştırılır).
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

export interface DerlemeDenetimi {
  hatalar: string[];
  uyarilar: string[];
  /** Kullanılacak google-services.json yolu; yoksa null (Firebase eklentileri atlanır). */
  googleServices: string | null;
}

const YEREL_GOOGLE_SERVICES = "./google-services.json";
/** src/cekirdek/mod.ts OZEL_AG ile aynı. */
const OZEL_AG =
  /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?(\/|$)/;

export function adresGecerli(adres: string): boolean {
  return adres.startsWith("https://") || OZEL_AG.test(adres);
}

export function derlemeDenetimi(
  ortam: Record<string, string | undefined>,
  dosyaVar: (yol: string) => boolean,
): DerlemeDenetimi {
  const profil = ortam.EAS_BUILD_PROFILE?.trim();
  const siki = profil !== undefined && profil !== "" && profil !== "development";
  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  const eksik = (mesaj: string) => (siki ? hatalar : uyarilar).push(mesaj);

  const gsYolu = ortam.GOOGLE_SERVICES_JSON?.trim() || YEREL_GOOGLE_SERVICES;
  const googleServices = dosyaVar(gsYolu) ? gsYolu : null;
  if (!googleServices) {
    eksik(
      "google-services.json yok (EAS'ta GOOGLE_SERVICES_JSON dosya değişkeni): Firebase (giriş ve push) olmadan derleniyor.",
    );
  }

  const adres = ortam.EXPO_PUBLIC_API_ADRESI?.trim() ?? "";
  if (adres === "") {
    eksik("EXPO_PUBLIC_API_ADRESI tanımlı değil: uygulama sahte API ile çalışacak.");
  } else if (!adresGecerli(adres)) {
    hatalar.push("EXPO_PUBLIC_API_ADRESI https ile başlamalı (http yalnızca yerel ağda).");
  } else if (siki && !adres.startsWith("https://")) {
    // Dağıtılan APK düz HTTP ile konuşmaz; yerel ağ http'si yalnızca geliştirme içindir.
    hatalar.push(
      "EXPO_PUBLIC_API_ADRESI bu profilde https ile başlamalı (http yalnızca geliştirmede).",
    );
  }
  // Sahte modda Google girişi kullanılmaz; kimlik yalnızca gerçek sunucuyla gerekir.
  if (!ortam.EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID?.trim() && (siki || adres !== "")) {
    eksik("EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID tanımlı değil: Google ile giriş çalışmaz.");
  }

  return { hatalar, uyarilar, googleServices };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const denetim = derlemeDenetimi(process.env, (yol) => existsSync(resolve(__dirname, yol)));
  for (const u of denetim.uyarilar) console.warn(`[mute] ${u}`);
  if (denetim.hatalar.length > 0) {
    throw new Error(
      `[mute] Derleme yapılandırması eksik (EAS profili: ${process.env.EAS_BUILD_PROFILE ?? "yok"}):\n- ${denetim.hatalar.join("\n- ")}`,
    );
  }
  const gs = denetim.googleServices;
  return {
    ...config,
    name: "Mute",
    slug: "mute",
    scheme: "mute",
    version: "0.1.0",
    orientation: "portrait",
    userInterfaceStyle: "automatic",
    platforms: ["android"],
    android: {
      package: "com.mute.uygulama",
      // Firebase oturum yenileme belirteci uygulama verisinde; cihaz yedeğine girmesin (G5).
      allowBackup: false,
      ...(gs ? { googleServicesFile: gs } : {}),
    },
    plugins: [
      "expo-status-bar",
      "expo-router",
      ["expo-notifications", { defaultChannel: "normal" }],
      ...(gs
        ? [
            "@react-native-firebase/app",
            "@react-native-firebase/auth",
            "@react-native-google-signin/google-signin",
          ]
        : []),
    ],
    extra: {
      ...config.extra,
      // `npx eas-cli init` ile oluşturulan Expo projesi; gizli değil.
      eas: { projectId: "d3055190-07b3-4e45-bff0-2d2286659aaf" },
    },
  };
};
