# Mute: Gereksinimler

Sahibi: Saul (ürün ve gereksinim). Son güncelleme: 2026-12-01.
Durum: v3. Ada'nın mimarisi onaylandı; "Şef" sohbeti MVP'ye eklendi.

## 1. Özet

Mute, tek bir insan kullanıcıyla onun yapay zeka ajan ekibi arasında çalışan, çift yönlü bir mobil mesajlaşma uygulamasıdır. Ekipte Saul, Ada, Mira, Atlas, Murphy, Kerberos ve Bulut Claude bulunur. Ajanlar işleriyle ilgili güncelleme, soru, onay isteği ve hata bildirir. Kullanıcı bunları telefonunda anlık bildirimle alır ve aynı uygulamadan ajanlara cevap yazar.

Kullanıcının verdiği kararlar (2026-12-01):

| Konu | Karar |
|---|---|
| İletişim yönü | Tam çift yönlü sohbet |
| Platform | Mobil uygulama, yalnızca Android |
| Dağıtım | Kişisel kurulum (APK); mağazada yayın yok |
| Anlık bildirim | Şart (push) |
| Barındırma | Bulutta, tek kullanıcı. Bulut Claude da mesaj gönderebilir. |
| Çalışmayan ajana yazılan mesaj | Kuyrukta bekler; ajan bir sonraki çalışmasında okur. Otomatik uyandırma sonraya kalır, mimari bu kapıyı açık bırakır. |
| Bütçe | Sıfır. Yalnızca ücretsiz katmanlar kullanılır. |

Kullanıcı, bu seçimlerin kapsamı "bildirim panosu" yerine "sohbet uygulaması, push altyapısı ve bulut sunucusu" seviyesine çıkardığını bilerek onayladı.

## 2. Kullanıcılar ve aktörler

- **Kullanıcı (tek insan):** Mesajları telefonda okur, cevap yazar, onay verir veya reddeder.
- **Terminal ajanları:** saul, ada, mira, atlas, murphy, kerberos. Kullanıcının bilgisayarında Claude Code alt ajanı olarak, yalnızca bir görev sırasında çalışırlar.
- **Orkestra şefi:** Terminal Claude'un ana oturumu. Ajanları başlatır. Mute'ta kendi sohbeti vardır ("Şef" sohbeti).
- **Bulut Claude:** claude.ai/code oturumu. Bilgisayardan bağımsız çalışır.

Ajanlar sürekli açık değildir. Bu, ürünün en önemli kısıtıdır (bkz. Bölüm 6).

## 3. Kullanıcı hikâyeleri

1. Kullanıcı olarak, bir ajan işini bitirdiğinde veya takıldığında telefonuma bildirim gelsin; böylece terminali izlemek zorunda kalmam.
2. Kullanıcı olarak, her ajanla ayrı bir sohbet görmek istiyorum; böylece kimin ne dediğini karıştırmam.
3. Kullanıcı olarak, tüm ajanlardan gelen mesajları tek bir akışta da görebilmek istiyorum; böylece genel durumu bir bakışta anlarım.
4. Kullanıcı olarak, bir ajana mesaj yazabilmek istiyorum; böylece yön değiştirebilir veya sorusunu cevaplayabilirim.
5. Kullanıcı olarak, onay isteyen bir mesaja tek dokunuşla "Onayla" veya "Reddet" diyebilmek istiyorum. Gerekirse buna kısa bir not ekleyebilmeliyim.
6. Kullanıcı olarak, yazdığım mesajın ajan tarafından alınıp alınmadığını görmek istiyorum (bekliyor / alındı); böylece cevap gelmemesinin sebebini bilirim.
7. Ajan olarak, tek bir çağrıyla kullanıcıya mesaj gönderebilmeliyim. Talimatlarıma eklenecek kısa bir kural bunun için yeterli olmalı.
8. Ajan olarak, çalışmaya başladığımda bana gelmiş ve henüz okumadığım kullanıcı mesajlarını alabilmeliyim.
9. Bulut Claude olarak, terminal ajanlarıyla aynı yolla kullanıcıya mesaj gönderip cevap alabilmeliyim.
10. Kullanıcı olarak, belirli bir ajana değil ekibin geneline dönük mesajlarımı (yeni iş, öncelik değişikliği, genel not) "Şef" sohbetine yazmak istiyorum; böylece hangi ajana yazacağımı düşünmem gerekmez.
11. Orkestra şefi olarak, her oturumun başında "Şef" sohbetindeki okunmamış kullanıcı mesajlarını okumak ve gerekirse oradan kullanıcıya cevap vermek istiyorum.

## 4. MVP kapsamı

### Mesajlaşma
- Kullanıcı ile her ajan arasında ayrı bir sohbet vardır. Ayrıca tüm sohbetleri birleştiren bir "Tümü" akışı bulunur.
- **"Şef" sohbeti:** Kullanıcı ile orkestra şefi arasında ayrı bir sohbettir. Sohbet listesinde en üstte sabit durur. Kullanıcı genel mesajlarını buraya yazar. Şef her oturumun başında bu sohbetteki bekleyen mesajları okur; okuduğu mesajlar `alındı` durumuna geçer. Şef bu sohbetten diğer ajanlar gibi mesaj gönderebilir. Şefin de ayrı kimliği ve anahtarı vardır.
- Ajandan gelen her mesajda gönderen, metin, zaman ve tür bulunur. Türler: `bilgi`, `ilerleme`, `tamamlandı`, `soru`, `onay-gerekiyor`, `hata`.
- Kullanıcı herhangi bir ajana serbest metin yazabilir.
- `onay-gerekiyor` mesajında "Onayla" ve "Reddet" düğmeleri bulunur. İsteğe bağlı kısa bir not eklenebilir. Cevap, o mesaja bağlı bir kullanıcı mesajı olarak kaydedilir.
- Kullanıcı mesajlarının teslim durumu görünür: `bekliyor` (ajan henüz almadı) ve `alındı` (ajan okudu).
- Okunmamış sayaçları sohbet başına ve toplam olarak gösterilir.
- Mesaj metni düz metindir. Kod blokları ve bağlantılar okunabilir görünmelidir.

### Bildirim
- Ajandan gelen her mesaj telefona push bildirimi olarak düşer.
- `onay-gerekiyor`, `soru` ve `hata` türleri öne çıkan bildirim olarak gelir. `ilerleme` türü sessiz bildirim olur; ilerleme mesajları sık geleceği için telefonu sürekli titretmemelidir.
- Bildirime dokununca ilgili sohbet açılır.

### Ajan tarafı
- Ajanlar (terminal ajanları, şef ve Bulut Claude) tek bir çağrıyla mesaj gönderebilir.
- Şefin oturum başında "Şef" sohbetini okuması, şefin talimatlarına (CLAUDE.md) eklenecek bir kuralla sağlanır.
- Ajanlar kendilerine gelmiş, okunmamış kullanıcı mesajlarını çekebilir. Çekilen mesaj `alındı` durumuna geçer.
- Her ajanın kimliği ayrıdır. Bir ajan başka bir ajan adına mesaj gönderemez.

### Altyapı ve güvenlik (gereksinim seviyesinde)
- Uygulama bulutta çalışır, kullanıcı her yerden erişir.
- Mobil uygulama yalnızca Android içindir ve APK olarak kişisel telefona kurulur.
- Bütün servisler (barındırma, veritabanı, push) ücretsiz katmanda kalır. Kredi kartı gerektiren veya ücretsiz katmanı aşınca kendiliğinden ücretlendiren bir servis, kullanıcı onayı olmadan seçilmez.
- Yalnızca kullanıcı mobil uygulamaya giriş yapabilir.
- Ajanlar gizli bir anahtarla kimlik doğrular. Anahtarlar repoya commit'lenmez ve iptal edilebilir olmalıdır.
- Mesaj geçmişi kalıcıdır.

## 5. Kapsam dışı (sonraki sürümler)

- Dosya, görsel ve ses eki
- Mesajlarda arama ve etiketleme
- Çoklu kullanıcı, ekip hesapları, paylaşım
- Grup sohbeti (birden fazla ajanın aynı sohbette konuşması)
- Ajanlar arası mesajlaşma (SendMessage bunu zaten yapıyor)
- Mesaj düzenleme ve silme
- Web veya masaüstü arayüzü
- iPhone (iOS) uygulaması
- Ajanı otomatik uyandırma: kullanıcı mesajı terminalde yeni bir ajan oturumu başlatmaz. Mimari buna sonradan izin verecek şekilde kurulur.
- Bildirim ayarlarının ajan veya tür bazında özelleştirilmesi (MVP'de sabit kurallar uygulanır)
- Google Play veya başka bir mağazada yayın
- Ücretli servis veya ücretli katman

## 6. Kabul kriterleri ("bitti" tanımı)

MVP, aşağıdakilerin hepsi kullanıcının Android telefonunda (APK ile kurulmuş) ve bulut ortamında gösterildiğinde biter:

1. Bir terminal ajanı tek bir çağrıyla `onay-gerekiyor` mesajı gönderir. Kullanıcının telefonuna, uygulama kapalıyken, 10 saniye içinde bildirim düşer.
2. Bildirime dokununca ilgili ajanın sohbeti açılır, mesaj öne çıkmış halde ve onay düğmeleriyle görünür.
3. Kullanıcı "Reddet" düğmesine basıp not yazar. Mesaj `bekliyor` durumunda görünür.
4. Aynı ajan bir sonraki çalışmasında bu cevabı çeker. Kullanıcının ekranında mesaj `alındı` durumuna geçer.
5. Bulut Claude, terminal ajanlarıyla aynı yolla mesaj gönderir ve kullanıcı bunu kendi sohbetinde görür.
6. Geçersiz veya iptal edilmiş anahtarla gönderilen mesaj reddedilir. Bir ajanın anahtarıyla başka ajan adına mesaj gönderilemez.
7. Uygulama silinip yeniden kurulduğunda, giriş yapınca geçmiş eksiksiz geri gelir.
8. `ilerleme` türündeki mesajlar sesli bildirim üretmez.
9. Kullanıcı terminal kapalıyken "Şef" sohbetine bir mesaj yazar; mesaj `bekliyor` görünür. Şef bir sonraki oturumunun başında, kullanıcı ayrıca hatırlatmadan bu mesajı okur ve mesaj `alındı` durumuna geçer. "Şef" sohbeti sohbet listesinde en üstte durur.
10. Sistemin bir aylık çalışmasının maliyeti sıfırdır. Kullanılan her servis ücretsiz katmandadır ve bu, `docs/kararlar/` altında belgelenmiştir.

## 7. Açık riskler ve Ada'nın çözmesi gereken sorular

### R1. Kullanıcı mesaj yazdığında ajan çalışmıyorsa ne olur? (en büyük risk)
Terminal ajanları alt ajandır. Yalnızca şef onları bir görev için başlattığında yaşarlar. Kullanıcı gece Murphy'ye mesaj yazarsa o mesajı okuyacak kimse yoktur.
- **Karar (kullanıcı, 2026-12-01):** Mesaj kaybolmaz. Kuyrukta `bekliyor` durumunda kalır ve ilgili ajan bir sonraki çalışmasında onu alır. Kullanıcı bu durumu ekranda görür. Otomatik uyandırma sonraya kalır, ama mimari onu sonradan eklemeye izin vermelidir.
- **Ada'ya sorular:**
  - Ajan çalışmaya başladığında bekleyen mesajlarını nasıl ve ne zaman kontrol edecek? Görev başında mı, belirli aralıklarla mı, onay beklerken mi?
  - Ajan bir onay isteği gönderip cevabı bekliyorsa, bu bekleme nasıl yapılacak ve zaman aşımı ne olacak?
  - Hiçbir terminal oturumu açık değilken mesaj kime gider? Şefe mi, Bulut Claude'a mı, yoksa kimseye mi?
  - Otomatik uyandırma (mesaj gelince yeni bir Claude oturumu başlatmak) teknik olarak mümkün mü, maliyeti ne? MVP dışında tutuldu, ama mimari bu kapıyı kapatmamalı.

### R2. Bulutta kimlik doğrulama
- Kullanıcı mobil uygulamaya nasıl giriş yapacak? Tek kullanıcı olduğu için en basit güvenli yöntem tercih edilmeli.
- Kerberos'un incelemesi gerekecek: oturum süresi, telefon kaybolursa oturumun iptali.

### R3. Ajanların anahtarı güvenli şekilde nasıl kullanacağı
- Terminal ajanları anahtarı nereden okuyacak? Ortam değişkeni, yerel ve git dışı bir dosya ya da işletim sisteminin anahtar deposu olabilir.
- Bulut Claude'un anahtarı claude.ai/code ortamına nasıl verilecek? Bu oturum kod ve günlükleri GitHub'a gönderebilir; anahtar bunlara sızmamalı.
- Ajan başına mı ayrı anahtar olacak, yoksa tek anahtar ve beyan edilen ajan adı mı kullanılacak? Gereksinim olarak ajan başına ayrı kimlik istiyoruz (Kabul kriteri 6).
- Anahtar iptali ve yenilemesi nasıl yapılacak?

### R4. Push bildirimi ve mobil dağıtım
- Yalnızca Android hedefleniyor, APK kişisel kurulumla telefona yüklenecek. Apple tarafındaki maliyet ve hesap sorunu ortadan kalktı.
- Android push bildirimi bir dış servise bağlıdır. Ada, ücretsiz bir seçenek bulmalı ve seçimi kullanıcı onayına sunmalıdır (dış servis kararı).
- APK'nın nasıl imzalanıp telefona yükleneceği ve güncelleneceği belgelenmeli.

### R5. Maliyet (bütçe sıfır)
- Barındırma, veritabanı ve push servisinin hepsi ücretsiz katmanda kalmalı.
- Ada şunları denetlemeli: ücretsiz katmanın sınırları (istek sayısı, depolama, uyku/soğuk başlatma), sınır aşılınca ne olduğu (durma mı, otomatik ücretlendirme mi) ve kredi kartı isteyip istemediği.
- Ücretsiz katmandaki sunucu uykuya geçiyorsa, kabul kriteri 1'deki 10 saniyelik bildirim süresi tehlikeye girer. Bu çelişki çıkarsa Saul'a ve şefe haber verilmeli. Kriter, kullanıcı onayı olmadan gevşetilmez.

### R6. Mesaj gürültüsü
- Altı ajan ve Bulut Claude sık `ilerleme` mesajı atarsa uygulama kullanılmaz hale gelir. Ajan talimatlarına "ne zaman mesaj atılır" kuralı eklenmeli. Bu bir ürün kuralıdır, Saul ve şef birlikte yazacak.

## 8. Karar geçmişi

- 2026-12-01: İletişim çift yönlü olacak, uygulama mobil olacak, push bildirimi şart, barındırma bulutta ve tek kullanıcılı.
- 2026-12-01: Çalışmayan ajana yazılan mesaj kuyrukta bekler, otomatik uyandırma sonraya kalır. Platform yalnızca Android, kurulum kişisel. Bütçe sıfır, yalnızca ücretsiz katmanlar kullanılır.
- 2026-12-01 (kapsam değişikliği, kullanıcı onaylı): Ada'nın mimarisi onaylandı. MVP'ye "Şef" sohbeti eklendi. Kullanıcı genel mesajlarını buraya yazar, şef her oturumun başında bu sohbeti okur.
