/**
 * Free-trial / pricing banner: tells first-time visitors what's free, what paying adds,
 * and where to subscribe. Copy lives in constants/Plans.ts.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';
import { TRIAL_COPY, SUBSCRIBE_URL } from '../constants/Plans';

export default function TrialBanner({ style }: { style?: ViewStyle }) {
  return (
    <View style={[styles.wrap, style]}>
      <Ionicons name="gift-outline" size={22} color={Colors.secondary} />
      <View style={styles.textCol}>
        <Text style={styles.title}>{TRIAL_COPY.title}</Text>
        <Text style={styles.body}>{TRIAL_COPY.body}</Text>
      </View>
      <TouchableOpacity
        style={styles.btn}
        onPress={() => void Linking.openURL(SUBSCRIBE_URL)}
        accessibilityRole="link"
        accessibilityLabel={`${TRIAL_COPY.cta}: subscription options`}
      >
        <Text style={styles.btnText}>{TRIAL_COPY.cta}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    backgroundColor: `${Colors.secondary}18`,
    borderColor: `${Colors.secondary}55`,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  textCol: { flex: 1, minWidth: 180 },
  title: { color: Colors.textPrimary, fontSize: 14, fontWeight: '800', marginBottom: 2 },
  body: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  btn: {
    backgroundColor: Colors.secondary,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  btnText: { color: Colors.white, fontSize: 13, fontWeight: '700' },
});
