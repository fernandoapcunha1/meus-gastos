import { decodeStatement, parseStatement, type ParsedStatement } from "@meus-gastos/core";
import { useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useAccounts } from "../src/api/hooks";
import { Loading } from "../src/components/states";
import { Card, Chip, Divider } from "../src/components/ui";
import { useData } from "../src/data/store";
import { fullDate } from "../src/format";
import { useMoney } from "../src/privacy";
import { accountColor, accountLabel, groupLabel } from "../src/present";
import { makeStyles, radius, spacing, useColors, useFont } from "../src/theme";

type Picked = { name: string; parsed: ParsedStatement };

export default function ImportarExtrato() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const router = useRouter();
  const money = useMoney();
  const qc = useQueryClient();
  const { svc } = useData();
  const accounts = useAccounts();
  const params = useLocalSearchParams<{ accountId?: string }>();
  const [chosenAccount, setAccountId] = useState(params.accountId);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [invert, setInvert] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!accounts.data) return <Loading />;
  const manual = accounts.data.filter((a) => a.source === "manual");
  const accountId = manual.some((a) => a.id === chosenAccount) ? chosenAccount : manual[0]?.id;

  if (manual.length === 0) {
    return (
      <View style={styles.content}>
        <Text style={styles.text}>Para importar, crie primeiro a conta que recebe o extrato (ex.: Conta Itau).</Text>
        <Pressable onPress={() => router.replace("/nova-conta")} style={styles.button}>
          <Text style={styles.buttonText}>Criar conta</Text>
        </Pressable>
      </View>
    );
  }

  const pick = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (r.canceled || !r.assets?.[0]) return;
      const asset = r.assets[0];
      const parsed = parseStatement(decodeStatement(await new File(asset.uri).bytes()));
      setPicked({ name: asset.name, parsed });
      setInvert(parsed.suggestInvert);
    } catch (e) {
      Alert.alert("Nao consegui ler o arquivo", e instanceof Error ? e.message : String(e));
    }
  };

  const doImport = () => {
    if (!picked || !accountId) return;
    setBusy(true);
    try {
      const r = svc.importStatement(accountId, picked.parsed.lines, { invert });
      void qc.invalidateQueries();
      Alert.alert(
        "Extrato importado",
        `${r.imported} ${r.imported === 1 ? "lancamento novo" : "lancamentos novos"}` +
          (r.duplicates ? `; ${r.duplicates} ja estavam no app e foram ignorados.` : "."),
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (e) {
      Alert.alert("Nao importou", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const lines = picked?.parsed.lines.map((l) => ({ ...l, amount: invert ? -l.amount : l.amount })) ?? [];
  const dates = lines.map((l) => l.date).sort();
  const incoming = lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
  const outgoing = lines.filter((l) => l.amount < 0).reduce((s, l) => s - l.amount, 0);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={{ gap: spacing.sm }}>
        <Text style={font.section}>Como pegar o extrato</Text>
        <Text style={styles.text}>
          No app ou site do seu banco, abra o extrato (ou a fatura do cartao) e procure "Exportar", "Baixar" ou
          "Compartilhar". Escolha o formato OFX (melhor) ou CSV e salve no celular.
        </Text>
        <Text style={styles.text}>Pode importar o mesmo periodo de novo: o que ja estiver no app e ignorado.</Text>
      </Card>

      <Text style={styles.label}>Conta que recebe os lancamentos</Text>
      <View style={styles.row}>
        {manual.map((a) => (
          <Chip key={a.id} label={accountLabel(a)} active={a.id === accountId} color={accountColor(a)} onPress={() => setAccountId(a.id)} />
        ))}
      </View>

      <Pressable onPress={pick} style={[styles.button, picked && styles.buttonOutline]}>
        <Text style={[styles.buttonText, picked && { color: colors.primary }]}>
          {picked ? "Escolher outro arquivo" : "Escolher arquivo (OFX ou CSV)"}
        </Text>
      </Pressable>

      {picked ? (
        <>
          <Card style={{ marginTop: spacing.lg, gap: spacing.xs }}>
            <Text style={font.body} numberOfLines={1}>{picked.name}</Text>
            <Text style={font.caption}>
              {lines.length} lancamentos · {fullDate(`${dates[0]}T12:00:00Z`)} a {fullDate(`${dates.at(-1)}T12:00:00Z`)}
            </Text>
            <Text style={[font.caption, { color: colors.income }]}>Entradas: {money(incoming)}</Text>
            <Text style={[font.caption, { color: colors.expense }]}>Saidas: {money(outgoing)}</Text>
          </Card>

          <Card style={{ marginTop: spacing.md }}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={font.body}>Inverter entradas e saidas</Text>
                <Text style={font.caption}>
                  Ligue se as compras aparecerem como entrada (comum em fatura de cartao).
                  {picked.parsed.suggestInvert ? " Ja ligado: parece uma fatura de cartao." : ""}
                </Text>
              </View>
              <Switch value={invert} onValueChange={setInvert} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#fff" />
            </View>
          </Card>

          <Text style={styles.label}>Primeiros lancamentos</Text>
          <Card style={{ paddingVertical: spacing.xs }}>
            {lines.slice(0, 6).map((l, i) => (
              <View key={i}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={font.body} numberOfLines={1}>{l.description}</Text>
                    <Text style={font.caption}>
                      {fullDate(`${l.date}T12:00:00Z`)} · {groupLabel(svc.suggestGroup(l.description, l.amount > 0 ? "credit" : "expense", accountId))}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: l.amount < 0 ? colors.expense : colors.income }]}>
                    {money(l.amount, { signed: true })}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
          <Text style={styles.hint}>
            As categorias sao sugeridas pela descricao. Depois de importar, toque num lancamento para corrigir: o app
            aprende para os proximos.
          </Text>

          <Pressable onPress={doImport} disabled={busy} style={[styles.button, busy && { opacity: 0.6 }]}>
            <Text style={styles.buttonText}>{busy ? "Importando..." : `Importar ${lines.length} lancamentos`}</Text>
          </Pressable>
        </>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  text: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  hint: { fontSize: 12, color: colors.textSubtle, marginTop: spacing.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  button: { backgroundColor: colors.primarySolid, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", marginTop: spacing.lg },
  buttonOutline: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.primary },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  amount: { fontSize: 14, fontWeight: "700" },
}));
