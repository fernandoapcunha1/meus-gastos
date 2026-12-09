import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { Card } from "../src/components/ui";
import { decrypt, downloadBackup, MIN_PASSPHRASE, pickBackupFile, setPassphrase } from "../src/data/backup";
import { useSettings } from "../src/api/settings";
import { useData } from "../src/data/store";
import { makeStyles, radius, spacing, useColors, useFont } from "../src/theme";

/**
 * Traz dados para o celular a partir de um backup criptografado: do PC (link vindo do QR
 * do npm run pair) ou de um arquivo (.db.enc). Substitui tudo o que esta no celular.
 */
export default function Importar() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const router = useRouter();
  const { url } = useLocalSearchParams<{ url?: string }>();
  // Depois de trocar o banco, o app sincroniza sozinho com a Pluggy se estiver desatualizado.
  const { restore, setWithoutBank } = useData();
  const { settings } = useSettings();
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState<string>();

  const run = async (getBytes: () => Promise<Uint8Array | null>) => {
    if (pass.length < MIN_PASSPHRASE) {
      Alert.alert("Senha curta", `A senha do backup tem ao menos ${MIN_PASSPHRASE} caracteres.`);
      return;
    }
    try {
      setBusy("Baixando...");
      const enc = await getBytes();
      if (!enc) return setBusy(undefined);
      setBusy("Abrindo o backup...");
      const plain = await decrypt(enc, pass);
      const { transactions } = restore(plain);
      // Sem Pluggy neste celular, o app abre com os dados restaurados (sem voltar as boas-vindas).
      if (!settings) setWithoutBank(true);
      // A mesma senha passa a proteger os backups feitos no celular.
      await setPassphrase(pass);
      setBusy(undefined);
      Alert.alert("Pronto", `${transactions} transacoes importadas.`, [
        { text: "OK", onPress: () => router.replace("/") },
      ]);
    } catch (e) {
      setBusy(undefined);
      console.error("Importacao falhou:", e);
      Alert.alert("Nao importou", e instanceof Error ? e.message : String(e));
    }
  };

  const confirmFile = () =>
    Alert.alert("Substituir os dados?", "Tudo o que esta no celular sera trocado pelo backup.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Escolher arquivo", style: "destructive", onPress: () => void run(pickBackupFile) },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: spacing.sm }}>
        <Text style={font.section}>{url ? "Trazer os dados do PC" : "Restaurar um backup"}</Text>
        <Text style={styles.text}>
          {url
            ? "Correcoes de categoria, regras, meta e lancamentos manuais vem junto. Digite a senha do backup (BACKUP_PASSPHRASE do .env do PC)."
            : "Escolha um arquivo .db.enc (exportado do celular ou criado no PC) e digite a senha dele. Os dados atuais do celular serao substituidos."}
        </Text>
      </Card>

      <Text style={styles.label}>Senha do backup</Text>
      <TextInput
        value={pass}
        onChangeText={setPass}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="minimo 12 caracteres"
        placeholderTextColor={colors.textSubtle}
        style={styles.input}
      />

      {url ? (
        <Pressable style={[styles.button, busy && { opacity: 0.6 }]} disabled={!!busy} onPress={() => void run(() => downloadBackup(url))}>
          <Text style={styles.buttonText}>{busy ?? "Importar do PC"}</Text>
        </Pressable>
      ) : (
        <Pressable style={[styles.button, busy && { opacity: 0.6 }]} disabled={!!busy} onPress={confirmFile}>
          <Text style={styles.buttonText}>{busy ?? "Escolher arquivo de backup"}</Text>
        </Pressable>
      )}

      {url ? (
        <Pressable onPress={() => router.replace("/")} style={styles.skip}>
          <Text style={styles.skipText}>Pular (comecar do zero com a Pluggy)</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  text: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 15, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  button: { backgroundColor: colors.primarySolid, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", marginTop: spacing.lg },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  skip: { marginTop: spacing.xl, alignItems: "center" },
  skipText: { color: colors.textMuted, fontWeight: "600" },
}));
