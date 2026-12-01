import { env, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import * as giris from "../src/index";

const uygulama = giris.default;

describe("GET /v1/saglik", () => {
  it("kimlik istemeden durum ve sürüm döner", async () => {
    const yanit = await uygulama.request("/v1/saglik", {}, env);
    expect(yanit.status).toBe(200);
    expect(await yanit.json()).toEqual({ durum: "ok", surum: "0.1.0" });
  });

  it("bilinmeyen uç sözleşmedeki hata biçimiyle 404 döner", async () => {
    const yanit = await uygulama.request("/v1/yok", {}, env);
    expect(yanit.status).toBe(404);
    expect(await yanit.json()).toEqual({ hata: { kod: "bulunamadi", mesaj: "uç bulunamadı" } });
  });

  it("göçler uygulanmış, sekiz ajan var", async () => {
    const satir = await env.DB.prepare("SELECT COUNT(*) AS n FROM ajanlar").first<{ n: number }>();
    expect(satir?.n).toBe(8);
  });
});

describe("Worker girişi", () => {
  it("yalnızca default dışa aktarır (workerd başka adlı dışa aktarımı işleyici sanır)", () => {
    expect(Object.keys(giris)).toEqual(["default"]);
  });

  it("gerçek giriş noktası üzerinden yanıt verir", async () => {
    const yanit = await SELF.fetch("https://ornek.workers.dev/v1/saglik");
    expect(yanit.status).toBe(200);
  });
});
