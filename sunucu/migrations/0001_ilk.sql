-- Mute ilk şema. Kaynak: docs/veri-modeli.md (v1). Değişiklik yeni göç dosyasıyla yapılır, bu dosya düzenlenmez.

CREATE TABLE ajanlar (
  id          TEXT PRIMARY KEY CHECK (id IN ('sef','saul','ada','mira','atlas','murphy','kerberos','bulut')),
  gorunen_ad  TEXT NOT NULL,
  sira        INTEGER NOT NULL
);

INSERT INTO ajanlar (id, gorunen_ad, sira) VALUES
  ('sef', 'Şef', 0),
  ('saul', 'Saul', 1),
  ('ada', 'Ada', 2),
  ('mira', 'Mira', 3),
  ('atlas', 'Atlas', 4),
  ('murphy', 'Murphy', 5),
  ('kerberos', 'Kerberos', 6),
  ('bulut', 'Bulut Claude', 7);

CREATE TABLE ajan_anahtarlari (
  id            TEXT PRIMARY KEY,
  ajan_id       TEXT NOT NULL REFERENCES ajanlar(id),
  ozet          TEXT NOT NULL UNIQUE,
  onek          TEXT NOT NULL,
  olusturma     TEXT NOT NULL,
  son_kullanim  TEXT,
  iptal         TEXT
);

-- Bir ajanın aynı anda en fazla bir geçerli anahtarı olur.
CREATE UNIQUE INDEX ajan_anahtarlari_tek_gecerli ON ajan_anahtarlari (ajan_id) WHERE iptal IS NULL;

CREATE TABLE mesajlar (
  id          TEXT PRIMARY KEY,
  ajan_id     TEXT NOT NULL REFERENCES ajanlar(id),
  yon         TEXT NOT NULL CHECK (yon IN ('ajandan','kullanicidan')),
  tip         TEXT NOT NULL,
  metin       TEXT NOT NULL CHECK (length(metin) <= 8000),
  yanit_id    TEXT REFERENCES mesajlar(id),
  istemci_id  TEXT,
  olusturma   TEXT NOT NULL,
  alinma      TEXT,
  okunma      TEXT,
  CHECK (
    (yon = 'ajandan' AND tip IN ('bilgi','ilerleme','tamamlandi','soru','onay-gerekiyor','hata') AND length(metin) >= 1)
    OR
    (yon = 'kullanicidan' AND tip IN ('metin','onay','red'))
  ),
  CHECK (tip NOT IN ('onay','red') OR yanit_id IS NOT NULL),
  CHECK (tip <> 'metin' OR length(trim(metin)) >= 1),
  CHECK (yon = 'kullanicidan' OR alinma IS NULL),
  CHECK (yon = 'ajandan' OR okunma IS NULL)
);

-- Bir onay isteğine en fazla bir karar.
CREATE UNIQUE INDEX mesajlar_tek_karar ON mesajlar (yanit_id) WHERE tip IN ('onay','red');
-- Tekrar denemede çift kayıt olmasın.
CREATE UNIQUE INDEX mesajlar_istemci_id ON mesajlar (ajan_id, yon, istemci_id) WHERE istemci_id IS NOT NULL;
-- Sohbet sayfalaması.
CREATE INDEX mesajlar_sohbet ON mesajlar (ajan_id, id);
-- Kuyruk (bekleyen kullanıcı mesajları).
CREATE INDEX mesajlar_kuyruk ON mesajlar (ajan_id) WHERE yon = 'kullanicidan' AND alinma IS NULL;
-- Okunmamış ajan mesajları.
CREATE INDEX mesajlar_okunmamis ON mesajlar (ajan_id) WHERE yon = 'ajandan' AND okunma IS NULL;

CREATE TABLE cihazlar (
  id             TEXT PRIMARY KEY,
  fcm_belirteci  TEXT NOT NULL UNIQUE,
  olusturma      TEXT NOT NULL,
  son_gorulme    TEXT NOT NULL,
  iptal          TEXT
);

CREATE TABLE sistem_degerleri (
  anahtar          TEXT PRIMARY KEY,
  deger            TEXT NOT NULL,
  gecerlilik_sonu  TEXT
);
