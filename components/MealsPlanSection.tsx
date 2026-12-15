import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';
import {
  AGE_REVERSAL_MEAL_PLAN,
  AGE_REVERSAL_SHOPPING,
} from '../constants/MealsShopping';
import { estimatePlanMeal, planMeal } from '../constants/PlanNutrition';
import { useNutritionLog } from '../hooks/useNutritionLog';
import { dateKeyFromDate, type MealSlot } from '../lib/nutrition';
import { notify } from '../lib/dialogs';

function MealRow({
  label,
  value,
  day,
  slot,
  onAte,
  logged,
  busy,
}: {
  label: string;
  value: string | null;
  day: number;
  slot: MealSlot;
  onAte: (day: number, slot: MealSlot) => void;
  logged: boolean;
  busy: boolean;
}) {
  if (!value) return null;
  const pm = planMeal(day, slot);
  const est = pm ? estimatePlanMeal(pm) : null;
  return (
    <View style={styles.mealRow}>
      <Text style={styles.mealLabel}>{label}</Text>
      <Text style={styles.mealValue}>{value}</Text>
      {est && (
        <View style={styles.ateRow}>
          <Text style={styles.estimate}>
            ≈ {est.calories} kcal · P {est.protein}g · fiber {est.nutrients.fiber}g
            {est.fermented ? ' · fermented' : ''} · {est.plants.length} plant{est.plants.length === 1 ? '' : 's'}
          </Text>
          <TouchableOpacity
            style={[styles.ateBtn, logged && styles.ateBtnDone]}
            onPress={() => onAte(day, slot)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`I ate this: day ${day} ${label}`}
          >
            {busy ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name={logged ? 'checkmark-circle' : 'add-circle-outline'} size={15} color={Colors.primary} />
                <Text style={styles.ateBtnText}>{logged ? 'Logged today' : 'I ate this'}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

export function MealsPlanSection() {
  const { addEntry } = useNutritionLog();
  const [logged, setLogged] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const onAte = async (day: number, slot: MealSlot) => {
    const pm = planMeal(day, slot);
    if (!pm) return;
    const key = `${day}-${slot}`;
    setBusy(key);
    try {
      const est = estimatePlanMeal(pm);
      await addEntry({
        date: dateKeyFromDate(new Date()),
        name: pm.name,
        meal: slot,
        portion: `Plan day ${day}`,
        calories: est.calories,
        protein: est.protein,
        carbs: est.carbs,
        fat: est.fat,
        nutrients: est.nutrients,
        fermented: est.fermented || undefined,
        plants: est.plants,
        source: 'plan',
        estimated: true,
      });
      setLogged((l) => ({ ...l, [key]: true }));
    } catch {
      notify('Could not log', 'Something went wrong saving that meal. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const row = (label: string, value: string | null, day: number, slot: MealSlot) => (
    <MealRow
      label={label}
      value={value}
      day={day}
      slot={slot}
      onAte={onAte}
      logged={!!logged[`${day}-${slot}`]}
      busy={busy === `${day}-${slot}`}
    />
  );

  return (
    <>
      <Text style={styles.screenTitle}>7-Day Anti-Aging Meal Plan</Text>
      <Text style={styles.screenSub}>
        Elderberries, chia, turmeric, sauerkraut, green bananas, lentils. Day 4 = 16:8 fasting.
      </Text>
      <Text style={styles.estimateNote}>
        Tap "I ate this" to add a meal to today's log with its numbers filled in. They're rough estimates from typical
        USDA values for the amounts listed; edit the entry in the Log if you had more or less.
      </Text>

      {AGE_REVERSAL_MEAL_PLAN.map((day) => (
        <View key={day.day} style={styles.dayCard}>
          <View style={styles.dayHeader}>
            <Ionicons name="calendar-outline" size={18} color={Colors.gut} />
            <Text style={styles.dayTitle}>{day.label}</Text>
          </View>
          {day.day === 4 ? (
            <>
              {row('Morning', day.morning ?? null, day.day, 'breakfast')}
              {row('Break fast (4 PM)', day.breakFast ?? null, day.day, 'lunch')}
              {row('Dinner', day.dinnerAlt ?? null, day.day, 'dinner')}
              {row('Snack', day.snackAlt ?? null, day.day, 'snack')}
            </>
          ) : (
            <>
              {row('Breakfast', day.breakfast ?? null, day.day, 'breakfast')}
              {row('Lunch', day.lunch ?? null, day.day, 'lunch')}
              {row('Dinner', day.dinner ?? null, day.day, 'dinner')}
              {row('Snack', day.snack ?? null, day.day, 'snack')}
            </>
          )}
        </View>
      ))}

      <Text style={styles.sectionTitle}>Shopping list</Text>
      {AGE_REVERSAL_SHOPPING.map((s) => (
        <View key={s.category} style={styles.shopCard}>
          <Text style={styles.shopCategory}>{s.category}</Text>
          {s.items.map((item, i) => (
            <Text key={i} style={styles.shopItem}>
              • {item}
            </Text>
          ))}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  screenTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginBottom: 4 },
  screenSub: { color: Colors.textSecondary, fontSize: 13, marginBottom: 20 },

  dayCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  dayTitle: { fontSize: 16, fontWeight: '700', color: Colors.primary },
  mealRow: { marginBottom: 8 },
  mealLabel: { fontSize: 12, fontWeight: '600', color: Colors.gut, marginBottom: 2 },
  mealValue: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  ateRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  estimate: { flex: 1, minWidth: 160, fontSize: 11, color: Colors.textMuted },
  estimateNote: { fontSize: 12, color: Colors.textMuted, marginBottom: 16, lineHeight: 17 },
  ateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  ateBtnDone: { backgroundColor: `${Colors.primary}22` },
  ateBtnText: { fontSize: 12, color: Colors.primary, fontWeight: '700' },

  sectionTitle: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
    marginTop: 16,
  },
  shopCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  shopCategory: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  shopItem: { fontSize: 13, color: Colors.textSecondary, marginBottom: 4, lineHeight: 20 },
});