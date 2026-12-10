import { Feather } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import type { MealEntry } from "@/context/MealLogContext";

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function MealCard({
  meal,
  onDelete,
}: {
  meal: MealEntry;
  onDelete?: () => void;
}) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.main}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: colors.secondary },
          ]}
        >
          <Feather name="coffee" size={17} color={colors.primary} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={1}>
            {meal.mealName}
          </Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>
            {formatTime(meal.createdAt)} · {meal.confidence} confidence
          </Text>
        </View>
        <View style={styles.calorieWrap}>
          <Text style={[styles.calories, { color: colors.foreground }]}>
            {meal.calories.toLocaleString()}
          </Text>
          <Text style={[styles.unit, { color: colors.mutedForeground }]}>kcal</Text>
        </View>
      </View>
      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${meal.mealName}`}
          testID={`delete-meal-${meal.id}`}
          onPress={onDelete}
          hitSlop={10}
          style={styles.deleteButton}
        >
          <Feather name="trash-2" size={16} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 78,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    gap: 5,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  meta: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textTransform: "capitalize",
  },
  calorieWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  calories: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
  },
  unit: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
  },
  deleteButton: {
    padding: 7,
    marginRight: -5,
  },
});
