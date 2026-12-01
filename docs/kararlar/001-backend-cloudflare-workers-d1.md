# 001. Backend: Cloudflare Workers + D1

Durum: Kabul edildi (2026-12-01, kullanıcı onayı)

API'yi Cloudflare Workers üzerinde (Hono, TypeScript), veriyi Cloudflare D1'de (SQLite) tutuyoruz. Bütçe sıfır ve kabul kriteri 1 bildirimin 10 saniye içinde gelmesini istiyor. Workers'ta uyuyan bir süreç yok ve soğuk başlatma milisaniyeler sürüyor. Free plan kredi kartı istemiyor; sınır aşılırsa istekler hata dönüyor, ücret alınmıyor.

## Değerlendirilen seçenekler
- **Supabase:** Ücretsiz proje 7 gün hareketsiz kalınca duraklatılıyor. Duraklatılmış projede bildirim gelmez.
- **Render, Fly.io, Railway ücretsiz katmanları:** Render uyuyor ve 30-60 saniyede uyanıyor. Diğerleri kart istiyor veya ücretsiz katmanı yok.
- **Firebase Cloud Functions:** Blaze planı gerektiriyor, yani kart.

## Sonuçlar
- İstek başına 10 ms CPU sınırı var. Ağır işler (RS256 imzası, JWT doğrulaması) Web Crypto ile yapılır. FCM erişim belirteci önbelleğe alınır.
- Sınırlar: günde 100k istek, D1 veritabanı başına 500 MB, günde 5M satır okuma ve 100k satır yazma. Atlas bu değerleri kurulumdan önce resmi sayfalardan doğrulayıp buraya kaynağıyla ekler.
- Kalıcı bağlantı (WebSocket) MVP'de yok; bkz. 003.

## Doğrulanmış ücretsiz katman sınırları (Atlas, 2026-12-01)

Resmi sayfalardan okundu. Sınırlar değişebilir; kurulumdan önce yeniden bakılmalı.

| Servis | Sınır | Kaynak |
|---|---|---|
| Workers Free | Günde 100.000 istek (00:00 UTC'de sıfırlanır), HTTP isteği başına 10 ms CPU, istek başına 50 alt istek, 128 MB bellek, en fazla 64 ortam değişkeni ve secret (her biri en fazla 5 KB) | https://developers.cloudflare.com/workers/platform/limits/ |
| D1 (Free) | Veritabanı başına 500 MB, hesap başına 10 veritabanı ve toplam 5 GB, çağrı başına 50 sorgu, sorgu başına 100 bağlı parametre, ifade başına 100 KB | https://developers.cloudflare.com/d1/platform/limits/ |
| D1 (Free) | Günde 5 milyon satır okuma ve 100.000 satır yazma. Aşılırsa sorgular hata döner, ücret alınmaz; 00:00 UTC'de sıfırlanır | https://developers.cloudflare.com/d1/platform/pricing/ |
| FCM (Spark) | Ücretsiz. Proje başına dakikada 600 bin mesaj. Android'de cihaz başına dakikada 240, saatte 5.000 mesaj. Katlanabilir (collapsible) mesajlarda cihaz başına 20'lik patlama, ardından 3 dakikada 1 | https://firebase.google.com/pricing, https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas |
| Firebase Authentication (Spark) | Ayda 50 bin aktif kullanıcı | https://firebase.google.com/pricing |
| Expo (Free) | Ayda 15 Android ve 15 iOS derlemesi, düşük öncelikli kuyruk (yoğun saatlerde 90 dakikayı aşan bekleme), derleme başına 45 dakika | https://expo.dev/pricing |

Uygulamaya etkileri:
- Workers'ın 50 alt istek sınırı nedeniyle tek bir ajan mesajı en fazla yaklaşık 48 cihaza push gönderebilir (1 istek OAuth belirteci için ayrılır). Tek kullanıcılı MVP için yeterli.
- D1'in 100 bağlı parametre sınırı nedeniyle `alindi` ucundaki 100 kimlik tek bir `json_each(?)` parametresiyle gönderilir.
