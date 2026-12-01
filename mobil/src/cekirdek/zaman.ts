const iki = (n: number) => String(n).padStart(2, "0");

const ayniGun = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** Sohbet listesi ve mesaj altı için kısa, yerel saatli zaman etiketi. */
export function zamanEtiketi(iso: string, simdi: Date = new Date()): string {
  const t = new Date(iso);
  if (ayniGun(t, simdi)) return `${iki(t.getHours())}:${iki(t.getMinutes())}`;
  const dun = new Date(simdi);
  dun.setDate(dun.getDate() - 1);
  if (ayniGun(t, dun)) return "Dün";
  if (t.getFullYear() === simdi.getFullYear())
    return `${iki(t.getDate())}.${iki(t.getMonth() + 1)}`;
  return `${iki(t.getDate())}.${iki(t.getMonth() + 1)}.${t.getFullYear()}`;
}

/** Mesaj altındaki saat: her zaman saat:dakika, bugün değilse tarih önde. */
export function mesajSaati(iso: string, simdi: Date = new Date()): string {
  const t = new Date(iso);
  const saat = `${iki(t.getHours())}:${iki(t.getMinutes())}`;
  return ayniGun(t, simdi) ? saat : `${zamanEtiketi(iso, simdi)} ${saat}`;
}
