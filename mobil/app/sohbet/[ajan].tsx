import { AJAN_GORUNEN_AD, type Ajan, AjanSema, METIN_AZAMI, type Mesaj } from "@mute/ortak";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MesajBalonu, type YerelMesaj, YerelMesajBalonu } from "../../src/arayuz/mesaj-balonu";
import { BOSLUK, KOSE, useTema, YAZI } from "../../src/arayuz/tema";
import { BosGorunum, Dugme, HataGorunumu, HataSeridi, Yukleniyor } from "../../src/arayuz/temel";
import { ApiHatasi, hataMesaji, tekrarliGonder } from "../../src/cekirdek/api";
import { type KararTipi, mesajlariBirlestir, okunacakSonId } from "../../src/cekirdek/sohbet";
import { ulidUret } from "../../src/cekirdek/ulid";
import { mesajiBulanaKadarYukle } from "../../src/cekirdek/vurgu";
import { useUygulama } from "../../src/platform/uygulama-baglami";

const YENILEME_ARALIGI_MS = 15_000; // ADR 003
const SAYFA = 50;
const VURGU_SURESI_MS = 6_000;

type Oge = { tur: "mesaj"; mesaj: Mesaj } | { tur: "yerel"; yerel: YerelMesaj };

export default function SohbetEkrani() {
  const params = useLocalSearchParams<{ ajan: string; mesaj?: string }>();
  const ajanSonuc = AjanSema.safeParse(params.ajan);
  const ajan: Ajan | null = ajanSonuc.success ? ajanSonuc.data : null;
  const tumu = params.ajan === "tumu";

  if (!ajan && !tumu) {
    return (
      <>
        <Stack.Screen options={{ title: "Bulunamadı" }} />
        <BosGorunum
          baslik="Sohbet bulunamadı"
          aciklama="Bu bağlantı tanınan bir ajanı göstermiyor."
        />
      </>
    );
  }
  return <Sohbet ajan={ajan} hedefMesaj={params.mesaj ?? null} />;
}

function Sohbet({ ajan, hedefMesaj }: { ajan: Ajan | null; hedefMesaj: string | null }) {
  const { renk } = useTema();
  const { api, yenileme, yenile } = useUygulama();
  const insets = useSafeAreaInsets();
  const liste = useRef<FlatList<Oge>>(null);

  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [devami, setDevami] = useState(false);
  const [ilkDurum, setIlkDurum] = useState<"yukleniyor" | "hazir" | { hata: string }>("yukleniyor");
  const [serit, setSerit] = useState<string | null>(null);
  const [eskiYukleniyor, setEskiYukleniyor] = useState(false);
  const [yereller, setYereller] = useState<YerelMesaj[]>([]);
  const [yerelKararlar, setYerelKararlar] = useState<Record<string, KararTipi>>({});
  const [vurguId, setVurguId] = useState<string | null>(hedefMesaj);
  const [taslak, setTaslak] = useState("");
  const [klavye, setKlavye] = useState(0);

  const sorgu = useMemo(() => (ajan ? { ajan } : {}), [ajan]);
  const baslik = ajan ? AJAN_GORUNEN_AD[ajan] : "Tümü";

  // --- Yükleme ---
  const ilkYukle = useCallback(async () => {
    setIlkDurum("yukleniyor");
    try {
      if (hedefMesaj) {
        const s = await mesajiBulanaKadarYukle(api, sorgu, hedefMesaj, { limit: SAYFA });
        setMesajlar(s.mesajlar);
        setDevami(s.devami);
        if (!s.bulundu) setSerit("Bildirimdeki mesaj bulunamadı; en yeni mesajlar gösteriliyor.");
      } else {
        const s = await api.mesajlar({ ...sorgu, limit: SAYFA });
        setMesajlar(s.mesajlar);
        setDevami(s.devami);
      }
      setIlkDurum("hazir");
    } catch (e) {
      setIlkDurum({ hata: hataMesaji(e) });
    }
  }, [api, sorgu, hedefMesaj]);

  /** İlk sayfayı yeniden çeker; teslim durumları ve kararlar böyle güncellenir (api.md Bölüm 3). */
  const tazele = useCallback(async () => {
    try {
      const s = await api.mesajlar({ ...sorgu, limit: SAYFA });
      setMesajlar((m) => mesajlariBirlestir(m, s.mesajlar));
      setSerit(null);
    } catch (e) {
      setSerit(hataMesaji(e));
    }
  }, [api, sorgu]);

  const eskiYukle = useCallback(async () => {
    if (!devami || eskiYukleniyor || mesajlar.length === 0) return;
    setEskiYukleniyor(true);
    try {
      const s = await api.mesajlar({
        ...sorgu,
        once: mesajlar[mesajlar.length - 1]?.id,
        limit: SAYFA,
      });
      setMesajlar((m) => mesajlariBirlestir(m, s.mesajlar));
      setDevami(s.devami);
    } catch (e) {
      setSerit(hataMesaji(e));
    } finally {
      setEskiYukleniyor(false);
    }
  }, [api, sorgu, devami, eskiYukleniyor, mesajlar]);

  useEffect(() => {
    void ilkYukle();
  }, [ilkYukle]);

  // Ekran odaktayken 15 sn'de bir yenile; arka plandayken durur.
  useFocusEffect(
    useCallback(() => {
      const zamanlayici = setInterval(() => {
        if (AppState.currentState === "active") void tazele();
      }, YENILEME_ARALIGI_MS);
      return () => clearInterval(zamanlayici);
    }, [tazele]),
  );

  // Push sinyali bu sohbeti (ya da her şeyi) ilgilendiriyorsa hemen yenile.
  // biome-ignore lint/correctness/useExhaustiveDependencies: yalnızca sinyal sayacına tepki
  useEffect(() => {
    if (yenileme.sayac === 0) return;
    if (yenileme.ajan === null || ajan === null || yenileme.ajan === ajan) void tazele();
  }, [yenileme.sayac]);

  // --- Okundu ---
  const okunduGonderilen = useRef<string | null>(null);
  useEffect(() => {
    if (ilkDurum !== "hazir") return;
    const sonId = okunacakSonId(mesajlar);
    if (!sonId || okunduGonderilen.current === sonId) return;
    okunduGonderilen.current = sonId;
    api
      .okundu({ ...(ajan ? { ajan } : {}), son_id: sonId })
      .then(() => {
        const simdi = new Date().toISOString();
        setMesajlar((ms) =>
          ms.map((m) =>
            m.yon === "ajandan" && m.okunma === null && m.id <= sonId ? { ...m, okunma: simdi } : m,
          ),
        );
      })
      .catch(() => {
        okunduGonderilen.current = null; // bir sonraki yenilemede tekrar denenir
      });
  }, [mesajlar, ilkDurum, api, ajan]);

  // --- Vurgu: bildirimden gelinen mesaja kaydır ---
  const ogeler: Oge[] = useMemo(
    () => [
      ...[...yereller].reverse().map((y): Oge => ({ tur: "yerel", yerel: y })),
      ...mesajlar.map((m): Oge => ({ tur: "mesaj", mesaj: m })),
    ],
    [yereller, mesajlar],
  );
  const kaydirildi = useRef(false);
  useEffect(() => {
    if (!vurguId || kaydirildi.current || ilkDurum !== "hazir") return;
    const sira = ogeler.findIndex((o) => o.tur === "mesaj" && o.mesaj.id === vurguId);
    if (sira < 0) return;
    kaydirildi.current = true;
    requestAnimationFrame(() =>
      liste.current?.scrollToIndex({ index: sira, viewPosition: 0.5, animated: true }),
    );
    const t = setTimeout(() => setVurguId(null), VURGU_SURESI_MS);
    return () => clearTimeout(t);
  }, [vurguId, ogeler, ilkDurum]);

  // --- Klavye ---
  useEffect(() => {
    const ac = Keyboard.addListener("keyboardDidShow", (e) => setKlavye(e.endCoordinates.height));
    const kapa = Keyboard.addListener("keyboardDidHide", () => setKlavye(0));
    return () => {
      ac.remove();
      kapa.remove();
    };
  }, []);

  // --- Gönderme ---
  const gonder = useCallback(
    async (y: YerelMesaj) => {
      if (!ajan) return;
      setYereller((l) => [
        ...l.filter((x) => x.istemciId !== y.istemciId),
        { ...y, durum: "gonderiliyor" },
      ]);
      try {
        const m = await tekrarliGonder(api.gonder, {
          ajan,
          tip: "metin",
          metin: y.metin,
          istemci_id: y.istemciId,
        });
        setYereller((l) => l.filter((x) => x.istemciId !== y.istemciId));
        setMesajlar((ms) => mesajlariBirlestir(ms, [m]));
        yenile(ajan);
      } catch (e) {
        setYereller((l) =>
          l.map((x) => (x.istemciId === y.istemciId ? { ...x, durum: "basarisiz" } : x)),
        );
        setSerit(hataMesaji(e));
      }
    },
    [api, ajan, yenile],
  );

  const taslakGonder = () => {
    const metin = taslak.trim();
    if (!metin) return;
    setTaslak("");
    void gonder({ istemciId: ulidUret(), metin, durum: "gonderiliyor" });
  };

  const kararVer = useCallback(
    async (m: Mesaj, karar: KararTipi, not: string) => {
      setYerelKararlar((k) => ({ ...k, [m.id]: karar }));
      try {
        const yanit = await tekrarliGonder(api.gonder, {
          ajan: m.ajan,
          tip: karar,
          metin: not,
          yanit_id: m.id,
          istemci_id: ulidUret(),
        });
        setMesajlar((ms) =>
          mesajlariBirlestir(ms, [
            { ...m, karar: { tip: karar, mesaj_id: yanit.id, olusturma: yanit.olusturma } },
            yanit,
          ]),
        );
        yenile(m.ajan);
      } catch (e) {
        if (e instanceof ApiHatasi && e.kod === "karar_zaten_verildi") {
          setSerit("Bu isteğe zaten karar verilmiş; güncel hali gösteriliyor.");
          await tazele();
        } else {
          setSerit(hataMesaji(e));
        }
      } finally {
        setYerelKararlar(({ [m.id]: _, ...kalan }) => kalan);
      }
    },
    [api, tazele, yenile],
  );

  // --- Görünüm ---
  const ekranBasligi = <Stack.Screen options={{ title: baslik }} />;

  if (ilkDurum === "yukleniyor") {
    return (
      <>
        {ekranBasligi}
        <Yukleniyor metin="Mesajlar yükleniyor" />
      </>
    );
  }
  if (typeof ilkDurum === "object") {
    return (
      <>
        {ekranBasligi}
        <HataGorunumu mesaj={ilkDurum.hata} tekrarDene={() => void ilkYukle()} />
      </>
    );
  }

  const gonderilebilir = taslak.trim().length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: renk.zemin }}>
      {ekranBasligi}
      {serit && <HataSeridi mesaj={serit} tekrarDene={() => void tazele()} />}
      <FlatList
        ref={liste}
        inverted
        data={ogeler}
        keyExtractor={(o) => (o.tur === "mesaj" ? o.mesaj.id : `yerel-${o.yerel.istemciId}`)}
        renderItem={({ item }) =>
          item.tur === "mesaj" ? (
            <MesajBalonu
              mesaj={item.mesaj}
              ajanAdiGoster={ajan === null}
              vurgulu={item.mesaj.id === vurguId}
              yerelKarar={yerelKararlar[item.mesaj.id]}
              kararVer={kararVer}
            />
          ) : (
            <YerelMesajBalonu y={item.yerel} tekrarDene={() => void gonder(item.yerel)} />
          )
        }
        onEndReached={() => void eskiYukle()}
        onEndReachedThreshold={0.4}
        onScrollToIndexFailed={(b) => {
          // Öğe henüz ölçülmediyse önce yaklaşık konuma git, sonra tekrar dene.
          liste.current?.scrollToOffset({ offset: b.averageItemLength * b.index, animated: false });
          setTimeout(
            () => liste.current?.scrollToIndex({ index: b.index, viewPosition: 0.5 }),
            100,
          );
        }}
        ListFooterComponent={
          eskiYukleniyor ? (
            <ActivityIndicator style={{ margin: BOSLUK.l }} color={renk.vurgu} />
          ) : !devami && ogeler.length > 0 ? (
            <Text style={[YAZI.kucuk, stiller.bas, { color: renk.ikincilMetin }]}>
              Sohbetin başı
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={{ transform: [{ scaleY: -1 }], flex: 1, minHeight: 320 }}>
            <BosGorunum
              baslik="Henüz mesaj yok"
              aciklama={
                ajan
                  ? `${baslik} bir mesaj gönderdiğinde burada görünür. Sen de yazabilirsin; ${baslik} bir sonraki çalışmasında okur.`
                  : "Ajanlardan gelen bütün mesajlar burada toplanır."
              }
            />
          </View>
        }
        contentContainerStyle={{ paddingVertical: BOSLUK.s, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      />
      {ajan ? (
        <View
          style={[
            stiller.yazmaAlani,
            {
              backgroundColor: renk.yuzey,
              borderTopColor: renk.kenar,
              paddingBottom: (klavye > 0 ? klavye : insets.bottom) + BOSLUK.s,
            },
          ]}
        >
          <TextInput
            value={taslak}
            onChangeText={setTaslak}
            multiline
            maxLength={METIN_AZAMI}
            placeholder={`${baslik} sohbetine yaz`}
            placeholderTextColor={renk.ikincilMetin}
            accessibilityLabel={`${baslik} sohbetine mesaj`}
            style={[
              YAZI.govde,
              stiller.girdi,
              { color: renk.metin, backgroundColor: renk.zemin, borderColor: renk.kenar },
            ]}
          />
          <Dugme baslik="Gönder" onPress={taslakGonder} devreDisi={!gonderilebilir} />
        </View>
      ) : (
        <View
          style={[
            stiller.tumuNotu,
            {
              backgroundColor: renk.yuzey,
              borderTopColor: renk.kenar,
              paddingBottom: insets.bottom + BOSLUK.s,
            },
          ]}
        >
          <Text style={[YAZI.kucuk, { color: renk.ikincilMetin, textAlign: "center" }]}>
            Yazmak için listeden bir sohbet aç. Genel mesajlar için Şef sohbetini kullan.
          </Text>
        </View>
      )}
    </View>
  );
}

const stiller = StyleSheet.create({
  yazmaAlani: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: BOSLUK.s,
    paddingHorizontal: BOSLUK.m,
    paddingTop: BOSLUK.s,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  girdi: {
    flex: 1,
    minHeight: 48,
    maxHeight: 160,
    borderWidth: 1,
    borderRadius: KOSE.l,
    paddingHorizontal: BOSLUK.l,
    paddingVertical: BOSLUK.m,
  },
  tumuNotu: {
    paddingHorizontal: BOSLUK.l,
    paddingTop: BOSLUK.m,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bas: { textAlign: "center", padding: BOSLUK.l },
});
