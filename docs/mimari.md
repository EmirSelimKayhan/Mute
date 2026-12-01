# Mute: Mimari önerisi

Sahibi: Ada (mimar). Tarih: 2026-12-01. Dayanak: `docs/gereksinimler.md` v2.
**Durum: Onaylandı (2026-12-01).** Kullanıcı Bölüm 10'daki dört sorunun hepsinde önerilen seçeneği seçti. Kararlar `docs/kararlar/001-006` altında ADR olarak kayıtlı. Bu belgenin API ve veri modeli bölümleri taslak niteliğindedir; bağlayıcı olanlar `docs/api.md` ve `docs/veri-modeli.md` dosyalarıdır.

## 1. Bir bakışta

```
 Terminal ajanları ─┐                         ┌─> FCM (Google) ──push──> Android uygulaması
 (mute CLI, Bash)   │   HTTPS + ajan anahtarı │                              │
                    ├──────────────> Cloudflare Worker (API) <───────────────┘
 Bulut Claude ──────┘                    │          HTTPS + Firebase ID token
 (aynı CLI veya curl)                    v
                                   Cloudflare D1 (SQLite)
```

- Tek bir HTTP API vardır. Ajanlar ve telefon aynı sunucuyla konuşur, yalnızca kimlik doğrulama yolları ayrıdır.
- Gönderen kimliği istek gövdesinden değil, **anahtardan** çıkarılır. Bir ajan başka ajan adına yazamaz (kabul kriteri 6).
- Kullanıcı mesajları ajan çalışmasa da kaybolmaz: `bekliyor` durumunda veritabanında durur, ajan bir sonraki çalışmasında çeker ve `alındı` yapar (R1).

## 2. Önerilen teknoloji yığını

| Katman | Öneri | Gerekçe | Ücretsiz katmanın sınırları |
|---|---|---|---|
| Backend | **Cloudflare Workers** + Hono (TypeScript) | Uyku ve soğuk başlatma sorunu yok (izolatlar milisaniyede açılır), bu yüzden 10 saniyelik bildirim kriteri güvende. Kredi kartı istemez. | Günde 100.000 istek, istek başına 10 ms CPU. Aşılırsa istekler hata döner; **otomatik ücretlendirme yok**. Bizim tahmini kullanımımız günde birkaç yüz istek. |
| Veritabanı | **Cloudflare D1** (SQLite) | Worker ile aynı hesapta, ek servis yok. İlişkisel, SQL ile sorgulanır, yedeği `wrangler d1 export` ile alınır. | Veritabanı başına 500 MB, günde 5 milyon satır okuma, 100.000 satır yazma. Aşılırsa sorgu reddedilir, ücret yok. Metin mesajlarıyla 500 MB yıllarca yeter. |
| Push | **Firebase Cloud Messaging (FCM)**, Spark (ücretsiz) planı | Android'de uygulama kapalıyken bildirim almanın standart ve güvenilir yolu. Worker, FCM HTTP v1 API'sine doğrudan çağrı yapar. | FCM ücretsiz ve kotası pratikte sınırsız. Spark planı kart istemez. **Risk:** projeyi yanlışlıkla Blaze planına yükseltmemek gerekir; Cloud Functions kullanmıyoruz, bu yüzden buna ihtiyaç yok. |
| Giriş | **Firebase Authentication** (Google ile giriş) + sunucuda e-posta izin listesi | FCM için zaten Firebase projesi var; ek servis gelmez. Yeniden kurulumda Google hesabıyla girip geçmişe dönmek kolay (kabul kriteri 7). | Google ile giriş Spark planında ücretsiz. (Telefon/SMS ile giriş ücretli, kullanmıyoruz.) |
| Mobil | **React Native + Expo** (TypeScript), development build, APK | Backend ile aynı dil; API tipleri ortak pakette paylaşılır. Bildirim kanalları, bildirime dokununca sohbete gitme gibi işler hazır kütüphanelerle çözülür. | EAS Build ücretsiz planında aylık sınırlı sayıda Android derlemesi var (düşük öncelikli kuyruk). Sınır aşılırsa bilgisayarda yerel derleme (`expo prebuild` + Gradle) ücretsizdir ve sınırsızdır. |
| Ajan aracı | **`mute` CLI** (bağımlılıksız Node.js betiği, repoda) | Ajanlar zaten Bash kullanıyor; ek yapılandırma gerekmez. Bulut Claude da aynı betiği çalıştırır. | Yok. |
| Barındırma | Cloudflare (`*.workers.dev` alt alan adı) | Alan adı satın almak gerekmez. | Yukarıdaki Workers sınırları. |

Tahmini aylık maliyet: **0 TL**. Hiçbir servis kredi kartı istemez ve sınır aşıldığında ücretlendirmez, durur. (Sınır değerleri 2026-12 itibarıyla Atlas tarafından kurulumdan önce resmi sayfalardan tekrar doğrulanacak ve ADR'ye kaynakla yazılacak; kabul kriteri 9.)

### Uyku ve 10 saniye kriteri (Saul'un notu)

Kabul kriteri 1, uygulama kapalıyken bildirimin 10 saniye içinde gelmesini istiyor. Bu süreyi üç halka belirler:

| Halka | Uyku riski | Beklenen süre |
|---|---|---|
| Sunucu (Worker) | **Yok.** Workers'ta sürekli çalışan bir süreç yoktur, bu yüzden uykuya geçen bir süreç de yoktur. Her istek için izolat milisaniyeler içinde açılır. Render ve Fly gibi "boşta kalınca uyuyan" ücretsiz katmanlarla en büyük fark budur. | < 1 sn |
| Veritabanı (D1) | **Yok.** Duraklatma yok; Supabase'teki "7 gün hareketsizlikte durma" sorunu D1'de bulunmaz. | < 0,5 sn |
| FCM'den telefona | Telefon Doze (derin uyku) modundaysa normal öncelikli mesajlar gecikebilir. Bu yüzden önemli türler **yüksek öncelikle** gönderilir; Android bu mesajlar için telefonu hemen uyandırır. | Genellikle 1-3 sn |

Sonuç: Önerilen yığında kriterle **çelişki yok** ve kriteri gevşetmek gerekmiyor. Kullanıcıya bu konuda soru sorulmuyor.

Kalan iki risk dürüstçe şöyle:
- FCM bir "en iyi çaba" servisidir ve süre garantisi vermez. Bazı üretici arayüzleri (ör. agresif pil tasarrufu olan Xiaomi, Huawei) uygulamayı kısıtlayabilir. Önlem olarak kurulum belgesinde "pil optimizasyonundan muaf tut" adımı yer alacak. Murphy kabul testini kullanıcının gerçek telefonunda, uygulama kapalı ve ekran kilitliyken yapacak.
- Seçim Supabase'e (Soru 1, ikinci seçenek) dönerse 7 günlük duraklatma riski ortaya çıkar. Duraklatılmış projede kriter 1 tutmaz. O durumda kriteri gevşetmek yerine dışarıdan zamanlanmış bir ping kurulması gerekir.

### Kredi kartı ve otomatik ücret denetimi (kabul kriteri 9)

| Servis | Kart istiyor mu? | Sınır aşılınca ne olur? |
|---|---|---|
| Cloudflare Workers + D1 (Free plan) | Hayır | İstekler veya sorgular hata döner, ücret alınmaz |
| Firebase (Spark planı: FCM + Auth) | Hayır | Spark planında ücretlendirme mümkün değil. Blaze'e geçiş için açıkça kart eklemek gerekir, bunu yapmıyoruz |
| Expo / EAS (Free plan) | Hayır | Derleme kotası biter, yerel derlemeye geçilir |
| GitHub (mevcut) | Hayır | Yok |

Kart isteyen veya kendiliğinden ücret alan hiçbir servis önerilmedi. Kurulumda yanlış bir tıklamayla ücretli plana geçilmemesi için Kerberos, hesap açma adımlarını `docs/kurulum.md`'de tek tek yazacak.

### Proje yapısı (onaydan sonra kurulacak)

```
mute/
  ortak/      API tipleri ve doğrulama şemaları (zod); sunucu, mobil ve CLI kullanır
  sunucu/     Cloudflare Worker (Hono), D1 göçleri (migrations)
  mobil/      Expo uygulaması
  arac/       mute CLI (tek dosya, bağımlılıksız .mjs)
  docs/
```

npm workspaces, TypeScript strict, Biome (lint + format), Vitest. Sorumluluk: `sunucu/` ve `arac/` Atlas, `mobil/` Mira, `ortak/` Ada (sözleşme sahibi).

## 3. Alternatif yığınlar

### A1. Supabase (Postgres + Auth + Edge Functions + Realtime) + FCM + Expo
- **Artıları:** Giriş, veritabanı ve canlı güncelleme hazır gelir. Postgres güçlüdür. Kart istemez.
- **Eksileri:** Ücretsiz projeler **7 gün hareketsiz kalınca duraklatılır** ve elle uyandırmak gerekir. Kullanıcı bir hafta tatile çıkarsa ilk mesaj kaybolmaz ama bildirim gelmez, sistem "bozuk" görünür. Bunu önlemek için dışarıdan zamanlanmış "ping" kurmak gerekir; bu da bir hileye dayanmak demek. Edge Functions'ta da hafif soğuk başlatma vardır.
- **Neden geride:** Mute'un tek değeri "bildirim kesin gelir" güvenidir. Duraklatma riski bu güveni zayıflatıyor. Workers'ta bu sorun yok.

### A2. Kotlin (Jetpack Compose) yerel Android uygulaması, backend aynı
- **Artıları:** Yalnızca Android hedeflendiği için en doğal ve en "sıkıcı" seçim. Firebase kütüphaneleri birinci sınıf. Üçüncü taraf derleme servisi gerekmez.
- **Eksileri:** Backend ve CLI TypeScript, mobil Kotlin olur. API tipleri iki dilde elle eşitlenir. Mira'nın web ve mobil için tek dil avantajı kaybolur; ileride web arayüzü (kapsam dışı ama olası) eklenirse kod paylaşımı olmaz.
- **Neden geride:** Teknik olarak eşit derecede sağlam; fark ekip verimliliği ve tek dil. Kullanıcı tercih ederse sorun değil (bkz. Soru 2).

### Elenenler (kısaca)
- **Firebase tek başına (Firestore + Cloud Functions):** Cloud Functions Blaze planı, yani kredi kartı ister. Functions olmadan push göndermek için FCM servis hesabı anahtarını ajanlara vermek gerekir; bu da ajan başına kimliği bozar.
- **Render / Railway / Fly.io ücretsiz katmanları:** Render 15 dakikada uyur, uyanması 30-60 saniye sürer (10 saniye kriteri bozulur); ücretsiz Postgres 30 günde silinir. Diğerleri kart istiyor veya ücretsiz katmanı kaldırdı.
- **ntfy / UnifiedPush (FCM yerine):** Google'a bağımlılığı kaldırır ama telefonda ayrı bir uygulama ve kalıcı bağlantı ister; pil ve güvenilirlik FCM'nin gerisinde. İleride seçenek olarak tutulabilir.

## 4. Ajanların mesaj gönderip alması

### Seçim: CLI (altında düz HTTP)

| Yol | Artı | Eksi |
|---|---|---|
| **CLI (`mute`)** (öneri) | Bash ile her yerde çalışır, alt ajanlarda ek yapılandırma yok, Bulut Claude da aynı komutu kullanır, talimata tek satırla eklenir. | Araç tanımı değil, komut; ajan yanlış bayrak yazabilir (yardım metni ve net hata mesajlarıyla çözülür). |
| HTTP (curl) | Sıfır araç. | Ajan her seferinde anahtarı komut satırına yazar; anahtarın günlüğe düşme riski yüksek. Yalnızca yedek yol. |
| MCP aracı | Tipli araç, güzel deneyim. | Alt ajanlar ana oturumun MCP sunucularını paylaşır; ajan başına kimlik ayrımı zorlaşır. Bulut Claude'da kurulumu ayrı iş. MVP sonrası, CLI'nin üstüne ince bir katman olarak eklenebilir. |

### Komutlar

```
mute gonder --ben ada --tur tamamlandi "Mimari taslak hazır: docs/mimari.md"
mute gelen  --ben ada                    # bekleyen mesajları yazdırır, sonra "alındı" yapar
mute onay   --ben ada --bekle 9m "Supabase yerine Workers seçilsin mi?"
                                         # gönderir, cevabı 10 sn aralıkla 9 dk bekler
mute ozet                                # (şef) hangi ajana kaç bekleyen mesaj var
mute yonetim anahtar-uret ada            # yeni anahtar üretir, yerel dosyaya yazar, eskisini iptal eder
mute yonetim anahtar-iptal ada
mute yonetim cihaz-iptal <cihaz-id>
```

- `mute gelen` iki adımda çalışır: önce mesajları çeker ve ekrana yazar, **yazdıktan sonra** `alındı` onayını gönderir. Betik arada çökerse mesaj `bekliyor` kalır; mesaj kaybolmaz.
- CLI anahtarı hiçbir zaman ekrana, hata mesajına veya komut satırı argümanına yazmaz.

### Ajan talimatlarına eklenecek bölüm (taslak)

Her ajanın `~/.claude/agents/<ad>.md` dosyasına ve proje `CLAUDE.md`'sine kısa bir "Mute" bölümü eklenir:

1. **Görev başında** `mute gelen --ben <ad>` çalıştır; gelen mesaj varsa göreve başlamadan önce dikkate al.
2. Kullanıcıya **yalnızca** şu durumlarda mesaj at: görev bitti (`tamamlandi`), kullanıcıdan bilgi gerekiyor (`soru`), büyük karar onayı gerekiyor (`onay-gerekiyor`), iş durdu (`hata`). `ilerleme` görev başına en fazla bir-iki kez. (Kesin kuralı Saul ve şef yazacak, R6.)
3. Onay gerekiyorsa `mute onay --bekle 9m`. Süre dolarsa şefe "onay bekleniyor, mesaj <id>" diye raporla ve dur; cevap kuyrukta bekler.
4. Anahtarı asla yazdırma, dosyaya kopyalama veya commit'leme.

Bash aracının en fazla 10 dakikalık zaman aşımı olduğu için bekleme üst sınırı 9 dakikadır.

### Anahtarlar nerede durur (R3)

- **Ajan başına ayrı anahtar.** Biçim: `mute_<ajan>_<32 bayt rastgele, base64url>`. Sunucu yalnızca SHA-256 özetini saklar; düz anahtar bir kez, üretilirken görülür.
- **Terminal:** `%USERPROFILE%\.mute\anahtarlar.json`, repo dışında, Windows dosya izni yalnızca kullanıcıya açık. Ortam değişkeni yerine dosya önerilir; ortam değişkenleri alt süreçlere sızar ve hata ayıklama çıktılarına daha kolay düşer.
- **Yönetim anahtarı** (anahtar üretme ve iptal için): Worker'a `wrangler secret` ile verilir, kopyası yalnızca aynı yerel dosyada durur. Telefonda yönetim ekranı MVP'de yok.
- **Bulut Claude:** Anahtar claude.ai/code ortam ayarlarındaki ortam değişkenine (`MUTE_ANAHTAR`, `MUTE_SUNUCU`) girilir, repoya hiç girmez. Bu anahtar yalnızca `bulut` kimliğine bağlıdır: kendi sohbetine yazar, kendi gelen kutusunu okur, başka hiçbir yetkisi yoktur. Sızarsa zarar sınırlıdır ve `mute yonetim anahtar-iptal bulut` ile tek komutla iptal edilir.
- **Sızıntıya karşı ağ:** `.gitignore`'a `.mute/` ve `.env*`; repoya `mute_` önekini arayan basit bir pre-commit kancası (Kerberos inceleyecek).
- **Dürüst bir not:** Aynı bilgisayarda aynı Windows kullanıcısıyla çalışan ajanlar teknik olarak birbirlerinin anahtar dosyasını okuyabilir. Ajan başına anahtar burada yanlış atfı önler ve ajan bazında iptal sağlar; gerçek güvenlik sınırı **bilgisayar ile bulut arasındadır**. Kabul kriteri 6 API seviyesinde sağlanır.
- **Doğrulanacak risk:** claude.ai/code ortamının ağ erişimi varsayılan olarak bazı alan adlarıyla sınırlı olabilir. Kurulumun ilk adımı, bulut ortamından `*.workers.dev` adresine istek atılabildiğini denemek olmalı (Atlas, yarım saatlik bir deneme).

## 5. Kullanıcı girişi (R2)

- Uygulama açılışta "Google ile giriş" ister (Firebase Auth). Sunucu her istekte Firebase ID token'ını Google'ın açık anahtarlarıyla doğrular ve e-postanın **izin listesinde** (Worker ortam değişkeni, tek adres) ve doğrulanmış olduğunu kontrol eder. Başka hiçbir Google hesabı veri göremez.
- ID token 1 saat geçerli, Firebase SDK yeniler; kullanıcı tekrar giriş yapmaz.
- **Telefon kaybolursa:** `mute yonetim cihaz-iptal` ile push gönderimi kesilir; Firebase konsolundan oturum yenileme belirteçleri iptal edilir (veya Google şifresi değiştirilir). Kerberos ayrıntıyı belirleyecek.
- **Yeniden kurulum:** Google ile giriş yapılır, cihaz yeni FCM belirteciyle kaydolur, geçmiş sunucudan gelir (kabul kriteri 7).
- Alternatif (Soru 3): bilgisayarda `mute yonetim eslestir` ile tek kullanımlık 8 haneli kod üretip uygulamaya girmek. Firebase Auth bağımlılığı kalkar ama her yeniden kurulumda bilgisayar gerekir.

## 6. Veri modeli (üst düzey)

```
ajanlar
  id            TEXT PK     saul | ada | mira | atlas | murphy | kerberos | bulut | sef
  gorunen_ad    TEXT
  aktif         INTEGER

ajan_anahtarlari
  id            TEXT PK
  ajan_id       TEXT FK -> ajanlar
  ozet          TEXT UNIQUE   SHA-256(anahtar)
  onek          TEXT          görüntüleme için ilk 8 karakter
  olusturma, son_kullanim, iptal_zamani   (iptal_zamani dolu ise geçersiz)

mesajlar
  id            TEXT PK       ULID (zamana göre sıralanır, sayfalamada imleç olur)
  ajan_id       TEXT FK       hangi sohbet
  yon           TEXT          ajandan | kullanicidan
  tur           TEXT          ajandan: bilgi | ilerleme | tamamlandi | soru | onay-gerekiyor | hata
                              kullanicidan: metin | onay | red
  metin         TEXT          düz metin (onay/red için not, boş olabilir)
  yanit_id      TEXT FK NULL  hangi mesaja cevap (onay/red için zorunlu)
  istemci_id    TEXT NULL     tekrar denemelerde çift kaydı önler; (ajan_id, yon, istemci_id) UNIQUE
  olusturma     TEXT
  alinma        TEXT NULL     kullanıcı mesajını ajan aldığında (NULL = bekliyor)
  okunma        TEXT NULL     ajan mesajını kullanıcı okuduğunda (okunmamış sayaçları)

cihazlar
  id            TEXT PK
  fcm_belirteci TEXT UNIQUE
  olusturma, son_gorulme, iptal_zamani

sistem_degerleri  (anahtar-değer)  ör. önbelleğe alınmış FCM erişim belirteci
```

Notlar:
- Teslim durumu ayrı tablo değil, `alinma` sütunudur: `NULL` bekliyor, dolu alındı.
- Onay mesajının kararı, ona `yanit_id` ile bağlı ilk `onay` veya `red` mesajından türetilir; ikinci kez karar verilemez (sunucu 409 döner).
- **Otomatik uyandırma kapısı:** `alinma IS NULL` olan kullanıcı mesajları zaten "işlenmeyi bekleyen iş" kuyruğudur. İleride bir uyandırıcı (bilgisayarda çalışan küçük bir servis ya da zamanlanmış bir görev) bu kuyruğu okuyup ilgili ajanı `claude -p` ile başlatabilir. Bunun için şemada veya API'de değişiklik gerekmez; yalnızca yeni bir okuyucu eklenir.

## 7. API sözleşmesi (taslak)

Taban: `https://<ad>.workers.dev/v1`. Gövde JSON. Hatalar `{ "hata": { "kod": "...", "mesaj": "..." } }`.

### Ajan uçları (`Authorization: Bearer mute_<ajan>_...`)

| Yöntem ve yol | Gövde / parametre | Yanıt |
|---|---|---|
| `POST /ajan/mesajlar` | `{ tur, metin, istemci_id? }` | `201 { id, olusturma }`. Gönderen anahtardan belirlenir. Sonrasında push gönderilir. |
| `GET /ajan/gelen` | `?yanit_id=` (isteğe bağlı, onay beklerken) | `200 { mesajlar: [...] }`: bu ajana gelmiş `bekliyor` durumundaki kullanıcı mesajları. Durum değiştirmez. |
| `POST /ajan/gelen/alindi` | `{ idler: [...] }` | `204`. Mesajları `alındı` yapar, telefona sessiz yenileme sinyali gider. |
| `GET /ajan/ozet` | (yalnızca `sef` veya yönetim anahtarı) | `200 { bekleyen: { ada: 2, murphy: 1 } }` |

### Kullanıcı uçları (`Authorization: Bearer <Firebase ID token>`)

| Yöntem ve yol | Gövde / parametre | Yanıt |
|---|---|---|
| `GET /sohbetler` | | Her ajan için son mesaj, okunmamış sayısı, bekleyen sayısı; toplam okunmamış. |
| `GET /mesajlar` | `?ajan=ada` (yoksa "Tümü"), `?once=<id>`, `?limit=50` | Sayfalanmış mesajlar, yeniden eskiye. |
| `POST /mesajlar` | `{ ajan, tur: metin\|onay\|red, metin, yanit_id?, istemci_id }` | `201`, durum `bekliyor`. |
| `POST /mesajlar/okundu` | `{ ajan, son_id }` | `204`. Sayaçları sıfırlar. |
| `POST /cihazlar` | `{ fcm_belirteci }` | `201 { id }`. Aynı belirteç tekrar gelirse günceller. |

### Yönetim uçları (`Authorization: Bearer <yönetim anahtarı>`, yalnızca CLI)
`POST /yonetim/ajanlar/{id}/anahtar` (yenisini üretir, eskisini iptal eder, düz anahtarı bir kez döner), `DELETE /yonetim/ajanlar/{id}/anahtar`, `DELETE /yonetim/cihazlar/{id}`.

### Push kuralları
- Worker mesajı kaydeder, yanıtı döner, push'u `waitUntil` ile arka planda gönderir.
- Android bildirim kanalları: `onemli` (yüksek önem, sesli: `onay-gerekiyor`, `soru`, `hata`), `normal` (`bilgi`, `tamamlandi`), `sessiz` (düşük önem, ses yok: `ilerleme`; kabul kriteri 8).
- `onemli` kanal mesajları FCM'e yüksek öncelikle gider (Doze modunda da hemen düşer).
- Aynı ajanın `ilerleme` bildirimleri aynı etiketle gönderilir, yenisi eskisinin yerini alır (bildirim çekmecesi dolmaz).
- Veride `ajan_id` ve `mesaj_id` vardır; dokununca ilgili sohbet açılır, mesaj vurgulanır.
- Uygulama ön plandayken canlı güncelleme için WebSocket kullanmıyoruz: FCM veri mesajı gelince liste yenilenir, ayrıca açık sohbette 15 saniyede bir sorgulanır. Basit ve ücretsiz katmanda rahat.

## 8. Risklere yanıtlar

### R1. Ajan çalışmıyorken yazılan mesaj
- **Ne zaman kontrol edilir:** Görev başında (`mute gelen`, talimatta zorunlu adım) ve onay beklerken (`mute onay --bekle`). Görev ortasında belirli aralıklarla kontrol yok; ajan talimatlarını karmaşıklaştırır, getirisi düşük.
- **Onay bekleme:** CLI 10 saniyede bir sorar, en fazla 9 dakika (Bash zaman aşımı sınırı). Süre dolarsa ajan şefe "onay bekleniyor" diye döner ve biter. Cevap kuyrukta kalır, şef ajanı yeniden başlattığında ajan görev başında onu okur.
- **Hiç oturum açık değilken:** Mesaj, yazıldığı ajanın kuyruğunda kalır, kimseye yönlendirilmez (öngörülebilir olsun diye). Şef, her oturum başında `mute ozet` ile bekleyen mesajları görür ve hangi ajanı başlatacağına karar verir. Kullanıcının belirli bir ajana değil "genel" bir şey yazabilmesi için bir **Şef sohbeti** eklenmesini öneriyorum (Soru 4).
- **Otomatik uyandırma:** Teknik olarak mümkün. Bilgisayarda çalışan küçük bir servis kuyruğu dinleyip `claude -p --agent <ad>` gibi başsız bir oturum başlatabilir. Ek para maliyeti yok (kullanıcının mevcut Claude aboneliği kullanılır) ama bilgisayarın açık olması ve kullanım kotası tüketimi gerekir. Mimari bunu engellemiyor (bkz. Bölüm 6 notu).

### R2. Kimlik doğrulama
Firebase Auth ile Google girişi, sunucuda tek e-postalık izin listesi. Telefon kaybında cihaz ve oturum iptali. Ayrıntı Bölüm 5'te. Kerberos inceleyecek.

### R3. Ajan anahtarları
Ajan başına anahtar, sunucuda yalnızca özet, yerelde repo dışı dosya, bulutta ortam değişkeni, tek komutla iptal ve yenileme. Ayrıntı Bölüm 4'te. Bulut ağ erişimi ilk iş olarak denenecek.

### R4. Push ve dağıtım
- Push: FCM (ücretsiz, dış servis; kullanıcı onayı gerekiyor, Soru 1).
- APK: Expo/EAS ile `preview` profilinde APK üretilir veya yerelde Gradle ile derlenir. İmza anahtarı (keystore) repo dışında saklanır ve **yedeklenir**; kaybolursa güncelleme kurulamaz, uygulama silinip yeniden kurulmak zorunda kalır (geçmiş sunucuda olduğu için veri kaybı olmaz).
- Kurulum ve güncelleme: APK dosyası telefona aktarılır (USB ile `adb install -r` veya dosya paylaşımı), "bilinmeyen kaynaklardan yükleme" izni verilir. Adımlar Kerberos tarafından `docs/kurulum.md`'ye yazılacak.

### R5. Maliyet
Bölüm 2'deki tabloda her servis ücretsiz, kartsız ve aşımda durur. Workers uyumadığı için 10 saniyelik kriterle **çelişki yok**; Saul'a eskalasyon gerekmiyor. İzlenecek tek teknik sınır, Workers'ın istek başına 10 ms CPU sınırı: FCM için RS256 imzası ve token doğrulama Web Crypto ile yapılır, FCM erişim belirteci 1 saat önbelleğe alınır. Murphy bunu ölçecek.

### R6. Mesaj gürültüsü
Ürün kuralı Saul ve şefte. Teknik destek olarak:
- `ilerleme` sessiz kanalda ve aynı ajan için tek bildirimde birleşir.
- Sunucu, ajan başına `ilerleme` mesajlarında sınır uygular (ör. 10 dakikada bir push). Fazlası kaydedilir ama push gönderilmez.
- Bildirimler ajan bazında gruplanır.

## 9. İş bölümü (onaydan sonra)

| Parça | Sahibi |
|---|---|
| ADR'ler, `docs/api.md`, `docs/veri-modeli.md`, `ortak/` tipleri, repo iskeleti | Ada |
| Bulut ağ erişimi denemesi, Worker, D1 göçleri, FCM gönderimi, `mute` CLI | Atlas |
| Expo uygulaması: giriş, sohbet listesi, "Tümü", sohbet, onay düğmeleri, bildirim kanalları, derin bağlantı | Mira |
| Ajan talimatlarındaki "Mute" bölümü, mesaj atma kuralı | Saul + şef |
| Uçtan uca test (kabul kriterleri 1-9), CPU sınırı ölçümü | Murphy |
| Anahtar ve oturum incelemesi, pre-commit kancası, APK imzası, `docs/kurulum.md` | Kerberos |

## 10. Kullanıcının onaylaması gereken kararlar

> Hepsi 2026-12-01'de önerilen seçenekle onaylandı (S4 dahil: Şef sohbeti eklenir).

1. **Backend ve barındırma hangisi olsun?**
   - (Önerilen) Cloudflare Workers + D1, push için Firebase (FCM + Google girişi). Uyumaz, kart istemez.
   - Supabase + FCM. Hazır özellikler fazla ama 7 gün hareketsizlikte duraklar.
2. **Android uygulaması hangi teknolojiyle yazılsın?**
   - (Önerilen) React Native + Expo (TypeScript): backend ile tek dil, ortak tipler.
   - Kotlin + Jetpack Compose: yerel Android, en doğal seçim ama ikinci bir dil.
3. **Uygulamaya nasıl giriş yapılsın?**
   - (Önerilen) Google ile giriş, yalnızca senin e-postana izin verilir.
   - Bilgisayardan üretilen tek kullanımlık eşleştirme kodu (her yeniden kurulumda bilgisayar gerekir).
4. **Belirli bir ajana değil, genel bir mesaj yazmak için "Şef" sohbeti eklensin mi?**
   - (Önerilen) Evet: Şef sohbeti eklensin; şef oturum başında bu mesajları ve tüm bekleyenlerin özetini okur.
   - Hayır: yalnızca 7 ajan sohbeti olsun (kapsam değişmez).
