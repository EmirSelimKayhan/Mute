import * as Application from "expo-application";
import * as IntentLauncher from "expo-intent-launcher";
import { useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { BOSLUK, KOSE, useTema, YAZI } from "../src/arayuz/tema";
import { Dugme } from "../src/arayuz/temel";
import { type PushDurumu, useUygulama } from "../src/platform/uygulama-baglami";

function pushMetni(p: PushDurumu): string {
  switch (p.tur) {
    case "kayitli":
      return "Açık. Bu cihaz bildirim almak için kayıtlı.";
    case "izin-yok":
      return "Kapalı. Bildirim izni verilmedi.";
    case "kullanilamiyor":
      return `Kullanılamıyor: ${p.sebep}`;
    default:
      return "Kontrol ediliyor…";
  }
}

export default function Ayarlar() {
  const { renk } = useTema();
  const { oturum, cikisYap, push, mod, pushYenidenDene } = useUygulama();
  const [cikiliyor, setCikiliyor] = useState(false);

  const pilAyari = async () => {
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
      );
    } catch {
      // Bazı üretici arayüzleri bu ekranı açmaz; uygulama bilgisine düş.
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS,
        { data: `package:${Application.applicationId ?? "com.mute.uygulama"}` },
      ).catch(() => Linking.openSettings());
    }
  };

  const cik = () => {
    Alert.alert("Çıkış yapılsın mı?", "Bu cihaz bildirim almayı bırakır. Geçmiş sunucuda kalır.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Çıkış yap",
        style: "destructive",
        onPress: async () => {
          setCikiliyor(true);
          try {
            await cikisYap();
          } finally {
            setCikiliyor(false);
          }
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ backgroundColor: renk.zemin }}
      contentContainerStyle={{ padding: BOSLUK.l, gap: BOSLUK.l }}
    >
      <Bolum baslik="Hesap">
        <Text style={[YAZI.govde, { color: renk.metin }]}>
          {oturum.tur === "acik"
            ? (oturum.kullanici.eposta ?? "Bilinmeyen hesap")
            : "Giriş yapılmadı"}
        </Text>
        {mod.tur === "sahte" && (
          <Text style={[YAZI.kucuk, { color: renk.ikincilMetin }]}>
            Deneme modu: sunucu adresi tanımlı değil.
          </Text>
        )}
      </Bolum>

      <Bolum baslik="Bildirimler">
        <Text style={[YAZI.govde, { color: renk.metin }]}>{pushMetni(push)}</Text>
        {push.tur === "izin-yok" && (
          <Dugme
            tur="ikincil"
            baslik="Bildirim ayarlarını aç"
            onPress={() => void Linking.openSettings()}
          />
        )}
        {push.tur === "kullanilamiyor" && (
          <Dugme tur="ikincil" baslik="Tekrar dene" onPress={() => void pushYenidenDene()} />
        )}
      </Bolum>

      <Bolum baslik="Pil optimizasyonu">
        <Text style={[YAZI.govde, { color: renk.metin }]}>
          Android, pil tasarrufu için arka plandaki uygulamaların bildirimlerini geciktirebilir.
          Bildirimlerin zamanında gelmesi için listede Mute'u bulup "Optimize etme" seç.
        </Text>
        <Dugme tur="ikincil" baslik="Pil ayarlarını aç" onPress={() => void pilAyari()} />
      </Bolum>

      <Dugme tur="red" baslik="Çıkış yap" onPress={cik} yukleniyor={cikiliyor} />
    </ScrollView>
  );
}

function Bolum({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  const { renk } = useTema();
  return (
    <View style={[stiller.bolum, { backgroundColor: renk.yuzey, borderColor: renk.kenar }]}>
      <Text accessibilityRole="header" style={[YAZI.etiket, { color: renk.ikincilMetin }]}>
        {baslik.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

const stiller = StyleSheet.create({
  bolum: {
    padding: BOSLUK.l,
    borderRadius: KOSE.l,
    borderWidth: StyleSheet.hairlineWidth,
    gap: BOSLUK.m,
  },
});
