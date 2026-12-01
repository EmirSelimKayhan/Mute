import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import uygulama from "../src/index";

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
