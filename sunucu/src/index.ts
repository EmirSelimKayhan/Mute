/** Mute API girişi (Cloudflare Workers). Sözleşme: docs/api.md. */
import { createRemoteJWKSet } from "jose";
import { FIREBASE_JWKS_ADRESI } from "./kimlik";
import { uygulamaOlustur } from "./uygulama";

export { SURUM } from "./uygulama";

export default uygulamaOlustur({
  firebaseAnahtarlari: createRemoteJWKSet(new URL(FIREBASE_JWKS_ADRESI)),
});
