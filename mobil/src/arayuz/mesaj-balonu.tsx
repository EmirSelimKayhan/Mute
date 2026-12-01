import { AJAN_GORUNEN_AD, type AjanMesajTipi, METIN_AZAMI, type Mesaj } from "@mute/ortak";
import { memo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { type KararTipi, kararDurumu, teslimDurumu } from "../cekirdek/sohbet";
import { tipGorunumu } from "../cekirdek/tema";
import { mesajSaati } from "../cekirdek/zaman";
import { MesajMetni } from "./mesaj-metni";
import { BOSLUK, KOSE, useTema, YAZI } from "./tema";
import { Dugme } from "./temel";

/** Sunucuya henüz ulaşmamış kullanıcı mesajı. */
export interface YerelMesaj {
  istemciId: string;
  metin: string;
  durum: "gonderiliyor" | "basarisiz";
}

const AJAN_TIPLERI = new Set<string>([
  "bilgi",
  "ilerleme",
  "tamamlandi",
  "soru",
  "onay-gerekiyor",
  "hata",
]);

interface Ozellikler {
  mesaj: Mesaj;
  /** Tümü akışında gönderen adı gösterilir. */
  ajanAdiGoster: boolean;
  vurgulu: boolean;
  yerelKarar?: KararTipi;
  kararVer?: (mesaj: Mesaj, karar: KararTipi, not: string) => void;
}

export const MesajBalonu = memo(function MesajBalonu(p: Ozellikler) {
  const { renk, mod } = useTema();
  const m = p.mesaj;
  const saat = mesajSaati(m.olusturma);

  if (m.yon === "kullanicidan") {
    const teslim = teslimDurumu(m);
    const kararEtiketi = m.tip === "onay" ? "Onayladın" : m.tip === "red" ? "Reddettin" : null;
    const durumMetni = teslim === "alindi" ? "Alındı" : "Bekliyor";
    return (
      <View
        style={[stiller.satir, stiller.sag, p.vurgulu && { backgroundColor: renk.vurguluMesaj }]}
        accessible
        accessibilityLabel={`Sen${p.ajanAdiGoster ? `, ${AJAN_GORUNEN_AD[m.ajan]} sohbetine` : ""}: ${kararEtiketi ? `${kararEtiketi}. ` : ""}${m.metin}. ${saat}. ${durumMetni}.`}
      >
        <View
          style={[stiller.balon, stiller.kullaniciBalon, { backgroundColor: renk.kullaniciBalon }]}
        >
          {p.ajanAdiGoster && (
            <Text style={[YAZI.etiket, { color: renk.kullaniciMetin, opacity: 0.9 }]}>
              {AJAN_GORUNEN_AD[m.ajan]} sohbetine
            </Text>
          )}
          {kararEtiketi && (
            <Text style={[YAZI.etiket, { color: renk.kullaniciMetin }]}>{kararEtiketi}</Text>
          )}
          {m.metin.length > 0 && <MesajMetni metin={m.metin} renk={renk.kullaniciMetin} />}
          <Text style={[YAZI.kucuk, stiller.alt, { color: renk.kullaniciMetin, opacity: 0.9 }]}>
            {saat} · {durumMetni}
          </Text>
        </View>
      </View>
    );
  }

  const tip = (AJAN_TIPLERI.has(m.tip) ? m.tip : "bilgi") as AjanMesajTipi;
  const gorunum = tipGorunumu(tip, mod);
  const karar = kararDurumu(m, p.yerelKarar);
  const okunmadi = m.okunma === null;

  return (
    <View
      style={[stiller.satir, p.vurgulu && { backgroundColor: renk.vurguluMesaj }]}
      accessibilityLiveRegion={p.vurgulu ? "polite" : "none"}
    >
      <View
        style={[
          stiller.balon,
          stiller.ajanBalon,
          { backgroundColor: renk.yuzey, borderColor: renk.kenar, borderLeftColor: gorunum.renk },
        ]}
      >
        <View
          accessible
          accessibilityLabel={`${AJAN_GORUNEN_AD[m.ajan]}, ${gorunum.etiket}${okunmadi ? ", okunmadı" : ""}: ${m.metin}. ${saat}.`}
        >
          <View style={stiller.ust}>
            {p.ajanAdiGoster && (
              <Text style={[YAZI.etiket, { color: renk.metin }]}>{AJAN_GORUNEN_AD[m.ajan]}</Text>
            )}
            <Text style={[YAZI.etiket, { color: gorunum.renk }]}>
              {gorunum.etiket.toUpperCase()}
            </Text>
          </View>
          <MesajMetni metin={m.metin} />
          <Text style={[YAZI.kucuk, stiller.alt, { color: renk.ikincilMetin }]}>{saat}</Text>
        </View>
        {karar && p.kararVer && (
          <OnayKarti durum={karar} kararVer={(k, not) => p.kararVer?.(m, k, not)} />
        )}
      </View>
    </View>
  );
});

function OnayKarti({
  durum,
  kararVer,
}: {
  durum: NonNullable<ReturnType<typeof kararDurumu>>;
  kararVer: (k: KararTipi, not: string) => void;
}) {
  const { renk } = useTema();
  const [not, setNot] = useState("");
  const [notAcik, setNotAcik] = useState(false);

  if (durum.tur === "verildi") {
    const onay = durum.karar === "onay";
    return (
      <View
        style={[stiller.karar, { backgroundColor: onay ? renk.onay : renk.red }]}
        accessible
        accessibilityLabel={onay ? "Karar: onaylandı" : "Karar: reddedildi"}
      >
        <Text
          style={[YAZI.govde, { color: onay ? renk.onayMetin : renk.redMetin, fontWeight: "600" }]}
        >
          {onay ? "Onaylandı" : "Reddedildi"}
        </Text>
      </View>
    );
  }

  const gonderiliyor = durum.tur === "gonderiliyor";
  return (
    <View style={{ marginTop: BOSLUK.m, gap: BOSLUK.s }}>
      {notAcik ? (
        <View>
          <Text style={[YAZI.kucuk, { color: renk.ikincilMetin, marginBottom: BOSLUK.xs }]}>
            Not (isteğe bağlı)
          </Text>
          <TextInput
            value={not}
            onChangeText={setNot}
            editable={!gonderiliyor}
            multiline
            maxLength={METIN_AZAMI}
            accessibilityLabel="Karara not, isteğe bağlı"
            placeholder="Örn. önce maliyeti göster"
            placeholderTextColor={renk.ikincilMetin}
            style={[
              YAZI.govde,
              stiller.notAlani,
              { color: renk.metin, borderColor: renk.kenar, backgroundColor: renk.zemin },
            ]}
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setNotAcik(true)}
          disabled={gonderiliyor}
          style={stiller.notEkle}
        >
          <Text style={[YAZI.kucuk, { color: renk.baglanti, fontWeight: "600" }]}>+ Not ekle</Text>
        </Pressable>
      )}
      <View style={{ flexDirection: "row", gap: BOSLUK.s }}>
        <Dugme
          esnek
          tur="red"
          baslik="Reddet"
          devreDisi={gonderiliyor}
          yukleniyor={gonderiliyor && durum.karar === "red"}
          onPress={() => kararVer("red", not.trim())}
        />
        <Dugme
          esnek
          tur="onay"
          baslik="Onayla"
          devreDisi={gonderiliyor}
          yukleniyor={gonderiliyor && durum.karar === "onay"}
          onPress={() => kararVer("onay", not.trim())}
        />
      </View>
    </View>
  );
}

export function YerelMesajBalonu({ y, tekrarDene }: { y: YerelMesaj; tekrarDene: () => void }) {
  const { renk } = useTema();
  const basarisiz = y.durum === "basarisiz";
  return (
    <View style={[stiller.satir, stiller.sag]}>
      <Pressable
        disabled={!basarisiz}
        onPress={tekrarDene}
        accessibilityRole={basarisiz ? "button" : undefined}
        accessibilityLabel={`Sen: ${y.metin}. ${basarisiz ? "Gönderilemedi, tekrar denemek için dokun." : "Gönderiliyor."}`}
        style={[
          stiller.balon,
          stiller.kullaniciBalon,
          { backgroundColor: renk.kullaniciBalon, opacity: basarisiz ? 1 : 0.75 },
        ]}
      >
        <MesajMetni metin={y.metin} renk={renk.kullaniciMetin} />
        <Text style={[YAZI.kucuk, stiller.alt, { color: renk.kullaniciMetin }]}>
          {basarisiz ? "Gönderilemedi · Tekrar dene" : "Gönderiliyor"}
        </Text>
      </Pressable>
    </View>
  );
}

const stiller = StyleSheet.create({
  satir: { paddingHorizontal: BOSLUK.l, paddingVertical: BOSLUK.xs, alignItems: "flex-start" },
  sag: { alignItems: "flex-end" },
  balon: { maxWidth: "88%", borderRadius: KOSE.l, padding: BOSLUK.m, gap: BOSLUK.xs },
  kullaniciBalon: { borderBottomRightRadius: KOSE.s },
  ajanBalon: {
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    borderBottomLeftRadius: KOSE.s,
    minWidth: "60%",
  },
  ust: { flexDirection: "row", gap: BOSLUK.s, alignItems: "center", marginBottom: BOSLUK.xs },
  alt: { marginTop: BOSLUK.xs, alignSelf: "flex-end" },
  karar: { marginTop: BOSLUK.m, borderRadius: KOSE.m, padding: BOSLUK.m, alignItems: "center" },
  notAlani: {
    borderWidth: 1,
    borderRadius: KOSE.m,
    padding: BOSLUK.m,
    minHeight: 48,
    maxHeight: 140,
    textAlignVertical: "top",
  },
  notEkle: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start" },
});
