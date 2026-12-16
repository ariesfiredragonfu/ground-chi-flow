/**
 * Meals → Week: 7-day averages against targets, gut diversity (plants, fermented foods), water streak,
 * and backup / restore of the whole nutrition log (it otherwise lives only in this browser or phone).
 */
import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator, Platform, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';
import { useNutritionLog } from '../hooks/useNutritionLog';
import { dateKeyFromDate, formatDisplayDate, parseBackup, shiftDateKey, weekSummary } from '../lib/nutrition';
import { nutrientStatus, roundNutrient, trackedDefs } from '../lib/nutrients';
import { confirmAction, notify } from '../lib/dialogs';

const PLANT_GOAL = 30;
const todayKey = () => dateKeyFromDate(new Date());

function Bar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

function downloadOnWeb(filename: string, text: string): boolean {
  if (typeof document === 'undefined') return false;
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function pickFileOnWeb(): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(null);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (file.size > 5_000_000) {
        notify('Restore', 'That file is too large to be a nutrition backup.');
        return resolve(null);
      }
      file.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}

export function NutritionWeekSection() {
  const { entries, targets, settings, loading, error, getWaterGlasses, exportBackup, importBackup } = useNutritionLog();
  const [end, setEnd] = useState(todayKey);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const defs = useMemo(() => trackedDefs(settings.tracked, settings.custom), [settings]);
  const week = useMemo(() => weekSummary(entries, getWaterGlasses, end, targets.water), [entries, getWaterGlasses, end, targets.water]);
  const fiberOn = settings.tracked.includes('fiber');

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

  const doExport = async () => {
    const backup = exportBackup();
    const text = JSON.stringify(backup, null, 1);
    const filename = `groundchiflow-nutrition-${todayKey()}.json`;
    if (Platform.OS === 'web') {
      if (downloadOnWeb(filename, text)) setStatus(`Saved ${filename} (${backup.entries.length} entries). Keep it somewhere safe.`);
      return;
    }
    try {
      await Share.share({ title: filename, message: text });
      setStatus(`Backup ready (${backup.entries.length} entries). Save it to Files, Drive or email it to yourself.`);
    } catch {
      notify('Backup', 'Could not open the share sheet.');
    }
  };

  const restoreFromText = async (text: string | null) => {
    if (!text) return;
    let backup;
    try {
      backup = parseBackup(text);
    } catch (e) {
      notify('Restore', e instanceof Error ? e.message : 'That file could not be read.');
      return;
    }
    const when = backup.exportedAt ? ` from ${backup.exportedAt.slice(0, 10)}` : '';
    const ok = await confirmAction(
      'Restore backup',
      `Add ${backup.entries.length} entries${when} to this device? Nothing here is deleted: matching entries are updated, new ones added.`,
      'Restore'
    );
    if (!ok) return;
    setWorking(true);
    try {
      const r = await importBackup(backup);
      setStatus(`Restored: ${r.added} new, ${r.updated} updated.`);
      setPasteText('');
      setPasteOpen(false);
    } finally {
      setWorking(false);
    }
  };

  const doImport = async () => {
    if (Platform.OS === 'web') await restoreFromText(await pickFileOnWeb());
    else setPasteOpen(true);
  };

  const thisWeek = end === todayKey();

  return (
    <>
      <Text style={styles.screenTitle}>Your week</Text>
      <Text style={styles.screenSub}>
        {formatDisplayDate(week.start)} – {formatDisplayDate(week.end)} · {week.loggedDays} of 7 days logged
      </Text>

      <View style={styles.nav}>
        <TouchableOpacity onPress={() => setEnd((d) => shiftDateKey(d, -7))} style={styles.navBtn} accessibilityLabel="Previous week">
          <Ionicons name="chevron-back" size={20} color={Colors.primary} />
          <Text style={styles.navText}>Earlier</Text>
        </TouchableOpacity>
        {!thisWeek && (
          <TouchableOpacity onPress={() => setEnd(todayKey())}>
            <Text style={styles.navText}>This week</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => setEnd((d) => (shiftDateKey(d, 7) > todayKey() ? todayKey() : shiftDateKey(d, 7)))}
          style={[styles.navBtn, thisWeek && styles.navDisabled]}
          disabled={thisWeek}
          accessibilityLabel="Next week"
        >
          <Text style={styles.navText}>Later</Text>
          <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {status && (
        <View style={styles.statusBar}>
          <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Daily averages</Text>
        {week.loggedDays === 0 ? (
          <Text style={styles.hint}>Nothing logged this week yet.</Text>
        ) : (
          <>
            <Text style={styles.line}>
              {week.avg.calories} kcal · P {week.avg.protein}g · C {week.avg.carbs}g · F {week.avg.fat}g
              <Text style={styles.hint}>  (over {week.loggedDays} logged day{week.loggedDays === 1 ? '' : 's'})</Text>
            </Text>
            {targets.calories !== undefined && (
              <View style={styles.row}>
                <Text style={styles.label}>Calories {week.avg.calories} / {targets.calories}</Text>
                <Bar ratio={week.avg.calories / targets.calories} color={Colors.primary} />
              </View>
            )}
            {targets.protein !== undefined && (
              <View style={styles.row}>
                <Text style={styles.label}>Protein {week.avg.protein}g / {targets.protein}g</Text>
                <Bar ratio={week.avg.protein / targets.protein} color={Colors.gut} />
              </View>
            )}
            {targets.carbs !== undefined && (
              <View style={styles.row}>
                <Text style={styles.label}>Carbs {week.avg.carbs}g / {targets.carbs}g</Text>
                <Bar ratio={week.avg.carbs / targets.carbs} color={Colors.secondary} />
              </View>
            )}
            {targets.fat !== undefined && (
              <View style={styles.row}>
                <Text style={styles.label}>Fat {week.avg.fat}g / {targets.fat}g</Text>
                <Bar ratio={week.avg.fat / targets.fat} color={Colors.warning} />
              </View>
            )}
            {defs.map((d) => {
              const v = week.avgNutrients[d.id] ?? 0;
              const t = targets.nutrients?.[d.id];
              const st = nutrientStatus(d, v, t);
              return (
                <View key={d.id} style={styles.row}>
                  <Text style={styles.label}>
                    {d.label} {roundNutrient(v)}{t !== undefined ? ` / ${t}` : ''} {d.unit}
                    {st === 'over' ? ' · over limit on average' : st === 'met' ? ' · on target' : ''}
                  </Text>
                  {t !== undefined && <Bar ratio={v / t} color={st === 'over' ? Colors.warning : d.kind === 'limit' ? Colors.secondary : Colors.gut} />}
                </View>
              );
            })}
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Gut diversity</Text>
        <View style={styles.row}>
          <Text style={styles.label}>
            <Ionicons name="leaf-outline" size={12} color={Colors.gut} /> Different plants this week: {week.plants.length} / {PLANT_GOAL}
          </Text>
          <Bar ratio={week.plants.length / PLANT_GOAL} color={Colors.primary} />
          {week.plants.length > 0 ? (
            <Text style={styles.hint}>{week.plants.join(', ')}</Text>
          ) : (
            <Text style={styles.hint}>Tap "Plant food" when you log fruit, veg, grains, legumes, nuts, seeds, herbs.</Text>
          )}
        </View>
        <Text style={styles.line}>
          <Ionicons name="flask-outline" size={12} color={Colors.gut} /> Fermented foods: {week.fermentedServings} serving
          {week.fermentedServings === 1 ? '' : 's'} on {week.fermentedDays} day{week.fermentedDays === 1 ? '' : 's'}
        </Text>
        {week.waterStreak !== null ? (
          <Text style={styles.line}>
            <Ionicons name="water-outline" size={12} color={Colors.secondary} /> Water target ({targets.water} glasses) met on {week.waterDaysMet} of 7 days
            {week.waterStreak > 0 && thisWeek ? ` · ${week.waterStreak}-day streak` : ''}
          </Text>
        ) : (
          <Text style={styles.hint}>Set a water target on the Log tab to see your water streak.</Text>
        )}
        <Text style={styles.hint}>"30 different plants a week" is a common gut-diversity goal (see Gut Health).</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Day by day</Text>
        <View style={[styles.tr, styles.th]}>
          <Text style={[styles.td, styles.tdDate]}>Day</Text>
          <Text style={styles.td}>kcal</Text>
          <Text style={styles.td}>Protein</Text>
          {fiberOn && <Text style={styles.td}>Fiber</Text>}
          <Text style={styles.td}>Water</Text>
          <Text style={[styles.td, styles.tdSmall]}>Ferm.</Text>
        </View>
        {week.days.map((d) => (
          <View key={d.date} style={styles.tr}>
            <Text style={[styles.td, styles.tdDate]}>{formatDisplayDate(d.date)}</Text>
            <Text style={styles.td}>{d.entries ? d.totals.calories : '–'}</Text>
            <Text style={styles.td}>{d.entries ? `${roundNutrient(d.totals.protein)}g` : '–'}</Text>
            {fiberOn && <Text style={styles.td}>{d.entries ? `${d.nutrients.fiber ?? 0}g` : '–'}</Text>}
            <Text style={[styles.td, targets.water && d.water >= targets.water ? styles.good : null]}>{d.water || '–'}</Text>
            <Text style={[styles.td, styles.tdSmall]}>{d.fermented ? '✓' : ''}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Backup & restore</Text>
        <Text style={styles.hint}>
          Your log lives only on this {Platform.OS === 'web' ? 'browser' : 'phone'}. Clearing browser data or switching
          phones erases it, so save a backup now and then. The file stays with you; nothing is uploaded.
        </Text>
        <View style={styles.btnRow}>
          <TouchableOpacity style={styles.primaryBtn} onPress={doExport} disabled={working}>
            <Ionicons name="download-outline" size={16} color={Colors.bg} />
            <Text style={styles.primaryBtnText}>Save backup</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={doImport} disabled={working}>
            {working ? <ActivityIndicator color={Colors.primary} /> : <Ionicons name="push-outline" size={16} color={Colors.textSecondary} />}
            <Text style={styles.secondaryBtnText}>Restore</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => setPasteOpen((v) => !v)}>
          <Text style={styles.link}>{pasteOpen ? 'Hide paste box' : 'Or paste backup text'}</Text>
        </TouchableOpacity>
        {pasteOpen && (
          <>
            <TextInput
              style={styles.paste}
              value={pasteText}
              onChangeText={setPasteText}
              multiline
              placeholder='Paste the backup text here (starts with {"app": "groundchiflow-nutrition" …)'
              placeholderTextColor={Colors.textMuted}
            />
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => restoreFromText(pasteText.trim())} disabled={working || !pasteText.trim()}>
              <Text style={styles.secondaryBtnText}>Restore from pasted text</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  centered: { paddingVertical: 40, alignItems: 'center' },
  errorText: { color: Colors.error, fontSize: 14 },
  screenTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginBottom: 4 },
  screenSub: { color: Colors.textSecondary, fontSize: 13, marginBottom: 12 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 6 },
  navDisabled: { opacity: 0.3 },
  navText: { color: Colors.primary, fontSize: 13, fontWeight: '600' },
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
  statusText: { color: Colors.textPrimary, fontSize: 13, flex: 1 },
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  line: { fontSize: 13, color: Colors.textSecondary, marginBottom: 8 },
  row: { gap: 4, marginBottom: 10 },
  label: { fontSize: 12, color: Colors.textSecondary },
  hint: { fontSize: 11, color: Colors.textMuted, lineHeight: 16 },
  track: { height: 6, backgroundColor: Colors.border, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  tr: { flexDirection: 'row', paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.border },
  th: { borderTopWidth: 0 },
  td: { flex: 1, fontSize: 12, color: Colors.textSecondary, textAlign: 'right' },
  tdDate: { flex: 1.6, textAlign: 'left', color: Colors.textPrimary },
  tdSmall: { flex: 0.6 },
  good: { color: Colors.success, fontWeight: '700' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12, marginBottom: 8 },
  primaryBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  primaryBtnText: { color: Colors.bg, fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    flexDirection: 'row',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    marginTop: 4,
  },
  secondaryBtnText: { color: Colors.textSecondary, fontWeight: '600' },
  link: { color: Colors.primary, fontSize: 12, fontWeight: '600', marginTop: 4 },
  paste: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 10,
    color: Colors.textPrimary,
    fontSize: 12,
    minHeight: 90,
    marginTop: 8,
    textAlignVertical: 'top',
  },
});
