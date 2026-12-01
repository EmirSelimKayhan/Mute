/**
 * Uygulamanın sahte API ile mi gerçek sunucuyla mı çalışacağı. EXPO_PUBLIC_* değişkenleri derleme
 * anında pakete gömülür; gizli bilgi değildir (sunucu adresi ve Google web istemci kimliği).
 */
export type CalismaModu =
  | { tur: "sahte" }
  | { tur: "gercek"; adres: string; googleWebIstemciId: string }
  | { tur: "hata"; mesaj: string };

const OZEL_AG =
  /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?(\/|$)/;

/**
 * Sahte mod yalnızca geliştirme derlemesinde (`__DEV__`) açılır. Sürüm derlemesinde adres yoksa
 * uygulama sessizce örnek verilerle çalışmaz, hata gösterir (docs/guvenlik.md G1).
 */
export function calismaModu(
  ortam: Record<string, string | undefined>,
  secenek: { gelistirme: boolean },
): CalismaModu {
  const adres = ortam.EXPO_PUBLIC_API_ADRESI?.trim() ?? "";
  if (adres === "") {
    if (secenek.gelistirme) return { tur: "sahte" };
    return {
      tur: "hata",
      mesaj: "Bu derlemede sunucu adresi tanımlı değil. Uygulama yapılandırılmadan derlenmiş.",
    };
  }
  if (!adres.startsWith("https://") && !OZEL_AG.test(adres)) {
    return {
      tur: "hata",
      mesaj: "EXPO_PUBLIC_API_ADRESI https ile başlamalı (http yalnızca yerel ağda).",
    };
  }
  return {
    tur: "gercek",
    adres,
    googleWebIstemciId: ortam.EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID?.trim() ?? "",
  };
}
