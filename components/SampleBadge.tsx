/**
 * Small "Sample data" pill for seeded/example values, so visitors never mistake
 * demo numbers for their own readings.
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '../constants/Colors';

export default function SampleBadge({ label = 'Sample data', style }: { label?: string; style?: ViewStyle }) {
  return (
    <View style={[styles.badge, style]} accessibilityLabel={label}>
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: `${Colors.warning}22`,
    borderColor: `${Colors.warning}66`,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: {
    color: Colors.warning,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
