# 003. Mobil: React Native + Expo (yalnızca Android, APK)

Durum: Kabul edildi (2026-12-01, kullanıcı onayı)

Android uygulamasını Expo ile, TypeScript kullanarak yazıyoruz. Uygulama Expo Go'da değil, development build olarak çalışır; çünkü yerel Firebase modülleri gerekiyor. Dağıtım APK ile yapılır. Seçimin nedeni tek dil: `ortak/` paketindeki API tipleri ve şemaları sunucu, CLI ve mobil uygulama birlikte kullanır.

Canlı güncelleme için WebSocket kullanılmaz. Uygulama ekrandayken bir FCM veri mesajı gelirse liste yeniden çekilir. Açık sohbet ayrıca 15 saniyede bir sorgulanır.

## Değerlendirilen seçenekler
- **Kotlin + Jetpack Compose:** Teknik olarak eşit derecede sağlam, ama ikinci bir dil getirir ve tipler elle eşitlenmek zorunda kalır.

## Sonuçlar
- APK imza anahtarı (keystore) repo dışında tutulur ve yedeklenir.
- EAS Build'in ücretsiz kotası bittiğinde uygulama yerelde Gradle ile derlenir.
