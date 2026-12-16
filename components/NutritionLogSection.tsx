import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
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
  sumNutrients,
  sumTotals,
  validateMacro,
  waterCountLabel,
} from '../lib/nutrition';
import {
  CUSTOM_UNITS,
  NUTRIENT_CATALOG,
  customId,
  nutrientStatus,
  roundNutrient,
  trackedDefs,
  validNutrientValue,
  type NutrientDef,
  type NutrientKind,
} from '../lib/nutrients';
import { confirmAction, notify } from '../lib/dialogs';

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
        accessibilityLabel={label}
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

function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <TouchableOpacity
      style={[styles.chip, on && styles.chipSelected]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <View style={styles.chipInner}>
        {icon && <Ionicons name={icon} size={13} color={on ? Colors.primary : Colors.textSecondary} />}
        <Text style={[styles.chipText, on && styles.chipTextSelected]}>{label}</Text>
      </View>
    </TouchableOpacity>
  );
}

/** One tracked nutrient's line in Daily totals: "Fiber 18 / 30 g" + bar; limits turn amber when over. */
function NutrientTotalRow({ def, total, target }: { def: NutrientDef; total: number; target?: number }) {
  const status = nutrientStatus(def, total, target);
  const color = status === 'over' ? Colors.warning : status === 'met' ? Colors.success : def.kind === 'limit' ? Colors.secondary : Colors.gut;
  const word = def.kind === 'limit' ? 'limit' : 'target';
  return (
    <View style={styles.targetRow}>
      <Text style={styles.targetLabel}>
        {def.label} {roundNutrient(total)}
        {target !== undefined ? ` / ${target}` : ''} {def.unit}
        {target !== undefined ? ` ${word}` : ''}
        {status === 'over' ? ' · over' : status === 'met' ? ' · reached' : ''}
      </Text>
      <ProgressBar ratio={target !== undefined ? Math.min(1, total / target) : null} color={color} />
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
      throw new Error(`${field === 'calories' ? 'Calories' : field[0].toUpperCase() + field.slice(1)} looks too high.`);
    }
    out[field] = clampMacro(field, n);
  }
  return out;
}

function buildNutrientPayload(defs: NutrientDef[], form: Record<string, string>, keep?: Record<string, number>): Record<string, number> | undefined {
  // Keep values for nutrients that aren't shown right now (e.g. sodium from a plan meal while only fiber is tracked).
  const shown = new Set(defs.map((d) => d.id));
  const out: Record<string, number> = Object.fromEntries(Object.entries(keep ?? {}).filter(([id]) => !shown.has(id)));
  for (const d of defs) {
    const n = parseOptionalMacro(form[d.id] ?? '');
    if (n === undefined) continue;
    if (!validNutrientValue(d, n)) throw new Error(`${d.label} looks too high (over ${d.max} ${d.unit}).`);
    out[d.id] = roundNutrient(n);
  }
  return Object.keys(out).length ? out : undefined;
}

export function NutritionLogSection() {
  const {
    entries,
    targets,
    settings,
    loading,
    error,
    addEntry,
    updateEntry,
    deleteEntry,
    setWaterGlasses,
    getWaterGlasses,
    saveTargets,
    saveSettings,
  } = useNutritionLog();

  const [viewDate, setViewDate] = useState(todayKey);
  const [meal, setMeal] = useState<MealSlot>('breakfast');
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [nutrientForm, setNutrientForm] = useState<Record<string, string>>({});
  const [fermented, setFermented] = useState(false);
  const [plantFood, setPlantFood] = useState(false);
  const [plants, setPlants] = useState<string[]>([]);
  const [editing, setEditing] = useState<NutritionFoodEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const [showTargetsEditor, setShowTargetsEditor] = useState(false);
  const [targetForm, setTargetForm] = useState<Record<string, string>>({});
  const [showTrackEditor, setShowTrackEditor] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customUnit, setCustomUnit] = useState('mg');
  const [customKind, setCustomKind] = useState<NutrientKind>('goal');

  const defs = useMemo(() => trackedDefs(settings.tracked, settings.custom), [settings]);
  const dayEntries = useMemo(() => entriesForDate(entries, viewDate), [entries, viewDate]);
  const grouped = useMemo(() => groupByMeal(dayEntries), [dayEntries]);
  const totals = useMemo(() => sumTotals(dayEntries), [dayEntries]);
  const nutrientTotals = useMemo(() => sumNutrients(dayEntries), [dayEntries]);
  const recent = useMemo(() => recentFoodNames(entries), [entries]);
  const water = getWaterGlasses(viewDate);
  const fermentedToday = dayEntries.filter((e) => e.fermented).length;
  const fiberDef = NUTRIENT_CATALOG.find((n) => n.id === 'fiber')!;
  const fiberTracked = settings.tracked.includes('fiber');

  const calProgress = progressRatio(totals.calories, targets.calories);
  const proteinProgress = progressRatio(totals.protein, targets.protein);
  const carbsProgress = progressRatio(totals.carbs, targets.carbs);
  const fatProgress = progressRatio(totals.fat, targets.fat);

  const flash = (msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus((s) => (s === msg ? null : s)), 3500);
  };

  const resetForm = useCallback(() => {
    setName('');
    setPortion('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setNutrientForm({});
    setFermented(false);
    setPlantFood(false);
    setPlants([]);
    setEditing(null);
  }, []);

  const loadIntoForm = useCallback((e: NutritionFoodEntry) => {
    setMeal(e.meal);
    setName(e.name);
    setPortion(e.portion ?? '');
    setCalories(e.calories !== undefined ? String(e.calories) : '');
    setProtein(e.protein !== undefined ? String(e.protein) : '');
    setCarbs(e.carbs !== undefined ? String(e.carbs) : '');
    setFat(e.fat !== undefined ? String(e.fat) : '');
    setNutrientForm(Object.fromEntries(Object.entries(e.nutrients ?? {}).map(([k, v]) => [k, String(v)])));
    setFermented(!!e.fermented);
    setPlants(e.plants ?? []);
    setPlantFood((e.plants ?? []).length > 0);
  }, []);

  const fillFromEntry = useCallback(
    (e: NutritionFoodEntry) => {
      loadIntoForm(e);
      setEditing(e);
      setViewDate(e.date);
    },
    [loadIntoForm]
  );

  const fillFromRecent = useCallback(
    (foodName: string) => {
      const sorted = [...entries].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      const match = sorted.find((e) => e.name.trim().toLowerCase() === foodName.trim().toLowerCase());
      if (match) loadIntoForm(match);
      else setName(foodName);
      setEditing(null);
    },
    [entries, loadIntoForm]
  );

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      notify('Food name', 'Enter what you ate.');
      return;
    }
    setSaving(true);
    try {
      const macros = buildMacroPayload({ calories, protein, carbs, fat });
      const nutrients = buildNutrientPayload(defs, nutrientForm, editing?.nutrients);
      const plantList = plantFood ? (plants.length ? plants : [trimmed]) : [];
      const base: NutritionEntryInput = {
        date: viewDate,
        name: trimmed,
        meal,
        portion: portion.trim() || undefined,
        ...macros,
        nutrients,
        fermented: fermented || undefined,
        plants: plantList.length ? plantList : undefined,
        source: editing?.source,
        estimated: editing?.estimated,
      };
      if (editing) {
        await updateEntry(editing.id, base);
        flash('Saved changes.');
      } else {
        await addEntry(base);
        flash(`Added ${trimmed}.`);
      }
      resetForm();
    } catch (e) {
      notify('Check the numbers', e instanceof Error ? e.message : 'Some values look wrong.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: NutritionFoodEntry) => {
    if (await confirmAction('Delete entry', `Remove "${e.name}" from the log?`, 'Delete', true)) {
      await deleteEntry(e.id);
      if (editing?.id === e.id) resetForm();
      flash('Deleted.');
    }
  };

  const openTargets = () => {
    const f: Record<string, string> = {
      calories: targets.calories !== undefined ? String(targets.calories) : '',
      protein: targets.protein !== undefined ? String(targets.protein) : '',
      carbs: targets.carbs !== undefined ? String(targets.carbs) : '',
      fat: targets.fat !== undefined ? String(targets.fat) : '',
      water: targets.water !== undefined ? String(targets.water) : '',
    };
    for (const d of defs) f[d.id] = targets.nutrients?.[d.id] !== undefined ? String(targets.nutrients[d.id]) : '';
    setTargetForm(f);
    setShowTargetsEditor((v) => !v);
  };

  const saveTargetPrefs = async () => {
    const cal = parseOptionalMacro(targetForm.calories ?? '');
    const pro = parseOptionalMacro(targetForm.protein ?? '');
    const carb = parseOptionalMacro(targetForm.carbs ?? '');
    const fatT = parseOptionalMacro(targetForm.fat ?? '');
    const wat = parseOptionalMacro(targetForm.water ?? '');
    if (cal !== undefined && !validateMacro('calories', cal)) return notify('Targets', 'Calorie target is out of range.');
    if (pro !== undefined && !validateMacro('protein', pro)) return notify('Targets', 'Protein target is out of range.');
    if (carb !== undefined && !validateMacro('carbs', carb)) return notify('Targets', 'Carb target is out of range.');
    if (fatT !== undefined && !validateMacro('fat', fatT)) return notify('Targets', 'Fat target is out of range.');
    if (wat !== undefined && (wat < 0 || wat > 30)) return notify('Targets', 'Water target is in glasses (0–30).');
    const nutrients: Record<string, number> = { ...(targets.nutrients ?? {}) };
    for (const d of defs) {
      const n = parseOptionalMacro(targetForm[d.id] ?? '');
      if (n === undefined) delete nutrients[d.id];
      else if (!validNutrientValue(d, n)) return notify('Targets', `${d.label} target is out of range.`);
      else nutrients[d.id] = roundNutrient(n);
    }
    await saveTargets({
      calories: cal !== undefined ? clampMacro('calories', cal) : undefined,
      protein: pro !== undefined ? clampMacro('protein', pro) : undefined,
      carbs: carb !== undefined ? clampMacro('carbs', carb) : undefined,
      fat: fatT !== undefined ? clampMacro('fat', fatT) : undefined,
      water: wat !== undefined ? Math.round(wat) : undefined,
      nutrients,
    });
    setShowTargetsEditor(false);
    flash('Targets saved.');
  };

  const toggleTracked = async (id: string) => {
    const on = settings.tracked.includes(id);
    await saveSettings({ ...settings, tracked: on ? settings.tracked.filter((t) => t !== id) : [...settings.tracked, id] });
  };

  const addCustom = async () => {
    const label = customLabel.trim();
    if (!label) return notify('Add your own', 'Give it a name, e.g. "Vitamin K".');
    if (label.length > 30) return notify('Add your own', 'Keep the name under 30 characters.');
    const ids = [...settings.custom.map((c) => c.id), ...NUTRIENT_CATALOG.map((n) => n.id)];
    const id = customId(label, ids);
    await saveSettings({
      tracked: [...settings.tracked, id],
      custom: [...settings.custom, { id, label, unit: customUnit, kind: customKind }],
    });
    setCustomLabel('');
    flash(`Now tracking ${label}.`);
  };

  const removeCustom = async (id: string, label: string) => {
    if (!(await confirmAction('Remove', `Stop tracking "${label}"? Numbers already logged stay in your entries and backups.`, 'Remove', true))) return;
    await saveSettings({ tracked: settings.tracked.filter((t) => t !== id), custom: settings.custom.filter((c) => c.id !== id) });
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

  const entryMeta = (e: NutritionFoodEntry) => {
    const bits = [
      e.calories !== undefined ? `${e.calories} kcal` : null,
      e.protein !== undefined ? `P ${e.protein}g` : null,
      e.carbs !== undefined ? `C ${roundNutrient(e.carbs)}g` : null,
      e.fat !== undefined ? `F ${roundNutrient(e.fat)}g` : null,
      ...defs.filter((d) => e.nutrients?.[d.id] !== undefined).map((d) => `${d.short} ${e.nutrients![d.id]}${d.unit}`),
    ].filter(Boolean);
    return bits.join(' · ') || 'No numbers entered';
  };

  return (
    <>
      <Text style={styles.screenTitle}>Nutrition log</Text>
      <Text style={styles.screenSub}>
        Track meals on your device. Every number is optional: your numbers, your goals.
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

      {status && (
        <View style={styles.statusBar} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Daily totals</Text>
        <Text style={styles.totalsLine}>
          {totals.calories} kcal · P {roundNutrient(totals.protein)}g · C {roundNutrient(totals.carbs)}g · F {roundNutrient(totals.fat)}g
        </Text>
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
                Protein {roundNutrient(totals.protein)}g / {targets.protein}g
              </Text>
              <ProgressBar ratio={proteinProgress} color={Colors.gut} />
            </View>
          )}
          {targets.carbs !== undefined && (
            <View style={styles.targetRow}>
              <Text style={styles.targetLabel}>
                Carbs {roundNutrient(totals.carbs)}g / {targets.carbs}g
              </Text>
              <ProgressBar ratio={carbsProgress} color={Colors.secondary} />
            </View>
          )}
          {targets.fat !== undefined && (
            <View style={styles.targetRow}>
              <Text style={styles.targetLabel}>
                Fat {roundNutrient(totals.fat)}g / {targets.fat}g
              </Text>
              <ProgressBar ratio={fatProgress} color={Colors.warning} />
            </View>
          )}
          {defs.map((d) => (
            <NutrientTotalRow key={d.id} def={d} total={nutrientTotals[d.id] ?? 0} target={targets.nutrients?.[d.id]} />
          ))}
        </View>
        <View style={styles.linkRow}>
          <TouchableOpacity onPress={openTargets} style={styles.linkBtn}>
            <Text style={styles.linkBtnText}>{showTargetsEditor ? 'Hide targets' : 'Set daily targets & limits'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowTrackEditor((v) => !v)} style={styles.linkBtn}>
            <Text style={styles.linkBtnText}>{showTrackEditor ? 'Done choosing' : 'Choose what to track'}</Text>
          </TouchableOpacity>
        </View>

        {showTargetsEditor && (
          <View style={styles.targetsForm}>
            <View style={styles.macroRow}>
              <MacroFieldInput label="Calories" value={targetForm.calories ?? ''} onChangeText={(v) => setTargetForm((f) => ({ ...f, calories: v }))} />
              <MacroFieldInput label="Protein (g)" value={targetForm.protein ?? ''} onChangeText={(v) => setTargetForm((f) => ({ ...f, protein: v }))} />
              <MacroFieldInput label="Carbs (g)" value={targetForm.carbs ?? ''} onChangeText={(v) => setTargetForm((f) => ({ ...f, carbs: v }))} />
              <MacroFieldInput label="Fat (g)" value={targetForm.fat ?? ''} onChangeText={(v) => setTargetForm((f) => ({ ...f, fat: v }))} />
              <MacroFieldInput label="Water (glasses)" value={targetForm.water ?? ''} onChangeText={(v) => setTargetForm((f) => ({ ...f, water: v }))} />
            </View>
            {defs.length > 0 && (
              <View style={styles.macroRow}>
                {defs.map((d) => (
                  <MacroFieldInput
                    key={d.id}
                    label={`${d.short} ${d.kind === 'limit' ? 'limit' : 'target'} (${d.unit})`}
                    value={targetForm[d.id] ?? ''}
                    onChangeText={(v) => setTargetForm((f) => ({ ...f, [d.id]: v }))}
                  />
                ))}
              </View>
            )}
            {defs.some((d) => d.suggested) && (
              <Text style={styles.hint}>
                General adult guidance: {defs.filter((d) => d.suggested).map((d) => `${d.label} ${d.suggested}`).join('; ')}.
              </Text>
            )}
            <TouchableOpacity style={styles.primaryBtn} onPress={saveTargetPrefs}>
              <Text style={styles.primaryBtnText}>Save targets</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>For personal tracking only, not medical advice. Ask your doctor about your own numbers.</Text>
          </View>
        )}

        {showTrackEditor && (
          <View style={styles.targetsForm}>
            <Text style={styles.hint}>Pick the extras you want on each food. Calories, protein, carbs and fat are always there.</Text>
            <View style={styles.mealChips}>
              {NUTRIENT_CATALOG.map((n) => (
                <Chip key={n.id} label={n.label} on={settings.tracked.includes(n.id)} onPress={() => toggleTracked(n.id)} />
              ))}
              {settings.custom.map((c) => (
                <View key={c.id} style={styles.customChipWrap}>
                  <Chip label={`${c.label} (${c.unit})`} on={settings.tracked.includes(c.id)} onPress={() => toggleTracked(c.id)} />
                  <TouchableOpacity onPress={() => removeCustom(c.id, c.label)} accessibilityLabel={`Remove ${c.label}`}>
                    <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
            <Text style={styles.sectionLabel}>Add your own</Text>
            <TextInput
              style={styles.input}
              value={customLabel}
              onChangeText={setCustomLabel}
              placeholder="e.g. Vitamin K, Zinc, Net carbs"
              placeholderTextColor={Colors.textMuted}
              maxLength={30}
            />
            <View style={styles.mealChips}>
              {CUSTOM_UNITS.map((u) => (
                <Chip key={u} label={u} on={customUnit === u} onPress={() => setCustomUnit(u)} />
              ))}
            </View>
            <View style={styles.mealChips}>
              <Chip label="Aim for more" on={customKind === 'goal'} onPress={() => setCustomKind('goal')} />
              <Chip label="Stay under" on={customKind === 'limit'} onPress={() => setCustomKind('limit')} />
            </View>
            <TouchableOpacity style={styles.secondaryBtn} onPress={addCustom}>
              <Text style={styles.secondaryBtnText}>Add to tracking</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Gut & water today</Text>
        {fiberTracked ? (
          <NutrientTotalRow def={fiberDef} total={nutrientTotals.fiber ?? 0} target={targets.nutrients?.fiber} />
        ) : (
          <Text style={styles.hint}>Turn on Fiber in "Choose what to track" to see it here.</Text>
        )}
        <Text style={styles.gutLine}>
          <Ionicons name="flask-outline" size={13} color={Colors.gut} /> Fermented foods: {fermentedToday}{' '}
          {fermentedToday === 1 ? 'serving' : 'servings'}
          {fermentedToday === 0 ? ' (kefir, yogurt, sauerkraut, kimchi, miso…)' : ''}
        </Text>
        <View style={styles.waterRow}>
          <TouchableOpacity
            style={styles.waterBtn}
            onPress={() => setWaterGlasses(viewDate, water - 1)}
            accessibilityLabel="Remove one glass of water"
          >
            <Ionicons name="remove-circle-outline" size={28} color={Colors.secondary} />
          </TouchableOpacity>
          <Text style={styles.waterCount}>
            {water}
            {targets.water ? ` / ${targets.water}` : ''} {waterCountLabel(water)}
          </Text>
          <TouchableOpacity
            style={styles.waterBtn}
            onPress={() => setWaterGlasses(viewDate, water + 1)}
            accessibilityLabel="Add one glass of water"
          >
            <Ionicons name="add-circle-outline" size={28} color={Colors.secondary} />
          </TouchableOpacity>
        </View>
        {targets.water ? <ProgressBar ratio={Math.min(1, water / targets.water)} color={Colors.secondary} /> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editing ? 'Edit entry' : 'Log food'}</Text>
        {editing?.estimated && (
          <Text style={styles.hint}>Logged from the meal plan: the numbers are a rough estimate. Adjust them to what you really had.</Text>
        )}
        <Text style={styles.sectionLabel}>Meal</Text>
        <View style={styles.mealChips}>
          {MEAL_SLOTS.map((slot) => (
            <Chip key={slot} label={MEAL_LABELS[slot]} on={meal === slot} onPress={() => setMeal(slot)} />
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
        {defs.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>Also tracking (optional)</Text>
            <View style={styles.macroRow}>
              {defs.map((d) => (
                <MacroFieldInput
                  key={d.id}
                  label={`${d.short} (${d.unit})`}
                  value={nutrientForm[d.id] ?? ''}
                  onChangeText={(v) => setNutrientForm((f) => ({ ...f, [d.id]: v }))}
                />
              ))}
            </View>
          </>
        )}
        <Text style={styles.sectionLabel}>Gut</Text>
        <View style={styles.mealChips}>
          <Chip label="Fermented" icon="flask-outline" on={fermented} onPress={() => setFermented((v) => !v)} />
          <Chip
            label={plants.length > 1 && plantFood ? `${plants.length} plant foods` : 'Plant food'}
            icon="leaf-outline"
            on={plantFood}
            onPress={() => setPlantFood((v) => !v)}
          />
        </View>
        {plantFood && plants.length > 1 && <Text style={styles.hint}>Counts toward your week: {plants.join(', ')}</Text>}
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
          {editing && (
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
              <Text style={styles.primaryBtnText}>{editing ? 'Save changes' : 'Add to log'}</Text>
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
                  <Text style={styles.entryMeta}>{entryMeta(e)}</Text>
                  {(e.fermented || (e.plants?.length ?? 0) > 0 || e.estimated) && (
                    <Text style={styles.entryTags}>
                      {[
                        e.fermented ? 'fermented' : null,
                        e.plants?.length ? `${e.plants.length} plant${e.plants.length === 1 ? '' : 's'}` : null,
                        e.estimated ? 'plan estimate' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  )}
                </View>
                <View style={styles.entryActions}>
                  <TouchableOpacity onPress={() => fillFromEntry(e)} accessibilityLabel={`Edit ${e.name}`}>
                    <Ionicons name="pencil-outline" size={20} color={Colors.secondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleDelete(e)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${e.name}`}
                  >
                    <Ionicons name="trash-outline" size={20} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        );
      })}

      {dayEntries.length === 0 && (
        <Text style={styles.empty}>No entries this day. Log something above, pick a recent food, or tap "I ate this" on the Plan tab.</Text>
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

  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${Colors.success}1F`,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  statusText: { color: Colors.textPrimary, fontSize: 13 },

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

  linkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  linkBtn: { marginTop: 4 },
  linkBtnText: { fontSize: 13, color: Colors.primary, fontWeight: '600' },
  targetsForm: { marginTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  hint: { fontSize: 11, color: Colors.textMuted, marginTop: 4, lineHeight: 16 },
  gutLine: { fontSize: 12, color: Colors.textSecondary, marginTop: 10, marginBottom: 6 },

  waterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 4 },
  waterBtn: { padding: 4 },
  waterCount: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, minWidth: 120, textAlign: 'center' },

  mealChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  chipInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipSelected: {
    backgroundColor: `${Colors.primary}33`,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 12, color: Colors.textSecondary },
  chipTextSelected: { color: Colors.primary, fontWeight: '700' },
  customChipWrap: { flexDirection: 'row', alignItems: 'center', gap: 2 },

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
    alignItems: 'center',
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
  entryTags: { fontSize: 11, color: Colors.gut, marginTop: 3 },
  entryActions: { flexDirection: 'row', gap: 12, paddingTop: 2 },

  empty: {
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 13,
    marginBottom: 24,
    paddingHorizontal: 12,
  },
});
