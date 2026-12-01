# Mute: API sözleşmesi

Sahibi: Ada. Durum: v1, bağlayıcı (2026-12-01). Tipler ve şemalar `ortak/src/` altındadır; bu belge ile kod çelişirse **önce Ada'ya haber verilir**, sessizce düzeltilmez.
Veri modeli: `docs/veri-modeli.md`. Kararlar: `docs/kararlar/`.

## Genel

- Taban adres: `https://<worker-adi>.<hesap>.workers.dev/v1`
- İstek ve yanıt gövdeleri JSON (`Content-Type: application/json; charset=utf-8`).
- Alan adları Türkçe ve ASCII yazılır (`yanit_id`, `olusturma`).
- Zamanlar ISO 8601 UTC biçimindedir, kimlikler ULID'dir (bkz. veri modeli).
- Kimlik doğrulama her uçta `Authorization: Bearer <değer>` başlığıyla yapılır. Değerin türü uca göre değişir: ajan anahtarı, Firebase ID token veya yönetim anahtarı. Sunucu gelen değerin türünü şu sırayla ayırt eder:
  1. `mute_yonetim_` ile başlıyorsa yönetim anahtarıdır.
  2. Değilse ve `mute_` ile başlıyorsa ajan anahtarıdır.
  3. Diğer bütün değerler Firebase ID token olarak doğrulanır.

  Bir değer yanlış uçta kullanılırsa (ör. ajan anahtarı bir kullanıcı ucunda) yanıt `403` olur.

### Hata biçimi

```json
{ "hata": { "kod": "gecersiz_istek", "mesaj": "metin en fazla 8000 karakter olabilir", "alanlar": { "metin": "çok uzun" } } }
```

| HTTP | `kod` | Ne zaman |
|---|---|---|
| 400 | `gecersiz_istek` | Gövde veya parametre şemaya uymuyor. `alanlar` bilgisi isteğe bağlıdır |
| 401 | `kimlik_yok` | Başlık yok, anahtar geçersiz veya iptal edilmiş, token süresi dolmuş |
| 403 | `yetki_yok` | Kimlik geçerli ama bu uca yetkisi yok (ör. sef olmayan bir ajan `/ajan/ozet` çağırdı, izinli olmayan bir e-posta giriş yaptı) |
| 404 | `bulunamadi` | |
| 409 | `karar_zaten_verildi` | Onay isteğine daha önce karar verilmiş |
| 429 | `cok_fazla_istek` | Hız sınırı (Cloudflare kotası dahil) |
| 500 | `sunucu_hatasi` | |

### Mesaj nesnesi

```json
{
  "id": "01JE7Q8M3K9V0T1X2Y3Z4A5B6C",
  "ajan": "ada",
  "yon": "ajandan",
  "tip": "onay-gerekiyor",
  "metin": "Supabase yerine Workers seçilsin mi?",
  "yanit_id": null,
  "olusturma": "2026-12-01T10:15:30.123Z",
  "alinma": null,
  "okunma": null,
  "karar": null
}
```

- `alinma` alanı yalnızca `kullanicidan` mesajlarda dolabilir. Değeri `null` ise mesaj **bekliyor**, doluysa **alındı** durumundadır.
- `okunma` alanı yalnızca `ajandan` mesajlarda dolabilir.
- `karar` alanı yalnızca `onay-gerekiyor` mesajlarında bulunur. Karar verilmemişse `null` olur; verilmişse `{ "tip": "onay" | "red", "mesaj_id": "...", "olusturma": "..." }` biçimindedir. Diğer tiplerde bu alan hiç yer almaz.

## 1. Herkese açık

### `GET /v1/saglik`
Kimlik doğrulama gerektirmez. Yanıt: `200 { "durum": "ok", "surum": "0.1.0" }`

## 2. Ajan uçları
Başlık: `Authorization: Bearer mute_<ajan>_<gizli>`. Mesajı gönderen ajan **anahtardan** belirlenir; istek gövdesinde ajan alanı yoktur, gönderilirse yok sayılır.

### `GET /v1/ajan/ben`
Yanıt: `200 { "ajan": "ada", "gorunen_ad": "Ada" }`. CLI bu ucu anahtarın doğru olduğunu kontrol etmek için kullanır.

### `POST /v1/ajan/mesajlar`
Ajanın kendi sohbetine mesaj yazmasını sağlar.

```json
{ "tip": "tamamlandi", "metin": "Mimari onaylandı.", "yanit_id": null, "istemci_id": "01JE7..." }
```
- `tip` şu değerlerden biri olmalı: `bilgi`, `ilerleme`, `tamamlandi`, `soru`, `onay-gerekiyor`, `hata`.
- `metin` 1 ile 8000 karakter arasında olmalı. "Karakter" UTF-16 kod birimidir (JS `string.length`); emoji gibi BMP dışı karakterler 2 sayılır. Sunucu, mobil ve CLI aynı birimle sayar (kullanıcı kararı, 2026-12-01).
- `yanit_id` isteğe bağlıdır. Verilirse aynı sohbetteki bir kullanıcı mesajını göstermelidir.
- `istemci_id` isteğe bağlıdır, ama CLI her zaman gönderir.

Yanıt: `201 { "mesaj": Mesaj }`. Aynı `istemci_id` ile gelen tekrar istek `200 { "mesaj": Mesaj }` döner ve yeni kayıt oluşturmaz.
Yan etki: Push bildirimi gönderilir (bkz. Bölüm 5).

### `GET /v1/ajan/gelen`
Ajanın sohbetinde **bekliyor** durumunda olan kullanıcı mesajlarını eskiden yeniye sıralı döndürür. En fazla 100 mesaj döner. Bu çağrı mesajların durumunu **değiştirmez**.

- Sorgu parametresi `yanit_id` isteğe bağlıdır. Verilirse yalnızca o mesaja cevap olan kullanıcı mesajları döner; onay beklenirken kullanılır.

Yanıt: `200 { "mesajlar": Mesaj[] }`

### `POST /v1/ajan/gelen/alindi`
```json
{ "idler": ["01JE7...", "01JE8..."] }
```
En fazla 100 kimlik gönderilebilir. Bu ajanın sohbetinde olmayan veya zaten alınmış kimlikler sessizce atlanır.
Yanıt: `200 { "guncellenen": 2 }`
Yan etki: Telefona sessiz bir yenileme sinyali gider (`tur: durum_degisti`).

### `GET /v1/ajan/ozet`
Bu uç yalnızca `sef` ajanının anahtarıyla veya yönetim anahtarıyla çağrılabilir; diğer ajanlar `403` alır.
Yanıt: `200 { "bekleyen": { "sef": 1, "ada": 2, "murphy": 0, ... }, "toplam": 3 }`. Sekiz ajanın hepsi listede yer alır, bekleyen mesajı olmayanlar 0 değeriyle gelir.

## 3. Kullanıcı uçları
Başlık: `Authorization: Bearer <Firebase ID token>`. Sunucu token'ı Google'ın açık anahtarlarıyla doğrular. Ardından şunları kontrol eder: `aud` ve `iss` değerleri `FIREBASE_PROJE_ID` ile eşleşmeli, `email_verified` doğru olmalı, `email` değeri `IZINLI_EPOSTA` ile eşleşmeli (büyük/küçük harf farkı önemsenmez). Bu koşullardan biri sağlanmazsa yanıt `403 yetki_yok` olur.

### `GET /v1/sohbetler`
```json
{
  "sohbetler": [
    { "ajan": "sef", "gorunen_ad": "Şef", "son_mesaj": Mesaj | null, "okunmamis": 0, "bekleyen": 1 },
    { "ajan": "ada", "gorunen_ad": "Ada", "son_mesaj": Mesaj, "okunmamis": 2, "bekleyen": 0 }
  ],
  "toplam_okunmamis": 2
}
```
Sekiz sohbetin hepsi döner. Sıralama: son mesajı olanlar son mesaj zamanına göre yeniden eskiye, mesajı olmayanlar ise `sira` değerine göre en sonda.

### `GET /v1/mesajlar`
| Parametre | Varsayılan | Açıklama |
|---|---|---|
| `ajan` | yok | Verilmezse **Tümü** akışı döner |
| `once` | yok | Bu ULID'den daha eski mesajlar döner (sayfalama imleci) |
| `limit` | 50 | 1-100 |

Yanıt: `200 { "mesajlar": Mesaj[], "devami": true }`. Mesajlar yeniden eskiye sıralıdır. Uygulama ekrandayken yenileme yapmak için ilk sayfayı yeniden çeker. Teslim durumları (`alinma`) bu şekilde güncellenir.

### `POST /v1/mesajlar`
```json
{ "ajan": "ada", "tip": "red", "metin": "Önce maliyeti göster.", "yanit_id": "01JE7...", "istemci_id": "01JE9..." }
```
- `ajan`: sekiz ajandan biri (`sef` dahil).
- `tip`: `metin`, `onay` veya `red`.
- `metin`: `metin` tipinde 1-8000 karakter; `onay` ve `red` tiplerinde 0-8000 karakter (boş olursa not yoktur).
- `yanit_id`: `onay` ve `red` tiplerinde zorunludur ve aynı sohbetteki bir `onay-gerekiyor` mesajını göstermelidir. Aksi halde `400`. Karar zaten verilmişse `409 karar_zaten_verildi`.
- `istemci_id`: **zorunludur**. Uygulama ULID üretir, böylece ağ hatasından sonra tekrar gönderimde çift kayıt oluşmaz.

Yanıt: `201 { "mesaj": Mesaj }` döner, mesaj **bekliyor** durumundadır. Aynı `istemci_id` ile tekrar gönderilirse `200` ve mevcut mesaj döner.

### `POST /v1/mesajlar/okundu`
```json
{ "ajan": "ada", "son_id": "01JE7..." }
```
Belirtilen sohbette `son_id` değerine kadar olan (o mesaj dahil) bütün ajan mesajlarını okundu yapar. `ajan` verilmezse işlem bütün sohbetlerde uygulanır (Tümü akışı).
Yanıt: `200 { "guncellenen": 3 }`

### `POST /v1/cihazlar`
```json
{ "fcm_belirteci": "..." }
```
Uygulama her açılışta ve FCM belirteci yenilendiğinde bu ucu çağırır. Belirteç zaten kayıtlıysa `son_gorulme` güncellenir ve `iptal` temizlenir.
Yanıt: `201` (yeni cihaz) veya `200` (mevcut cihaz), gövde `{ "cihaz": { "id": "01JE..." } }`.

### `DELETE /v1/cihazlar/{id}`
Çıkış yaparken kullanılır. Cihazı iptal eder. Yanıt: `204`.

## 4. Yönetim uçları
Başlık: `Authorization: Bearer mute_yonetim_<gizli>`. Değer, Worker secret'ı `YONETIM_ANAHTARI` ile sabit zamanlı karşılaştırılır. Bu uçlar yalnızca `mute yonetim` komutlarıyla kullanılır.

| Uç | Ne yapar | Yanıt |
|---|---|---|
| `POST /v1/yonetim/ajanlar/{ajan}/anahtar` | Yeni anahtar üretir, eskisini aynı işlemde iptal eder | `201 { "ajan": "ada", "anahtar": "mute_ada_...", "onek": "mute_ada_x7Q" }`. Düz anahtar **yalnızca burada, bir kez** döner |
| `DELETE /v1/yonetim/ajanlar/{ajan}/anahtar` | Ajanın geçerli anahtarını iptal eder | `204` |
| `GET /v1/yonetim/cihazlar` | Cihazları listeler | `200 { "cihazlar": [{ "id", "olusturma", "son_gorulme", "iptal" }] }` (belirteç dönmez) |
| `DELETE /v1/yonetim/cihazlar/{id}` | Cihazı iptal eder | `204` |

Anahtar biçimi: `mute_<ajan>_<32 rastgele bayt, base64url, 43 karakter>`. Sunucu yalnızca SHA-256 özetini saklar.

## 5. Push bildirimi sözleşmesi

Sunucu ajan mesajını kaydeder, yanıtı döner ve push'u `ctx.waitUntil` ile arka planda gönderir. Push, iptal edilmemiş bütün cihazlara gider. Gönderim FCM HTTP v1 üzerinden yapılır: `POST https://fcm.googleapis.com/v1/projects/{FIREBASE_PROJE_ID}/messages:send`.

| Mesaj tipi | Android kanalı (`channel_id`) | FCM önceliği | Ses |
|---|---|---|---|
| `onay-gerekiyor`, `soru`, `hata` | `onemli` | `HIGH` | Var, öne çıkan bildirim |
| `bilgi`, `tamamlandi` | `normal` | `HIGH` | Varsayılan |
| `ilerleme` | `sessiz` | `NORMAL` | Yok |

- **Bildirim içeriği:** Başlık gönderen ajanın görünen adıdır (ör. "Ada"). `onay-gerekiyor` mesajlarında başlık "Ada · Onay gerekiyor" biçimini alır. Gövde metnin ilk 200 karakteridir.
- **Gruplama:** Bildirimler `tag` ile gruplanır. `ilerleme` mesajlarında etiket `ilerleme-<ajan>` olur, böylece yeni ilerleme bildirimi bir öncekinin yerini alır. Diğer tiplerde etiket mesaj kimliğidir.
- **Veri alanı:** `data = { "tur": "yeni_mesaj", "ajan": "ada", "mesaj_id": "01JE..." }`. Bildirime dokunulunca uygulama `mute://sohbet/<ajan>?mesaj=<mesaj_id>` adresini açar.
- **Sessiz yenileme:** Yalnızca veri taşır, bildirim içermez: `data = { "tur": "durum_degisti", "ajan": "ada" }`. Kullanıcı mesajları `alındı` olduğunda gönderilir. Uygulama ön plandaysa listeyi yeniler, arka plandaysa bu sinyali yok sayar.
- **İlerleme sınırı:** Bir ajanın `ilerleme` mesajları için en fazla **10 dakikada bir** push gönderilir. Aradaki ilerleme mesajları kaydedilir ama bildirim üretmez.
- **Geçersiz belirteç:** FCM `UNREGISTERED` veya `INVALID_ARGUMENT` (belirteç hatası) dönerse ilgili cihaz iptal edilir.
- **Hata davranışı:** Push gönderimi başarısız olursa mesaj kaydı yine geçerlidir. Bildirim gitmediği için ajan hata almaz.

Android kanallarını uygulama ilk açılışta oluşturur. Kanal kimlikleri bu belgedekilerle birebir aynı olmalıdır.

## 6. `mute` CLI sözleşmesi

Konum: `arac/mute.mjs`. Bağımlılığı yoktur, Node 20 ve üzeri gerekir. Çalıştırma: `node arac/mute.mjs <komut>`. Kolaylık için `mute` adında bir kısayol da tanımlanabilir.

### Yapılandırma
Öncelik sırası:
1. Ortam değişkenleri `MUTE_SUNUCU` ve `MUTE_ANAHTAR`. Bulut Claude bu yolu kullanır. Bu yolda `--ben` bayrağı gerekmez; verilirse anahtarın sahibiyle karşılaştırılır.
2. `%USERPROFILE%\.mute\anahtarlar.json` dosyası (Linux/macOS'ta `~/.mute/anahtarlar.json`):
   ```json
   { "sunucu": "https://...workers.dev", "yonetim_anahtari": "mute_yonetim_...", "anahtarlar": { "ada": "mute_ada_...", "sef": "mute_sef_..." } }
   ```
   Bu yolda `--ben <ajan>` bayrağı zorunludur.

CLI anahtarı hiçbir koşulda yazdırmaz; hata mesajlarında bile yalnızca `onek` görünür.

### Komutlar

| Komut | Ne yapar |
|---|---|
| `mute gonder --ben ada --tip tamamlandi "metin"` | Mesaj gönderir. `--tip` verilmezse `bilgi` kullanılır. `istemci_id` otomatik üretilir |
| `mute gelen --ben ada` | Bekleyen mesajları yazdırır, ardından onları `alındı` yapar |
| `mute onay --ben ada [--bekle 9m] "soru"` | `onay-gerekiyor` mesajı gönderir. `--bekle` verilirse 10 saniyede bir `gelen?yanit_id=` sorgular. Karar gelince yazdırır ve `alındı` yapar. Süre biçimi: `<sayı>s` (saniye), `<sayı>m` (dakika) veya birimsiz sayı (saniye); en az 1 saniye, en fazla `9m`. Değersiz `--bekle` 9 dakika bekler. Rakamla başlayıp bu biçime uymayan değer (ör. `1h`) kullanım hatasıdır (çıkış 1), mesaj gönderilmez. Bekleme 10 saniyeden kısaysa veya kalan süre 10 saniyenin altına inerse son sorgu sürenin dolduğu anda yapılır; çıkış 4'ten önce en az bir sorgu yapılmış olur |
| `mute ozet --ben sef` | Ajan başına bekleyen mesaj sayılarını gösterir |
| `mute ben --ben ada` | Kimlik kontrolü yapar |
| `mute yonetim anahtar-uret <ajan>` | Yeni anahtar üretir ve `anahtarlar.json` dosyasına yazar. Anahtarı ekrana yazmaz. `--disa-aktar` bayrağıyla verilirse anahtar bir kez ekrana basılır; Bulut Claude'un ortam değişkenine elle girilmesi için kullanılır. `--disa-aktar` yalnızca etkileşimli terminalde çalışır: stdout terminal değilse (yönlendirme, boru, ajan aracı) çıkış 1 verir ve anahtar üretilmez |
| `mute yonetim anahtar-iptal <ajan>` | |
| `mute yonetim cihazlar` / `mute yonetim cihaz-iptal <id>` | |

Bütün komutlar `--json` bayrağıyla makinece okunabilir çıktı verir.

### Çıkış kodları

| Kod | Anlam |
|---|---|
| 0 | Başarılı. `onay` komutunda karar geldi demektir; kararın onay mı red mi olduğu çıktıda yazar |
| 1 | Kullanım hatası (eksik bayrak, yapılandırma yok) |
| 2 | Kimlik hatası (401/403) |
| 3 | Ağ veya sunucu hatası |
| 4 | `onay --bekle` süresi doldu, karar gelmedi (mesaj kimliği yazdırılır) |
