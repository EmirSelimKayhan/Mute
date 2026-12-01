import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const gocler = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            TEST_GOCLER: gocler,
            YONETIM_ANAHTARI: "mute_yonetim_testanahtari",
            IZINLI_EPOSTA: "Sahip@Example.com",
            FIREBASE_PROJE_ID: "mute-test",
            FCM_SERVIS_HESABI: "{}",
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/kurulum.ts"] },
  };
});
