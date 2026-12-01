import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BOSLUK, useTema, YAZI } from "../src/arayuz/tema";
import { Dugme } from "../src/arayuz/temel";
import { AgHatasi, ApiHatasi, hataMesaji } from "../src/cekirdek/api";
import { useUygulama } from "../src/platform/uygulama-baglami";

export default function Giris() {
  const { renk } = useTema();
  const { girisYap, mod } = useUygulama();
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  const basla = async () => {
    setHata(null);
    setYukleniyor(true);
    try {
      await girisYap();
    } catch (e) {
      const apiHatasi = e instanceof ApiHatasi || e instanceof AgHatasi;
      setHata(
        apiHatasi || !(e instanceof Error) ? hataMesaji(e) : `Giriş yapılamadı: ${e.message}`,
      );
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <SafeAreaView style={[stiller.kap, { backgroundColor: renk.zemin }]}>
      <View style={stiller.orta}>
        <Text accessibilityRole="header" style={[stiller.logo, { color: renk.metin }]}>
          Mute
        </Text>
        <Text style={[YAZI.govde, { color: renk.ikincilMetin, textAlign: "center" }]}>
          Ajan ekibinden gelen mesajlar, sorular ve onay istekleri tek yerde.
        </Text>
      </View>
      <View style={{ gap: BOSLUK.m }}>
        {hata && (
          <Text
            accessibilityLiveRegion="assertive"
            style={[
              YAZI.kucuk,
              {
                color: renk.hataMetin,
                backgroundColor: renk.hataZemin,
                padding: BOSLUK.m,
                borderRadius: 8,
              },
            ]}
          >
            {hata}
          </Text>
        )}
        <Dugme
          baslik="Google ile giriş yap"
          onPress={basla}
          yukleniyor={yukleniyor}
          devreDisi={mod.tur === "hata"}
        />
        {mod.tur === "sahte" && (
          <Text style={[YAZI.kucuk, { color: renk.ikincilMetin, textAlign: "center" }]}>
            Deneme modu: sunucu adresi tanımlı değil, örnek verilerle çalışılıyor.
          </Text>
        )}
        {mod.tur === "hata" && (
          <Text style={[YAZI.kucuk, { color: renk.hataMetin, textAlign: "center" }]}>
            {mod.mesaj}
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const stiller = StyleSheet.create({
  kap: { flex: 1, padding: BOSLUK.xl, justifyContent: "space-between" },
  orta: { flex: 1, justifyContent: "center", alignItems: "center", gap: BOSLUK.m },
  logo: { fontSize: 40, lineHeight: 48, fontWeight: "700", letterSpacing: -0.5 },
});
