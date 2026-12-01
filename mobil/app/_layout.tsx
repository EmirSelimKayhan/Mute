import * as Notifications from "expo-notifications";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useTema } from "../src/arayuz/tema";
import { Yukleniyor } from "../src/arayuz/temel";
import { bildirimdenYol, onPlanVerisi } from "../src/cekirdek/bildirim";
import { bildirimVerisi } from "../src/platform/bildirimler";
import { UygulamaSaglayici, useUygulama } from "../src/platform/uygulama-baglami";

export default function KokDuzen() {
  return (
    <SafeAreaProvider>
      <UygulamaSaglayici>
        <Gezinme />
      </UygulamaSaglayici>
    </SafeAreaProvider>
  );
}

function Gezinme() {
  const { renk, mod } = useTema();
  const { oturum, yenile } = useUygulama();
  const router = useRouter();
  const segmentler = useSegments();
  const bekleyenYol = useRef<string | null>(null);
  const sonYanit = Notifications.useLastNotificationResponse();

  // Oturum kapısı: girişsiz kullanıcı yalnızca giriş ekranını görür.
  useEffect(() => {
    if (oturum.tur === "yukleniyor") return;
    const giristeMi = segmentler[0] === "giris";
    if (oturum.tur === "yok" && !giristeMi) router.replace("/giris");
    if (oturum.tur === "acik" && giristeMi) {
      router.replace("/");
      if (bekleyenYol.current) {
        router.push(bekleyenYol.current as never);
        bekleyenYol.current = null;
      }
    }
  }, [oturum.tur, segmentler, router]);

  // Bildirime dokunma (uygulama kapalıyken açılış dahil): ilgili sohbet ve mesaj (kabul kriteri 2).
  const islenenYanit = useRef<string | null>(null);
  useEffect(() => {
    if (!sonYanit || sonYanit.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const kimlik = sonYanit.notification.request.identifier;
    if (islenenYanit.current === kimlik) return;
    islenenYanit.current = kimlik;
    const yol = bildirimdenYol(bildirimVerisi(sonYanit.notification));
    if (!yol) return;
    if (oturum.tur === "acik") router.push(yol as never);
    else bekleyenYol.current = yol;
  }, [sonYanit, oturum.tur, router]);

  // Ön planda gelen veri: yeni_mesaj / durum_degisti -> liste ve açık sohbet yenilenir.
  useEffect(() => {
    const abone = Notifications.addNotificationReceivedListener((b) => {
      if (AppState.currentState !== "active") return;
      const v = onPlanVerisi(bildirimVerisi(b));
      if (v) yenile(v.ajan);
    });
    return () => abone.remove();
  }, [yenile]);

  // Uygulamaya dönünce her şeyi yenile (arka plandaki sessiz sinyaller yok sayılıyor).
  useEffect(() => {
    const abone = AppState.addEventListener("change", (d) => {
      if (d === "active") yenile(null);
    });
    return () => abone.remove();
  }, [yenile]);

  if (oturum.tur === "yukleniyor") return <Yukleniyor metin="Oturum kontrol ediliyor" />;

  return (
    <>
      <StatusBar style={mod === "koyu" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: renk.yuzey },
          headerTintColor: renk.metin,
          headerTitleStyle: { fontWeight: "600" },
          contentStyle: { backgroundColor: renk.zemin },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ title: "Mute" }} />
        <Stack.Screen name="giris" options={{ headerShown: false }} />
        <Stack.Screen name="sohbet/[ajan]" options={{ title: "" }} />
        <Stack.Screen name="ayarlar" options={{ title: "Ayarlar" }} />
      </Stack>
    </>
  );
}
