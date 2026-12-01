# Test raporu: uçtan uca kabul testleri ve CPU ölçümü

Hazırlayan: Murphy (test ve kalite). Tarih: 2026-12-01. Kaynak: `docs/gereksinimler.md` Bölüm 6.

## Nasıl çalıştırıldı

- Sunucu: `sunucu/` altında yerel D1 göçü (`wrangler d1 migrations apply mute --local --persist-to <geçici klasör>`), sonra `npx wrangler dev --persist-to <geçici klasör> --port 8799 --ip 127.0.0.1`. Gerçek Worker kodu, gerçek yerel D1. Taklit yok.
- İstemci: gerçek `arac/mute.mjs` CLI'si, ayrı süreçte. `USERPROFILE`/`HOME` geçici klasöre çevrildi, gerçek `~/.mute`'a dokunulmadı.
- Kimlik: yerel test kullanıcısı (`YEREL_TEST_KULLANICI`) ve CLI ile üretilen 8 ajan anahtarı. Gizli değerler yazdırılmadı.
- Yerelde FCM yok: push yolu çalışıyor ama bildirim gerçekten gönderilmiyor. Telefon gerektiren adımlar aşağıda "Cihazda denenmeli" bölümünde.
- Dosyalar: `e2e/kabul.e2e.mjs` (`node --test e2e/kabul.e2e.mjs`), `e2e/cpu-olcum.mjs` (`node e2e/cpu-olcum.mjs`; uçtan uca kısım için `MUTE_E2E_SUNUCU` ve `MUTE_E2E_AJAN_ANAHTARI`).

## Sonuç: 35 testten 33'ü geçti, 2'si kaldı

Son çalıştırma (aynı veritabanında üçüncü kez çalıştırıldı, böylece tekrar çalıştırılabilirlik de denendi):

```
ℹ tests 35
ℹ suites 9
ℹ pass 33
ℹ fail 2
ℹ duration_ms 39072.15
✖ --bekle 1h reddedilmeli (çıkış 1), sessizce 9 dakika beklememeli (15016.0533ms)
✖ --bekle 5s en az bir kez sorgulamadan 'süre doldu' dememeli (136.5817ms)
```

Kalan iki test gerçek CLI hataları (B2, B3). Atlas'ın düzeltmelerinden sonra (`feature/atlas-duzeltmeler`, 2026-12-01) yerel wrangler dev ile tekrar: 35/35 geçti; Murphy'nın yeniden testi bekleniyor. Çalışma sırasında testin kendisinde iki hata buldum ve düzelttim:
- `--bekle 1h` testi zaman aşımında CLI sürecini öldürmüyordu. Bu yüzden `node --test` 9 dakika bekledi (ilk çalıştırma 322 sn sürdü). Artık süreç öldürülüyor.
- K3, `bekleyen` sayısının tam 1 olmasını bekliyordu. Aynı veritabanında ikinci kez çalıştırınca önceki çalıştırmadan kalan mesajlar yüzünden kaldı (3 !== 1). Artık sayı çalıştırma öncesine göre karşılaştırılıyor.

### Kabul kriterleri (sunucu ve CLI tarafı)

| # | Kriter | Sonuç | Kanıt (test adı) |
|---|---|---|---|
| 1 | Ajan tek çağrıyla `onay-gerekiyor` gönderir | Geçti (bildirim kısmı cihazda) | K1: tek CLI çağrısı, çıkış 0, ULID yazdırılır, kayıt `onay-gerekiyor`/`ajandan`/karar yok; `--bekle 30s` kararı bekler |
| 2 | Bildirime dokununca sohbet açılır, mesaj öne çıkar | Sunucu tarafı geçti | K2: sohbet listesinde son mesaj bu onay isteği, okunmamış ≥ 1. Dokunma ve vurgulama cihazda denenmeli |
| 3 | Reddet + not, mesaj `bekliyor` | Geçti | K3: 201, `alinma: null`, onay isteğinde `karar.tip = red`, `bekleyen` +1 |
| 4 | Ajan cevabı çeker, `alındı` olur | Geçti | K4: `mute gelen` notu ve `(red -> …)` satırını yazdırır, sonra `alinma` dolu, `bekleyen` 0, ikinci çağrıda "Bekleyen mesaj yok" |
| 5 | Bulut Claude aynı yolla gönderir | Geçti | `MUTE_SUNUCU` + `MUTE_ANAHTAR` ile `--ben` olmadan gönderim bulut sohbetine düşer; `--ben mira` çıkış 2; anahtar yazdırılmaz |
| 6 | Geçersiz/iptal anahtar reddedilir, başkası adına gönderilemez | Geçti | Bilinmeyen anahtar 401 `kimlik_yok`; önek değişimi 401; gövdede `ajan: ada` yazan mira mesajı mira sohbetine düşer; yanlış uç 403; yenilenen eski anahtar 401; iptal sonrası CLI çıkış 2 ve hata mesajında yalnızca önek |
| 7 | Yeniden kurulumda geçmiş eksiksiz | Sunucu tarafı geçti | 3'erli sayfalama tek seferlik listeyle aynı, tekrar yok, ULID sırası yeniden eskiye. Yeniden kurulum cihazda denenmeli |
| 8 | `ilerleme` sesli bildirim üretmez | Sunucu tarafı geçti | `ilerleme` mesajları 201 ile kaydedilir. Sessiz kanal cihazda denenmeli |
| 9 | Şef sohbeti: bekliyor -> alındı, en üstte | Sunucu tarafı geçti | Şef'e yazılan mesaj bekliyor; `mute ozet --ben sef --json` 8 ajanı listeler; `mute gelen --ben sef` sonrası alındı; sohbet listesi 8 öğe ve son mesaja göre sıralı. "En üstte sabit" mobil katmanda, cihazda denenmeli |
| 10 | Aylık maliyet sıfır | Bu testlerin kapsamı dışında | Belge denetimi (`docs/kararlar/`). CPU sınırı aşağıda |

### Ek kurallar (hepsi geçti)

Başka sohbetin onay isteğine, onay isteği olmayan mesaja ve olmayan mesaja karar verilirse 400. İkinci karar 409 `karar_zaten_verildi`. Aynı `istemci_id` tekrarı 200 ve aynı kayıt. Eşzamanlı iki farklı karardan biri 201, öbürü 409 (çift dokunuş). Aynı `istemci_id` ile eşzamanlı 3 ajan isteği tek kayıt üretir (201/200/200). Farklı ajanlarda aynı `istemci_id` çakışmaz. `gelen` durumu değiştirmez ve eskiden yeniye sıralar. `alindi` başka sohbeti ve alınmış mesajı atlar. `alindi` 100 kimliği kabul eder, 101 kimlikte 400. `okundu` `son_id`'yi dahil sayar, ajan verilmezse tümüne uygulanır. Bozuk JSON 400. 64 KB üstü gövde 400. 8000 `ş` kabul, 8001 `ş` 400. Boş metin ve bilinmeyen tip 400. Hatalı sayfalama parametreleri 400. Yalnızca boşluktan oluşan kullanıcı metni 400.

## CPU ölçümü (Workers Free: istek başına 10 ms CPU)

Workers içinde CPU süresi ölçülemez. Bu yüzden en ağır işler Node'da aynı kütüphaneyle (jose 5.10.0, Web Crypto) ölçüldü. Node v26.14.0, bu makine.

```
Firebase JWT doğrulama (soğuk, JWK içe aktarma dahil) ilk(duvar)   3.37 ms  ort. CPU  0.116 ms
Firebase JWT doğrulama (sıcak, anahtar önbellekte)   ilk(duvar)   0.20 ms  ort. CPU  0.069 ms
FCM OAuth: importPKCS8 + RS256 imza (ilk push)       ilk(duvar)   1.81 ms  ort. CPU  0.635 ms
Ajan anahtarı SHA-256 özeti                          ilk(duvar)   7.28 ms  ort. CPU  0.022 ms

Uçtan uca duvar saati (wrangler dev; D1 G/Ç ve yerel ağ dahil, CPU için üst sınır):
GET /ajan/ben                                        medyan    7.1 ms   p90   10.3 ms
POST /ajan/mesajlar (bilgi, push yolu)               medyan   13.0 ms   p90   14.9 ms
GET /ajan/gelen                                      medyan    8.3 ms   p90   12.6 ms
```

Değerlendirme:
- İstek başına en pahalı CPU işi, ilk push'taki PKCS8 içe aktarma ve RS256 imzası: ortalama yaklaşık 0,6 ms, ilk çağrıda duvar saatiyle 1,8 ms. JWT doğrulama 0,1 ms civarında. Bunlar 10 ms sınırının çok altında.
- SHA-256'nın ilk çağrısındaki 7,28 ms, Node'un Web Crypto'yu ilk kez başlatma maliyeti. Ortalamada 0,02 ms.
- Uçtan uca duvar saati 7 ile 15 ms arasında. Bu süre D1 G/Ç beklemesini ve miniflare yükünü de içerir. Workers'ın CPU sınırına G/Ç beklemesi sayılmaz. Yani bu değerler sınırı aştığımızı göstermez, yalnızca üst sınırdır.
- Sonuç: normal isteklerin 10 ms CPU sınırının rahatça altında kalması beklenir, tahmini pay 10 kattan fazla. Bu yine de bir mertebe tahmini: workerd BoringSSL kullanır ve Cloudflare donanımı farklıdır. Yayından sonra Cloudflare panosundaki "CPU time" metriğiyle (veya `wrangler tail`) doğrulanmalı. Bu madde aşağıdaki cihaz/yayın listesinde de var.

## Bulgular

| Kod | Önem | Bulgu | Sahibi |
|---|---|---|---|
| B1 | Düşük | **8000 sınırı farklı birimlerle sayılıyor.** CLI kod noktası sayıyor (`arac/mute.mjs:212`, `Array.from(metin).length`). Sunucu ise UTF-16 birimi sayıyor (`ortak/src/semalar.ts`, `z.string().max(METIN_AZAMI)`). 8000 emoji (16000 UTF-16 birimi) CLI'nin yerel kontrolünü geçiyor ve sunucuda 400 alıyor (CLI çıkış 1). Mobildeki `TextInput maxLength` UTF-16 saydığı için sunucuyla tutarlı. Veri kaybı yok, kullanıcı yalnızca sunucudan hata görüyor. Sözleşme (`docs/api.md`) "karakter" diyor ama birimi tanımlamıyor. | Ada (birimi sözleşmede tanımla), sonra Atlas (CLI'yi aynı birime çek) **Kapalı** (Atlas, 2026-12-01): CLI `string.length` ile sayıyor; 4001 emoji yerelde reddedilir. |
| B2 | Orta | **`--bekle 1h` sessizce 9 dakika bekliyor ve "1h" mesaja karışıyor.** Kök neden: `argumanlariAyir`, `--bekle`nin değerini yalnızca `SURE_DESENI = /^\d+(s\|m)?$/` (`arac/mute.mjs:53`) eşleşirse alıyor. `1h` eşleşmediği için `--bekle` değersiz bayrak sayılıyor (`true` = 9 dk) ve `1h` metne konum argümanı olarak ekleniyor. Kanıt: sunucuda `onay-gerekiyor` metni `"1h süre biçimi"` olarak kayıtlı; test 15 sn'de bitmiyor. Beklenen davranış: `--bekle` ile başlayıp desene uymayan değer kullanım hatası (çıkış 1) vermeli, mesaj gönderilmemeli. `--bekle 10m` zaten doğru biçimde reddediliyor. | Atlas **Kapalı** (Atlas, 2026-12-01): rakamla başlayan boşluksuz değer süre adayı sayılır; `1h` çıkış 1, mesaj gönderilmez. Biçim api.md ve yardım metninde. |
| B3 | Orta | **`--bekle` 10 sn'den kısaysa hiç sorgulamadan "süre doldu" diyor.** `onay` döngüsünün koşulu `while (o.simdi() + ONAY_ARALIGI_MS <= son)` (`ONAY_ARALIGI_MS = 10_000`). `--bekle 5s` ile döngüye hiç girilmiyor ve CLI 131 ms içinde çıkış 4 veriyor. Aynı koşul yüzünden `--bekle 12s` yalnızca bir kez (10. sn'de) sorgulanıyor ve kalan 2 sn boşa gidiyor. Ajan "kullanıcı cevap vermedi" sanar, ama aslında hiç bakılmamıştır. Beklenen davranış: süre sonunda en az bir son sorgu yapılmalı (son bekleme `min(aralık, kalan)` olmalı) ya da 10 sn altı süreler reddedilmeli. | Atlas **Kapalı** (Atlas, 2026-12-01): son bekleme `min(aralık, kalan)`; `5s` 5. sn'de, `12s` 10. ve 12. sn'de sorgular. |
| T1 | Bilgi (düzeltildi) | Test hatası: `--bekle 1h` testi zaman aşımında CLI sürecini öldürmüyordu ve test koşusu 9 dakika takılıyordu. | Murphy (düzeltildi) |
| T2 | Bilgi (düzeltildi) | Test hatası: K3, `bekleyen` için mutlak değer bekliyordu ve aynı veritabanında tekrar çalışınca kalıyordu. | Murphy (düzeltildi) |

Mira'ya giden bulgu yok: mobil uygulama bu testlerin kapsamında değil. Cihaz denemeleri aşağıda.

## Cihazda denenmesi gerekenler (APK + gerçek Firebase/FCM)

1. K1: Uygulama tamamen kapalıyken (son uygulamalardan kaydırılmış) `mute onay --ben ada "..."` ile bildirimin 10 sn içinde düşmesi. Süre kronometreyle ölçülmeli, en az 5 deneme yapılmalı. Ayrıca pil tasarrufu ve "Rahatsız etmeyin" açıkken de denenmeli.
2. K1: Bildirim başlığının "Ada · Onay gerekiyor" olması ve gövdenin metnin ilk 200 karakteri olması (emoji ve Türkçe karakterle).
3. K2: Bildirime dokununca ada sohbetinin açılması, mesajın vurgulu olması ve Onayla/Reddet düğmelerinin görünmesi. Uygulama hem kapalıyken hem arka plandayken denenmeli.
4. K3: Reddet, not yaz, gönder. Mesajın "bekliyor" görünmesi. Düğmeye iki kez hızlı dokunulduğunda tek karar oluşması ve ikincinin anlaşılır bir hata vermesi (sunucu 409 veriyor).
5. K4: Ajan `mute gelen` çalıştırınca ekrandaki durumun "alındı"ya geçmesi (yenileme gerekip gerekmediği de not edilmeli).
6. K7: Uygulamayı silip yeniden kurmak, giriş yapmak ve 50'den fazla mesajlı bir sohbette geçmişin eksiksiz ve sıralı gelmesi (sayfalama sınırını aşmak için).
7. K8: `ilerleme` mesajlarının ses ve titreşim üretmemesi; `onay-gerekiyor` mesajlarının ses üretmesi. Android bildirim kanalı ayarlarından da kontrol edilmeli.
8. K9: Şef sohbetinin, başka ajanlardan daha yeni mesaj gelse bile listede en üstte kalması.
9. Kenar durumlar: Uçak modunda mesaj yazıp interneti açmak (tekrar koruması ile çift kayıt oluşmamalı). 8000 karakterlik yapıştırma. Küçük ekran ve büyük yazı tipi. Koyu tema.
10. G1 (feature/mira-duzeltmeler): `.env` olmadan alınan sürüm derlemesinde (`expo run:android --variant release`) giriş ekranında "sunucu adresi tanımlı değil" hatası görünmeli, "Google ile giriş yap" düğmesi kapalı olmalı, sahte verilere girilememeli. Debug derlemesinde sahte mod çalışmaya devam etmeli. (`expo config` tarafı yerelde doğrulandı: preview/production eksik yapılandırmada çıkış 1, development/profilsiz yalnızca uyarı.)
11. G4: Telefon PIN veya desenle kilitliyken bildirim içeriği görünmemeli. Üç kanalda da denenmeli (onemli, normal, sessiz). Önce uygulama kaldırılıp yeniden kurulmalı ya da verileri temizlenmeli, çünkü Android kanal ayarını sonradan değiştirmez.
12. G5: `adb shell dumpsys package com.mute.uygulama | findstr ALLOW_BACKUP` çıktısında bayrak olmamalı. (Çözümlenmiş yapılandırmada `allowBackup: false` doğrulandı.)
13. `gecersiz_istek`: Sunucu 400 döndüğünde ekranda İngilizce zod metni görünmemeli. `alanlar.metin` varsa "Mesaj kabul edilmedi: boş olamaz ve en fazla 8000 karakter olabilir." çıkmalı, yoksa genel Türkçe metin çıkmalı.
14. Yayından sonra: Cloudflare panosunda istek başına CPU süresi (p50/p99), 10 ms sınırıyla karşılaştırılmalı. İlk push isteği (soğuk izolat) ayrıca incelenmeli.

## Yeniden test: Atlas düzeltmeleri (`feature/atlas-duzeltmeler`, 0346127)

Murphy, 2026-12-01. Dal ayrı bir worktree'de açıldı, `e2e/kabul.e2e.mjs`'nin yeni sürümü (main) bu dalın CLI'sine karşı, temiz bir yerel D1 ile çalıştırıldı.

Testlerdeki değişiklikler: eski "8000 emoji, sınır tutarsız" testi kaldırıldı (artık eskimişti). Yerine yeni senaryolar eklendi:
- B1: 4000 emoji + 1 harf (8001 birim) yerelde reddedilir. Sunucu adresi ulaşılamayan bir porta çevrilir; çıkış 3 değil 1 gelirse istek sunucuya hiç gitmemiş demektir. 4000 emoji (tam 8000 birim) gönderilip kaydedilir.
- B2: `1h`, `1.5m`, `5ms`, `9M`, `3x` için çıkış 1 ve sunucuya mesaj gitmemeli.
- B3: `5s` beklemede 2. sn'de verilen karar yakalanır (çıkış 0). Karar yoksa ≥ 4,5 sn sonra çıkış 4. `12s` beklemede 10,8. sn'de verilen karar 12. sn'deki son sorguda yakalanır.
- G6: `anahtar-uret saul --disa-aktar` yönlendirilmiş çıktıda çıkış 1 verir; anahtar basılmaz, `anahtarlar.json` değişmez, eski anahtar geçerli kalır.

Sonuç (Atlas'ın dalı):

```
ℹ tests 43
ℹ pass 43
ℹ fail 0
ℹ duration_ms 52515.8172
```

Yeni testlerin bu hataları gerçekten yakaladığı da denendi. Aynı testler main'deki eski CLI'ye karşı çalıştırıldığında 11 testten 10'u kaldı. Yalnızca 4000 emoji testi geçti; bu beklenen bir sonuç, çünkü o gönderim eskiden de geçerliydi:

```
ℹ pass 1
ℹ fail 10
```

Ayrıca: `arac/` birim testleri (vitest, `mute.test.mjs` + `pre-commit.test.mjs`) 84/84 geçti.

B1, B2, B3 ve G6 doğrulandı. Dal main'e birleştirilince e2e bir kez daha main üzerinde çalıştırılmalı.

Not (test ortamı): Atlas'ın kendi `wrangler dev`'i 8799'da açık kalmıştı. İkinci bir süreç aynı porta hata vermeden bağlanıyor ve istekler öbür sunucuya gidebiliyor (ilk denemede "yönetim anahtarı geçersiz" hatası bu yüzden geldi). Paralel çalışırken her ajan ayrı port kullanmalı ve sunucu adresini `MUTE_E2E_SUNUCU` ile vermeli.

## Son koşum: main (cd17ef9)

Murphy, 2026-12-01. Atlas, Mira ve Kerberos dalları birleştikten sonra main üzerinde, temiz yerel D1 ve ayrı port (8797, tek dinleyici) ile çalıştırıldı: `tests 43 / pass 43 / fail 0` (57,7 sn). Yeni bulgu yok.
