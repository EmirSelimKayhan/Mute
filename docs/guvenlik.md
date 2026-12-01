# Mute: güvenlik incelemesi ve kabul edilen riskler

Hazırlayan: Kerberos. Tarih: 2026-12-01. İncelenen: `main` 2a4b835 (sunucu, CLI, mobil, kanca, yapılandırma).
Kurulum adımları: `docs/kurulum.md`.

## Durum özeti

- **Sunucu:** yayına hazır, koşullu. Koşul: `docs/kurulum.md` Bölüm 5.4 kontrolü (üretimde `YEREL_TEST_KULLANICI` yok) ve hesaplarda 2FA.
- **Mobil APK (EAS):** G1 kapandı (`feature/mira-duzeltmeler`): yapılandırması eksik EAS derlemesi artık hata ile durur, sürüm APK'sı sahte moda düşmez. Kalan kullanıcı adımı: `eas init` sonrası `projectId` (`docs/kurulum.md` 8.2).
- Git geçmişi tarandı (bütün dallar, 29 commit): anahtar, özel anahtar, Google API anahtarı deseni yok.

## Açık bulgular

| No | Önem | Yer | Sorun | Öneri | Sahibi |
|---|---|---|---|---|---|
| G1 | Orta (APK için yayın engeli) | `mobil/app.config.ts:13-18, 30, 36-42`; `mobil/src/cekirdek/mod.ts:15`; `mobil/eas.json` | EAS Build git dışı dosyaları yüklemez. `google-services.json` ve `mobil/.env` derlemeye ulaşmaz; yapılandırma bunu uyarıyla geçer ve APK **sahte API ile** çalışır. Kullanıcı Onayla'ya basar, karar hiçbir ajana gitmez. Bu bir bütünlük sorunu. | 1) `googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json"`. 2) `eas.json` `preview` profiline `"environment": "preview"` ve `"autoIncrement": true`; `cli.appVersionSource: "remote"`. 3) `process.env.EAS_BUILD_PROFILE` `development` değilse Firebase dosyası veya `EXPO_PUBLIC_API_ADRESI` eksikken **derlemeyi hata ile durdur**. 4) `mod.ts`: `__DEV__` değilken boş adres `sahte` değil `hata` dönsün. 5) `eas init` çıktısındaki `projectId` `extra.eas.projectId` olarak eklenir. | Mira. **Kapandı** (5e0a874, 660c7de): 1, 2, 3 ve 4 uygulandı. 3: `development` dışındaki EAS profillerinde Google web istemci kimliği de zorunlu. 4: hata modunda sahte kimliğe de düşülmez, giriş düğmesi kapalı. 5 açık: `projectId` kullanıcı `eas init` çalıştırınca eklenir. |
| G2 | Orta | `.githooks/pre-commit:12-13` | Eşleşen satır olduğu gibi stderr'e basılıyor. Maske yalnızca `mute_` anahtarlarına uygulanıyor; servis hesabı `private_key` alanı içeren satır **özel anahtarın kendisiyle** basılır. Commit'i bir ajan çalıştırıyorsa anahtar sohbet kaydına ve loglara girer. | Satır içeriğini basma; yalnızca dosya adı, satır numarası ve eşleşen desen türünü yaz. `git diff --cached` çıktısında dosya adı için `--name-only` ile ayrı tarama yapılabilir. | Atlas (kancayı Ada yazdı) **Kapalı** (Atlas, 2026-12-01, `feature/atlas-duzeltmeler`): kanca satır içeriğini hiç basmıyor, yalnızca `dosya:satır` ve desen türü. Test: `arac/pre-commit.test.mjs`. |
| G3 | Düşük | `.githooks/pre-commit:5` | Kapsam boşlukları (örnek satırlarla denendi): Google OAuth erişim belirteci (`ya29.`), JWT (`eyJ...eyJ...`), Cloudflare API belirteci yakalanmıyor. Dosya adı denetimi yok: `git add -f google-services.json`, `.dev.vars`, `anahtarlar.json` ve ikili `*.jks`/`*.keystore` (diff'te içerik görünmez) geçer. Kanca `--no-verify` ile atlanabilir ve bulut oturumunda `npm install` çalışmazsa kurulmaz. | Desene `ya29\.[0-9A-Za-z_-]{20,}` ve `eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}` ekle. `git diff --cached --name-only` üzerinde `.gitignore`'daki gizli dosya adlarını reddet. GitHub'da secret scanning / push protection açık olsun (repo ayarı, kullanıcı adımı). Bulut Claude oturum başında `git config core.hooksPath .githooks` çalıştırsın. | Atlas **Kapalı; iki kullanıcı adımı açık** (Atlas, 2026-12-01): `ya29.`, JWT ve `CLOUDFLARE_API_TOKEN`/`CF_API_TOKEN` ataması eklendi (öneksiz Cloudflare belirteci yalnızca bu atama biçiminde yakalanır). `.gitignore`'daki gizli dosya adları `-f` ile eklense de reddedilir; `.example` dosyaları ve silme serbest. Açık: GitHub secret scanning/push protection (kullanıcı) ve Bulut Claude'un oturum başında `git config core.hooksPath .githooks` çalıştırması (CLAUDE.md'ye eklenmesi şefin/kullanıcının kararı). |
| G4 | Düşük | `mobil/src/platform/bildirimler.ts:26-33` | Kanallarda kilit ekranı görünürlüğü ayarlanmamış; mesajın ilk 200 karakteri (`sunucu/src/push.ts` `GOVDE_AZAMI`) kilitli telefonda okunur. Telefon kaybında içerik sızar. | `lockscreenVisibility: AndroidNotificationVisibility.PRIVATE` (expo-notifications). Kanal ayarları ilk oluşturmada sabitlenir; mevcut kurulumda kanalı silip yeniden oluştur veya kullanıcıya not düş. | Mira. **Kapandı** (4ed8568): bütün kanallar PRIVATE. Silip yeniden oluşturma işe yaramaz (Android aynı kimlikli kanalı eski ayarlarıyla geri getirir, kimlikler sözleşmede sabit); bu commit'ten önceki kurulumlarda uygulama verisi temizlenmeli veya yeniden kurulmalı. Cihazda doğrulanacak. |
| G5 | Düşük | `mobil/app.config.ts:28-31` (`android` bloğu) | `android.allowBackup` belirtilmemiş (varsayılan açık). Firebase oturum yenileme belirteci uygulama verisinde; cihaz yedeğine girebilir. | `android: { allowBackup: false, ... }`. Veri sunucuda; yerel yedeğe gerek yok. | Mira. **Kapandı** (660c7de). |
| G6 | Düşük | `arac/mute.mjs:370-383` | `--disa-aktar` anahtarı stdout'a basar. Komutu bir ajan çalıştırırsa anahtar ajanın kaydına girer. | `--disa-aktar` verildiğinde `process.stdout.isTTY` değilse reddet (çıkış 1, "bu bayrak yalnızca etkileşimli terminalde"). Ajan araçları TTY değildir. Dosyaya yazma davranışı kalsın (bkz. K4). | Atlas **Kapalı** (Atlas, 2026-12-01): stdout TTY değilse çıkış 1, anahtar üretilmez, dosya değişmez. Birim testleri ve yönlendirilmiş stdout ile gerçek süreçte denendi. |
| G7 | Bilgi | `sunucu/src/kimlik.ts:126-128` | Firebase yenileme belirteci süresizdir; sunucu iptal kontrolü yapmaz (Admin SDK yok). ID token en fazla 1 saat geçerli. | MVP için yeterli; acil durdurma `IZINLI_EPOSTA` ile yapılır (aşağıda). İsteğe bağlı: `auth_time` 30 günden eskiyse 401 (ayda bir yeniden giriş). | Karar (kullanıcı, 2026-12-01): şimdilik süresiz kalsın; acil durdurma `IZINLI_EPOSTA` ile. Kapalı. |
| G8 | Kapalı | `ortak/` zod <4.6.6 (npm audit, yüksek) | Ayrıntılı tavsiye metni tarafımdan doğrulanmadı. Sunucuda bütün `dogrula` çağrıları `kimlikGerekli` ara katmanından **sonra** çalışıyor (rotalar tek tek kontrol edildi); kimliksiz biri şemaya ulaşamaz. Tek kullanıcılı MVP'de yayın engeli değil. | `feature/zod4` 2026-12-01'de main'e birleşti (zod 4.6.7); kapandı. Birleşmeden önce tavsiyenin türüne bakılsın; kimlik öncesi ayrıştırma eklenirse önem yükselir. | Ada |

## Doğrulanan ve kapanan konular

- **Yerel test kısayolu** (`sunucu/src/kimlik.ts:94-102`): yalnızca `YEREL_TEST_KULLANICI` tanımlıysa, Bearer `yerel_test_` önekliyse ve istek URL'sinin host'u `localhost`/`127.0.0.1`/`[::1]` ise çalışır; değer sabit zamanlı karşılaştırılır; ajan ve yönetim uçlarında kullanılamaz (403). Testler: `sunucu/test/kimlik.test.ts:159-190` (workers.dev adresinde 401 dahil). `wrangler.toml`'da `[vars]` yok; `wrangler deploy` `.dev.vars`'ı yüklemez. Üretim kanıtı kullanıcı adımıdır: `wrangler secret list` (kurulum 5.4) ve 401 denemesi (kurulum 6). **Kapalı**, koşul: o iki kontrol yapılır.
- **Kimlik doğrulama:** yönetim anahtarı SHA-256 özetleri XOR'lanarak sabit zamanlı karşılaştırılıyor, boş secret eşleşmiyor. Ajan anahtarı 256 bit rastgele, sunucuda yalnızca özet. Tür uca uymazsa doğrulamadan önce 403. Firebase: RS256 sabit, `aud`/`iss` proje, `exp` (jose), `sub`, `auth_time`, `email_verified`, `IZINLI_EPOSTA` eşitliği. Bir ajan başka ajan adına yazamaz: gönderen anahtardan gelir, gövdede alan yok.
- **Onay bütünlüğü:** ajanlar `onay`/`red` tipi gönderemez (şema). Karar yalnızca aynı sohbetteki `onay-gerekiyor` mesajına; ikinci karar hem uygulama kontrolüyle hem `mesajlar_tek_karar` benzersiz indeksiyle (yarışta da) 409.
- **Enjeksiyon:** bütün D1 sorguları bağlı parametreli. `LIMIT ${GELEN_AZAMI}` sabit.
- **CSRF/CORS:** çerez yok, Bearer başlık; CORS ara katmanı yok, tarayıcıdan çapraz köken okuma yok.
- **Girdi sınırları:** gövde 64 KB, metin 8000 karakter, `fcm_belirteci` 4096, `idler` en fazla 100.
- **Mobil:** bağlantılar yalnızca `http(s)` olarak ayrıştırılıyor (`mobil/src/cekirdek/metin.ts:16`); derin bağlantı parametreleri şemayla doğrulanıyor ve yalnızca gezinme yapıyor, işlem tetiklemiyor. Yerel depoda gizli değer yok (AsyncStorage kullanılmıyor). `EXPO_PUBLIC_*` gizli değil. http yalnızca yerel ve özel ağ adreslerinde.
- **CLI:** http yalnızca localhost; anahtar hatalarda 12 karakter önekle görünür; yanıtlar ve hata mesajları anahtar içermez.
- **allowScripts:** `esbuild@0.28.2` ve `workerd@1.20261129.1` sürüme sabitli; `@firebase/util` ve `protobufjs` reddedildi. Uygun.

## Kabul edilen riskler

| No | Risk | Gerekçe | Koşul |
|---|---|---|---|
| K1 | Uygulama düzeyinde hız sınırı (429) yok. | Anahtarlar 256 bit, Firebase token'ları imzalı: kaba kuvvet mümkün değil. Geriye kalan risk kimliksiz isteklerle günlük 100k ücretsiz kotayı tüketmek (hizmet kesintisi). Free planda ücret oluşmaz, kota 00:00 UTC'de sıfırlanır. Geçersiz `mute_` denemesi tek indeks okuması, yazma yok. | Kota tükenmesi bir kez bile görülürse Workers Rate Limiting veya özel alan + WAF kuralı yeniden değerlendirilir. |
| K2 | FCM erişim belirteci (~1 saat) D1'de düz metin. | D1'e erişebilen biri Cloudflare hesabına erişmiş demektir; o kişi zaten Worker kodunu değiştirip `FCM_SERVIS_HESABI` secret'ını okuyabilir. Ek açık yaratmıyor. | Cloudflare'de 2FA açık. Hesap API belirteçleri (wrangler login dışında) oluşturulmaz. |
| K3 | Windows'ta CLI'nin 0600 dosya izni etkisiz. | Ev dizini varsayılan olarak kullanıcıya, SYSTEM'e ve yöneticilere açık. | `docs/kurulum.md` 5.2'deki `icacls` adımı klasörü yalnızca kullanıcıya açar; yeni dosyalar bu izni miras alır. |
| K4 | `anahtar-uret bulut --disa-aktar` anahtarı hem ekrana basar hem PC'deki dosyaya yazar. **Karar: davranış kalsın.** | Dosya zaten yönetim anahtarını tutuyor; yönetim anahtarı her ajanın anahtarını yeniden üretebilir. Bulut anahtarının da dosyada olması yeni bir yetki eklemez, `ben --ben bulut` ile yerelden kontrolü sağlar. Asıl risk ekran çıktısı: kullanıcı kendi penceresinde çalıştırır, sonra `Clear-Host` (kurulum 6). G6 ile ajan çalıştırması engellenir. | G6 uygulanır. |
| K5 | Yerel ajanlar aynı `anahtarlar.json` dosyasını okur; `--ben` bir güvenlik sınırı değildir, yönetim anahtarı da aynı dosyada. | Terminal ajanları kullanıcı hesabıyla çalışır ve zaten repo, git ve dosya sistemine erişir. Ayrı anahtarlar hesap verebilirlik içindir, ajanlar arası izolasyon için değil. Etki tavanı: ajan adına mesaj, kullanıcının o ajana yazdıklarını okuma, anahtar döndürme. Kullanıcı uçlarına (tüm geçmiş, kararlar) Firebase olmadan erişilemez. | İsteğe bağlı sertleştirme: Claude Code izinlerinde `.mute` klasörünü okumayı reddeden kural (CLI node süreci olarak okur, etkilenmez). |
| K6 | Bildirim gövdesi (ilk 200 karakter) Google FCM üzerinden geçer. | Bildirimin amacı bu. | Kural: mesajlara anahtar, parola, kişisel veri yazılmaz. G4 kilit ekranını kapatır. |
| K7 | npm audit orta bulguları (postcss, image-size, glob, minimatch). | Expo/Metro derleme zinciri; APK paketine ve Worker'a girmez. | Expo SDK güncellemelerinde yeniden bakılır. |
| K8 | Mobilde uygulama içi kilit yok. | Tek kullanıcı; Android ekran kilidi yeterli. | Telefonda ekran kilidi zorunlu (kurulum 10.3). |

## Telefon kaybında

Sırayla, bilgisayardan. İlk adım dakikalar içinde yapılmalı.

1. **Kullanıcı erişimini anında kes** (geçerli ID token'lar dahil): `cd sunucu; npx wrangler secret put IZINLI_EPOSTA` ve değer olarak `kapali@invalid` gir. Sunucu kullanıcı uçlarında artık herkese 403 döner. Ajanlar çalışmaya devam eder ama onay alamaz.
2. **Bildirimleri durdur:** `node arac\mute.mjs yonetim cihazlar`, sonra kayıp telefonun kimliği için `node arac\mute.mjs yonetim cihaz-iptal <id>`. Emin değilsen hepsini iptal et; yeni telefon kendini yeniden kaydeder.
3. **Firebase oturumunu iptal et:** Firebase konsolu > Authentication > Kullanıcılar > hesabın > "Hesabı devre dışı bırak" (yenileme belirteçleri geçersizleşir).
4. **Google hesabı:** https://myaccount.google.com/device-activity üzerinden kayıp cihazın oturumunu kapat; Android "Cihazımı bul" ile kilitle veya sil.
5. Yeni telefonda: Firebase'de hesabı yeniden etkinleştir, `IZINLI_EPOSTA`'yı gerçek adresle geri yaz, uygulamayı kur ve giriş yap.

Ajan anahtarları ve yönetim anahtarı telefonda değildir; döndürmek gerekmez.

## Oturum süresi

- Firebase ID token 1 saat; uygulama otomatik yeniler. Yenileme belirteci kullanıcı çıkış yapana, hesap devre dışı kalana veya iptal edilene kadar geçerlidir.
- Uygulamadan çıkış: cihaz kaydı silinir (`DELETE /cihazlar/{id}`), Firebase ve Google oturumları kapanır.
- Ajan anahtarlarının süresi yok; `anahtar-uret` ile döndürülür, eskisi aynı işlemde iptal olur.

## Pre-commit kancasının kapsamı

İçerik: `mute_<ajan>_` ve `mute_yonetim_` anahtarları (20+ karakter), PEM özel anahtar başlığı, servis hesabı JSON dosyasındaki `private_key` alanı, Google OAuth erişim belirteci (`ya29.`), JWT, `CLOUDFLARE_API_TOKEN`/`CF_API_TOKEN` ataması. Dosya adı: `.gitignore`'daki gizli dosyalar (`.env*`, `.dev.vars*`, `anahtarlar.json`, `credentials.json`, `google-services.json`, `GoogleService-Info.plist`, servis hesabı JSON'ları, `*.keystore`, `*.jks`, `*.p12`, `*.pem`, `*.key`); `.example` dosyaları hariç, silme serbest. Eşleşmede satır içeriği basılmaz, yalnızca `dosya:satır` ve tür. Yakalamaz: öneksiz belirteçler (ör. atamasız Cloudflare belirteci), `--no-verify` ile atlanan commit'ler, kancası kurulmamış klonlar. Kanca son savunma hattıdır; birincil koruma `.gitignore` ve gizli değerlerin repo dışında (`%USERPROFILE%\.mute`, Worker secret) durmasıdır.

## APK imzalama ve güncelleme

- Günlük kullanılan APK EAS ile, EAS'in ürettiği projeye özel keystore ile imzalanır. Yerel `release` derlemesi React Native şablonunun herkesçe bilinen hata ayıklama anahtarını kullanır; günlük kullanım için kurulmaz.
- Keystore yedeği repo dışında saklanır (`*.jks`, `credentials.json` zaten git dışı).
- Güncelleme aynı keystore ve artan sürüm koduyla, mevcut kurulumun üstüne yapılır. Keystore kaybolursa uygulama kaldırılıp yeniden kurulur; veriler sunucuda olduğu için kayıp yalnızca giriş ve cihaz kaydıdır.
- Firebase'de hem geliştirme hem EAS SHA-1 kayıtlı olmalı; yoksa Google girişi `DEVELOPER_ERROR` verir.

## İnceleme notu: düzeltme dalları (2026-12-01, Kerberos)

İncelenen: `feature/atlas-duzeltmeler` (0346127), `feature/mira-duzeltmeler` (23da618). Kanca, karalama bir repoda elle denendi; Atlas testleri (vitest, 84/84) yeniden çalıştırıldı.

Karar: iki dal da birleştirilebilir. G1, G2, G3, G4, G5, G6 kapanışı doğrulandı. Aşağıdakiler (G9-G16) yeni ve düşük/orta önemde; birleştirmeyi engellemez, ayrı işte kapanır.

| No | Önem | Yer | Bulgu | Kime |
|----|------|-----|-------|------|
| G9 | Orta, kapandı (e7038fa, main cae680f) | `.githooks/pre-commit` (dosya adı `case`) | Dosya adı denetimi büyük/küçük harfe duyarlı. `git add -f .ENV`, `prod.PEM`, `Credentials.json` geçer. Windows'ta `.ENV` ile `.env` aynı dosyadır. | Atlas |
| G10 | Orta | `.githooks/pre-commit` (genel) | Kanca yalnızca yerelde ve `pre-commit` aşamasında çalışır: `--no-verify`, kancası kurulmamış ortam (Bulut Claude) ve `git merge` (pre-commit çalışmaz) atlatır. Sunucu tarafı tarama yok. Öneri: CI'da gitleaks benzeri tarama (Kerberos kurar, kullanıcı onayıyla). | Kerberos Karar (kullanıcı, 2026-12-01): CI taraması (gitleaks) yok; kullanıcı GitHub'da Secret scanning + Push protection'ı açar. Bulut Claude için CLAUDE.md'ye `core.hooksPath` kuralı eklendi (2dfcb13). Kerberos notu: GitHub'ın hazır desenleri `mute_<ajan>_` anahtarlarını tanımaz; özel desen (custom pattern) tanımlanmazsa Bulut Claude'un kancasız push'unda Mute anahtarı korumasızdır. Özel depoda Secret Protection ücretli olabilir; ayarın gerçekten etkin olduğu Settings > Code security'de doğrulanmalı. |
| G11 | Düşük, kapandı (e7038fa, main cae680f) | `.githooks/pre-commit` (içerik) | Eksik desenler: `sk-ant-`, `ghp_`/`github_pat_`, `AIza`, `EXPO_TOKEN=`, `AKIA`, `BEGIN PGP PRIVATE KEY BLOCK`. Hepsi denendi, geçti. | Atlas |
| G12 | Düşük, kapandı (e7038fa, main cae680f) | `.githooks/pre-commit` (içerik) | İkili sayılan dosyalar taranmaz: NUL içeren dosya ve `.gitattributes` ile `-diff` işaretlenen dosya, içinde Mute anahtarı olsa da geçer. Öneri: diff komutuna `--text --no-textconv` eklemek. | Atlas |
| G13 | Düşük, kapandı (e7038fa, main cae680f) | `.githooks/pre-commit` (dosya adı) | Tırnak, sekme veya ters bölü içeren yollar git tarafından tırnaklanır; `d"q/.env` adı `.env"` olarak okunur ve geçer (Linux'ta mümkün, Windows git reddeder). Öneri: `--name-only -z` ve `read -d ''` yerine `tr '\0' '\n'` yoluyla tırnaksız okuma. | Atlas |
| G14 | Düşük, kapandı (e7038fa, main cae680f) | `.githooks/pre-commit` (hariç tutma) | Kancanın kendisi taranmaz; kanca dosyasına yazılan gizli değer geçer. Öneri: kancadaki desenler kendileriyle eşleşmeyecek biçimde yazılıp hariç tutma kaldırılabilir. | Atlas |
| G15 | Düşük, kapandı (d67345d) | `mobil/src/platform/uygulama-baglami.tsx` (`api` useMemo) | `MOD.tur === "hata"` iken `api` yine `sahteApi` döner. Oturum kapısı (`_layout.tsx`) ekranları kapattığı için bugün erişilemez; ama hata modunda varsayılanın sahte olması kapalı-hata ilkesine aykırı. Öneri: hata modunda her çağrıda hata fırlatan bir API. | Mira |
| G16 | Düşük, kapandı (345cfd1) | `mobil/app.config.ts` `derlemeDenetimi` | Katı profilde (`preview` vb.) `http://192.168…` adresi kabul edilir. Sürüm APK'sında düz HTTP'ye izin verilmemeli. Öneri: `siki` iken yalnızca `https://`. | Mira |

Doğrulananlar:
- G2: kanca hiçbir durumda satır içeriğini basmıyor; 15 denemede çıktıda anahtar 0 kez geçti. Yollar `cut -f1` ile ayrılıyor, desen adı sabit.
- G6: `--disa-aktar` TTY denetimi, dosya yazma denemesinden ve `POST /yonetim/ajanlar/{ajan}/anahtar` isteğinden önce; anahtar üretilmiyor, dosyaya dokunulmuyor. Sahte TTY (`script`) ile atlatılabilir; bu kasıtlı bir kullanıcı eylemidir, kabul edilen risk.
- G1: sürüm derlemesinde (`__DEV__` false) adres yoksa mod `hata`; kimlik yüklenmez, oturum `yok` olur, giriş düğmesi kapalı. EAS dışı yerel sürüm derlemesinde app.config denetimi çalışmaz ama çalışma anı denetimi yine kapatır.
- eas.json: `appVersionSource: remote` ve `environment` güvenlik riski taşımaz. `EXPO_PUBLIC_*` değerleri APK'ya gömülür; EAS'ta `secret` görünürlüğüyle tutulmamalı, içine gizli değer konmamalı. `google-services.json` içindeki Firebase API anahtarı zaten APK'dadır, gizli sayılmaz; Firebase tarafında paket adı ve SHA-1 kısıtı açık kalmalı.
- G15, G16 düzeltmesi (Mira, `feature/mira-duzeltmeler` d67345d ve 345cfd1) incelendi: hata modunda `kapaliApi` her çağrıyı `YapilandirmaHatasi` ile reddediyor; development dışı EAS profilinde yalnızca `https://` kabul ediliyor. Mobil testler 122/122 yeniden çalıştırıldı.
- G9, G11-G14 düzeltmesi (Atlas, `feature/kanca-sertlestirme` e7038fa) incelendi ve kanca karalama repoda yeniden saldırıya sokuldu: `.ENV`, `Prod.PEM`, `Credentials.JSON`, `-diff` ve NUL içeren dosya, UTF-16 dosya, PGP, `sk-ant-`, `ghp_`, `AIza`, `AKIA`, `EXPO_TOKEN` (çıplak ve `export ... "..."`), kancaya yazılan anahtar, `d"q/.env`, sekmeli ve satır sonlu yollar: hepsi reddedildi. `.Env.Example`, zararsız dosya ve kancadaki zararsız değişiklik geçti. Hiçbir çıktıda gizli değer yok. arac vitest 104/104. Maddeler dal main'e birleşince kapanır.
