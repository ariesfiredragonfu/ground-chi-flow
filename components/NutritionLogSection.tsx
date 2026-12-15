import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';
import { useNutritionLog, type NutritionEntryInput } from '../hooks/useNutritionLog';
import {
  MEAL_SLOTS,
  MEAL_LABELS,
  type MealSlot,
  type NutritionFoodEntry,
  clampMacro,
  dateKeyFromDate,
  entriesForDate,
  formatDisplayDate,
  groupByMeal,
  parseOptionalMacro,
  progressRatio,
  recentFoodNames,
  shiftDateKey,
  sumTotals,
  validateMacro,
} from '../lib/nutrition';

const todayKey = () => dateKeyFromDate(new Date());

function MacroFieldInput({
  label,
  value,
  onChangeText,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
}) {
  return (
    <View style={styles.macroField}>
      <Text style={styles.macroLabel}>{label}</Text>
      <TextInput
        style={styles.macroInput}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={Colors.textMuted}
      />
    </View>
  );
}

function ProgressBar({ ratio, color }: { ratio: number | null; color: string }) {
  if (ratio === null) return null;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

function buildMacroPayload(form: {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}): Pick<NutritionEntryInput, 'calories' | 'protein' | 'carbs' | 'fat'> {
  const out: Pick<NutritionEntryInput, 'calories' | 'protein' | 'carbs' | 'fat'> = {};
  const fields = [
    ['calories', form.calories],
    ['protein', form.protein],
    ['carbs', form.carbs],
    ['fat', form.fat],
  ] as const;
  for (const [field, raw] of fields) {
    const n = parseOptionalMacro(raw);
    if (n === undefined) continue;
    if (!validateMacro(field, n)) {
      throw new Error(`Invalid ${field}`);
    }
    out[field] = clampMacro(field, n);
  }
  return out;
}

export function NutritionLogSection() {
  const {
    entries,
    targets,
    loading,
    error,
    addEntry,
    updateEntry,
    deleteEntry,
    setWaterGlasses,
    getWaterGlasses,
    saveTargets,
  } = useNutritionLog();

  const [viewDate, setViewDate] = useState(todayKey);
  const [meal, setMeal] = useState<MealSlot>('breakfast');
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showTargetsEditor, setShowTargetsEditor] = useState(false);
  const [targetCal, setTargetCal] = useState('');
  const [targetProtein, setTargetProtein] = useState('');

  const dayEntries = useMemo(() => entriesForDate(entries, viewDate), [entries, viewDate]);
  const grouped = useMemo(() => groupByMeal(dayEntries), [dayEntries]);
  const totals = useMemo(() => sumTotals(dayEntries), [dayEntries]);
  const recent = useMemo(() => recentFoodNames(entries), [entries]);
  const water = getWaterGlasses(viewDate);

  const calProgress = progressRatio(totals.calories, targets.calories);
  const proteinProgress = progressRatio(totals.protein, targets.protein);

  const resetForm = useCallback(() => {
    setName('');
    setPortion('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setEditingId(null);
  }, []);

  const fillFromEntry = useCallback((e: NutritionFoodEntry) => {
    setEditingId(e.id);
    setMeal(e.meal);
    setName(e.name);
    setPortion(e.portion ?? '');
    setCalories(e.calories !== undefined ? String(e.calories) : '');
    setProtein(e.protein !== undefined ? String(e.protein) : '');
    setCarbs(e.carbs !== undefined ? String(e.carbs) : '');
    setFat(e.fat !== undefined ? String(e.fat) : '');
    setViewDate(e.date);
  }, []);

  const fillFromRecent = useCallback(
    (foodName: string) => {
      const match = entries.find((e) => e.name.trim().toLowerCase() === foodName.trim().toLowerCase());
      setName(foodName);
      if (match) {
        setPortion(match.portion ?? '');
        setCalories(match.calories !== undefined ? String(match.calories) : '');
        setProtein(match.protein !== undefined ? String(match.protein) : '');
        setCarbs(match.carbs !== undefined ? String(match.carbs) : '');
        setFat(match.fat !== undefined ? String(match.fat) : '');
        setMeal(match.meal);
      }
      setEditingId(null);
    },
    [entries]
  );

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Food name', 'Enter what you ate.');
      return;
    }
    setSaving(true);
    try {
      const macros = buildMacroPayload({ calories, protein, carbs, fat });
      const base = {
        date: viewDate,
        name: trimmed,
        meal,
        portion: portion.trim() || undefined,
        ...macros,
      };
      if (editingId) {
        await updateEntry(editingId, base);
        Alert.alert('Updated', 'Entry saved.');
      } else {
        await addEntry(base);
        Alert.alert('Logged', 'Food added for this day.');
      }
      resetForm();
    } catch {
      Alert.alert('Invalid values', 'Check calories and macros are reasonable numbers.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (id: string) => {
    Alert.alert('Delete entry', 'Remove this food from the log?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteEntry(id) },
    ]);
  };

  const saveTargetPrefs = async () => {
    const next = {
      calories: parseOptionalMacro(targetCal),
      protein: parseOptionalMacro(targetProtein),
    };
    if (next.calories !== undefined && !validateMacro('calories', next.calories)) {
      Alert.alert('Targets', 'Calorie target is out of range.');
      return;
    }
    if (next.protein !== undefined && !validateMacro('protein', next.protein)) {
      Alert.alert('Targets', 'Protein target is out of range.');
      return;
    }
    await saveTargets({
      calories: next.calories !== undefined ? clampMacro('calories', next.calories) : undefined,
      protein: next.protein !== undefined ? clampMacro('protein', next.protein) : undefined,
    });
    setShowTargetsEditor(false);
  };

  const openTargets = () => {
    setTargetCal(targets.calories !== undefined ? String(targets.calories) : '');
    setTargetProtein(targets.protein !== undefined ? String(targets.protein) : '');
    setShowTargetsEditor((v) => !v);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <>
      <Text style={styles.screenTitle}>Nutrition log</Text>
      <Text style={styles.screenSub}>
        Track meals on your device. Macros are optional — your numbers, your goals.
      </Text>

      <View style={styles.dayNav}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          onPress={() => setViewDate((d) => shiftDateKey(d, -1))}
          style={styles.dayNavBtn}
        >
          <Ionicons name="chevron-back" size={22} color={Colors.primary} />
        </TouchableOpacity>
        <View style={styles.dayNavCenter}>
          <Text style={styles.dayNavDate}>{formatDisplayDate(viewDate)}</Text>
          {viewDate !== todayKey() && (
            <TouchableOpacity onPress={() => setViewDate(todayKey())}>
              <Text style={styles.todayLink}>Jump to today</Text>
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Next day"
          onPress={() => setViewDate((d) => shiftDateKey(d, 1))}
          style={styles.dayNavBtn}
        >
          <Ionicons name="chevron-forward" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Daily totals</Text>
        <Text style={styles.totalsLine}>
          {totals.calories} kcal · P {totals.protein}g · C {totals.carbs}g · F {totals.fat}g
        </Text>
        {(targets.calories !== undefined || targets.protein !== undefined) && (
          <View style={styles.targetBlock}>
            {targets.calories !== undefined && (
              <View style={styles.targetRow}>
                <Text style={styles.targetLabel}>
                  Calories {totals.calories}/{targets.calories}
                </Text>
                <ProgressBar ratio={calProgress} color={Colors.primary} />
              </View>
            )}
            {targets.protein !== undefined && (
              <View style={styles.targetRow}>
                <Text style={styles.targetLabel}>
                  Protein {totals.protein}g / {targets.protein}g
                </Text>
                <ProgressBar ratio={proteinProgress} color={Colors.gut} />
              </View>
            )}
          </View>
        )}
        <TouchableOpacity onPress={openTargets} style={styles.linkBtn}>
          <Text style={styles.linkBtnText}>
            {showTargetsEditor ? 'Hide targets' : 'Set optional daily targets'}
          </Text>
        </TouchableOpacity>
        {showTargetsEditor && (
          <View style={styles.targetsForm}>
            <MacroFieldInput label="Cal target" value={targetCal} onChangeText={setTargetCal} />
            <MacroFieldInput label="Protein (g)" value={targetProtein} onChangeText={setTargetProtein} />
            <TouchableOpacity style={styles.primaryBtn} onPress={saveTargetPrefs}>
              <Text style={styles.primaryBtnText}>Save targets</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>For personal tracking only — not medical advice.</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Water</Text>
        <View style={styles.waterRow}>
          <TouchableOpacity
            style={styles.waterBtn}
            onPress={() => setWaterGlasses(viewDate, water - 1)}
            accessibilityLabel="Remove one glass of water"
          >
            <Ionicons name="remove-circle-outline" size={28} color={Colors.secondary} />
          </TouchableOpacity>
          <Text style={styles.waterCount}>{water} glasses</Text>
          <TouchableOpacity
            style={styles.waterBtn}
            onPress={() => setWaterGlasses(viewDate, water + 1)}
            accessibilityLabel="Add one glass of water"
          >
            <Ionicons name="add-circle-outline" size={28} color={Colors.secondary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editingId ? 'Edit entry' : 'Log food'}</Text>
        <Text style={styles.sectionLabel}>Meal</Text>
        <View style={styles.mealChips}>
          {MEAL_SLOTS.map((slot) => (
            <TouchableOpacity
              key={slot}
              style={[styles.chip, meal === slot && styles.chipSelected]}
              onPress={() => setMeal(slot)}
            >
              <Text style={[styles.chipText, meal === slot && styles.chipTextSelected]}>
                {MEAL_LABELS[slot]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.sectionLabel}>Food name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Lentil soup"
          placeholderTextColor={Colors.textMuted}
        />
        <Text style={styles.sectionLabel}>Portion (optional)</Text>
        <TextInput
          style={styles.input}
          value={portion}
          onChangeText={setPortion}
          placeholder="e.g. 1 bowl"
          placeholderTextColor={Colors.textMuted}
        />
        <Text style={styles.sectionLabel}>Macros (optional)</Text>
        <View style={styles.macroRow}>
          <MacroFieldInput label="kcal" value={calories} onChangeText={setCalories} />
          <MacroFieldInput label="P (g)" value={protein} onChangeText={setProtein} />
          <MacroFieldInput label="C (g)" value={carbs} onChangeText={setCarbs} />
          <MacroFieldInput label="F (g)" value={fat} onChangeText={setFat} />
        </View>
        {recent.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>Recent foods</Text>
            <View style={styles.recentRow}>
              {recent.map((r) => (
                <TouchableOpacity key={r} style={styles.recentChip} onPress={() => fillFromRecent(r)}>
                  <Text style={styles.recentChipText}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
        <View style={styles.formActions}>
          {editingId && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={resetForm}>
              <Text style={styles.secondaryBtnText}>Cancel edit</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.primaryBtn, saving && styles.primaryBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={Colors.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>{editingId ? 'Save changes' : 'Add to log'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {MEAL_SLOTS.map((slot) => {
        const list = grouped[slot];
        if (list.length === 0) return null;
        return (
          <View key={slot} style={styles.card}>
            <Text style={styles.mealSectionTitle}>{MEAL_LABELS[slot]}</Text>
            {list.map((e) => (
              <View key={e.id} style={styles.entryRow}>
                <View style={styles.entryBody}>
                  <Text style={styles.entryName}>{e.name}</Text>
                  {e.portion ? <Text style={styles.entryMeta}>{e.portion}</Text> : null}
                  <Text style={styles.entryMeta}>
                    {[e.calories !== undefined ? `${e.calories} kcal` : null, e.protein !== undefined ? `P ${e.protein}g` : null]
                      .filter(Boolean)
                      .join(' · ') || 'No macros entered'}
                  </Text>
                </View>
                <View style={styles.entryActions}>
                  <TouchableOpacity onPress={() => fillFromEntry(e)} accessibilityLabel="Edit entry">
                    <Ionicons name="pencil-outline" size={20} color={Colors.secondary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => confirmDelete(e.id)} accessibilityLabel="Delete entry">
                    <Ionicons name="trash-outline" size={20} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        );
      })}

      {dayEntries.length === 0 && (
        <Text style={styles.empty}>No entries this day — log something above or pick a recent food.</Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  centered: { paddingVertical: 40, alignItems: 'center' },
  errorText: { color: Colors.error, fontSize: 14 },

  screenTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginBottom: 4 },
  screenSub: { color: Colors.textSecondary, fontSize: 13, marginBottom: 16 },

  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    backgroundColor: Colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  dayNavBtn: { padding: 8 },
  dayNavCenter: { flex: 1, alignItems: 'center' },
  dayNavDate: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  todayLink: { fontSize: 12, color: Colors.primary, marginTop: 2 },

  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.gut,
    marginBottom: 6,
    marginTop: 8,
  },

  totalsLine: { fontSize: 14, color: Colors.textSecondary, marginBottom: 8 },
  targetBlock: { gap: 8, marginBottom: 8 },
  targetRow: { gap: 4 },
  targetLabel: { fontSize: 12, color: Colors.textSecondary },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.border,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3 },

  linkBtn: { marginTop: 4 },
  linkBtnText: { fontSize: 13, color: Colors.primary, fontWeight: '600' },
  targetsForm: { marginTop: 10, gap: 8 },
  hint: { fontSize: 11, color: Colors.textMuted, marginTop: 4 },

  waterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  waterBtn: { padding: 4 },
  waterCount: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, minWidth: 100, textAlign: 'center' },

  mealChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  chipSelected: {
    backgroundColor: `${Colors.primary}33`,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 12, color: Colors.textSecondary },
  chipTextSelected: { color: Colors.primary, fontWeight: '700' },

  input: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Colors.textPrimary,
    fontSize: 14,
  },

  macroRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  macroField: { flex: 1, minWidth: 72 },
  macroLabel: { fontSize: 11, color: Colors.textMuted, marginBottom: 4 },
  macroInput: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    color: Colors.textPrimary,
    fontSize: 13,
  },

  recentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recentChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: `${Colors.gut}22`,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  recentChipText: { fontSize: 12, color: Colors.gut },

  formActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    flexGrow: 1,
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: Colors.bg, fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryBtnText: { color: Colors.textSecondary, fontWeight: '600' },

  mealSectionTitle: { fontSize: 14, fontWeight: '700', color: Colors.gut, marginBottom: 10 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  entryBody: { flex: 1, paddingRight: 8 },
  entryName: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  entryMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  entryActions: { flexDirection: 'row', gap: 12, paddingTop: 2 },

  empty: {
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 13,
    marginBottom: 24,
    paddingHorizontal: 12,
  },
});