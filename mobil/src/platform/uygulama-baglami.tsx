/**
 * Uygulama geneli durum: çalışma modu, API, oturum, cihaz kaydı ve yenileme sinyali.
 */
import type { Ajan } from "@mute/ortak";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { httpApi, kapaliApi, type MuteApi } from "../cekirdek/api";
import { type CalismaModu, calismaModu } from "../cekirdek/mod";
import { sahteApi } from "../cekirdek/sahte-api";
import {
  belirtecYenilenince,
  fcmBelirteci,
  type IzinDurumu,
  izinDurumu,
  izinIste,
  kanallariOlustur,
} from "./bildirimler";
import { firebaseKimlik, type Kimlik, type Kullanici, sahteKimlik } from "./kimlik";

// Expo yalnızca doğrudan `process.env.EXPO_PUBLIC_*` erişimlerini derleme anında gömer.
export const MOD: CalismaModu = calismaModu(
  {
    EXPO_PUBLIC_API_ADRESI: process.env.EXPO_PUBLIC_API_ADRESI,
    EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID,
  },
  { gelistirme: __DEV__ },
);

export type PushDurumu =
  | { tur: "bekliyor" }
  | { tur: "kayitli"; cihazId: string }
  | { tur: "izin-yok" }
  | { tur: "kullanilamiyor"; sebep: string };

type OturumDurumu = { tur: "yukleniyor" } | { tur: "yok" } | { tur: "acik"; kullanici: Kullanici };

/** Yenileme sinyali: `null` her şey, aksi halde yalnızca o ajanın sohbeti. */
export type YenilemeSinyali = { sayac: number; ajan: Ajan | null };

interface Baglam {
  mod: CalismaModu;
  api: MuteApi;
  oturum: OturumDurumu;
  push: PushDurumu;
  izin: IzinDurumu | null;
  girisYap(): Promise<"basarili" | "vazgecildi">;
  cikisYap(): Promise<void>;
  pushYenidenDene(): Promise<void>;
  yenileme: YenilemeSinyali;
  yenile(ajan: Ajan | null): void;
}

const UygulamaBaglami = createContext<Baglam | null>(null);

export function useUygulama(): Baglam {
  const b = useContext(UygulamaBaglami);
  if (!b) throw new Error("useUygulama, UygulamaSaglayici içinde kullanılmalı");
  return b;
}

export function UygulamaSaglayici({ children }: { children: ReactNode }) {
  const [kimlik, setKimlik] = useState<Kimlik | null>(null);
  const [kimlikHatasi, setKimlikHatasi] = useState<string | null>(null);
  const [oturum, setOturum] = useState<OturumDurumu>({ tur: "yukleniyor" });
  const [push, setPush] = useState<PushDurumu>({ tur: "bekliyor" });
  const [izin, setIzin] = useState<IzinDurumu | null>(null);
  const [yenileme, setYenileme] = useState<YenilemeSinyali>({ sayac: 0, ajan: null });
  const kimlikRef = useRef<Kimlik | null>(null);

  useEffect(() => {
    let iptal = false;
    const yukle = async () => {
      // Yapılandırma hatasında sahte kimliğe düşülmez: giriş kapalı kalır, hata ekranda görünür.
      if (MOD.tur === "hata") {
        setKimlikHatasi(MOD.mesaj);
        return;
      }
      try {
        const k =
          MOD.tur === "gercek" ? await firebaseKimlik(MOD.googleWebIstemciId) : sahteKimlik();
        if (!iptal) {
          kimlikRef.current = k;
          setKimlik(k);
        }
      } catch (e) {
        if (!iptal) setKimlikHatasi(e instanceof Error ? e.message : String(e));
      }
    };
    void yukle();
    kanallariOlustur().catch(() => {});
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    if (!kimlik) return;
    return kimlik.dinle((k) => setOturum(k ? { tur: "acik", kullanici: k } : { tur: "yok" }));
  }, [kimlik]);

  const api = useMemo<MuteApi>(() => {
    if (MOD.tur === "gercek") {
      return httpApi({
        adres: MOD.adres,
        tokenAl: (zorla) => {
          const k = kimlikRef.current;
          if (!k) return Promise.reject(new Error("Oturum hazır değil."));
          return k.tokenAl(zorla);
        },
      });
    }
    if (MOD.tur === "hata") return kapaliApi(MOD.mesaj);
    return sahteApi({ gecikme: 350 });
  }, []);

  const pushKaydet = useCallback(async () => {
    try {
      let d = await izinDurumu();
      if (d === "sorulmadi") d = await izinIste();
      setIzin(d);
      if (d !== "verildi") {
        setPush({ tur: "izin-yok" });
        return;
      }
      const belirtec = await fcmBelirteci();
      const cihazId = await api.cihazKaydet(belirtec);
      setPush({ tur: "kayitli", cihazId });
    } catch (e) {
      setPush({ tur: "kullanilamiyor", sebep: e instanceof Error ? e.message : String(e) });
    }
  }, [api]);

  // Her açılışta ve oturum açılınca cihaz kaydı (api.md: "her açılışta ve belirteç yenilenince").
  useEffect(() => {
    if (oturum.tur !== "acik") return;
    void pushKaydet();
    const kaldir = belirtecYenilenince((b) => {
      api
        .cihazKaydet(b)
        .then((cihazId) => setPush({ tur: "kayitli", cihazId }))
        .catch(() => {});
    });
    return kaldir;
  }, [oturum.tur, pushKaydet, api]);

  const girisYap = useCallback(async () => {
    if (!kimlik) throw new Error(kimlikHatasi ?? "Giriş servisi hazır değil.");
    return kimlik.girisYap();
  }, [kimlik, kimlikHatasi]);

  const cikisYap = useCallback(async () => {
    // Önce cihazı iptal et: oturum kapanınca token alınamaz. Ağ yoksa çıkışı engellemez.
    if (push.tur === "kayitli") await api.cihazSil(push.cihazId).catch(() => {});
    setPush({ tur: "bekliyor" });
    await kimlik?.cikisYap();
  }, [api, kimlik, push]);

  const yenile = useCallback((ajan: Ajan | null) => {
    setYenileme((y) => ({ sayac: y.sayac + 1, ajan }));
  }, []);

  const deger = useMemo<Baglam>(
    () => ({
      mod: MOD,
      api,
      oturum: kimlikHatasi && oturum.tur === "yukleniyor" ? { tur: "yok" } : oturum,
      push,
      izin,
      girisYap,
      cikisYap,
      pushYenidenDene: pushKaydet,
      yenileme,
      yenile,
    }),
    [api, oturum, kimlikHatasi, push, izin, girisYap, cikisYap, pushKaydet, yenileme, yenile],
  );

  return <UygulamaBaglami.Provider value={deger}>{children}</UygulamaBaglami.Provider>;
}
