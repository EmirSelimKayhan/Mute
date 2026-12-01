/** Ajan uçları: docs/api.md Bölüm 2. */
import { AjanAlindiIstekSema, AjanGelenSorguSema, AjanMesajGonderIstekSema } from "@mute/ortak";
import { Hono } from "hono";
import { dogrula, yetkiYok } from "../hata";
import { ajanKimligi, kimlikGerekli } from "../kimlik";
import { ajanMesajiKaydet, alindiIsaretle, bekleyenOzeti, gelenler } from "../mesajlar";
import type { HonoOrtam } from "../ortam";
import { durumDegistiPush, yeniMesajPush } from "../push";
import { arkaPlan, govdeOku } from "./ortak";

export const ajanRotalari = new Hono<HonoOrtam>();

ajanRotalari.get("/ben", kimlikGerekli("ajan"), (c) => c.json(ajanKimligi(c)));

ajanRotalari.post("/mesajlar", kimlikGerekli("ajan"), async (c) => {
  const { ajan } = ajanKimligi(c);
  const istek = dogrula(AjanMesajGonderIstekSema, await govdeOku(c));
  const bag = c.get("bag");
  const { mesaj, yeni } = await ajanMesajiKaydet(c.env.DB, ajan, istek, bag.simdi());
  if (yeni) arkaPlan(c, yeniMesajPush(c.env, bag, mesaj));
  return c.json({ mesaj }, yeni ? 201 : 200);
});

ajanRotalari.get("/gelen", kimlikGerekli("ajan"), async (c) => {
  const { ajan } = ajanKimligi(c);
  const sorgu = dogrula(AjanGelenSorguSema, c.req.query());
  return c.json({ mesajlar: await gelenler(c.env.DB, ajan, sorgu.yanit_id) });
});

ajanRotalari.post("/gelen/alindi", kimlikGerekli("ajan"), async (c) => {
  const { ajan } = ajanKimligi(c);
  const { idler } = dogrula(AjanAlindiIstekSema, await govdeOku(c));
  const bag = c.get("bag");
  const guncellenen = await alindiIsaretle(c.env.DB, ajan, idler, bag.simdi());
  if (guncellenen > 0) arkaPlan(c, durumDegistiPush(c.env, bag, ajan));
  return c.json({ guncellenen });
});

ajanRotalari.get("/ozet", kimlikGerekli("ajan", "yonetim"), async (c) => {
  const k = c.get("kimlik");
  if (k.tur === "ajan" && k.ajan !== "sef") throw yetkiYok("özet yalnızca sef içindir");
  return c.json(await bekleyenOzeti(c.env.DB));
});
