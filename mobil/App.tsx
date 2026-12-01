// Mute Android uygulaması. Ekranları Mira yazar; sözleşme docs/api.md, tipler @mute/ortak.
import { AJAN_GORUNEN_AD } from "@mute/ortak";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <View style={stiller.kap}>
      <Text>Mute iskeleti hazır. Ajan sayısı: {Object.keys(AJAN_GORUNEN_AD).length}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const stiller = StyleSheet.create({
  kap: { flex: 1, alignItems: "center", justifyContent: "center" },
});
