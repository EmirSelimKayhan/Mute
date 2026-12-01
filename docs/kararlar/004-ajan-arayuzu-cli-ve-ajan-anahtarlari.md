# 004. Ajan arayüzü: `mute` CLI ve ajan başına anahtar

Durum: Kabul edildi (2026-12-01)

Ajanlar Mute ile `arac/mute.mjs` CLI'si üzerinden konuşur. Bu, Node 20+ ile çalışan, bağımlılığı olmayan tek bir dosyadır; altında düz HTTP kullanır. Her ajanın kendi anahtarı vardır ve gönderen ajan **anahtardan** belirlenir, istek gövdesinde gönderen alanı bulunmaz. Sunucu anahtarın yalnızca SHA-256 özetini saklar.

Gelen mesajlar iki adımda alınır: önce `GET /ajan/gelen` çağrılır, ajan mesajları gösterdikten sonra `POST /ajan/gelen/alindi` çağrılır. CLI arada çökerse mesaj `bekliyor` durumunda kalır, kaybolmaz.

## Değerlendirilen seçenekler
- **MCP aracı:** Alt ajanlar ana oturumun MCP sunucularını paylaşır. Bu yüzden ajan başına kimliği ayırmak zorlaşır. İleride CLI'nin üstüne ince bir katman olarak eklenebilir.
- **Tek anahtar ve beyan edilen ajan adı:** Kabul kriteri 6'yı karşılamıyor.

## Sonuçlar
- Anahtar biçimi `mute_<ajan>_<43 karakter base64url>`. Bu önek pre-commit taramasında yakalanır.
- Terminal ajanlarının anahtarları `%USERPROFILE%\.mute\anahtarlar.json` dosyasında durur. Bulut Claude anahtarını claude.ai/code ortam değişkenlerinden okur (`MUTE_ANAHTAR`, `MUTE_SUNUCU`).
- Aynı PC'deki ajanlar birbirlerinin anahtar dosyasını okuyabilir. Ajan başına anahtar yanlış atfı önler ve ajan bazında iptale izin verir. Gerçek güvenlik sınırı PC ile bulut arasındadır.
- Anahtar yönetimi yalnızca CLI'den, `YONETIM_ANAHTARI` ile yapılır. Telefonda yönetim ekranı yoktur.
