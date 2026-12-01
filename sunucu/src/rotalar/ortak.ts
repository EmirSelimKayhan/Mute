import type { Context } from "hono";
import { gecersizIstek } from "../hata";
import type { HonoOrtam } from "../ortam";

/** JSON gövdeyi okur; bozuksa 400. */
export async function govdeOku(c: Context<HonoOrtam>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw gecersizIstek("gövde geçerli JSON değil");
  }
}

/** İşi yanıttan sonra arka planda çalıştırır (ctx.waitUntil). Hatalar loglanır. */
export function arkaPlan(c: Context<HonoOrtam>, is: Promise<unknown>): void {
  const guvenli = is.catch((hata) => console.error("arka plan işi başarısız", hata));
  try {
    c.executionCtx.waitUntil(guvenli);
  } catch {
    // executionCtx yoksa iş yine çalışır, yalnızca beklenmez.
  }
}
