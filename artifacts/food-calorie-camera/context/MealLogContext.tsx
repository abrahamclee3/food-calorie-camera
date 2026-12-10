import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MealAnalysis } from "@workspace/api-client-react";
import React, { createContext, useContext, useEffect, useState } from "react";

export interface MealEntry extends MealAnalysis {
  id: string;
  createdAt: string;
}

interface MealLogValue {
  meals: MealEntry[];
  isReady: boolean;
  addMeal: (analysis: MealAnalysis) => Promise<void>;
  removeMeal: (id: string) => Promise<void>;
}

const STORAGE_KEY = "food-calorie-camera:meals:v1";
const MealLogContext = createContext<MealLogValue | null>(null);

export function MealLogProvider({ children }: { children: React.ReactNode }) {
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!mounted || !stored) return;
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setMeals(parsed as MealEntry[]);
        }
      })
      .catch(() => {
        if (mounted) setMeals([]);
      })
      .finally(() => {
        if (mounted) setIsReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const addMeal = async (analysis: MealAnalysis) => {
    const entry: MealEntry = {
      ...analysis,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...meals].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setMeals(next);
  };

  const removeMeal = async (id: string) => {
    const next = meals.filter((meal) => meal.id !== id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setMeals(next);
  };

  return (
    <MealLogContext.Provider value={{ meals, isReady, addMeal, removeMeal }}>
      {children}
    </MealLogContext.Provider>
  );
}

export function useMealLog() {
  const value = useContext(MealLogContext);
  if (!value) {
    throw new Error("useMealLog must be used inside MealLogProvider.");
  }
  return value;
}
