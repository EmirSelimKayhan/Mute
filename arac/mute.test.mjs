import { describe, expect, it } from "vitest";
import { argumanlariAyir } from "./mute.mjs";

describe("argumanlariAyir", () => {
  it("konumsal argümanları ve değerli bayrakları ayırır", () => {
    expect(argumanlariAyir(["gonder", "--ben", "ada", "--tip", "soru", "merhaba"])).toEqual({
      konum: ["gonder", "merhaba"],
      bayraklar: { ben: "ada", tip: "soru" },
    });
  });

  it("--json ve --disa-aktar değer almaz", () => {
    expect(argumanlariAyir(["--json", "ben", "--disa-aktar", "x"])).toEqual({
      konum: ["ben", "x"],
      bayraklar: { json: true, "disa-aktar": true },
    });
  });
});
