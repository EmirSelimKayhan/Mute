import { describe, expect, it } from "vitest";
import { KullaniciMesajGonderIstekSema, TIP_KANAL } from "./index";

const ULID = "01JE7Q8M3K9V0T1X2Y3Z4A5B6C";

describe("KullaniciMesajGonderIstekSema", () => {
  it("red kararı yanit_id olmadan reddedilir", () => {
    const sonuc = KullaniciMesajGonderIstekSema.safeParse({
      ajan: "ada",
      tip: "red",
      metin: "",
      istemci_id: "x",
    });
    expect(sonuc.success).toBe(false);
  });

  it("notsuz onay kabul edilir", () => {
    const sonuc = KullaniciMesajGonderIstekSema.safeParse({
      ajan: "sef",
      tip: "onay",
      metin: "",
      yanit_id: ULID,
      istemci_id: "x",
    });
    expect(sonuc.success).toBe(true);
  });

  it("boş serbest metin reddedilir", () => {
    const sonuc = KullaniciMesajGonderIstekSema.safeParse({
      ajan: "ada",
      tip: "metin",
      metin: "   ",
      istemci_id: "x",
    });
    expect(sonuc.success).toBe(false);
  });
});

describe("TIP_KANAL", () => {
  it("ilerleme sessiz kanala gider (kabul kriteri 8)", () => {
    expect(TIP_KANAL.ilerleme).toBe("sessiz");
  });
});
