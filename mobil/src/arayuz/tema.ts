import { useColorScheme } from "react-native";
import { RENKLER, type Renkler, type TemaModu } from "../cekirdek/tema";

export function useTema(): { renk: Renkler; mod: TemaModu } {
  const mod: TemaModu = useColorScheme() === "dark" ? "koyu" : "acik";
  return { renk: RENKLER[mod], mod };
}

export { BOSLUK, DOKUNMA_ASGARI, KOSE, YAZI } from "../cekirdek/tema";
