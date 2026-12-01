# 002. Firebase yalnızca push (FCM) ve giriş (Google) için

Durum: Kabul edildi (2026-12-01, kullanıcı onayı)

Android'de uygulama kapalıyken bildirim alabilmek için FCM'yi kullanıyoruz. FCM'nin bize getirdiği Firebase projesini kullanıcı girişi için de kullanıyoruz: Firebase Authentication üzerinden Google ile giriş. Firebase **Spark (ücretsiz) planında** kalır. Firestore, Cloud Functions ve Storage kullanılmaz; veri yalnızca D1'dedir.

Sunucu her kullanıcı isteğinde Firebase ID token'ını Google'ın açık anahtarlarıyla doğrular (`jose`). Ayrıca `email_verified` değerinin doğru olduğunu ve e-postanın `IZINLI_EPOSTA` ortam değişkeniyle eşleştiğini kontrol eder. Başka bir Google hesabı 403 alır.

## Değerlendirilen seçenekler
- **PC'de üretilen eşleştirme kodu:** Firebase Auth'a bağımlılığı kaldırırdı, ama her yeniden kurulumda bilgisayar gerekirdi. Reddedildi.
- **ntfy / UnifiedPush:** Google'a bağımlılığı kaldırırdı, ama telefona ayrı bir uygulama ve kalıcı bağlantı gerektirir. İleride seçenek olarak kalabilir.

## Sonuçlar
- Projeyi Blaze planına yükseltmek kart ister ve ücretlendirmeye açar. Kurulum belgesi bunu açıkça yasaklar.
- FCM gönderimi için servis hesabı JSON'u yalnızca Worker secret olarak tutulur, repoya girmez.
