# Mute: Veri modeli

Sahibi: Ada. Durum: v1, bağlayıcı (2026-12-01). Değişiklikler Ada üzerinden yapılır ve Atlas ile Mira'ya bildirilir.
Veritabanı: Cloudflare D1 (SQLite). Göçler `sunucu/migrations/` altında. İlk göç `0001_ilk.sql` bu belgeyle birebir uyumludur.

## Genel kurallar

- **Kimlikler:** Ajan dışındaki tüm kimlikler ULID'dir (26 karakter, Crockford base32). ULID'ler zamana göre sıralanır; bu yüzden sayfalamada imleç olarak kullanılırlar.
- **Zamanlar:** ISO 8601 biçiminde, UTC, milisaniyeli metin: `2026-12-01T10:15:30.123Z`. Metin olarak sıralandıklarında zaman sırası doğru çıkar.
- **Ajan kimlikleri:** Sabit küçük harfli ASCII değerlerdir: `saul`, `ada`, `mira`, `atlas`, `murphy`, `kerberos`, `bulut`, `sef`.
- **Mesaj tipleri:** ASCII yazılır. Gereksinimlerdeki "tamamlandı" ifadesi kodda `tamamlandi` olarak geçer.
- **Silme yok:** Mesajlar silinmez ve düzenlenmez (MVP kapsamı). Anahtarlar ve cihazlar silinmez, `iptal` zamanı doldurularak geçersiz kılınır.

## Tablolar

### ajanlar
Sabit listedir, göç sırasında doldurulur.

| Sütun | Tip | Kural |
|---|---|---|
| `id` | TEXT PK | Yukarıdaki sekiz değerden biri |
| `gorunen_ad` | TEXT NOT NULL | Saul, Ada, Mira, Atlas, Murphy, Kerberos, Bulut Claude, Şef |
| `sira` | INTEGER NOT NULL | Sohbet listesindeki varsayılan sıra (sef en üstte, 0) |

### ajan_anahtarlari

| Sütun | Tip | Kural |
|---|---|---|
| `id` | TEXT PK | ULID |
| `ajan_id` | TEXT NOT NULL FK → ajanlar | |
| `ozet` | TEXT NOT NULL UNIQUE | Anahtarın SHA-256 özeti, onaltılık (hex) |
| `onek` | TEXT NOT NULL | Görüntüleme için anahtarın ilk 12 karakteri (ör. `mute_ada_x7Q`) |
| `olusturma` | TEXT NOT NULL | |
| `son_kullanim` | TEXT NULL | En fazla dakikada bir güncellenir (yazma kotasını korumak için) |
| `iptal` | TEXT NULL | Doluysa anahtar geçersizdir |

Bir ajanın aynı anda en fazla bir geçerli anahtarı olabilir. Bu, kısmi benzersiz indeksle zorlanır: `UNIQUE (ajan_id) WHERE iptal IS NULL`.

### mesajlar

| Sütun | Tip | Kural |
|---|---|---|
| `id` | TEXT PK | ULID |
| `ajan_id` | TEXT NOT NULL FK → ajanlar | Mesajın ait olduğu sohbet |
| `yon` | TEXT NOT NULL | `ajandan` veya `kullanicidan` |
| `tip` | TEXT NOT NULL | Yön `ajandan` ise: `bilgi`, `ilerleme`, `tamamlandi`, `soru`, `onay-gerekiyor`, `hata`. Yön `kullanicidan` ise: `metin`, `onay`, `red` |
| `metin` | TEXT NOT NULL | En fazla 8000 karakter. Düz metin. Yalnızca `onay` ve `red` tiplerinde boş olabilir (bu durumda not yoktur) |
| `yanit_id` | TEXT NULL FK → mesajlar | Hangi mesaja cevap verildiği. Kuralları aşağıda |
| `istemci_id` | TEXT NULL | İsteği gönderenin ürettiği kimlik; tekrar denemelerde çift kaydı önler |
| `olusturma` | TEXT NOT NULL | |
| `alinma` | TEXT NULL | Yalnızca `kullanicidan` mesajlarda anlamlıdır. NULL ise **bekliyor**, doluysa **alındı** |
| `okunma` | TEXT NULL | Yalnızca `ajandan` mesajlarda anlamlıdır. NULL ise kullanıcı mesajı henüz okumamıştır |

Kurallar (veritabanı CHECK kısıtları ve sunucu doğrulaması birlikte uygular):
- Yön ile tip uyumlu olmalıdır (CHECK).
- `onay` ve `red` tipinde `yanit_id` zorunludur. Gösterdiği mesaj **aynı sohbette** olmalı ve tipi `onay-gerekiyor` olmalıdır (sunucu kontrol eder).
- Bir onay isteğine en fazla bir karar verilebilir: `UNIQUE (yanit_id) WHERE tip IN ('onay','red')`. İkinci karar 409 hatası alır.
- `metin` tipinde `yanit_id` isteğe bağlıdır; aynı sohbetteki bir ajan mesajını göstermelidir. Ajan mesajlarında da `yanit_id` isteğe bağlıdır; aynı sohbetteki bir kullanıcı mesajını göstermelidir.
- `istemci_id` benzersizdir: `UNIQUE (ajan_id, yon, istemci_id) WHERE istemci_id IS NOT NULL`. Aynı `istemci_id` ile gelen ikinci istek yeni kayıt oluşturmaz, mevcut kaydı döndürür.

Türetilen bilgiler (ayrı sütun olarak tutulmaz):
- **Kuyruk:** `yon = 'kullanicidan' AND alinma IS NULL` koşulunu sağlayan mesajlar.
- **Okunmamış sayısı:** `yon = 'ajandan' AND okunma IS NULL` koşulunu sağlayan mesajlar.
- **Onay isteğinin kararı:** `yanit_id` değeri o isteği gösteren `onay` veya `red` mesajı.

### cihazlar

| Sütun | Tip | Kural |
|---|---|---|
| `id` | TEXT PK | ULID |
| `fcm_belirteci` | TEXT NOT NULL UNIQUE | |
| `olusturma` | TEXT NOT NULL | |
| `son_gorulme` | TEXT NOT NULL | Cihaz her kaydolduğunda güncellenir |
| `iptal` | TEXT NULL | Doluysa cihaza push gönderilmez. FCM `UNREGISTERED` hatası dönerse sunucu bu alanı kendisi doldurur |

### sistem_degerleri
Sunucunun kendi iç durumunu tuttuğu anahtar-değer tablosu.

| Sütun | Tip | Kural |
|---|---|---|
| `anahtar` | TEXT PK | ör. `fcm_erisim_belirteci`, `son_ilerleme_push:ada` |
| `deger` | TEXT NOT NULL | |
| `gecerlilik_sonu` | TEXT NULL | |

## İndeksler

- `mesajlar (ajan_id, id)`: sohbet sayfalaması için.
- `mesajlar (ajan_id) WHERE yon='kullanicidan' AND alinma IS NULL`: kuyruğu sorgulamak için.
- `mesajlar (ajan_id) WHERE yon='ajandan' AND okunma IS NULL`: okunmamış sayaçları için.
- "Tümü" akışında birincil anahtar (`id`) kullanılır; ULID zaten zamana göre sıralıdır.

## Gizli bilgiler (veritabanında değil)

| Ad | Nerede |
|---|---|
| `FCM_SERVIS_HESABI` (JSON) | Worker secret |
| `YONETIM_ANAHTARI` | Worker secret ve kullanıcının `%USERPROFILE%\.mute\anahtarlar.json` dosyası |
| `IZINLI_EPOSTA`, `FIREBASE_PROJE_ID` | Worker ortam değişkeni (gizli değil, ama repoya kişisel e-posta girmemesi için secret olarak verilir) |
| Ajan anahtarları (düz hâli) | Yalnızca `anahtarlar.json` dosyası ve Bulut Claude ortam değişkenleri |
