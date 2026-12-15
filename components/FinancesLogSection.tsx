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
import { useFinancesLog } from '../hooks/useFinancesLog';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type FinanceMoneyEntry,
  type MoneyKind,
  clampAmount,
  defaultEntryDateForMonth,
  entriesForMonth,
  formatDisplayDate,
  formatDisplayMonth,
  formatMoney,
  monthKeyFromDate,
  parseAmount,
  progressRatio,
  sanitizeCategory,
  spendingByCategory,
  shiftMonthKey,
  sumMonthTotals,
  validateAmount,
} from '../lib/finances';

const currentMonthKey = () => monthKeyFromDate(new Date());

function ProgressBar({ ratio, color }: { ratio: number | null; color: string }) {
  if (ratio === null) return null;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

export function FinancesLogSection() {
  const { entries, budgets, loading, error, addEntry, updateEntry, deleteEntry, saveBudgets } =
    useFinancesLog();

  const [viewMonth, setViewMonth] = useState(currentMonthKey);
  const [kind, setKind] = useState<MoneyKind>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_EXPENSE_CATEGORIES[0]);
  const [entryDate, setEntryDate] = useState(() => defaultEntryDateForMonth(currentMonthKey()));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBudgetEditor, setShowBudgetEditor] = useState(false);
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState('');
  const [categoryBudgetInputs, setCategoryBudgetInputs] = useState<Record<string, string>>({});

  const monthEntries = useMemo(() => entriesForMonth(entries, viewMonth), [entries, viewMonth]);
  const totals = useMemo(() => sumMonthTotals(monthEntries), [monthEntries]);
  const byCategory = useMemo(() => spendingByCategory(monthEntries), [monthEntries]);
  const spendingProgress = progressRatio(totals.spending, budgets.monthlySpending);

  const categoryChips = kind === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;

  const resetForm = useCallback(() => {
    setAmount('');
    setNote('');
    setEditingId(null);
    setEntryDate(defaultEntryDateForMonth(viewMonth));
    setKind('expense');
    setCategory(DEFAULT_EXPENSE_CATEGORIES[0]);
  }, [viewMonth]);

  const fillFromEntry = useCallback((e: FinanceMoneyEntry) => {
    setEditingId(e.id);
    setKind(e.kind);
    setCategory(e.category);
    setAmount(String(e.amount));
    setNote(e.note ?? '');
    setEntryDate(e.date);
    if (!e.date.startsWith(viewMonth)) {
      setViewMonth(e.date.slice(0, 7));
    }
  }, [viewMonth]);

  const handleSave = async () => {
    const parsed = parseAmount(amount);
    if (parsed === undefined || !validateAmount(parsed)) {
      Alert.alert('Amount', 'Enter a valid amount greater than zero.');
      return;
    }
    if (!entryDate.startsWith(viewMonth)) {
      Alert.alert('Date', 'Entry date must fall in the month you are viewing.');
      return;
    }
    setSaving(true);
    try {
      const base = {
        date: entryDate,
        kind,
        amount: clampAmount(parsed),
        category: sanitizeCategory(category),
        note: note.trim() || undefined,
      };
      if (editingId) {
        await updateEntry(editingId, base);
        Alert.alert('Updated', 'Entry saved.');
      } else {
        await addEntry(base);
        Alert.alert('Logged', 'Transaction added.');
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (id: string) => {
    Alert.alert('Delete entry', 'Remove this transaction from the log?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteEntry(id) },
    ]);
  };

  const openBudgetEditor = () => {
    setMonthlyBudgetInput(
      budgets.monthlySpending !== undefined ? String(budgets.monthlySpending) : ''
    );
    const catInputs: Record<string, string> = {};
    for (const c of DEFAULT_EXPENSE_CATEGORIES) {
      const v = budgets.byCategory?.[c];
      catInputs[c] = v !== undefined ? String(v) : '';
    }
    setCategoryBudgetInputs(catInputs);
    setShowBudgetEditor((v) => !v);
  };

  const saveBudgetPrefs = async () => {
    const monthlyRaw = monthlyBudgetInput.trim();
    let monthlySpending: number | undefined;
    if (monthlyRaw) {
      const n = parseAmount(monthlyRaw);
      if (n === undefined || !validateAmount(n)) {
        Alert.alert('Budget', 'Monthly spending cap must be a valid amount.');
        return;
      }
      monthlySpending = clampAmount(n);
    }

    const byCategory: Record<string, number> = {};
    for (const [cat, raw] of Object.entries(categoryBudgetInputs)) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const n = parseAmount(trimmed);
      if (n === undefined || !validateAmount(n)) {
        Alert.alert('Budget', `Invalid amount for ${cat}.`);
        return;
      }
      byCategory[cat] = clampAmount(n);
    }

    await saveBudgets({
      monthlySpending,
      byCategory: Object.keys(byCategory).length > 0 ? byCategory : undefined,
    });
    setShowBudgetEditor(false);
  };

  const onMonthChange = (next: string) => {
    setViewMonth(next);
    if (!editingId) {
      setEntryDate(defaultEntryDateForMonth(next));
    }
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
      <Text style={styles.screenTitle}>Money log</Text>
      <Text style={styles.screenSub}>
        Track income and spending on your device. For personal budgeting only — not financial advice.
      </Text>

      <View style={styles.dayNav}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => onMonthChange(shiftMonthKey(viewMonth, -1))}
          style={styles.dayNavBtn}
        >
          <Ionicons name="chevron-back" size={22} color={Colors.primary} />
        </TouchableOpacity>
        <View style={styles.dayNavCenter}>
          <Text style={styles.dayNavDate}>{formatDisplayMonth(viewMonth)}</Text>
          {viewMonth !== currentMonthKey() && (
            <TouchableOpacity onPress={() => onMonthChange(currentMonthKey())}>
              <Text style={styles.todayLink}>Jump to this month</Text>
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => onMonthChange(shiftMonthKey(viewMonth, 1))}
          style={styles.dayNavBtn}
        >
          <Ionicons name="chevron-forward" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Month totals</Text>
        <Text style={styles.totalsLine}>
          Income {formatMoney(totals.income)} · Spending {formatMoney(totals.spending)} · Net{' '}
          <Text style={totals.net >= 0 ? styles.netPositive : styles.netNegative}>
            {formatMoney(totals.net)}
          </Text>
        </Text>
        {budgets.monthlySpending !== undefined && (
          <View style={styles.targetRow}>
            <Text style={styles.targetLabel}>
              Spending {formatMoney(totals.spending)} / {formatMoney(budgets.monthlySpending)} budget
            </Text>
            <ProgressBar ratio={spendingProgress} color={Colors.warning} />
          </View>
        )}
        <TouchableOpacity onPress={openBudgetEditor} style={styles.linkBtn}>
          <Text style={styles.linkBtnText}>
            {showBudgetEditor ? 'Hide budgets' : 'Set optional monthly budgets'}
          </Text>
        </TouchableOpacity>
        {showBudgetEditor && (
          <View style={styles.targetsForm}>
            <Text style={styles.sectionLabel}>Monthly spending cap</Text>
            <TextInput
              style={styles.input}
              value={monthlyBudgetInput}
              onChangeText={setMonthlyBudgetInput}
              keyboardType="decimal-pad"
              placeholder="e.g. 2500"
              placeholderTextColor={Colors.textMuted}
            />
            <Text style={styles.sectionLabel}>Per-category caps (expenses)</Text>
            {DEFAULT_EXPENSE_CATEGORIES.map((c) => (
              <View key={c} style={styles.catBudgetRow}>
                <Text style={styles.catBudgetLabel}>{c}</Text>
                <TextInput
                  style={[styles.input, styles.catBudgetInput]}
                  value={categoryBudgetInputs[c] ?? ''}
                  onChangeText={(v) => setCategoryBudgetInputs((prev) => ({ ...prev, [c]: v }))}
                  keyboardType="decimal-pad"
                  placeholder="—"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            ))}
            <TouchableOpacity style={styles.primaryBtn} onPress={saveBudgetPrefs}>
              <Text style={styles.primaryBtnText}>Save budgets</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>Optional limits for your own tracking — not tax or investment guidance.</Text>
          </View>
        )}
      </View>

      {Object.keys(byCategory).length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Spending by category</Text>
          {Object.entries(byCategory).map(([cat, sum]) => {
            const cap = budgets.byCategory?.[cat];
            const ratio = progressRatio(sum, cap);
            return (
              <View key={cat} style={styles.catSpendRow}>
                <View style={styles.catSpendHeader}>
                  <Text style={styles.catSpendName}>{cat}</Text>
                  <Text style={styles.catSpendAmount}>{formatMoney(sum)}</Text>
                </View>
                {cap !== undefined && (
                  <>
                    <Text style={styles.targetLabel}>
                      of {formatMoney(cap)} budget
                    </Text>
                    <ProgressBar ratio={ratio} color={Colors.secondary} />
                  </>
                )}
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editingId ? 'Edit entry' : 'Add entry'}</Text>
        <Text style={styles.sectionLabel}>Type</Text>
        <View style={styles.mealChips}>
          {(['expense', 'income'] as const).map((k) => (
            <TouchableOpacity
              key={k}
              style={[styles.chip, kind === k && styles.chipSelected]}
              onPress={() => {
                setKind(k);
                setCategory(
                  k === 'income' ? DEFAULT_INCOME_CATEGORIES[0] : DEFAULT_EXPENSE_CATEGORIES[0]
                );
              }}
            >
              <Text style={[styles.chipText, kind === k && styles.chipTextSelected]}>
                {k === 'income' ? 'Income' : 'Expense'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.sectionLabel}>Amount</Text>
        <TextInput
          style={styles.input}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="e.g. 42.50"
          placeholderTextColor={Colors.textMuted}
        />
        <Text style={styles.sectionLabel}>Category</Text>
        <View style={styles.mealChips}>
          {categoryChips.map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, category === c && styles.chipSelected]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={styles.input}
          value={category}
          onChangeText={setCategory}
          placeholder="Custom category"
          placeholderTextColor={Colors.textMuted}
        />
        <Text style={styles.sectionLabel}>Date</Text>
        <TextInput
          style={styles.input}
          value={entryDate}
          onChangeText={setEntryDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="none"
        />
        <Text style={styles.sectionLabel}>Note (optional)</Text>
        <TextInput
          style={styles.input}
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Weekly groceries"
          placeholderTextColor={Colors.textMuted}
        />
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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Entries this month</Text>
        {monthEntries.length === 0 ? (
          <Text style={styles.emptyInline}>No transactions yet — add one above.</Text>
        ) : (
          monthEntries.map((e) => (
            <View key={e.id} style={styles.entryRow}>
              <View style={styles.entryBody}>
                <Text style={styles.entryName}>
                  {e.kind === 'income' ? '+' : '−'} {formatMoney(e.amount)} · {e.category}
                </Text>
                <Text style={styles.entryMeta}>{formatDisplayDate(e.date)}</Text>
                {e.note ? <Text style={styles.entryMeta}>{e.note}</Text> : null}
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
          ))
        )}
      </View>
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
  netPositive: { color: Colors.success, fontWeight: '700' },
  netNegative: { color: Colors.error, fontWeight: '700' },
  targetRow: { gap: 4, marginBottom: 8 },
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

  catBudgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catBudgetLabel: { width: 72, fontSize: 12, color: Colors.textSecondary },
  catBudgetInput: { flex: 1 },

  catSpendRow: { marginBottom: 12, gap: 4 },
  catSpendHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  catSpendName: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  catSpendAmount: { fontSize: 13, color: Colors.textSecondary },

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
  emptyInline: { fontSize: 13, color: Colors.textMuted },
});