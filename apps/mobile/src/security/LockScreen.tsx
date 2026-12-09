import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, BackHandler, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { makeStyles, spacing, useColors } from "../theme";
import { useLock } from "./lock";

const MAX_LEN = 6;
const MIN_LEN = 4;
const MAX_ATTEMPTS = 5;
const BLOCK_MS = 30_000;

/** Cobre o app inteiro (inclusive modais) enquanto estiver bloqueado ou criando o PIN. */
export function LockGate() {
  const styles = useStyles();
  const lock = useLock();
  const visible = lock.state !== "unlocked";
  const onBack = () => {
    if (lock.state === "setup" && lock.hasPin) lock.cancelSetup();
    else BackHandler.exitApp();
  };
  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onBack}>
      <View style={styles.container}>
        {lock.state === "setup" ? <SetupPin /> : lock.state === "locked" ? <UnlockPin /> : null}
      </View>
    </Modal>
  );
}

function UnlockPin() {
  const styles = useStyles();
  const { pinLength, bioEnabled, checkPin, unlockWithBio } = useLock();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const blocked = blockedUntil > now;

  useEffect(() => {
    if (bioEnabled) void unlockWithBio().catch(() => {});
  }, [bioEnabled, unlockWithBio]);

  useEffect(() => {
    if (!blocked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [blocked]);

  useEffect(() => {
    if (pin.length !== pinLength) return;
    void checkPin(pin).then((ok) => {
      if (ok) return;
      const n = attempts + 1;
      setPin("");
      setAttempts(n);
      if (n >= MAX_ATTEMPTS) {
        setBlockedUntil(Date.now() + BLOCK_MS);
        setNow(Date.now());
        setAttempts(0);
        setError("");
      } else {
        setError(`PIN incorreto (${MAX_ATTEMPTS - n} tentativas)`);
      }
    });
  }, [pin]);

  const message = blocked
    ? `Muitas tentativas. Aguarde ${Math.ceil((blockedUntil - now) / 1000)}s`
    : error || "Digite seu PIN";

  return (
    <>
      <Header icon="lock-closed" title="Minhas Finanças" message={message} error={!!error || blocked} />
      <Dots filled={pin.length} total={pinLength} />
      <Keypad
        disabled={blocked}
        onDigit={(d) => { setError(""); setPin((p) => (p.length < pinLength ? p + d : p)); }}
        onDelete={() => setPin((p) => p.slice(0, -1))}
        extra={
          bioEnabled ? (
            <Pressable onPress={() => void unlockWithBio().catch(() => {})} style={styles.key} hitSlop={6}>
              <Ionicons name="finger-print" size={34} color="#fff" />
            </Pressable>
          ) : undefined
        }
      />
    </>
  );
}

function SetupPin() {
  const styles = useStyles();
  const { hasPin, bioAvailable, savePin, cancelSetup, skipSetup } = useLock();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const confirming = first != null;

  const finish = (value: string) => {
    if (!bioAvailable) return void savePin(value, false);
    Alert.alert("Usar a digital?", "Voce podera desbloquear com a digital e usar o PIN quando preferir.", [
      { text: "Nao", style: "cancel", onPress: () => void savePin(value, false) },
      { text: "Usar digital", onPress: () => void savePin(value, true) },
    ]);
  };

  useEffect(() => {
    if (!confirming || pin.length !== first.length) return;
    if (pin === first) finish(pin);
    else {
      setError("Os PINs nao conferem. Comece de novo.");
      setFirst(null);
      setPin("");
    }
  }, [pin]);

  const title = hasPin ? "Novo PIN" : "Proteja seus dados";
  const message = error || (confirming ? "Digite o PIN de novo" : `Crie um PIN de ${MIN_LEN} a ${MAX_LEN} digitos`);
  const max = confirming ? first.length : MAX_LEN;

  return (
    <>
      <Header icon="shield-checkmark" title={title} message={message} error={!!error} />
      <Dots filled={pin.length} total={confirming ? first.length : Math.max(MIN_LEN, pin.length)} />
      <Keypad
        onDigit={(d) => { setError(""); setPin((p) => (p.length < max ? p + d : p)); }}
        onDelete={() => setPin((p) => p.slice(0, -1))}
      />
      <View style={styles.footer}>
        {!confirming ? (
          <Pressable
            onPress={() => { setFirst(pin); setPin(""); }}
            disabled={pin.length < MIN_LEN}
            style={[styles.continue, pin.length < MIN_LEN && { opacity: 0.4 }]}
          >
            <Text style={styles.continueText}>Continuar</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => (hasPin ? cancelSetup() : void skipSetup())} hitSlop={10}>
          <Text style={styles.link}>{hasPin ? "Cancelar" : "Agora nao"}</Text>
        </Pressable>
      </View>
    </>
  );
}

function Header({ icon, title, message, error }: { icon: "lock-closed" | "shield-checkmark"; title: string; message: string; error: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.header}>
      <View style={styles.badge}>
        <Ionicons name={icon} size={30} color={colors.primarySolid} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={[styles.message, error && styles.messageError]}>{message}</Text>
    </View>
  );
}

function Dots({ filled, total }: { filled: number; total: number }) {
  const styles = useStyles();
  return (
    <View style={styles.dots}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, i < filled && styles.dotFilled]} />
      ))}
    </View>
  );
}

function Keypad({ onDigit, onDelete, extra, disabled }: {
  onDigit: (d: string) => void; onDelete: () => void; extra?: ReactNode; disabled?: boolean;
}) {
  const styles = useStyles();
  const rows = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]];
  const digit = (d: string) => (
    <Pressable key={d} onPress={() => onDigit(d)} disabled={disabled}
      style={({ pressed }) => [styles.key, pressed && styles.keyPressed, disabled && { opacity: 0.4 }]}>
      <Text style={styles.keyText}>{d}</Text>
    </Pressable>
  );
  return (
    <View style={styles.keypad}>
      {rows.map((r) => <View key={r[0]} style={styles.row}>{r.map(digit)}</View>)}
      <View style={styles.row}>
        {extra ?? <View style={styles.key} />}
        {digit("0")}
        <Pressable onPress={onDelete} style={styles.key} hitSlop={6}>
          <Ionicons name="backspace-outline" size={28} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  container: { flex: 1, backgroundColor: colors.primarySolid, justifyContent: "center", paddingVertical: spacing.xl },
  header: { alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xl },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  title: { color: "#fff", fontSize: 22, fontWeight: "700" },
  message: { color: "#ffffffcc", fontSize: 15, textAlign: "center", minHeight: 20 },
  messageError: { color: "#ffe0e0", fontWeight: "700" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 16, marginVertical: spacing.xl * 1.5 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: "#fff" },
  dotFilled: { backgroundColor: "#fff" },
  keypad: { alignSelf: "center", gap: 14 },
  row: { flexDirection: "row", gap: 28 },
  key: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  keyPressed: { backgroundColor: "#ffffff26" },
  keyText: { color: "#fff", fontSize: 30, fontWeight: "500" },
  footer: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  continue: { backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: spacing.xl * 1.5, paddingVertical: 12 },
  continueText: { color: colors.primarySolid, fontSize: 16, fontWeight: "700" },
  link: { color: "#ffffffcc", fontSize: 15, fontWeight: "600" },
}));
