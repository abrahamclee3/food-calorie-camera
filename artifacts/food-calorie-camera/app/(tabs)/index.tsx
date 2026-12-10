import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalyzeNutrition } from "@workspace/api-client-react";
import type { MealAnalysis } from "@workspace/api-client-react";
import { MealCard } from "@/components/MealCard";
import { useMealLog } from "@/context/MealLogContext";
import { useColors } from "@/hooks/useColors";

interface SelectedPhoto {
  uri: string;
  base64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

const pickerOptions: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [4, 3],
  quality: 0.55,
  base64: true,
  exif: false,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

function dateHeading() {
  return new Date().toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function isSupportedMimeType(
  mimeType: string,
): mimeType is SelectedPhoto["mimeType"] {
  return ["image/jpeg", "image/png", "image/webp"].includes(mimeType);
}

async function compressWebImage(
  uri: string,
  fallbackBase64: string,
  fallbackMimeType: SelectedPhoto["mimeType"],
): Promise<{ base64: string; mimeType: SelectedPhoto["mimeType"] }> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return { base64: fallbackBase64, mimeType: fallbackMimeType };
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new globalThis.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image"));
      el.src = uri;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { base64: fallbackBase64, mimeType: fallbackMimeType };
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    const compressed = dataUrl.split(",")[1];
    if (compressed) {
      return { base64: compressed, mimeType: "image/jpeg" };
    }
  } catch {
    // Fall back to original bytes
  }
  return { base64: fallbackBase64, mimeType: fallbackMimeType };
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { meals, isReady, addMeal } = useMealLog();
  const analyzeNutrition = useAnalyzeNutrition();
  const requestId = useRef(0);
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedPhoto | null>(null);
  const [analysis, setAnalysis] = useState<MealAnalysis | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const todayKey = new Date().toDateString();
  const todaysMeals = meals.filter(
    (meal) => new Date(meal.createdAt).toDateString() === todayKey,
  );
  const caloriesToday = todaysMeals.reduce((sum, meal) => sum + meal.calories, 0);

  const resetAnalysis = () => {
    requestId.current += 1;
    setAnalysisOpen(false);
    setSelectedPhoto(null);
    setAnalysis(null);
    setAnalysisError(null);
    setIsAnalyzing(false);
    setIsSaving(false);
  };

  const analyzePhoto = async (photo: SelectedPhoto) => {
    const attempt = ++requestId.current;
    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalysis(null);
    try {
      const result = await analyzeNutrition.mutateAsync({
        data: { imageBase64: photo.base64, mimeType: photo.mimeType },
      });
      if (requestId.current === attempt) setAnalysis(result);
    } catch (error) {
      if (requestId.current === attempt) {
        setAnalysisError(
          error instanceof Error && error.message
            ? error.message
            : "We couldn’t estimate this meal. Try another clear photo.",
        );
      }
    } finally {
      if (requestId.current === attempt) setIsAnalyzing(false);
    }
  };

  const handlePickedImage = async (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.base64) {
      Alert.alert("Photo unavailable", "Please choose or take another photo.");
      return;
    }
    const rawMimeType = asset.mimeType ?? "image/jpeg";
    if (!isSupportedMimeType(rawMimeType)) {
      Alert.alert(
        "Unsupported photo",
        "Please choose a JPEG, PNG, or WebP image.",
      );
      return;
    }

    const prepared = await compressWebImage(asset.uri, asset.base64, rawMimeType);
    const photo: SelectedPhoto = {
      uri: asset.uri,
      base64: prepared.base64,
      mimeType: prepared.mimeType,
    };
    setSelectedPhoto(photo);
    setAnalysis(null);
    setAnalysisError(null);
    setAnalysisOpen(true);
    void analyzePhoto(photo);
  };

  const takePhoto = async () => {
    setSourcePickerOpen(false);
    if (Platform.OS !== "web") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) {
          Alert.alert(
            "Camera access is off",
            "Allow camera access in Settings to take a meal photo.",
            [
              { text: "Not now", style: "cancel" },
              { text: "Open Settings", onPress: () => void Linking.openSettings() },
            ],
          );
        } else {
          Alert.alert(
            "Camera permission needed",
            "Allow camera access to photograph your meal.",
          );
        }
        return;
      }
    }
    try {
      const result = await ImagePicker.launchCameraAsync(pickerOptions);
      await handlePickedImage(result);
    } catch {
      Alert.alert("Camera unavailable", "Try choosing a photo from your library.");
    }
  };

  const chooseFromLibrary = async () => {
    setSourcePickerOpen(false);
    if (Platform.OS !== "web") {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) {
          Alert.alert(
            "Photo access is off",
            "Allow photo access in Settings to choose a meal image.",
            [
              { text: "Not now", style: "cancel" },
              { text: "Open Settings", onPress: () => void Linking.openSettings() },
            ],
          );
        } else {
          Alert.alert(
            "Photo permission needed",
            "Allow photo access to choose a meal image.",
          );
        }
        return;
      }
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync(pickerOptions);
      await handlePickedImage(result);
    } catch {
      Alert.alert("Photo library unavailable", "Please try again.");
    }
  };

  const saveMeal = async () => {
    if (!analysis) return;
    setIsSaving(true);
    try {
      await addMeal(analysis);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      resetAnalysis();
    } catch {
      setIsSaving(false);
      setAnalysisError("We couldn’t save this meal on your device. Try again.");
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Platform.OS === "web" ? 67 : insets.top + 12,
            paddingBottom: Platform.OS === "web" ? 122 : 112,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>
              YOUR FOOD JOURNAL
            </Text>
            <Text style={[styles.date, { color: colors.mutedForeground }]}>
              {dateHeading()}
            </Text>
          </View>
          <View
            style={[
              styles.brandMark,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <Feather name="aperture" size={19} color={colors.primary} />
          </View>
        </View>

        <View style={[styles.summary, { backgroundColor: colors.primary }]}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryLabelRow}>
              <Feather name="sun" size={15} color={colors.primaryForeground} />
              <Text style={[styles.summaryLabel, { color: colors.primaryForeground }]}>
                TODAY, IN FOCUS
              </Text>
            </View>
            <Text style={[styles.mealCount, { color: colors.primaryForeground }]}>
              {todaysMeals.length} {todaysMeals.length === 1 ? "meal" : "meals"}
            </Text>
          </View>
          <View style={styles.calorieLine}>
            <Text style={[styles.calorieValue, { color: colors.primaryForeground }]}>
              {caloriesToday.toLocaleString()}
            </Text>
            <Text style={[styles.calorieUnit, { color: colors.primaryForeground }]}>
              kcal
            </Text>
          </View>
          <Text style={[styles.summaryFoot, { color: colors.primaryForeground }]}>
            estimated from your meal photos
          </Text>
          <View
            style={[
              styles.summaryRule,
              { backgroundColor: colors.primaryForeground, opacity: 0.22 },
            ]}
          />
          <Text style={[styles.summaryNote, { color: colors.primaryForeground }]}>
            A useful snapshot, not a perfect science.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Photograph a meal"
          testID="photograph-meal"
          onPress={() => setSourcePickerOpen(true)}
          style={({ pressed }) => [
            styles.captureButton,
            { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
          ]}
        >
          <View style={styles.captureIcon}>
            <Feather name="camera" size={20} color={colors.accentForeground} />
          </View>
          <View style={styles.captureCopy}>
            <Text style={[styles.captureTitle, { color: colors.accentForeground }]}>
              Photograph a meal
            </Text>
            <Text style={[styles.captureSubtitle, { color: colors.accentForeground }]}>
              Get a quick calorie estimate
            </Text>
          </View>
          <Feather name="arrow-up-right" size={19} color={colors.accentForeground} />
        </Pressable>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Recently logged
            </Text>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
              {todaysMeals.length > 0
                ? "Your estimates for today"
                : "A little more awareness, one plate at a time"}
            </Text>
          </View>
          <View style={[styles.sectionIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="activity" size={16} color={colors.primary} />
          </View>
        </View>

        {!isReady ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : todaysMeals.length === 0 ? (
          <View
            style={[
              styles.emptyState,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
              <Feather name="plus" size={19} color={colors.primary} />
            </View>
            <View style={styles.emptyText}>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                Nothing on the plate yet
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                Add your first meal to start today’s log.
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.mealList}>
            {todaysMeals.slice(0, 3).map((meal) => (
              <MealCard key={meal.id} meal={meal} />
            ))}
            {todaysMeals.length > 3 ? (
              <Text style={[styles.moreMeals, { color: colors.mutedForeground }]}>
                + {todaysMeals.length - 3} more in your meal log
              </Text>
            ) : null}
          </View>
        )}

        <View style={[styles.disclaimer, { borderColor: colors.border }]}>
          <Feather name="info" size={14} color={colors.mutedForeground} />
          <Text style={[styles.disclaimerText, { color: colors.mutedForeground }]}>
            Photo estimates can miss oils, sauces, and portion details.
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={sourcePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSourcePickerOpen(false)}
      >
        <Pressable
          style={[styles.scrim, { backgroundColor: "rgba(17, 26, 18, 0.38)" }]}
          onPress={() => setSourcePickerOpen(false)}
        >
          <Pressable
            style={[
              styles.sourceSheet,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom, Platform.OS === "web" ? 34 : 22),
              },
            ]}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
              Add a meal photo
            </Text>
            <Text style={[styles.sheetSubtitle, { color: colors.mutedForeground }]}>
              Your photo is sent for analysis and isn’t kept in your log.
            </Text>
            <Pressable
              accessibilityRole="button"
              testID="open-camera"
              onPress={() => void takePhoto()}
              style={({ pressed }) => [
                styles.sourceOption,
                { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Feather name="camera" size={19} color={colors.primaryForeground} />
              <Text style={[styles.sourceTitle, { color: colors.primaryForeground }]}>
                Take a photo
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              testID="open-library"
              onPress={() => void chooseFromLibrary()}
              style={({ pressed }) => [
                styles.sourceOption,
                {
                  backgroundColor: colors.secondary,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <Feather name="image" size={19} color={colors.secondaryForeground} />
              <Text
                style={[styles.sourceTitle, { color: colors.secondaryForeground }]}
              >
                Choose from library
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSourcePickerOpen(false)}
              style={styles.cancelButton}
            >
              <Text style={[styles.cancelText, { color: colors.mutedForeground }]}>
                Not now
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={analysisOpen}
        animationType="slide"
        onRequestClose={resetAnalysis}
      >
        <SafeAreaView
          style={[styles.analysisPage, { backgroundColor: colors.background }]}
          edges={["top", "left", "right", "bottom"]}
        >
          <View style={styles.analysisHeader}>
            <View>
              <Text style={[styles.eyebrow, { color: colors.primary }]}>
                MEAL CHECK
              </Text>
              <Text style={[styles.analysisHeading, { color: colors.foreground }]}>
                Your estimate
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close estimate"
              testID="close-analysis"
              onPress={resetAnalysis}
              style={[styles.closeButton, { backgroundColor: colors.secondary }]}
            >
              <Feather name="x" size={19} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.analysisContent}
            showsVerticalScrollIndicator={false}
          >
            {selectedPhoto ? (
              <Image
                source={{ uri: selectedPhoto.uri }}
                style={[styles.photoPreview, { backgroundColor: colors.border }]}
                resizeMode="cover"
                accessibilityLabel="Selected meal photo"
              />
            ) : null}

            {isAnalyzing ? (
              <View
                style={[
                  styles.workingCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={[styles.workingTitle, { color: colors.foreground }]}>
                  Looking over your plate
                </Text>
                <Text style={[styles.workingCopy, { color: colors.mutedForeground }]}>
                  Estimating visible foods and portions…
                </Text>
              </View>
            ) : analysisError ? (
              <View
                style={[
                  styles.errorCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={[styles.errorIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="alert-circle" size={20} color={colors.accent} />
                </View>
                <Text style={[styles.errorTitle, { color: colors.foreground }]}>
                  We couldn’t finish the estimate
                </Text>
                <Text style={[styles.errorCopy, { color: colors.mutedForeground }]}>
                  {analysisError}
                </Text>
                {selectedPhoto ? (
                  <Pressable
                    accessibilityRole="button"
                    testID="retry-analysis"
                    onPress={() => void analyzePhoto(selectedPhoto)}
                    style={({ pressed }) => [
                      styles.retryButton,
                      { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 },
                    ]}
                  >
                    <Text style={[styles.retryText, { color: colors.primaryForeground }]}>
                      Try again
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : analysis ? (
              <>
                <View
                  style={[
                    styles.estimateCard,
                    { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                >
                  <Text style={[styles.estimateLabel, { color: colors.primaryForeground }]}>
                    ESTIMATED CALORIES
                  </Text>
                  <View style={styles.estimateNumberRow}>
                    <Text style={[styles.estimateNumber, { color: colors.primaryForeground }]}>
                      {analysis.calories.toLocaleString()}
                    </Text>
                    <Text style={[styles.estimateKcal, { color: colors.primaryForeground }]}>
                      kcal
                    </Text>
                  </View>
                  <Text style={[styles.estimateRange, { color: colors.primaryForeground }]}>
                    Likely range {analysis.calorieRange.low.toLocaleString()}–{analysis.calorieRange.high.toLocaleString()} kcal
                  </Text>
                </View>

                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.mealNameRow}>
                    <View style={styles.mealNameCopy}>
                      <Text style={[styles.mealName, { color: colors.foreground }]}>
                        {analysis.mealName}
                      </Text>
                      <Text style={[styles.portion, { color: colors.mutedForeground }]}>
                        {analysis.portion}
                      </Text>
                    </View>
                    <View style={[styles.confidence, { backgroundColor: colors.secondary }]}>
                      <Text style={[styles.confidenceText, { color: colors.secondaryForeground }]}>
                        {analysis.confidence} confidence
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.detailRule, { backgroundColor: colors.border }]} />
                  <Text style={[styles.foodHeading, { color: colors.mutedForeground }]}>
                    VISIBLE FOODS
                  </Text>
                  {analysis.foods.map((food, index) => (
                    <View
                      key={`${food.name}-${index}`}
                      style={[
                        styles.foodRow,
                        index < analysis.foods.length - 1
                          ? { borderBottomWidth: 1, borderBottomColor: colors.border }
                          : null,
                      ]}
                    >
                      <Text style={[styles.foodName, { color: colors.foreground }]}>
                        {food.name}
                      </Text>
                      <Text style={[styles.foodCalories, { color: colors.foreground }]}>
                        {food.calories.toLocaleString()} kcal
                      </Text>
                    </View>
                  ))}
                  <View style={[styles.noteBox, { backgroundColor: colors.secondary }]}>
                    <Feather name="info" size={14} color={colors.primary} />
                    <Text style={[styles.noteText, { color: colors.secondaryForeground }]}>
                      {analysis.note}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.photoPrivacy, { color: colors.mutedForeground }]}>
                  This is an AI estimate, not nutrition advice. Your photo won’t be saved in your log.
                </Text>
              </>
            ) : null}
          </ScrollView>

          {analysis ? (
            <View
              style={[
                styles.saveBar,
                {
                  backgroundColor: colors.background,
                  paddingBottom: Math.max(insets.bottom, 14),
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                testID="save-meal"
                disabled={isSaving}
                onPress={() => void saveMeal()}
                style={({ pressed }) => [
                  styles.saveButton,
                  {
                    backgroundColor: colors.accent,
                    opacity: isSaving ? 0.6 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                {isSaving ? (
                  <ActivityIndicator color={colors.accentForeground} />
                ) : (
                  <>
                    <Feather name="check" size={18} color={colors.accentForeground} />
                    <Text style={[styles.saveText, { color: colors.accentForeground }]}>
                      Save meal to today
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 22, gap: 23 },
  topRow: {
    minHeight: 60,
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
  date: { fontFamily: "Inter_500Medium", fontSize: 13 },
  brandMark: {
    width: 43,
    height: 43,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  summary: { borderRadius: 27, padding: 23, minHeight: 206 },
  summaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1.5,
  },
  mealCount: { fontFamily: "Inter_500Medium", fontSize: 12, opacity: 0.82 },
  calorieLine: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 23 },
  calorieValue: { fontFamily: "Inter_700Bold", fontSize: 45, letterSpacing: -2 },
  calorieUnit: { fontFamily: "Inter_500Medium", fontSize: 14 },
  summaryFoot: { fontFamily: "Inter_400Regular", fontSize: 12, opacity: 0.82, marginTop: 1 },
  summaryRule: { height: 1, marginTop: 20, marginBottom: 12 },
  summaryNote: { fontFamily: "Inter_400Regular", fontSize: 11, opacity: 0.82 },
  captureButton: {
    minHeight: 82,
    borderRadius: 24,
    paddingHorizontal: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  captureIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    alignItems: "center",
    justifyContent: "center",
  },
  captureCopy: { flex: 1, gap: 5 },
  captureTitle: { fontFamily: "Inter_700Bold", fontSize: 15 },
  captureSubtitle: { fontFamily: "Inter_400Regular", fontSize: 12, opacity: 0.9 },
  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 2,
  },
  sectionTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  sectionSub: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 5 },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: { minHeight: 72, alignItems: "center", justifyContent: "center" },
  emptyState: {
    minHeight: 91,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  emptyIcon: {
    width: 41,
    height: 41,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { flex: 1, gap: 5 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  emptySubtitle: { fontFamily: "Inter_400Regular", fontSize: 11, lineHeight: 16 },
  mealList: { gap: 10 },
  moreMeals: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 4,
  },
  disclaimer: {
    borderTopWidth: 1,
    paddingTop: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  disclaimerText: { fontFamily: "Inter_400Regular", fontSize: 11 },
  scrim: { flex: 1, justifyContent: "flex-end" },
  sourceSheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 23,
    paddingTop: 12,
    gap: 12,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 3,
    marginBottom: 5,
  },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 21 },
  sheetSubtitle: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, marginBottom: 5 },
  sourceOption: {
    minHeight: 55,
    borderRadius: 17,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sourceTitle: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  cancelButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  cancelText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  analysisPage: { flex: 1 },
  analysisHeader: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  analysisHeading: { fontFamily: "Inter_700Bold", fontSize: 25, letterSpacing: -0.5 },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  analysisContent: { paddingHorizontal: 22, paddingBottom: 18, gap: 14 },
  photoPreview: { width: "100%", height: 205, borderRadius: 23 },
  workingCard: {
    minHeight: 180,
    borderWidth: 1,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
    gap: 12,
  },
  workingTitle: { fontFamily: "Inter_700Bold", fontSize: 17, marginTop: 3 },
  workingCopy: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
  errorCard: {
    borderWidth: 1,
    borderRadius: 23,
    padding: 22,
    alignItems: "center",
    gap: 10,
  },
  errorIcon: {
    width: 45,
    height: 45,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  errorTitle: { fontFamily: "Inter_700Bold", fontSize: 17, textAlign: "center" },
  errorCopy: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19, textAlign: "center" },
  retryButton: {
    minWidth: 130,
    minHeight: 43,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
  },
  retryText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  estimateCard: { borderWidth: 1, borderRadius: 24, paddingHorizontal: 21, paddingVertical: 20 },
  estimateLabel: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 1.5, opacity: 0.85 },
  estimateNumberRow: { flexDirection: "row", alignItems: "baseline", gap: 7, marginTop: 9 },
  estimateNumber: { fontFamily: "Inter_700Bold", fontSize: 42, letterSpacing: -1.7 },
  estimateKcal: { fontFamily: "Inter_500Medium", fontSize: 14 },
  estimateRange: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1, opacity: 0.85 },
  detailCard: { borderWidth: 1, borderRadius: 24, padding: 18, gap: 14 },
  mealNameRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  mealNameCopy: { flex: 1, gap: 5 },
  mealName: { fontFamily: "Inter_700Bold", fontSize: 18 },
  portion: { fontFamily: "Inter_400Regular", fontSize: 12 },
  confidence: { borderRadius: 11, paddingHorizontal: 9, paddingVertical: 7 },
  confidenceText: { fontFamily: "Inter_600SemiBold", fontSize: 10, textTransform: "capitalize" },
  detailRule: { height: 1 },
  foodHeading: { fontFamily: "Inter_600SemiBold", fontSize: 9, letterSpacing: 1.4, marginBottom: -5 },
  foodRow: { minHeight: 38, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 7 },
  foodName: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13 },
  foodCalories: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  noteBox: { borderRadius: 15, padding: 12, flexDirection: "row", alignItems: "flex-start", gap: 9 },
  noteText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 11, lineHeight: 17 },
  photoPrivacy: { fontFamily: "Inter_400Regular", fontSize: 11, lineHeight: 16, textAlign: "center", paddingHorizontal: 12 },
  saveBar: { paddingHorizontal: 22, paddingTop: 10 },
  saveButton: { minHeight: 55, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  saveText: { fontFamily: "Inter_700Bold", fontSize: 14 },
});
