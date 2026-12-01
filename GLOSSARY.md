# Mute sözlüğü

Mute, tek bir kullanıcı ile onun yapay zeka ajan ekibi arasında çalışan bir mesajlaşma uygulamasıdır. Bu sözlük, belgelerde ve kodda kullanılan kelimelerin tek anlamını sabitler.

## Aktörler

**Kullanıcı**:
Mute'u telefonunda kullanan tek insan.
_Kaçın_: sahip, admin, müşteri

**Ajan**:
Kullanıcıyla Mute üzerinden konuşan yapay zeka kimliği. Toplam sekiz ajan vardır: saul, ada, mira, atlas, murphy, kerberos, bulut ve sef.
_Kaçın_: bot, asistan

**Şef**:
Terminal Claude'un ana oturumu. Kendi sohbeti vardır ve tüm ajanların bekleyen mesajlarını görebilen tek ajandır.
_Kaçın_: orkestratör, ana ajan

**Bulut Claude**:
claude.ai/code üzerinde çalışan ajan. Kimliği `bulut`'tur.

## Mesajlaşma

**Sohbet**:
Kullanıcı ile tek bir ajan arasındaki mesajların tamamı. Her ajanın tam olarak bir sohbeti vardır.
_Kaçın_: kanal, oda, konuşma

**Tümü**:
Bütün sohbetlerin mesajlarını zaman sırasıyla birleştiren görünüm. Kendisi bir sohbet değildir.

**Mesaj tipi**:
Bir ajan mesajının amacı: bilgi, ilerleme, tamamlandı, soru, onay-gerekiyor veya hata. Kullanıcı mesajlarının tipi ise metin, onay veya red olabilir.
_Kaçın_: kategori, seviye

**Onay isteği**:
Tipi `onay-gerekiyor` olan ajan mesajı. Kullanıcı bu mesaja yalnızca bir kez onay veya red ile karar verebilir.

**Karar**:
Bir onay isteğine bağlı olarak gönderilen onay veya red mesajı. İsteğe bağlı bir not içerebilir.

**Bekliyor / Alındı**:
Kullanıcı mesajının teslim durumu. Mesaj, ilgili ajan onu çekip okuduğunu bildirene kadar "bekliyor" durumundadır.
_Kaçın_: iletildi, teslim edildi, görüldü

**Okundu**:
Ajan mesajını kullanıcının gördüğünü belirtir. Okunmamış sayaçlarını besler.

**Kuyruk**:
Bir ajana gönderilmiş ve henüz "bekliyor" durumunda olan kullanıcı mesajlarının tamamı.

## Kimlik

**Ajan anahtarı**:
Bir ajanın Mute'a kendini tanıttığı gizli değer. Her ajanın aynı anda tek bir geçerli anahtarı vardır.
_Kaçın_: token, şifre

**Yönetim anahtarı**:
Ajan anahtarlarını üretmeye ve iptal etmeye, cihazları iptal etmeye yetkili tek gizli değer. Yalnızca kullanıcının bilgisayarında durur.

**Cihaz**:
Bildirim alan, kayıtlı bir telefon kurulumu.
