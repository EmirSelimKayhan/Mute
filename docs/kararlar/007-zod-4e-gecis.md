# 007. zod 4'e geçiş

Durum: Kabul edildi (2026-12-01). Kullanıcı onayıyla main'e birleştirildi; birleştirmeden sonra bütün testler yeşil.

## Bağlam

`npm audit`, zod `<4.6.6` için yüksek seviyeli bir açık bildirdi: GHSA-mrhx-c7xc-m3w5 (CWE-770, yalnızca erişilebilirliği etkiliyor). zod, dizi, küme ve sözlük şemalarında `.max()` gibi boyut sınırlarını ancak bütün öğeleri gezdikten sonra denetliyordu. Bu yüzden sınırı aşan, kötü öğelerle dolu bir girdi öğe başına bir sorun nesnesi üretir ve belleği tüketebilir. Düzeltme (zod#6652) boyut sınırını öğeleri gezmeden önce denetliyor ve yalnızca 4.6.6 ve sonrasında var. zod 3 için yama çıkmadı; 3.25.x içindeki `zod/v4` alt yolu da eski bir 4.0 kopyası ve aynı açığı taşıyor.

Bizdeki etki: sunucunun gelen istekleri doğruladığı şemalar arasında dizi içeren tek şema `AjanAlindiIstekSema` (`POST /ajan/alindi`, `idler: array.max(100)`). Ölçüm, zod 3.25.76 ile 1.000.000 kötü öğenin 1.000.001 sorun nesnesi ürettiğini gösterdi (yaklaşık 0,8 sn). Uç bir ajan anahtarı istediği için saldırganın geçerli bir anahtarı olması gerekir. Worker'ın gövdeyi `JSON.parse` ile açması da zaten büyük bir bellek maliyeti; zod bunun üstüne sorun nesneleriyle bir katsayı ekliyordu. Gerçek risk düşük-orta, ama düzeltmenin tek yolu zod 4.

## Seçenekler

1. **zod 4.6.7'ye geçmek (seçilen).** Değişiklik küçük çıktı: `ortak/src/semalar.ts` içinde 3 satır, `sunucu/src/hata.ts` içinde 3 satır. zod 3 artık bakım almayan bir dal; nasılsa yapılacak bir geçişi şimdi, sözleşme küçükken yapmak ucuz.
2. **zod 3'te kalıp önlem almak.** `/ajan/alindi` gövdesini doğrulamadan önce elle uzunluk denetimi yapmak ve audit uyarısını kabul etmek. Kod değişikliği daha az olurdu, ama uyarı açık kalır, aynı tuzak gelecekte eklenecek her dizi alanında tekrar kurulur ve bakımı biten bir sürüme bağlı kalırız.
3. **`zod/v4` alt yolu (zod 3.25 içinde).** Açığı kapatmıyor, elendi.

## Karar

`ortak`, `mobil` ve `sunucu` paketlerinde `zod@^4.6.7`, klasik API (`import { z } from "zod"`) kullanılıyor. `sunucu` zod'u artık açıkça bağımlılık olarak bildiriyor (yalnızca tip olarak kullanıyor ama hoisting'e güvenmiyoruz).

Sözleşmeyi korumak için yapılan uyarlamalar:

- `ZamanSema`: `z.iso.datetime({ offset: false, precision: 3 })`. Davranış aynı: yalnızca `Z` ve tam 3 hane milisaniye kabul ediliyor.
- `HataYanitSema.alanlar`: `z.record(z.string(), z.string())` (zod 4'te record iki argüman istiyor).
- `OzetYanitSema.bekleyen`: `z.partialRecord(AjanSema, ...)`. zod 4'te enum anahtarlı `z.record` bütün anahtarları zorunlu kılıyor; zod 3 kısmi sözlüğü kabul ediyordu. Sunucu bugün sekiz ajanın hepsini döndürüyor, ama kabul kuralını değiştirmemek için kısmi kaldı.
- `dogrula`: `ZodType<T, unknown>`. Yol parçaları `String` ile birleştiriliyor (zod 4'te yol tipi `PropertyKey[]`).

## Doğrulama

- `ortak/src/semalar.uyum.test.ts`: her istek ve yanıt şeması için kabul/ret kararını ve `alanlar` anahtarlarına dönüşen hata yollarını sabitleyen 70 vakalık derlem. Önce zod 3 ile yeşil olarak commit'lendi, geçişten sonra değiştirilmeden yine yeşil. Buna, sınırı aşan bir dizinin tek sorunla reddedildiğini sınayan bir regresyon testi eklendi.
- Sunucu, mobil ve arac testleri değişmeden geçiyor. Metro paketlemesi (`expo export --platform android`) çalışıyor.

## Sonuçlar

- Hata gövdesinin **biçimi** (`{ hata: { kod, mesaj, alanlar? } }`), kodlar ve `alanlar` anahtarları değişmedi.
- Hata **metinleri** değişti, çünkü zod 4'ün varsayılan İngilizce mesajları farklı. Örneğin `"Required"` yerine `"Invalid input: expected string, received undefined"`, `"String must contain at most 8000 character(s)"` yerine `"Too big: expected string to have <=8000 characters"` geliyor. `docs/api.md` mesaj metnini sözleşmeye bağlamıyor ve hiçbir test metne bakmıyor. Ancak mobil, `gecersiz_istek` durumunda sunucunun `mesaj` alanını kullanıcıya olduğu gibi gösteriyor (`hataMesaji`). Bu sorun zod 3'te de vardı. Türkçe mesaj istenirse `z.config(z.locales.tr())` veya kendi hata haritamız ayrı bir karar olarak ele alınmalı.
- `@cloudflare/vitest-plugin` kendi iç zod@4.6.6 kopyasını getiriyor; bu sürüm etkilenmiyor ve yalnızca test aracında kullanılıyor.
