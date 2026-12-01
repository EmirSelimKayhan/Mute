import type { Sohbet, SohbetlerYanit } from "@mute/ortak";
import { Link, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { BOSLUK, DOKUNMA_ASGARI, useTema, YAZI } from "../src/arayuz/tema";
import { HataGorunumu, HataSeridi, Rozet, Yukleniyor } from "../src/arayuz/temel";
import { hataMesaji } from "../src/cekirdek/api";
import { sohbetYolu } from "../src/cekirdek/bildirim";
import { sohbetleriSirala } from "../src/cekirdek/sohbet";
import { zamanEtiketi } from "../src/cekirdek/zaman";
import { useUygulama } from "../src/platform/uygulama-baglami";

type Durum =
  | { tur: "yukleniyor" }
  | { tur: "hata"; mesaj: string }
  | { tur: "hazir"; veri: SohbetlerYanit; hata: string | null };

export default function SohbetListesi() {
  const { renk } = useTema();
  const { api, yenileme, mod } = useUygulama();
  const router = useRouter();
  const [durum, setDurum] = useState<Durum>({ tur: "yukleniyor" });
  const [cekiliyor, setCekiliyor] = useState(false);

  const yukle = useCallback(async () => {
    try {
      const veri = await api.sohbetler();
      setDurum({ tur: "hazir", veri, hata: null });
    } catch (e) {
      // Elde veri varsa kaybettirme; yalnızca şerit göster.
      setDurum((d) =>
        d.tur === "hazir" ? { ...d, hata: hataMesaji(e) } : { tur: "hata", mesaj: hataMesaji(e) },
      );
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      void yukle();
    }, [yukle]),
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: yenileme sinyali değişince yeniden çek
  useEffect(() => {
    if (yenileme.sayac > 0) void yukle();
  }, [yenileme.sayac]);

  const elleYenile = async () => {
    setCekiliyor(true);
    await yukle();
    setCekiliyor(false);
  };

  const basliklar = (
    <Stack.Screen
      options={{
        title: "Mute",
        headerRight: () => (
          <Link href="/ayarlar" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ayarlar"
              hitSlop={8}
              style={stiller.basDugme}
            >
              <Text style={[YAZI.govde, { color: renk.baglanti, fontWeight: "600" }]}>Ayarlar</Text>
            </Pressable>
          </Link>
        ),
      }}
    />
  );

  if (durum.tur === "yukleniyor") {
    return (
      <>
        {basliklar}
        <Yukleniyor metin="Sohbetler yükleniyor" />
      </>
    );
  }
  if (durum.tur === "hata") {
    return (
      <>
        {basliklar}
        <HataGorunumu mesaj={durum.mesaj} tekrarDene={() => void yukle()} />
      </>
    );
  }

  const sohbetler = sohbetleriSirala(durum.veri.sohbetler);
  return (
    <>
      {basliklar}
      {mod.tur === "sahte" && (
        <View style={[stiller.deneme, { backgroundColor: renk.bekleyenZemin }]}>
          <Text style={[YAZI.kucuk, { color: renk.bekleyenMetin }]}>
            Deneme modu: örnek veriler, sunucuya bağlı değil.
          </Text>
        </View>
      )}
      {durum.hata && <HataSeridi mesaj={durum.hata} tekrarDene={() => void yukle()} />}
      <FlatList
        data={sohbetler}
        keyExtractor={(s) => s.ajan}
        refreshControl={
          <RefreshControl refreshing={cekiliyor} onRefresh={elleYenile} colors={[renk.vurgu]} />
        }
        ListHeaderComponent={
          <Satir
            ad="Tümü"
            onizleme="Bütün sohbetler tek akışta"
            okunmamis={durum.veri.toplam_okunmamis}
            bekleyen={0}
            zaman={null}
            harf="∗"
            onPress={() => router.push(sohbetYolu("tumu") as never)}
          />
        }
        ItemSeparatorComponent={() => (
          <View style={[stiller.ayrac, { backgroundColor: renk.kenar }]} />
        )}
        renderItem={({ item }) => (
          <Satir
            ad={item.gorunen_ad}
            onizleme={onizleme(item)}
            okunmamis={item.okunmamis}
            bekleyen={item.bekleyen}
            zaman={item.son_mesaj?.olusturma ?? null}
            harf={item.gorunen_ad.charAt(0)}
            sabit={item.ajan === "sef"}
            onPress={() => router.push(sohbetYolu(item.ajan) as never)}
          />
        )}
        contentContainerStyle={{ paddingBottom: BOSLUK.xl }}
      />
    </>
  );
}

function onizleme(s: Sohbet): string {
  const m = s.son_mesaj;
  if (!m) return "Henüz mesaj yok";
  const tek = m.metin.replace(/\s+/g, " ").trim();
  if (m.yon === "kullanicidan") {
    if (m.tip === "onay") return `Sen: Onayladın${tek ? ` · ${tek}` : ""}`;
    if (m.tip === "red") return `Sen: Reddettin${tek ? ` · ${tek}` : ""}`;
    return `Sen: ${tek}`;
  }
  if (m.tip === "onay-gerekiyor" && !m.karar) return `Onay bekliyor · ${tek}`;
  return tek;
}

function Satir(p: {
  ad: string;
  onizleme: string;
  okunmamis: number;
  bekleyen: number;
  zaman: string | null;
  harf: string;
  sabit?: boolean;
  onPress: () => void;
}) {
  const { renk } = useTema();
  const kalin = p.okunmamis > 0;
  const etiket = [
    p.ad,
    p.sabit ? "sabitlenmiş" : null,
    p.okunmamis > 0 ? `${p.okunmamis} okunmamış` : null,
    p.bekleyen > 0 ? `${p.bekleyen} mesajın bekliyor` : null,
    p.onizleme,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiket}
      onPress={p.onPress}
      android_ripple={{ color: renk.kenar }}
      style={[stiller.satir, { backgroundColor: renk.yuzey }]}
    >
      <View style={[stiller.avatar, { backgroundColor: renk.yuzeyIkincil }]}>
        <Text style={[YAZI.baslik, { color: renk.metin }]}>{p.harf}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={stiller.ustSatir}>
          <Text
            numberOfLines={1}
            style={[
              YAZI.govde,
              { color: renk.metin, fontWeight: kalin ? "700" : "600", flexShrink: 1 },
            ]}
          >
            {p.ad}
            {p.sabit ? (
              <Text style={[YAZI.kucuk, { color: renk.ikincilMetin }]}> · sabit</Text>
            ) : null}
          </Text>
          {p.zaman && (
            <Text style={[YAZI.kucuk, { color: kalin ? renk.vurgu : renk.ikincilMetin }]}>
              {zamanEtiketi(p.zaman)}
            </Text>
          )}
        </View>
        <View style={stiller.ustSatir}>
          <Text
            numberOfLines={1}
            style={[YAZI.kucuk, { color: kalin ? renk.metin : renk.ikincilMetin, flex: 1 }]}
          >
            {p.onizleme}
          </Text>
          <View style={{ flexDirection: "row", gap: BOSLUK.xs }}>
            <Rozet sayi={p.bekleyen} tur="bekleyen" />
            <Rozet sayi={p.okunmamis} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const stiller = StyleSheet.create({
  satir: {
    flexDirection: "row",
    alignItems: "center",
    gap: BOSLUK.m,
    paddingHorizontal: BOSLUK.l,
    paddingVertical: BOSLUK.m,
    minHeight: 72,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  ustSatir: { flexDirection: "row", alignItems: "center", gap: BOSLUK.s },
  ayrac: { height: StyleSheet.hairlineWidth, marginLeft: BOSLUK.l + 44 + BOSLUK.m },
  basDugme: { minHeight: DOKUNMA_ASGARI, justifyContent: "center", paddingHorizontal: BOSLUK.s },
  deneme: { paddingHorizontal: BOSLUK.l, paddingVertical: BOSLUK.s },
});
