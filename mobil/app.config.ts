/**
 * Expo yapılandırması. google-services.json git dışındadır ve kullanıcı sağlar (docs/gorevler.md).
 * Dosya yoksa Firebase eklentileri ve googleServicesFile atlanır: uygulama yine derlenir ve
 * sahte API ile çalışır, ama push belirteci alınamaz ve Google girişi çalışmaz.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

const GOOGLE_SERVICES = "./google-services.json";

export default ({ config }: ConfigContext): ExpoConfig => {
  const firebaseVar = existsSync(join(__dirname, GOOGLE_SERVICES));
  if (!firebaseVar) {
    console.warn(
      "[mute] google-services.json yok: Firebase (giriş ve push) olmadan derleniyor, sahte API kullanılacak.",
    );
  }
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
      ...(firebaseVar ? { googleServicesFile: GOOGLE_SERVICES } : {}),
    },
    plugins: [
      "expo-status-bar",
      "expo-router",
      ["expo-notifications", { defaultChannel: "normal" }],
      ...(firebaseVar
        ? [
            "@react-native-firebase/app",
            "@react-native-firebase/auth",
            "@react-native-google-signin/google-signin",
          ]
        : []),
    ],
  };
};
