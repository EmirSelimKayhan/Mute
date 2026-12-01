/** Temel bileşenler: düğme, rozet, durum ekranları (yükleniyor / hata / boş). */
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { BOSLUK, DOKUNMA_ASGARI, KOSE, useTema, YAZI } from "./tema";

type DugmeTuru = "birincil" | "ikincil" | "onay" | "red";

export function Dugme(props: {
  baslik: string;
  onPress: () => void;
  tur?: DugmeTuru;
  devreDisi?: boolean;
  yukleniyor?: boolean;
  erisimIpucu?: string;
  esnek?: boolean;
}) {
  const { renk } = useTema();
  const tur = props.tur ?? "birincil";
  const zemin = {
    birincil: renk.vurgu,
    ikincil: renk.yuzeyIkincil,
    onay: renk.onay,
    red: renk.red,
  }[tur];
  const yazi = {
    birincil: renk.vurguMetin,
    ikincil: renk.metin,
    onay: renk.onayMetin,
    red: renk.redMetin,
  }[tur];
  const kapali = props.devreDisi || props.yukleniyor;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.baslik}
      accessibilityHint={props.erisimIpucu}
      accessibilityState={{ disabled: !!kapali, busy: !!props.yukleniyor }}
      disabled={kapali}
      onPress={props.onPress}
      android_ripple={{ color: "rgba(127,127,127,0.25)" }}
      style={({ pressed }) => [
        stiller.dugme,
        props.esnek && { flex: 1 },
        { backgroundColor: zemin, opacity: kapali ? 0.5 : pressed ? 0.85 : 1 },
        tur === "ikincil" && { borderWidth: 1, borderColor: renk.kenar },
      ]}
    >
      {props.yukleniyor ? (
        <ActivityIndicator color={yazi} />
      ) : (
        <Text style={[YAZI.govde, stiller.dugmeYazi, { color: yazi }]}>{props.baslik}</Text>
      )}
    </Pressable>
  );
}

export function Rozet({
  sayi,
  tur = "okunmamis",
}: {
  sayi: number;
  tur?: "okunmamis" | "bekleyen";
}) {
  const { renk } = useTema();
  if (sayi <= 0) return null;
  const zemin = tur === "okunmamis" ? renk.rozet : renk.bekleyenZemin;
  const yazi = tur === "okunmamis" ? renk.rozetMetin : renk.bekleyenMetin;
  const metin = sayi > 99 ? "99+" : String(sayi);
  return (
    <View style={[stiller.rozet, { backgroundColor: zemin }]}>
      <Text style={[YAZI.etiket, { color: yazi }]}>
        {tur === "bekleyen" ? `${metin} bekliyor` : metin}
      </Text>
    </View>
  );
}

export function Yukleniyor({ metin = "Yükleniyor" }: { metin?: string }) {
  const { renk } = useTema();
  return (
    <View style={stiller.ortala} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={renk.vurgu} accessibilityLabel={metin} />
    </View>
  );
}

export function HataGorunumu({ mesaj, tekrarDene }: { mesaj: string; tekrarDene: () => void }) {
  const { renk } = useTema();
  return (
    <View style={stiller.ortala} accessibilityLiveRegion="assertive">
      <Text style={[YAZI.baslik, { color: renk.metin, textAlign: "center" }]}>Yüklenemedi</Text>
      <Text
        style={[YAZI.govde, { color: renk.ikincilMetin, textAlign: "center", marginTop: BOSLUK.s }]}
      >
        {mesaj}
      </Text>
      <View style={{ marginTop: BOSLUK.l }}>
        <Dugme baslik="Tekrar dene" onPress={tekrarDene} />
      </View>
    </View>
  );
}

export function BosGorunum({ baslik, aciklama }: { baslik: string; aciklama: string }) {
  const { renk } = useTema();
  return (
    <View style={stiller.ortala}>
      <Text style={[YAZI.baslik, { color: renk.metin, textAlign: "center" }]}>{baslik}</Text>
      <Text
        style={[YAZI.govde, { color: renk.ikincilMetin, textAlign: "center", marginTop: BOSLUK.s }]}
      >
        {aciklama}
      </Text>
    </View>
  );
}

/** Liste üstünde, içeriği kaybettirmeden gösterilen ince hata şeridi. */
export function HataSeridi({ mesaj, tekrarDene }: { mesaj: string; tekrarDene?: () => void }) {
  const { renk } = useTema();
  return (
    <View
      style={[stiller.serit, { backgroundColor: renk.hataZemin }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={[YAZI.kucuk, { color: renk.hataMetin, flex: 1 }]}>{mesaj}</Text>
      {tekrarDene && (
        <Pressable
          accessibilityRole="button"
          onPress={tekrarDene}
          hitSlop={12}
          style={stiller.seritDugme}
        >
          <Text style={[YAZI.kucuk, { color: renk.hataMetin, fontWeight: "700" }]}>
            Tekrar dene
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const stiller = StyleSheet.create({
  dugme: {
    minHeight: DOKUNMA_ASGARI,
    paddingHorizontal: BOSLUK.l,
    borderRadius: KOSE.m,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  dugmeYazi: { fontWeight: "600" },
  rozet: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: BOSLUK.s,
    borderRadius: KOSE.tam,
    alignItems: "center",
    justifyContent: "center",
  },
  ortala: { flex: 1, alignItems: "center", justifyContent: "center", padding: BOSLUK.xl },
  serit: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: BOSLUK.l,
    paddingVertical: BOSLUK.s,
    gap: BOSLUK.m,
  },
  seritDugme: { minHeight: 32, justifyContent: "center" },
});
