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
