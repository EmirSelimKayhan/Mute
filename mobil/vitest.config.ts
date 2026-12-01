import { defineConfig } from "vitest/config";

// Yalnızca saf mantık (src/cekirdek) Node ortamında test edilir; native modüller burada yüklenmez.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
