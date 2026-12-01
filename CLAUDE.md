# Mute: çalışma düzeni

Bu projede iki Claude birlikte çalışır ve GitHub reposu üzerinden senkron kalır:
- **Terminal Claude** (kullanıcının bilgisayarı): ana geliştirme. Ajan ekibi (saul, ada, mira, atlas, murphy, kerberos) burada çalışır; kullanıcı ajanlarla doğrudan konuşabilir.
- **Bulut Claude** (claude.ai/code oturumu): ikinci göz. İnceleme, araştırma, uzun süren işler ve kullanıcının ayrıca istediği görevler.

Kurallar:
- İşe başlamadan önce `git pull` yap; küçük ve anlamlı commit'ler at, sık push'la.
- Terminal Claude `main` üzerinde veya `feature/<konu>` dallarında çalışır.
- Bulut Claude `main`'e doğrudan push'lamaz; `bulut/<konu>` dallarında çalışır, birleştirmeyi kullanıcı onaylar.
- Ortak bilgi `docs/` altında durur: gereksinimler, kararlar, API sözleşmesi, veri modeli. Kararlar sohbette kalmaz, buraya yazılır.
- Gizli bilgiler (.env, anahtarlar) asla commit'lenmez.
- Oturum başında (özellikle Bulut Claude) `git config core.hooksPath .githooks` çalıştır; gizli değer kancası ancak böyle devreye girer. `--no-verify` kullanılmaz.
