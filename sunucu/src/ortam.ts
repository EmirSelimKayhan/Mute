/** Worker bağlamları ve gizli değerler. Bkz. sunucu/wrangler.toml ve docs/veri-modeli.md. */
export interface Ortam {
  DB: D1Database;
  YONETIM_ANAHTARI: string;
  IZINLI_EPOSTA: string;
  FIREBASE_PROJE_ID: string;
  /** Firebase servis hesabı JSON'u (metin). */
  FCM_SERVIS_HESABI: string;
}
