import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { testPluggy } from "../src/api/hooks";
import { parsePair, useSettings } from "../src/api/settings";
import { makeStyles, radius, spacing } from "../src/theme";

export default function Scan() {
  const styles = useStyles();
  const router = useRouter();
  const { save } = useSettings();
  const [permission, requestPermission] = useCameraPermissions();
  const [message, setMessage] = useState("Aponte para o QR code do terminal (npm run pair).");
  const busy = useRef(false);

  if (!permission) return <View style={styles.center} />;
  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Preciso da camera para ler o QR code.</Text>
        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Permitir camera</Text>
        </Pressable>
      </View>
    );
  }

  const onScan = async (data: string) => {
    if (busy.current) return;
    busy.current = true;
    const pair = parsePair(data);
    if (!pair) {
      setMessage("Esse QR nao e o do app Minhas Finanças. Tente de novo.");
      busy.current = false;
      return;
    }
    setMessage("Testando a conexao com a Pluggy...");
    try {
      await testPluggy(pair.pluggy);
      await save(pair.pluggy);
      // Com dados do PC no QR, segue para importar (pede a senha do backup).
      if (pair.backupUrl) router.replace({ pathname: "/importar", params: { url: pair.backupUrl } });
      else router.replace("/");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      // Espera um pouco antes de aceitar outra leitura.
      setTimeout(() => (busy.current = false), 2500);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={({ data }) => void onScan(data)}
      />
      <View style={styles.footer}>
        <Text style={styles.footerText}>{message}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.lg },
  text: { fontSize: 15, color: colors.text, textAlign: "center" },
  button: { backgroundColor: colors.primarySolid, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: spacing.xl },
  buttonText: { color: "#fff", fontWeight: "700" },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, padding: spacing.xl, backgroundColor: "#000000b3" },
  footerText: { color: "#fff", fontSize: 15, textAlign: "center" },
}));
