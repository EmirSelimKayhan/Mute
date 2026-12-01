# 005. Şef sohbeti ve mesaj kuyruğu

Durum: Kabul edildi (2026-12-01, kullanıcı onayı)

Yedi ajan sohbetinin (saul, ada, mira, atlas, murphy, kerberos, bulut) yanında bir **Şef** sohbeti (`sef`) de vardır. Şef sohbeti, kullanıcının belirli bir ajana değil genel olarak yazdığı mesajlar içindir. Şef, Terminal Claude'un ana oturumudur ve kendi anahtarıyla bu sohbetin mesajlarını okur. `GET /ajan/ozet` ile tüm ajanların bekleyen mesaj sayılarını yalnızca şef (ve yönetim anahtarı) görebilir.

Ayrı bir kuyruk tablosu yoktur. Kuyruk, `alinma IS NULL` durumundaki kullanıcı mesajlarından oluşur. Hiçbir oturum açık değilken yazılan mesaj, yazıldığı sohbetin kuyruğunda kalır ve başka bir yere yönlendirilmez. Şef her oturumun başında `mute ozet` çalıştırır ve hangi ajanı başlatacağına bekleyen mesajlara bakarak karar verir.

## Sonuçlar
- Otomatik uyandırma sonradan eklenebilir: kuyruğu okuyup `claude -p` ile ilgili ajanı başlatan yeni bir okuyucu yazmak yeterli. Bunun için şema veya API değişikliği gerekmez.
- Onay bekleme en fazla 9 dakika sürer, çünkü Bash aracının zaman aşımı 10 dakika. Süre dolunca ajan şefe "onay bekleniyor" diye raporlar, cevap kuyrukta bekler.
