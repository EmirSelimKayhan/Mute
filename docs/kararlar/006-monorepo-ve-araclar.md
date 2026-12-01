# 006. Monorepo ve araçlar

Durum: Kabul edildi (2026-12-01)

Tek repoda npm workspaces kullanıyoruz: `ortak/`, `sunucu/`, `mobil/`, `arac/`. Dil TypeScript (strict). Lint ve format için Biome, testler için Vitest kullanılır. Doğrulama şemaları `ortak/` içinde zod ile yazılır; sunucu bunları gelen istekleri doğrulamak için, mobil uygulama ve CLI ise tip olarak kullanır. pnpm veya Turborepo kullanılmaz: dört paket için npm workspaces yeterli, ve Expo'nun npm ile monorepo desteği sorunsuz.

İstisna: `arac/mute.mjs` kurulum gerektirmeden çalışmalı, çünkü Bulut Claude'da da çalıştırılıyor. Bu yüzden `ortak/`'a bağımlı değildir ve tiplerini JSDoc ile belirtir.
