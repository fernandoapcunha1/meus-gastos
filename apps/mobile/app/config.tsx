import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { testConnection, useSync } from "../src/api/hooks";
import { normalize, useSettings } from "../src/api/settings";
import { Card } from "../src/components/ui";
import { useLock } from "../src/security/lock";
import { colors, font, radius, spacing } from "../src/theme";

export default function Config() {
  const router = useRouter();
  const { settings, save, clear } = useSettings();
  const sync = useSync();
  const lock = useLock();
  const [url, setUrl] = useState(settings?.url ?? "");
  const [token, setToken] = useState("");
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings) setUrl(settings.url);
  }, [settings]);

  const saveManual = async () => {
    const s = normalize({ url, token: token || settings?.token || "" });
    if (!s) {
      Alert.alert("Dados invalidos", "Informe o endereco (http://...) e o token completo.");
      return;
    }
    setTesting(true);
    try {
      await testConnection(s.url, s.token);
      await save(s);
      setToken("");
      router.replace("/");
    } catch (e) {
      Alert.alert("Nao conectou", e instanceof Error ? e.message : String(e));
    } finally {
      setTesting(false);
    }
  };

  const runSync = () =>
    sync.mutate(undefined, {
      onSuccess: (r) =>
        Alert.alert("Sincronizado", `${r.accounts} contas, ${r.investments} investimentos, ${r.upserted} transacoes verificadas.`),
      onError: (e) => Alert.alert("Falhou", e.message),
    });

  const forget = () =>
    Alert.alert("Apagar configuracao?", "O app vai pedir o QR code de novo.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Apagar", style: "destructive", onPress: () => void clear() },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!settings ? (
        <Card style={styles.intro}>
          <Text style={font.section}>Conectar ao seu PC</Text>
          <Text style={styles.text}>
            No PC, rode <Text style={styles.code}>npm run pair</Text> e escaneie o QR code que aparecer.
            O celular precisa estar com o Tailscale ligado.
          </Text>
        </Card>
      ) : (
        <Card style={styles.intro}>
          <Text style={font.section}>Conectado</Text>
          <Text style={styles.text}>{settings.url}</Text>
          <Pressable style={[styles.button, sync.isPending && { opacity: 0.6 }]} onPress={runSync} disabled={sync.isPending}>
            <Text style={styles.buttonText}>{sync.isPending ? "Sincronizando..." : "Sincronizar com os bancos agora"}</Text>
          </Pressable>
        </Card>
      )}

      <Pressable style={styles.button} onPress={() => router.push("/scan")}>
        <Text style={styles.buttonText}>Escanear QR do PC</Text>
      </Pressable>

      <Text style={styles.label}>Ou preencha manualmente</Text>
      <TextInput
        value={url}
        onChangeText={setUrl}
        placeholder="http://seu-pc.tailnet.ts.net:3000"
        placeholderTextColor={colors.textSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={styles.input}
      />
      <TextInput
        value={token}
        onChangeText={setToken}
        placeholder={settings ? "Token (deixe vazio para manter)" : "Token (API_TOKEN do .env)"}
        placeholderTextColor={colors.textSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        style={[styles.input, { marginTop: spacing.sm }]}
      />
      <Pressable
        style={[styles.buttonOutline, testing && { opacity: 0.6 }]}
        onPress={saveManual}
        disabled={testing}
      >
        <Text style={styles.buttonOutlineText}>{testing ? "Testando..." : "Testar e salvar"}</Text>
      </Pressable>

      <Text style={styles.label}>Seguranca</Text>
      <Card style={{ gap: spacing.md }}>
        <Text style={styles.text}>
          {lock.hasPin
            ? `O app pede o PIN ao abrir e depois de 1 minuto em segundo plano.`
            : "Sem bloqueio: qualquer pessoa com o celular desbloqueado ve seus dados."}
        </Text>
        <Pressable style={styles.buttonOutline} onPress={lock.startSetup}>
          <Text style={styles.buttonOutlineText}>{lock.hasPin ? "Trocar PIN" : "Criar PIN"}</Text>
        </Pressable>
        {lock.hasPin && lock.bioAvailable ? (
          <View style={styles.switchRow}>
            <Text style={[styles.text, { flex: 1, color: colors.text }]}>Desbloquear com a digital</Text>
            <Switch
              value={lock.bioEnabled}
              onValueChange={(v) => void lock.setBioEnabled(v)}
              trackColor={{ true: colors.primary }}
            />
          </View>
        ) : null}
        {lock.hasPin ? (
          <Pressable
            onPress={() =>
              Alert.alert("Remover o bloqueio?", "O app vai abrir sem pedir PIN.", [
                { text: "Cancelar", style: "cancel" },
                { text: "Remover", style: "destructive", onPress: () => void lock.removePin() },
              ])
            }
          >
            <Text style={styles.dangerText}>Remover bloqueio</Text>
          </Pressable>
        ) : null}
      </Card>

      {settings ? (
        <Pressable onPress={forget} style={styles.danger}>
          <Text style={styles.dangerText}>Apagar configuracao deste celular</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  intro: { gap: spacing.sm, marginBottom: spacing.lg },
  text: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  code: { fontFamily: "monospace", color: colors.text },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 15, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  button: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", marginTop: spacing.sm },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  buttonOutline: { borderColor: colors.primary, borderWidth: 1.5, borderRadius: radius.md, paddingVertical: 13, alignItems: "center", marginTop: spacing.md },
  buttonOutlineText: { color: colors.primary, fontSize: 15, fontWeight: "700" },
  switchRow: { flexDirection: "row", alignItems: "center" },
  danger: { marginTop: spacing.xl * 1.5, alignItems: "center" },
  dangerText: { color: colors.expense, fontWeight: "600" },
});
