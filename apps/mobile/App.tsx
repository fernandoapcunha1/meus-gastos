import { SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.content}>
        <Text style={styles.eyebrow}>FINANCAS PESSOAIS</Text>
        <Text style={styles.title}>Meus Gastos</Text>
        <Text style={styles.description}>
          Sua visao mensal de gastos vai aparecer aqui.
        </Text>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contas</Text>
          <Text style={styles.emptyState}>
            Nenhuma conta conectada ainda.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f6f7f4",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  eyebrow: {
    color: "#39745b",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  title: {
    marginTop: 10,
    color: "#18231d",
    fontSize: 32,
    fontWeight: "700",
  },
  description: {
    marginTop: 8,
    color: "#5c675f",
    fontSize: 16,
  },
  section: {
    marginTop: 36,
    borderTopWidth: 1,
    borderTopColor: "#dce2dc",
    paddingTop: 20,
  },
  sectionTitle: {
    color: "#18231d",
    fontSize: 18,
    fontWeight: "600",
  },
  emptyState: {
    marginTop: 12,
    color: "#68736b",
    fontSize: 15,
  },
});
