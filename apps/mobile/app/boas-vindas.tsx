import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, type IconName } from "../src/components/ui";
import { MIN_PASSPHRASE, setPassphrase } from "../src/data/backup";
import { useData } from "../src/data/store";
import { parseMoney } from "../src/format";
import { VALE_IDS } from "../src/present";
import { makeStyles, radius, spacing, useColors, useFont } from "../src/theme";

type Step = "inicio" | "contas" | "backup" | "pronto";

type Draft = { name: string; on: boolean; balance: string };

const PRESETS: Draft[] = [
  { name: "Carteira", on: true, balance: "" },
  { name: "Conta corrente", on: true, balance: "" },
  { name: "Poupanca", on: false, balance: "" },
];

/**
 * Primeiro uso: escolher como usar (a mao, banco conectado ou backup), criar as contas
 * e a senha do backup. O PIN ja e pedido antes, pela tela de bloqueio.
 */
export default function BoasVindas() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const router = useRouter();
  const qc = useQueryClient();
  const { svc, setWithoutBank } = useData();
  const [step, setStep] = useState<Step>("inicio");
  const [drafts, setDrafts] = useState<Draft[]>(PRESETS);
  const [extra, setExtra] = useState("");
  const [refeicao, setRefeicao] = useState(false);
  const [alimentacao, setAlimentacao] = useState(false);
  const [pass, setPass] = useState("");

  const update = (i: number, patch: Partial<Draft>) => setDrafts(drafts.map((d, k) => (k === i ? { ...d, ...patch } : d)));

  const createAccounts = () => {
    const chosen = [...drafts.filter((d) => d.on), ...(extra.trim() ? [{ name: extra.trim(), on: true, balance: "" }] : [])];
    const bad = chosen.find((d) => d.balance.trim() && !Number.isFinite(parseMoney(d.balance)));
    if (bad) return Alert.alert("Saldo invalido", `Confira o saldo de "${bad.name}".`);
    try {
      for (const d of chosen) {
        const negative = d.balance.trim().startsWith("-");
        const value = d.balance.trim() ? parseMoney(d.balance) : 0;
        svc.createAccount({ name: d.name, openingBalance: negative ? -value : value });
      }
      const existing = new Set(svc.accounts().map((a) => a.id));
      if (!refeicao && existing.has(VALE_IDS.refeicao)) svc.deleteAccount(VALE_IDS.refeicao);
      if (!alimentacao && existing.has(VALE_IDS.alimentacao)) svc.deleteAccount(VALE_IDS.alimentacao);
      void qc.invalidateQueries();
      setStep("backup");
    } catch (e) {
      Alert.alert("Nao salvou", e instanceof Error ? e.message : String(e));
    }
  };

  const savePass = async () => {
    try {
      await setPassphrase(pass);
      setPass("");
      setStep("pronto");
    } catch (e) {
      Alert.alert("Nao salvou", e instanceof Error ? e.message : String(e));
    }
  };

  const finish = () => {
    setWithoutBank(true);
    router.replace("/");
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === "inicio" ? (
            <>
              <Text style={styles.title}>Bem-vindo ao Minhas Finanças</Text>
              <Text style={styles.text}>
                Veja para onde vai o seu dinheiro e acompanhe quanto voce guarda por mes.
              </Text>

              <Text style={styles.label}>Quer conectar seu banco agora?</Text>
              <Card style={{ gap: spacing.sm }}>
                <Text style={font.section}>O que e a conexao com o banco</Text>
                <Text style={styles.text}>
                  O app pode puxar suas contas e cartoes sozinho usando a Pluggy, uma empresa que conecta apps aos bancos
                  pelo Open Finance, o sistema oficial do Banco Central para compartilhar dados bancarios.
                </Text>
                <Safety icon="eye-outline" text="So leitura: ninguem consegue mover seu dinheiro, fazer Pix ou pagamentos por ela." />
                <Safety icon="key-outline" text="Voce autoriza no app do seu banco, com a sua senha, e pode cancelar quando quiser." />
                <Safety icon="phone-portrait-outline" text="Seus dados vao do banco, pela Pluggy, para este celular. O Minhas Finanças nao tem servidor e nao envia seus dados para ninguem, nem para quem te passou o app." />
                <Safety icon="person-outline" text="A conta na Pluggy e sua, criada por voce. Exige alguns passos de configuracao (veja o guia de instalacao)." />
              </Card>

              <Option
                icon="create-outline"
                title="Seguir sem conectar"
                text="Use so lancamentos manuais (ou importe o extrato do banco). O app classifica e soma tudo. Da para conectar depois."
                onPress={() => setStep("contas")}
              />
              <Option
                icon="business-outline"
                title="Conectar meu banco agora"
                text="Ja tenho (ou vou criar) minha conta na Pluggy e quero digitar as credenciais."
                onPress={() => router.push("/config")}
              />
              <Pressable onPress={() => router.push("/importar")} style={styles.skip}>
                <Text style={styles.skipText}>Ja usava o app em outro celular? Restaurar um backup</Text>
              </Pressable>
            </>
          ) : null}

          {step === "contas" ? (
            <>
              <Text style={styles.title}>Suas contas</Text>
              <Text style={styles.text}>
                Marque onde voce tem dinheiro e, se quiser, o saldo de hoje (nao conta como entrada). Da para mudar
                tudo depois na aba Contas.
              </Text>
              {drafts.map((d, i) => (
                <Card key={d.name} style={styles.accountRow}>
                  <Switch value={d.on} onValueChange={(on) => update(i, { on })} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
                  <Text style={[font.body, { flex: 1 }]}>{d.name}</Text>
                  {d.on ? (
                    <TextInput
                      value={d.balance}
                      onChangeText={(balance) => update(i, { balance })}
                      placeholder="R$ 0,00"
                      placeholderTextColor={colors.textSubtle}
                      keyboardType="numbers-and-punctuation"
                      style={styles.balance}
                    />
                  ) : null}
                </Card>
              ))}
              <TextInput
                value={extra}
                onChangeText={setExtra}
                placeholder="Outra conta (ex.: Nubank, Cartao Itau)"
                placeholderTextColor={colors.textSubtle}
                maxLength={40}
                style={styles.input}
              />

              <Text style={styles.label}>Voce recebe vale?</Text>
              <Card style={styles.accountRow}>
                <Switch value={refeicao} onValueChange={setRefeicao} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
                <Text style={[font.body, { flex: 1 }]}>Vale refeicao</Text>
              </Card>
              <Card style={styles.accountRow}>
                <Switch value={alimentacao} onValueChange={setAlimentacao} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
                <Text style={[font.body, { flex: 1 }]}>Vale alimentacao</Text>
              </Card>

              <Pressable style={styles.button} onPress={createAccounts}>
                <Text style={styles.buttonText}>Continuar</Text>
              </Pressable>
            </>
          ) : null}

          {step === "backup" ? (
            <>
              <Text style={styles.title}>Senha do backup</Text>
              <Text style={styles.text}>
                O app guarda uma copia criptografada dos seus dados todo dia. Se trocar de celular, voce precisa dessa
                senha para recuperar tudo. Guarde num gerenciador de senhas ou anote num lugar seguro.
              </Text>
              <TextInput
                value={pass}
                onChangeText={setPass}
                placeholder={`Senha (minimo ${MIN_PASSPHRASE} caracteres)`}
                placeholderTextColor={colors.textSubtle}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Pressable
                style={[styles.button, pass.length < MIN_PASSPHRASE && { opacity: 0.5 }]}
                disabled={pass.length < MIN_PASSPHRASE}
                onPress={savePass}
              >
                <Text style={styles.buttonText}>Salvar senha</Text>
              </Pressable>
              <Pressable onPress={() => setStep("pronto")} style={styles.skip}>
                <Text style={styles.skipText}>Pular por agora (da para criar em Configuracoes)</Text>
              </Pressable>
            </>
          ) : null}

          {step === "pronto" ? (
            <>
              <Text style={styles.title}>Tudo pronto</Text>
              <Tip icon="add-circle-outline" text="Toque no + do Inicio para lancar um gasto ou uma entrada." />
              <Tip icon="pricetags-outline" text="A categoria vem sugerida. Se trocar, o app lembra para as proximas vezes." />
              <Tip icon="document-text-outline" text="Na aba Contas, importe o extrato do banco (OFX ou CSV) para nao digitar tudo." />
              <Tip icon="compass-outline" text="Na aba Planejamento, defina quanto quer guardar por mes. Lance o que guardou na categoria Investimentos." />
              <Pressable style={styles.button} onPress={finish}>
                <Text style={styles.buttonText}>Comecar</Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Option({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
      <Card style={styles.option}>
        <Ionicons name={icon} size={26} color={colors.primary} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={font.section}>{title}</Text>
          <Text style={font.caption}>{text}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textSubtle} />
      </Card>
    </Pressable>
  );
}

function Safety({ icon, text }: { icon: IconName; text: string }) {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  return (
    <View style={styles.safety}>
      <Ionicons name={icon} size={18} color={colors.income} />
      <Text style={[font.caption, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

function Tip({ icon, text }: { icon: IconName; text: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.tip}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <Text style={[styles.text, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, paddingBottom: spacing.xl * 2 },
  title: { ...font.title, marginTop: spacing.lg, marginBottom: spacing.md },
  text: { fontSize: 15, color: colors.textMuted, lineHeight: 22 },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  option: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md },
  safety: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  accountRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.sm, paddingVertical: spacing.sm },
  balance: {
    minWidth: 110, textAlign: "right", fontSize: 15, color: colors.text, paddingVertical: 6, paddingHorizontal: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
  },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg, marginTop: spacing.md,
    paddingVertical: 12, fontSize: 16, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  button: { backgroundColor: colors.primarySolid, borderRadius: radius.md, paddingVertical: 16, alignItems: "center", marginTop: spacing.xl },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  skip: { alignItems: "center", paddingVertical: spacing.lg },
  skipText: { color: colors.textMuted, fontSize: 14 },
  tip: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
}));
