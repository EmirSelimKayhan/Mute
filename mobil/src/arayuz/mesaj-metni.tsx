/** Düz metin + kod blokları (eş aralıklı, yatay kaydırılabilir) + tıklanabilir bağlantılar. */
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { metniParcala } from "../cekirdek/metin";
import { BOSLUK, KOSE, useTema, YAZI } from "./tema";

export function MesajMetni({ metin, renk: yaziRengi }: { metin: string; renk?: string }) {
  const { renk } = useTema();
  const ana = yaziRengi ?? renk.metin;
  return (
    <View style={{ gap: BOSLUK.s }}>
      {metniParcala(metin).map((blok, i) =>
        blok.tur === "kod" ? (
          <ScrollView
            // biome-ignore lint/suspicious/noArrayIndexKey: bloklar metinden türetilir, sırası sabit
            key={i}
            horizontal
            style={[stiller.kod, { backgroundColor: renk.kodZemin, borderColor: renk.kenar }]}
            contentContainerStyle={{ padding: BOSLUK.m }}
          >
            <Text selectable style={[YAZI.kod, { color: renk.kodMetin }]}>
              {blok.metin}
            </Text>
          </ScrollView>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: bloklar metinden türetilir, sırası sabit
          <Text key={i} selectable style={[YAZI.govde, { color: ana }]}>
            {blok.parcalar.map((p, j) => {
              if (p.tur === "satirIciKod") {
                return (
                  <Text
                    // biome-ignore lint/suspicious/noArrayIndexKey: sabit sıralı parça
                    key={j}
                    style={[YAZI.kod, { backgroundColor: renk.kodZemin, color: renk.kodMetin }]}
                  >
                    {` ${p.metin} `}
                  </Text>
                );
              }
              if (p.tur === "baglanti") {
                return (
                  <Text
                    // biome-ignore lint/suspicious/noArrayIndexKey: sabit sıralı parça
                    key={j}
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(p.metin)}
                    style={{
                      color: yaziRengi ? ana : renk.baglanti,
                      textDecorationLine: "underline",
                    }}
                  >
                    {p.metin}
                  </Text>
                );
              }
              return p.metin;
            })}
          </Text>
        ),
      )}
    </View>
  );
}

const stiller = StyleSheet.create({
  kod: { borderRadius: KOSE.s, borderWidth: StyleSheet.hairlineWidth },
});
