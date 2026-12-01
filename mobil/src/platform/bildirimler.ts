/**
 * expo-notifications glue: kanallar, izin, FCM cihaz belirteci, ön plan davranışı.
 * Kurallar src/cekirdek/bildirim.ts içinde ve testlidir.
 */
import * as Notifications from "expo-notifications";
import { type KilitEkrani, kanalTanimlari } from "../cekirdek/bildirim";

const ONEM = {
  yuksek: Notifications.AndroidImportance.HIGH,
  varsayilan: Notifications.AndroidImportance.DEFAULT,
  dusuk: Notifications.AndroidImportance.LOW,
} as const;

const GORUNURLUK: Record<KilitEkrani, Notifications.AndroidNotificationVisibility> = {
  acik: Notifications.AndroidNotificationVisibility.PUBLIC,
  ozel: Notifications.AndroidNotificationVisibility.PRIVATE,
  gizli: Notifications.AndroidNotificationVisibility.SECRET,
};

/** Uygulama ön plandayken gelen bildirim sistem çubuğunda yine gösterilir, liste ayrıca yenilenir. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function kanallariOlustur(): Promise<void> {
  for (const k of kanalTanimlari()) {
    await Notifications.setNotificationChannelAsync(k.id, {
      name: k.ad,
      description: k.aciklama,
      importance: ONEM[k.onem],
      sound: k.ses ? "default" : null,
      enableVibrate: k.titresim,
      vibrationPattern: k.titresim ? [0, 250, 150, 250] : null,
      lockscreenVisibility: GORUNURLUK[k.kilitEkrani],
    });
  }
}

export type IzinDurumu = "verildi" | "reddedildi" | "sorulmadi";

export async function izinDurumu(): Promise<IzinDurumu> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted" ? "verildi" : status === "denied" ? "reddedildi" : "sorulmadi";
}

export async function izinIste(): Promise<IzinDurumu> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted" ? "verildi" : "reddedildi";
}

/** FCM belirteci. google-services.json olmayan derlemede hata verir; çağıran yakalar. */
export async function fcmBelirteci(): Promise<string> {
  const t = await Notifications.getDevicePushTokenAsync();
  return String(t.data);
}

export function belirtecYenilenince(geriCagir: (belirtec: string) => void): () => void {
  const abone = Notifications.addPushTokenListener((t) => geriCagir(String(t.data)));
  return () => abone.remove();
}

/**
 * FCM veri alanı: expo-notifications sürümüne ve mesaj biçimine göre `content.data` ya da
 * `trigger.remoteMessage.data` içinde gelir; ikisine de bakılır.
 */
export function bildirimVerisi(bildirim: Notifications.Notification): unknown {
  const icerik = bildirim.request.content.data as Record<string, unknown> | null;
  if (icerik && Object.keys(icerik).length > 0) return icerik;
  const tetik = bildirim.request.trigger as { remoteMessage?: { data?: unknown } } | null;
  return tetik?.remoteMessage?.data;
}
