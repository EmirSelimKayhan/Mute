# Mute

Mute, tek bir kullanıcı ile onun yapay zeka ajan ekibi arasında çift yönlü çalışan bir Android mesajlaşma uygulaması. Ajanlar `mute` CLI'si ile mesaj gönderir; kullanıcı mesajları push bildirimiyle telefonunda alır ve aynı uygulamadan cevap verir.

## Yapı

| Klasör | İçerik | Sahibi |
|---|---|---|
| `ortak/` | API tipleri ve zod şemaları (sözleşmenin kod hâli) | Ada |
| `sunucu/` | Cloudflare Worker (Hono) ve D1 göçleri | Atlas |
| `arac/` | `mute` CLI (bağımlılıksız Node betiği) | Atlas |
| `mobil/` | Expo (React Native) Android uygulaması | Mira |

## Geliştirme

Gerekenler: Node.js 20 veya üzeri.

```
npm install          # bağımlılıkları kurar, pre-commit kancasını etkinleştirir
npm run lint
npm run typecheck
npm test
```

Gizli bilgiler (ajan anahtarları, yönetim anahtarı, Firebase servis hesabı, `google-services.json`, keystore) asla commit'lenmez. Pre-commit kancası `mute_` önekli anahtarları ve özel anahtarları engeller. Hesap kurulumu ve yayına alma adımları: `docs/kurulum.md` (Kerberos).

## Belgeler
- `docs/gereksinimler.md`: ne yapıyoruz, kimin için, "bitti" ne demek (Saul)
- `docs/mimari.md`: mimari genel bakış (Ada)
- `docs/kararlar/`: teknik kararlar, ADR (Ada)
- `docs/api.md`, `docs/veri-modeli.md`: API sözleşmesi ve veri modeli (Ada)
- `GLOSSARY.md`: terimler sözlüğü
