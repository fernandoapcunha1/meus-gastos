import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { testPluggy, useSync } from "../src/api/hooks";
import { normalize, useSettings } from "../src/api/settings";
import { Card, Segmented } from "../src/components/ui";
import { backupDate, getPassphrase, listBackups, MIN_PASSPHRASE, setPassphrase, shareLatestBackup } from "../src/data/backup";
import { useData } from "../src/data/store";
import { useLock } from "../src/security/lock";
import { makeStyles, radius, spacing, useColors, useFont, useTheme, type ThemePref } from "../src/theme";
import { askToRestart, fetchUpdate, versionLabel } from "../src/updates";

/**
 * Dados de exemplo, so em desenvolvimento. Com `__DEV__` falso (APK e atualizacoes), o Metro
 * remove este require antes de montar o pacote: demo.ts nem entra no app publicado.
 */
const demo: typeof import("../src/data/demo") | null = __DEV__ ? require("../src/data/demo") : null;

function when(iso?: string | Date): string {
  if (!iso) return "nunca";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${d.toLocaleDateString("pt-BR")} as ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

export default function Config() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const router = useRouter();
  const { settings, save, clear } = useSettings();
  const { svc, lastSyncAt, lastSyncError, backupNow, withoutBank, setWithoutBank } = useData();
  const queryClient = useQueryClient();
  const loadDemo = () => {
    if (!demo) return;
    const { transactions } = demo.seedDemoData(svc.repo);
    if (!settings) setWithoutBank(true);
    void queryClient.invalidateQueries();
    Alert.alert("Dados de exemplo", `${transactions} lancamentos de exemplo carregados.`);
  };
  const clearDemo = () => {
    if (!demo) return;
    demo.removeDemoData(svc.repo);
    void queryClient.invalidateQueries();
    Alert.alert("Dados de exemplo", "Dados de exemplo apagados.");
  };
  const sync = useSync();
  const lock = useLock();
  const theme = useTheme();
  const [clientId, setClientId] = useState(settings?.clientId ?? "");
  const [secret, setSecret] = useState("");
  const [items, setItems] = useState(settings?.itemIds.join(", ") ?? "");
  const [testing, setTesting] = useState(false);
  const [hasPass, setHasPass] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [backups, setBackups] = useState(() => listBackups());
  const [backingUp, setBackingUp] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const checkUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const r = await fetchUpdate();
      if (r === "downloaded") askToRestart();
      else Alert.alert(r === "none" ? "Voce ja tem a versao mais nova" : "Atualizacao indisponivel no modo de desenvolvimento");
    } catch (e) {
      Alert.alert("Nao consegui verificar", e instanceof Error ? e.message : String(e));
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    if (settings) {
      setClientId(settings.clientId);
      setItems(settings.itemIds.join(", "));
    }
  }, [settings]);
  useEffect(() => void getPassphrase().then((p) => setHasPass(!!p)), []);

  const saveManual = async () => {
    const s = normalize({ clientId, clientSecret: secret || settings?.clientSecret || "", itemIds: items });
    if (!s) {
      Alert.alert("Dados invalidos", "Informe o Client ID, o Client Secret e ao menos uma conexao (item id).");
      return;
    }
    setTesting(true);
    try {
      await testPluggy(s);
      await save(s);
      setSecret("");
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

  const savePass = async () => {
    try {
      await setPassphrase(newPass);
      setNewPass("");
      setHasPass(true);
      Alert.alert("Senha salva", "Guarde essa senha num lugar seguro: sem ela, os backups nao abrem.");
    } catch (e) {
      Alert.alert("Nao salvou", e instanceof Error ? e.message : String(e));
    }
  };

  const doBackup = async () => {
    setBackingUp(true);
    try {
      await backupNow();
      setBackups(listBackups());
    } catch (e) {
      Alert.alert("Backup falhou", e instanceof Error ? e.message : String(e));
    } finally {
      setBackingUp(false);
    }
  };

  const forget = () =>
    Alert.alert("Apagar as credenciais da Pluggy?", "Os dados continuam no celular; so a sincronizacao para.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Apagar", style: "destructive", onPress: () => void clear() },
    ]);

  const latest = backups[0];

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!settings ? (
        <>
          <Card style={styles.intro}>
            <Text style={font.section}>{withoutBank ? "Usando sem banco conectado" : "Usar sem conectar banco"}</Text>
            <Text style={styles.text}>
              {withoutBank
                ? "Voce lanca entradas e gastos a mao, e o app classifica e soma tudo. Pode conectar a Pluggy abaixo quando quiser."
                : "Lance entradas e gastos a mao, como numa planilha: o app classifica, soma e acompanha a meta. Nao precisa de conta em lugar nenhum."}
            </Text>
            <Pressable
              style={styles.button}
              onPress={() => {
                setWithoutBank(true);
                router.replace("/");
              }}
            >
              <Text style={styles.buttonText}>{withoutBank ? "Voltar para o app" : "Usar sem conectar banco"}</Text>
            </Pressable>
          </Card>
          <Card style={styles.intro}>
            <Text style={font.section}>Conectar bancos (Pluggy)</Text>
            <Text style={styles.text}>
              Para puxar contas e cartoes automaticamente, preencha as credenciais da sua conta Pluggy abaixo ou
              escaneie o QR gerado no PC (<Text style={styles.code}>npm run pair</Text>).
            </Text>
          </Card>
        </>
      ) : (
        <Card style={styles.intro}>
          <Text style={font.section}>Conectado a Pluggy</Text>
          <Text style={styles.text}>
            {settings.itemIds.length} {settings.itemIds.length === 1 ? "conexao" : "conexoes"} · ultima sincronizacao: {when(lastSyncAt)}
          </Text>
          {lastSyncError ? <Text style={[styles.text, { color: colors.expense }]}>{lastSyncError}</Text> : null}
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
        value={clientId}
        onChangeText={setClientId}
        placeholder="Client ID da Pluggy"
        placeholderTextColor={colors.textSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      <TextInput
        value={secret}
        onChangeText={setSecret}
        placeholder={settings ? "Client Secret (deixe vazio para manter)" : "Client Secret da Pluggy"}
        placeholderTextColor={colors.textSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        style={[styles.input, { marginTop: spacing.sm }]}
      />
      <TextInput
        value={items}
        onChangeText={setItems}
        placeholder="Conexoes (item ids), separadas por virgula"
        placeholderTextColor={colors.textSubtle}
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        style={[styles.input, { marginTop: spacing.sm }]}
      />
      <Pressable
        style={[styles.buttonOutline, testing && { opacity: 0.6 }]}
        onPress={saveManual}
        disabled={testing}
      >
        <Text style={styles.buttonOutlineText}>{testing ? "Testando..." : "Testar e salvar"}</Text>
      </Pressable>

      <Text style={styles.label}>Backup</Text>
      <Card style={{ gap: spacing.md }}>
        <Text style={styles.text}>
          {hasPass
            ? `Backup criptografado automatico, um por dia (guarda 30). Ultimo: ${when(latest && backupDate(latest))}.`
            : "Defina uma senha para o app fazer um backup criptografado por dia."}
        </Text>
        <TextInput
          value={newPass}
          onChangeText={setNewPass}
          placeholder={hasPass ? "Nova senha de backup (opcional)" : `Senha de backup (minimo ${MIN_PASSPHRASE} caracteres)`}
          placeholderTextColor={colors.textSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          style={styles.input}
        />
        {newPass ? (
          <Pressable style={styles.buttonOutline} onPress={() => void savePass()}>
            <Text style={styles.buttonOutlineText}>Salvar senha</Text>
          </Pressable>
        ) : null}
        {hasPass ? (
          <>
            <Pressable style={[styles.buttonOutline, backingUp && { opacity: 0.6 }]} disabled={backingUp} onPress={() => void doBackup()}>
              <Text style={styles.buttonOutlineText}>{backingUp ? "Criando backup..." : "Fazer backup agora"}</Text>
            </Pressable>
            <Pressable
              style={styles.buttonOutline}
              onPress={() => shareLatestBackup().catch((e) => Alert.alert("Nao exportou", e instanceof Error ? e.message : String(e)))}
            >
              <Text style={styles.buttonOutlineText}>Exportar ultimo backup</Text>
            </Pressable>
          </>
        ) : null}
        <Pressable style={styles.buttonOutline} onPress={() => router.push("/importar")}>
          <Text style={styles.buttonOutlineText}>Restaurar de um arquivo</Text>
        </Pressable>
      </Card>

      <Text style={styles.label}>Aparencia</Text>
      <Card style={{ gap: spacing.md }}>
        <Segmented<ThemePref>
          options={[
            { key: "system", label: "Automatico" },
            { key: "light", label: "Claro" },
            { key: "dark", label: "Escuro" },
          ]}
          value={theme.pref}
          onChange={theme.setPref}
        />
        <Text style={styles.text}>Automatico segue o tema do celular.</Text>
      </Card>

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

      {__DEV__ ? (
        <>
          <Text style={styles.label}>Desenvolvimento</Text>
          <Card style={{ gap: spacing.md }}>
            <Text style={styles.text}>
              Simula Itau e Nubank conectados (conta, cartao, fatura, investimentos), uma conta manual e o vale,
              com 5 meses de historico. So aparece no Expo Go, nunca no APK.
            </Text>
            <Pressable style={styles.buttonOutline} onPress={loadDemo}>
              <Text style={styles.buttonOutlineText}>Carregar dados de exemplo</Text>
            </Pressable>
            <Pressable style={styles.buttonOutline} onPress={clearDemo}>
              <Text style={styles.buttonOutlineText}>Apagar dados de exemplo</Text>
            </Pressable>
          </Card>
        </>
      ) : null}

      <Text style={styles.label}>Sobre</Text>
      <Card style={{ gap: spacing.md }}>
        <Text style={styles.text}>Versao {versionLabel()}</Text>
        <Pressable style={[styles.buttonOutline, checkingUpdate && { opacity: 0.6 }]} onPress={checkUpdate} disabled={checkingUpdate}>
          <Text style={styles.buttonOutlineText}>{checkingUpdate ? "Procurando..." : "Procurar atualizacao"}</Text>
        </Pressable>
      </Card>

      {settings ? (
        <Pressable onPress={forget} style={styles.danger}>
          <Text style={styles.dangerText}>Apagar credenciais da Pluggy deste celular</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  intro: { gap: spacing.sm, marginBottom: spacing.lg },
  text: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  code: { fontFamily: "monospace", color: colors.text },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 15, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  button: { backgroundColor: colors.primarySolid, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", marginTop: spacing.sm },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  buttonOutline: { borderColor: colors.primary, borderWidth: 1.5, borderRadius: radius.md, paddingVertical: 13, alignItems: "center", marginTop: spacing.md },
  buttonOutlineText: { color: colors.primary, fontSize: 15, fontWeight: "700" },
  switchRow: { flexDirection: "row", alignItems: "center" },
  danger: { marginTop: spacing.xl * 1.5, alignItems: "center" },
  dangerText: { color: colors.expense, fontWeight: "600" },
}));
