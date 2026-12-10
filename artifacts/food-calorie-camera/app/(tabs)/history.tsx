import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { MealCard } from "@/components/MealCard";
import { useMealLog, type MealEntry } from "@/context/MealLogContext";
import { useColors } from "@/hooks/useColors";

function localDayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayTitle(key: string) {
  const now = new Date();
  const today = localDayKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (key === today) return "Today";
  if (key === localDayKey(yesterday)) return "Yesterday";
  return new Date(`${key}T12:00:00`).toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function groupMeals(meals: MealEntry[]) {
  const groups = new Map<string, MealEntry[]>();
  for (const meal of meals) {
    const key = localDayKey(new Date(meal.createdAt));
    groups.set(key, [...(groups.get(key) ?? []), meal]);
  }
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a));
}

export default function HistoryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { meals, isReady, removeMeal } = useMealLog();
  const groups = groupMeals(meals);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const confirmRemove = (meal: MealEntry) => {
    Alert.alert(
      "Remove this meal?",
      `${meal.mealName} will be deleted from your log.`,
      [
        { text: "Keep meal", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setRemovingId(meal.id);
            void removeMeal(meal.id).finally(() => setRemovingId(null));
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Platform.OS === "web" ? Math.max(67, insets.top) : 12,
            paddingBottom: Platform.OS === "web" ? 118 : 110,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>
              YOUR FOOD JOURNAL
            </Text>
            <Text style={[styles.heading, { color: colors.foreground }]}>
              Meal log
            </Text>
          </View>
          <View style={[styles.countPill, { backgroundColor: colors.secondary }]}>
            <Text style={[styles.count, { color: colors.secondaryForeground }]}>
              {meals.length}
            </Text>
            <Text style={[styles.countLabel, { color: colors.mutedForeground }]}>
              {meals.length === 1 ? "meal" : "meals"}
            </Text>
          </View>
        </View>

        {!isReady ? (
          <View style={styles.loadingRow}>
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              Loading your meals…
            </Text>
          </View>
        ) : meals.length === 0 ? (
          <View
            style={[
              styles.empty,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
              <Feather name="book-open" size={22} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              Your log starts here
            </Text>
            <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
              Photograph a meal to save its estimate and build a day-by-day food journal.
            </Text>
          </View>
        ) : (
          <View style={styles.groupList}>
            {groups.map(([key, dayMeals]) => {
              const total = dayMeals.reduce((sum, meal) => sum + meal.calories, 0);
              return (
                <View key={key} style={styles.group}>
                  <View style={styles.groupHeading}>
                    <Text style={[styles.groupTitle, { color: colors.foreground }]}>
                      {dayTitle(key)}
                    </Text>
                    <Text style={[styles.groupTotal, { color: colors.mutedForeground }]}>
                      {total.toLocaleString()} kcal
                    </Text>
                  </View>
                  {dayMeals.map((meal) => (
                    <View
                      key={meal.id}
                      style={removingId === meal.id ? styles.removing : undefined}
                    >
                      <MealCard meal={meal} onDelete={() => confirmRemove(meal)} />
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        {meals.length > 0 ? (
          <View style={[styles.privacy, { borderColor: colors.border }]}>
            <Feather name="lock" size={14} color={colors.mutedForeground} />
            <Text style={[styles.privacyText, { color: colors.mutedForeground }]}>
              Your meal log is stored on this device. Photos aren’t saved.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 22, gap: 24 },
  header: {
    minHeight: 74,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.8,
    marginBottom: 7,
  },
  heading: { fontFamily: "Inter_700Bold", fontSize: 30, letterSpacing: -0.8 },
  countPill: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 16,
  },
  count: { fontFamily: "Inter_700Bold", fontSize: 14 },
  countLabel: { fontFamily: "Inter_500Medium", fontSize: 11 },
  groupList: { gap: 27 },
  group: { gap: 11 },
  groupHeading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginBottom: 1,
  },
  groupTitle: { fontFamily: "Inter_700Bold", fontSize: 17 },
  groupTotal: { fontFamily: "Inter_500Medium", fontSize: 12 },
  loadingRow: { paddingVertical: 40, alignItems: "center" },
  body: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 25,
    alignItems: "center",
    gap: 12,
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontFamily: "Inter_700Bold", fontSize: 18, marginTop: 3 },
  emptyCopy: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 300,
  },
  privacy: {
    paddingTop: 15,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  privacyText: { fontFamily: "Inter_400Regular", fontSize: 11 },
  removing: { opacity: 0.4 },
});
