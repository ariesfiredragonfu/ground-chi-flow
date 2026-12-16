/**
 * Meals tab — Nutrition log (device-local), 7-day meal plan (one-tap logging), and the week view + backup.
 */

import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../constants/Colors';
import { COACH_BUBBLE_SCROLL_PADDING } from '../../constants/CoachBubble';
import { NutritionLogSection } from '../../components/NutritionLogSection';
import { MealsPlanSection } from '../../components/MealsPlanSection';
import { NutritionWeekSection } from '../../components/NutritionWeekSection';

type MealsSegment = 'log' | 'plan' | 'week';

export default function MealsScreen() {
  const [segment, setSegment] = useState<MealsSegment>('log');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.segmentBar}>
        <TouchableOpacity
          style={[styles.segmentBtn, segment === 'log' && styles.segmentBtnActive]}
          onPress={() => setSegment('log')}
          accessibilityRole="button"
          accessibilityState={{ selected: segment === 'log' }}
        >
          <Text style={[styles.segmentText, segment === 'log' && styles.segmentTextActive]}>Log</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentBtn, segment === 'plan' && styles.segmentBtnActive]}
          onPress={() => setSegment('plan')}
          accessibilityRole="button"
          accessibilityState={{ selected: segment === 'plan' }}
        >
          <Text style={[styles.segmentText, segment === 'plan' && styles.segmentTextActive]}>Plan</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentBtn, segment === 'week' && styles.segmentBtnActive]}
          onPress={() => setSegment('week')}
          accessibilityRole="button"
          accessibilityState={{ selected: segment === 'week' }}
        >
          <Text style={[styles.segmentText, segment === 'week' && styles.segmentTextActive]}>Week</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {segment === 'log' ? <NutritionLogSection /> : segment === 'plan' ? <MealsPlanSection /> : <NutritionWeekSection />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  segmentBar: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
    backgroundColor: Colors.bgCard,
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Colors.primary,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    color: Colors.bg,
  },
  container: { padding: 20, paddingBottom: 40 + COACH_BUBBLE_SCROLL_PADDING },
});