# Mute: kurulum (kullanıcı adımları)

Hazırlayan: Kerberos. Tarih: 2026-12-01. Hedef: Windows 11, PowerShell.
Güvenlik kararları ve telefon kaybı prosedürü: `docs/guvenlik.md`.

Bu belgedeki adımları **sen** uygularsın. Ajanlar hesap açmaz, secret oluşturmaz, deploy etmez.

## 0. Değişmez kurallar

- **Ücretsiz katman.** Cloudflare Free plan (kart girilmez), Firebase Spark (Blaze'e geçilmez), Expo Free. Bir ekran kart, "upgrade" veya "Blaze" isterse dur; o yol bu projenin yolu değil. Sınırlar: `docs/kararlar/001-backend-cloudflare-workers-d1.md`.
- **İki adımlı doğrulama (2FA).** Cloudflare, Google (Firebase), Expo ve GitHub hesaplarında açık olmalı. Cloudflare hesabını ele geçiren veritabanını da secret'ları da ele geçirir.
- **Gizli değerler ekrana, sohbete, commit'e girmez.** Yönetim anahtarı, ajan anahtarları, servis hesabı JSON'u. Gizli değer içeren komutları Claude'a çalıştırtma; kendi PowerShell pencerende çalıştır. Claude'a yalnızca sonucu ("tamam", "401 aldım") söyle.
- `.dev.vars`, `google-services.json`, keystore, `anahtarlar.json` asla commit'lenmez (`.gitignore` ve pre-commit kancası korur, ama son savunma sensin).

Yer tutucular: `<alt-alan>` = Cloudflare'in sana verdiği workers.dev alt alan adı, `<proje-id>` = Firebase proje kimliği.

## 1. Bilgisayar hazırlığı

PowerShell'i normal kullanıcı olarak aç.

1. Betik çalıştırma izni (yoksa `npx` "running scripts is disabled" hatası verir):
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```
2. Node.js LTS ve Git:
   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Git.Git
   ```
   PowerShell'i kapatıp aç. `node --version` 20 veya üzeri olmalı.
3. Repo ve bağımlılıklar:
   ```powershell
   cd "$env:USERPROFILE\Desktop\Projects\Mute"
   git pull
   npm install
   git config core.hooksPath
   ```
   Son komut `.githooks` yazmalı. Yazmıyorsa: `git config core.hooksPath .githooks`.

## 2. Android Studio (yerel derleme ve adb)

Bilgisayarda Android SDK yok (`ANDROID_HOME` tanımsız). Yerel derleme ve telefona USB ile yükleme için gerekli.

1. Kur ve bir kez aç; ilk açılış sihirbazında "Standard" kurulumu seç (SDK, Platform-Tools, emülatör iner):
   ```powershell
   winget install Google.AndroidStudio
   ```
2. Android Studio > More Actions > SDK Manager:
   - SDK Platforms: en güncel kararlı Android sürümü.
   - SDK Tools: Android SDK Build-Tools, Android SDK Platform-Tools, Android SDK Command-line Tools.
3. Ortam değişkenleri (kalıcı, yalnızca senin kullanıcın için):
   ```powershell
   [Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
   [Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Android\Android Studio\jbr", "User")
   $yol = [Environment]::GetEnvironmentVariable("Path", "User")
   [Environment]::SetEnvironmentVariable("Path", "$yol;$env:LOCALAPPDATA\Android\Sdk\platform-tools", "User")
   ```
   PowerShell'i kapatıp aç. `adb version` ve `java -version` çalışmalı.
4. Telefon: Ayarlar > Telefon hakkında > Yapım numarası'na 7 kez dokun. Geliştirici seçenekleri > USB hata ayıklama: açık. USB ile bağla, telefondaki izni onayla, sonra:
   ```powershell
   adb devices
   ```
   Cihaz `device` durumunda görünmeli.

## 3. Cloudflare (sunucu ve veritabanı)

1. https://dash.cloudflare.com/sign-up ile hesap aç. **Free plan. Kart girme.** Profil > Authentication'da 2FA'yı aç.
2. Giriş ve veritabanı (`sunucu` klasöründen):
   ```powershell
   cd "$env:USERPROFILE\Desktop\Projects\Mute\sunucu"
   npx wrangler login
   npx wrangler d1 create mute
   ```
   Tarayıcı açılır, izin verirsin. `d1 create` çıktısındaki `database_id` değerini `sunucu/wrangler.toml` içindeki `00000000-...` yerine yaz (wrangler kendisi eklemeyi teklif ederse kabul edebilirsin; tek `[[d1_databases]]` bloğu kaldığından emin ol). Bu kimlik gizli değildir; commit'lenebilir.
3. Tabloları oluştur:
   ```powershell
   npx wrangler d1 migrations apply mute --remote
   ```
4. İlk deploy (adresi öğrenmek için):
   ```powershell
   npx wrangler deploy
   ```
   İlk seferde workers.dev alt alan adı seçmen istenir. Çıktıdaki adres: `https://mute-sunucu.<alt-alan>.workers.dev`. Bunu not et.
   Bu anda secret'lar henüz yok; sunucu bu durumda kapalı başarısız olur (yönetim anahtarı boşken hiçbir anahtar eşleşmez, kullanıcı uçları 500 döner). Adım 5'e hemen geç.
5. Sağlık kontrolü:
   ```powershell
   Invoke-RestMethod "https://mute-sunucu.<alt-alan>.workers.dev/v1/saglik"
   ```
   `durum: ok` görmelisin.
6. **Bulut Claude erişimini şimdi dene** (Atlas'ın notu: claude.ai/code'dan workers.dev'e erişim deploy olmadan denenemedi). Bulut oturumunda ağ izni ayarlandıktan sonra (Bölüm 9) oradan da `/v1/saglik` çağrılır. Erişim yoksa mimari risk büyür; şefe hemen bildir.

## 4. Firebase (Google girişi ve push)

1. https://console.firebase.google.com > Proje ekle. Google Analytics'i kapat. Plan **Spark** kalır; yükseltme önerilerini reddet. Google hesabında 2FA açık olmalı.
2. Proje ayarları > Genel: **Proje kimliği** (`<proje-id>`) not edilir.
3. Android uygulaması ekle:
   - Paket adı: `com.mute.uygulama`
   - SHA-1: geliştirme derlemesinin imza özeti. Almak için (Bölüm 2 bitmiş olmalı):
     ```powershell
     cd "$env:USERPROFILE\Desktop\Projects\Mute\mobil"
     npx expo prebuild -p android
     cd android
     .\gradlew signingReport
     ```
     `Variant: debug` altındaki `SHA1` değerini gir. EAS derlemesinin SHA-1'i Bölüm 8.3'te ayrıca eklenir.
   - `google-services.json` indir ve `mobil\google-services.json` olarak koy. (Git dışıdır. Kontrol: `git status` bu dosyayı göstermemeli.)
4. Authentication > Başlayın > Oturum açma yöntemi > **Google**: etkinleştir, destek e-postasını seç, kaydet. Aynı ekranda "Web SDK yapılandırması" altındaki **Web istemci kimliğini** not et (mobil `.env` için, gizli değil).
5. Servis hesabı anahtarı (FCM gönderimi için):
   Proje ayarları > Hizmet hesapları > Yeni özel anahtar oluştur. Bir JSON dosyası iner. **Bu dosya tam yetkili bir gizli anahtardır.** Bölüm 5.3'te Worker secret'ı yapılıp silinecek.

## 5. Sunucu secret'ları

`sunucu` klasöründe, kendi PowerShell penceren. Değerleri sohbetlere yapıştırma.

1. İzinli e-posta (telefonda giriş yapacağın Google hesabı) ve proje kimliği. Komut değeri sorar; yaz, Enter:
   ```powershell
   npx wrangler secret put IZINLI_EPOSTA
   npx wrangler secret put FIREBASE_PROJE_ID
   ```
2. Yönetim anahtarı ve `anahtarlar.json`. Anahtar üretilir, dosyaya yazılır ve panoya kopyalanır; ekrana basılmaz:
   ```powershell
   $d = "$env:USERPROFILE\.mute"
   New-Item -ItemType Directory -Force $d | Out-Null
   icacls $d /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" /T
   $b = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
   $yonetim = "mute_yonetim_" + [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')
   $json = @{ sunucu = "https://mute-sunucu.<alt-alan>.workers.dev"; yonetim_anahtari = $yonetim; anahtarlar = @{} } | ConvertTo-Json
   [System.IO.File]::WriteAllText("$d\anahtarlar.json", $json)
   Set-Clipboard -Value $yonetim
   Remove-Variable yonetim, b, json
   npx wrangler secret put YONETIM_ANAHTARI
   ```
   Son komut değeri sorduğunda sağ tıkla (veya Ctrl+V) ve Enter. Ardından panoyu temizle:
   ```powershell
   Set-Clipboard -Value " "
   ```
   Pano geçmişi (Win+V) açıksa oradaki girdiyi de sil.
   Neden böyle: `icacls` klasörü yalnızca sana açar (Windows'ta CLI'nin 0600 izni etkisizdir). `WriteAllText` dosyayı BOM'suz yazar; `Set-Content -Encoding utf8` BOM ekler ve CLI dosyayı okuyamaz.
3. FCM servis hesabı (indirilen dosyanın yolunu yaz). Tek satıra çevrilip doğrudan aktarılır:
   ```powershell
   $sa = "$env:USERPROFILE\Downloads\<indirilen-dosya>.json"
   (Get-Content -Raw $sa) -replace "\r?\n", "" | npx wrangler secret put FCM_SERVIS_HESABI
   Remove-Item $sa
   ```
   Çöp kutusuna veya başka klasöre kopyası kaldıysa onu da sil. Yerelde (`.dev.vars`) gerçek servis hesabı tutma; yerel denemede `{}` yeterli.
4. **Üretim kontrolü** (zorunlu):
   ```powershell
   npx wrangler secret list
   ```
   Tam olarak şu dört ad görünmeli: `FCM_SERVIS_HESABI`, `FIREBASE_PROJE_ID`, `IZINLI_EPOSTA`, `YONETIM_ANAHTARI`.
   **`YEREL_TEST_KULLANICI` görünüyorsa** hemen sil: `npx wrangler secret delete YEREL_TEST_KULLANICI`.
   Asla `wrangler secret bulk .dev.vars` çalıştırma; yerel test değişkeni üretime taşınır.

## 6. Ajan anahtarları

Repo kökünde, kendi PowerShell penceren:

```powershell
cd "$env:USERPROFILE\Desktop\Projects\Mute"
node arac\mute.mjs yonetim cihazlar
```
"Kayıtlı cihaz yok." görmelisin. Bu, yönetim anahtarının sunucudakiyle eşleştiğini kanıtlar. 401 alırsan Bölüm 5.2'yi tekrarla.

Terminal ajanlarının 7 anahtarı (ekrana basılmaz, dosyaya yazılır):
```powershell
foreach ($a in "sef","saul","ada","mira","atlas","murphy","kerberos") { node arac\mute.mjs yonetim anahtar-uret $a }
```

Bulut Claude anahtarı (bir kez ekrana basılır, Bölüm 9'da kullanılır):
```powershell
node arac\mute.mjs yonetim anahtar-uret bulut --disa-aktar
```
Anahtarı Bölüm 9.1'deki alana yapıştırır yapıştırmaz `Clear-Host` ile ekranı temizle. Bu komutu Claude'a çalıştırtma: çıktı sohbet kaydına girer.

Kontrol:
```powershell
node arac\mute.mjs ben --ben ada
node arac\mute.mjs gonder --ben sef "Kurulum denemesi"
```
İlki "ada ... geçerli" demeli. Üretim kısayolunun kapalı olduğunun kanıtı (401 beklenir):
```powershell
try { Invoke-RestMethod "https://mute-sunucu.<alt-alan>.workers.dev/v1/sohbetler" -Headers @{ Authorization = "Bearer yerel_test_deneme" } } catch { $_.Exception.Response.StatusCode.value__ }
```

## 7. Mobil: geliştirme derlemesi (USB ile)

1. `mobil\.env.example` dosyasını `mobil\.env` olarak kopyala ve doldur (bu değerler APK'ya gömülür, gizli değildir):
   ```
   EXPO_PUBLIC_API_ADRESI=https://mute-sunucu.<alt-alan>.workers.dev
   EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID=<Bölüm 4.4'teki web istemci kimliği>
   ```
2. Telefon USB ile bağlıyken:
   ```powershell
   cd "$env:USERPROFILE\Desktop\Projects\Mute\mobil"
   npx expo run:android --device
   ```
   Uygulama telefona yüklenir ve bilgisayardaki Metro'ya bağlanır. Bu derleme günlük kullanım için değil, geliştirme içindir (bkz. 8).

## 8. Mobil: günlük kullanılacak APK (EAS)

`google-services.json` ve `.env` git dışındadır, EAS'e yüklenmez; değerler 4. adımdaki EAS ortam değişkenleriyle gelir. `preview` profilinde bunlardan biri eksikse derleme **hata ile durur** (`docs/guvenlik.md` G1); sessizce sahte modda APK çıkmaz.

Neden EAS: yerelde `--variant release` ile üretilen APK, React Native şablonunun herkese açık hata ayıklama anahtarıyla imzalanır. EAS projeye özel bir anahtar üretir.

1. https://expo.dev hesabı aç (Free plan, ayda 15 Android derlemesi). 2FA'yı aç.
2. Bağla:
   ```powershell
   cd "$env:USERPROFILE\Desktop\Projects\Mute\mobil"
   npx eas-cli login
   npx eas-cli init
   ```
   `init`, `app.config.ts` dinamik olduğu için `projectId`'yi kendisi yazamayabilir; çıktıdaki kimliği Mira'ya ver (gizli değil).
3. İmza anahtarı (keystore) ve SHA-1:
   ```powershell
   npx eas-cli credentials -p android
   ```
   `preview` profili > Keystore > yeni keystore oluştur. Gösterilen **SHA1** değerini Firebase > Proje ayarları > Android uygulaması > "Parmak izi ekle" ile ekle. Sonra `google-services.json`'u yeniden indir ve `mobil\` içindekiyle değiştir.
   **Yedek:** aynı menüden keystore'u indir (`credentials.json` ve `.jks`). Repo dışında, parola yöneticisinde veya şifreli bir yerde sakla. Kaybedilirse APK güncellenemez; uygulama kaldırılıp yeniden kurulur (sunucudaki veri kaybolmaz).
4. EAS ortam değişkenleri (gizli değerler değil):
   ```powershell
   npx eas-cli env:create --environment preview --name EXPO_PUBLIC_API_ADRESI --value "https://mute-sunucu.<alt-alan>.workers.dev" --visibility plaintext
   npx eas-cli env:create --environment preview --name EXPO_PUBLIC_GOOGLE_WEB_ISTEMCI_ID --value "<web istemci kimliği>" --visibility plaintext
   npx eas-cli env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --value .\google-services.json --visibility sensitive
   ```
5. Derle:
   ```powershell
   npx eas-cli build -p android --profile preview
   ```
   Bitince verilen bağlantıyı telefonda aç, APK'yı indir, "bilinmeyen kaynaklardan yükleme" iznini yalnızca o tarayıcı için ver, kur, sonra izni geri kapat.

**Güncelleme:** aynı komutla yeni derleme alınır ve üstüne kurulur. Aynı keystore ile imzalandığı sürece veriler korunur. Sürüm kodu EAS tarafından otomatik artırılır (`eas.json`: `autoIncrement`, `appVersionSource: remote`).

**Kilit ekranı (G4):** bildirim kanalları içeriği kilit ekranında gizler. Android kanal ayarını ilk kurulumda sabitler; bu ayardan önce kurulmuş bir geliştirme derlemesi varsa uygulamayı kaldırıp yeniden kur (veya Ayarlar > Uygulamalar > Mute > Depolama > Verileri temizle).

## 9. Bulut Claude (claude.ai/code)

1. Ortam ayarlarında ortam değişkenleri:
   - `MUTE_SUNUCU` = `https://mute-sunucu.<alt-alan>.workers.dev`
   - `MUTE_ANAHTAR` = Bölüm 6'daki **yalnızca `bulut`** anahtarı. Yönetim anahtarı veya başka ajanın anahtarı buraya asla girmez.
2. Ağ erişimi: özel izin listesine `mute-sunucu.<alt-alan>.workers.dev` (veya `*.workers.dev`) ekle.
3. Bulut oturumunda dene:
   ```bash
   node arac/mute.mjs ben
   ```
   "bulut ... geçerli" görmelisin. Ağ hatası alırsan şefe bildir (Bölüm 3.6).

## 10. Telefon

1. Mute'u aç, Google ile giriş yap (IZINLI_EPOSTA hesabı). Bildirim iznini ver.
2. Pil: Ayarlar > Uygulamalar > Mute > Pil > **Kısıtlamasız**. (Uygulamanın Ayarlar ekranındaki bağlantı da buraya götürür.)
3. Telefonda ekran kilidi (PIN veya biyometrik) açık olmalı. Mute'un kendi kilidi yok; onay düğmeleri ekran kilidine güvenir.
4. Uçtan uca deneme: bilgisayarda `node arac\mute.mjs onay --ben sef --bekle 2m "Deneme onayı"`. 10 saniye içinde bildirim gelmeli; Onayla'ya bas; komut "Karar: ONAY" yazmalı.

## 11. Bakım

- **Sunucu güncellemesi:** `cd sunucu; npx wrangler d1 migrations apply mute --remote; npx wrangler deploy`. Sonra `npx wrangler secret list` ile Bölüm 5.4 kontrolü.
- **Anahtar döndürme:** `node arac\mute.mjs yonetim anahtar-uret <ajan>` eskisini anında iptal eder. Yönetim anahtarı sızdıysa Bölüm 5.2'yi yeni değerle tekrarla.
- **Telefon kaybı veya çalınması:** `docs/guvenlik.md`, "Telefon kaybında".
- **Ücretsiz sınır aşılırsa:** istekler hata döner, ücret alınmaz. Gece 00:00 UTC'de sıfırlanır.
