# Mute: Görev dağılımı (MVP)

Hazırlayan: Ada. Tarih: 2026-12-01. Durum: Atlas ve Mira paralel başlayabilir.
Hazır olanlar (main): ADR 001-006, `docs/api.md` v1, `docs/veri-modeli.md` v1, `GLOSSARY.md`, `ortak/` şemaları, `sunucu/` iskeleti ve ilk göç, `arac/mute.mjs` iskeleti, `mobil/` Expo iskeleti, `.gitignore` ve pre-commit gizli bilgi kancası.

**Ortak kurallar**
- Sözleşme (`docs/api.md`, `docs/veri-modeli.md`, `ortak/src/`) değişecekse önce Ada'ya yazılır; sessizce değiştirilmez.
- TDD (superpowers:test-driven-development). Küçük commit, sık push. Commit mesajı `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` satırıyla biter.
- Deploy yok, hesap açma yok; bunlar kullanıcı adımıdır (aşağıda Kerberos listesi).
- Anahtarlar, `.dev.vars`, `google-services.json`, keystore asla commit'lenmez.

**Bilinen durum:** İskelet yazılırken bilgisayarda Node.js yoktu. `npm install`, lockfile, tsc, biome ve vitest **hiç çalışmadı**. Paket sürümleri elle yazıldı. İlk adım bu yüzden kurulum ve kontrolleri yeşile çekmek.

## Atlas: sunucu ve CLI

Bağlam: `docs/api.md`, `docs/veri-modeli.md`, `docs/kararlar/001, 002, 004, 005`, `ortak/src/`.

0. **Kurulum.**
   - `node --version` ile 20 veya üzeri olduğunu doğrula.
   - Kökte `npm install` çalıştır ve `package-lock.json` dosyasını commit'le. Ayrı bir commit olsun; Mira ile çakışmamak için bu adımı Atlas yapar.
   - `npm run lint`, `npm run typecheck` ve `npm test` yeşil olmalı; sürüm uyumsuzluklarını düzelt.
   - `git config core.hooksPath` değerinin `.githooks` olduğunu kontrol et.
1. **Erken risk denemesi ve doğrulama.**
   - claude.ai/code ortamından `*.workers.dev`'e HTTPS isteği atılabiliyor mu? Deploy olmadan denenemiyorsa Kerberos listesine "ilk deploy'dan hemen sonra dene" diye not düş ve şefe bildir.
   - Ücretsiz katman sınırlarını (Workers, D1, FCM, EAS) resmi sayfalardan doğrula ve ADR 001'e kaynakla ekle.
2. **sunucu/**
   - `kimlik.ts`: Bearer ayrımı. Önce `mute_yonetim_`, sonra `mute_`, en son Firebase.
     - Ajan anahtarı SHA-256 özetiyle aranır.
     - Yönetim anahtarı sabit zamanlı karşılaştırılır.
     - Firebase ID token `jose` ile doğrulanır: securetoken JWKS, `aud`/`iss` = `FIREBASE_PROJE_ID`, `email_verified`, `IZINLI_EPOSTA`.
   - `mesajlar.ts`:
     - Kayıt ve `istemci_id` ile tekrar koruması.
     - Karar kuralları: aynı sohbet, hedef `onay-gerekiyor` tipinde olmalı, ikinci karar 409.
     - Kuyruk, okundu işaretleme, sohbet özeti ve sıralaması.
   - `push.ts`:
     - FCM HTTP v1. Erişim belirteci RS256 JWT ile alınır ve `sistem_degerleri` içinde önbelleğe konur.
     - Kanal ve öncelik tablosu `api.md` Bölüm 5'tedir.
     - `ilerleme` için `tag` ve 10 dakika sınırı uygulanır.
     - `UNREGISTERED` dönen cihaz iptal edilir. Gönderim `waitUntil` ile yapılır.
   - Rotalar: `api.md` Bölüm 1-4'teki bütün uçlar. Doğrulama `ortak/` şemalarıyla yapılır, hata biçimi sözleşmedeki gibidir.
   - Testler: `@cloudflare/vitest-pool-workers` ile yerel D1 kullanılır. **Kabul kriteri 6** mutlaka test edilir: geçersiz veya iptal edilmiş anahtar reddedilir, bir ajan başka ajan adına yazamaz.
   - Bütçe: istek başına 10 ms CPU. JWT imzası ve doğrulaması Web Crypto ile yapılır.
3. **arac/mute.mjs**
   - `api.md` Bölüm 6'daki bütün komutlar ve çıkış kodları uygulanır. Bağımlılık eklenmez.
   - `gelen` iki adımda çalışır: önce yazdırır, sonra `alindi` işaretler.
   - `onay --bekle` 10 saniye aralıkla sorgular, üst sınırı 9 dakikadır.
   - Anahtar asla yazdırılmaz.
   - Vitest birim testleri yazılır; sunucu sahte `fetch` ile taklit edilir.
4. **Yerel uçtan uca deneme**
   - `wrangler dev` çalışırken `mute gonder` ve `mute gelen` denenir, kullanıcı uçları curl ile çağrılır.
   - Firebase olmadan deneyebilmek için yalnızca yerelde açılan bir test kısayolu eklenebilir. Kısayol bir ortam değişkeniyle açılır ve üretimde kesinlikle kapalıdır. Kerberos incelemesi için işaretlenir.

Bitince şefe rapor et.

## Mira: Android uygulaması

Bağlam: `docs/gereksinimler.md` (v3, Şef sohbeti dahil), `docs/api.md` (özellikle Bölüm 3 ve 5), `docs/kararlar/002, 003`, `ortak/src/`.

0. **Kurulum.**
   - Atlas'ın lockfile commit'ini `git pull` ile al. Lockfile henüz yoksa kökte `npm install` çalıştır, ama lockfile'ı Atlas'la çakışmayacak şekilde commit'le.
   - `mobil/` içinde `npx expo install --fix` çalıştır. Expo SDK'yı güncel kararlı sürüme eşitle; iskeletteki SDK 54 sürümleri elle yazıldı.
   - Metro'nun monorepo içinde `@mute/ortak` paketini çözdüğünü doğrula. typecheck ve lint yeşil olmalı.
1. **Bağımlılıklar** (öneri; gerekçesini yazarak değiştirebilirsin)
   - Google girişi için `@react-native-firebase/app`, `@react-native-firebase/auth` ve `@react-native-google-signin/google-signin`.
   - `expo-notifications`: kanalları oluşturur, FCM cihaz belirtecini alır (`getDevicePushTokenAsync`) ve bildirime dokunmayı yakalar.
   - Gezinme için expo-router veya React Navigation, karar senin.
   - Uygulama Expo Go ile değil, development build olarak çalışır.
2. **Ekranlar**
   - Google ile giriş ve çıkış. Çıkışta `DELETE /cihazlar/{id}` çağrılır.
   - Sohbet listesi: en üstte "Tümü" akışı, altında 8 sohbet (varsayılan sırada Şef ilk). Her sohbette okunmamış ve bekleyen sayaçları gösterilir.
   - Sohbet ekranı:
     - Eskiye doğru sayfalanır (`once`).
     - Mesajlar düz metindir. Kod blokları eş aralıklı yazıyla gösterilir, bağlantılar tıklanabilir.
     - Mesaj tipine göre görsel ayrım yapılır.
   - Kullanıcı mesajlarında "bekliyor" ya da "alındı" göstergesi bulunur.
   - `onay-gerekiyor` mesajlarında Onayla ve Reddet düğmeleri ile isteğe bağlı bir not alanı bulunur. Karar verildikten sonra düğmeler kilitlenir ve verilen karar gösterilir.
   - Mesaj gönderirken `istemci_id` olarak ULID üretilir. Ağ hatasında aynı `istemci_id` ile tekrar denenir.
   - Ekranda görünen sohbet için `POST /mesajlar/okundu` çağrılır.
3. **Bildirimler**
   - İlk açılışta üç kanal oluşturulur: `onemli` (yüksek önem), `normal` ve `sessiz` (düşük önem, sessiz; kabul kriteri 8).
   - Belirteç alınınca `POST /cihazlar` çağrılır.
   - Bildirime dokununca `mute://sohbet/<ajan>?mesaj=<id>` adresi açılır ve ilgili mesaj vurgulanır (kabul kriteri 2).
   - Uygulama ön plandayken `yeni_mesaj` veya `durum_degisti` verisi gelirse liste yenilenir. Açık sohbet ayrıca 15 saniyede bir yenilenir. WebSocket kullanılmaz.
   - Kullanıcıyı pil optimizasyonu muafiyeti ayarına götüren bir ekran veya bağlantı eklenir.
4. **Sunucu olmadan geliştirme**
   - Sunucu hazır olana kadar `ortak` şemalarına uyan sahte bir API katmanıyla çalışılır.
   - Gerçek API adresi `EXPO_PUBLIC_API_ADRESI` değişkeninden okunur.
   - `google-services.json` olmadan native derleme yapılamaz. Dosyayı kullanıcı sağlayacak.

Bitince şefe rapor et.

## Kerberos: `docs/kurulum.md` için kullanıcı adımları

1. Node.js LTS ve Android Studio kurulur (yerel derleme ve `adb` için).
2. Cloudflare hesabı açılır. **Free plan seçilir, kart girilmez.** Ardından:
   - `wrangler login`
   - `wrangler d1 create mute`; çıkan kimlik `sunucu/wrangler.toml` dosyasına yazılır.
   - Göçler uygulanır.
   - Şu secret'lar tanımlanır: `YONETIM_ANAHTARI`, `IZINLI_EPOSTA`, `FIREBASE_PROJE_ID`, `FCM_SERVIS_HESABI`.
3. Firebase projesi açılır. **Spark planında kalınır, Blaze'e geçilmez.** Ardından:
   - `com.mute.uygulama` paket adıyla Android uygulaması eklenir ve imza SHA-1 değeri girilir.
   - `google-services.json` dosyası `mobil/` klasörüne konur (git dışında kalır).
   - Authentication'da Google girişi açılır.
   - Servis hesabı anahtarı Worker secret'ı yapılır, sonra yerel kopyası silinir.
4. Expo hesabı açılır (Free plan). APK keystore'u yedeklenir.
5. `~/.mute/anahtarlar.json` oluşturulur ve `mute yonetim anahtar-uret <ajan>` ile 8 anahtar üretilir.
6. Bulut Claude için:
   - claude.ai/code ortam değişkenlerine `MUTE_SUNUCU` ve `MUTE_ANAHTAR` (yalnızca `bulut` anahtarı) eklenir.
   - Ağ erişiminde `workers.dev` alan adına izin verilir.
   - İlk deploy'dan hemen sonra erişim denenir.
7. Telefonda Mute pil optimizasyonundan muaf tutulur.
8. Kerberos inceleme konuları:
   - Oturum süresi ve telefon kaybında yapılacaklar.
   - Pre-commit kancasının kapsamı.
   - Yerel test kısayolunun üretimde kapalı olması.
   - APK imzalama ve güncelleme adımları.

## Sonraki adımlar
- **Saul ve şef:** Ajan talimatlarına eklenecek "Mute" bölümünü ve "ne zaman mesaj atılır" kuralını yazar (R6). Taslak `docs/mimari.md` Bölüm 4'te.
- **Murphy:** Atlas ve Mira bitince kabul kriterleri 1-9 için uçtan uca test yapar. 10 ms CPU sınırını ölçer.
