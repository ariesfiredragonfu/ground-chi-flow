/**
 * Beta / pricing banner: what's free now, launch prices, and how paid plans will work.
 * Copy lives in constants/Plans.ts.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/Colors';
import {
  TRIAL_COPY,
  SUBSCRIBE_URL,
  USE_BETA_PRICING,
  BETA_PRICING_COPY,
  PAID_AT_LAUNCH_BULLETS,
} from '../constants/Plans';
import { useAccess } from '../context/AccessContext';
import { useAuth } from '../context/AuthContext';

export default function TrialBanner({ style }: { style?: ViewStyle }) {
  const { status, daysLeft } = useAccess();
  const { user } = useAuth();
  // Subscribers and the admin don't need a sales banner.
  if (status === 'full') return null;
  const title =
    user && status === 'trial' && daysLeft != null
      ? `Free trial: ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
      : TRIAL_COPY.title;

  return (
    <View style={[styles.wrap, style]}>
      <Ionicons name="gift-outline" size={22} color={Colors.secondary} />
      <View style={styles.textCol}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{TRIAL_COPY.body}</Text>
        {USE_BETA_PRICING ? (
          <View style={styles.pricingBlock}>
            <Text style={styles.launchPrices}>{BETA_PRICING_COPY.launchPricesLine}</Text>
            <Text style={styles.paidAddsTitle}>{BETA_PRICING_COPY.paidAddsTitle}</Text>
            {PAID_AT_LAUNCH_BULLETS.map((line) => (
              <View key={line} style={styles.bulletRow}>
                <Text style={styles.bulletMark}>•</Text>
                <Text style={styles.bulletText}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}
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
  pricingBlock: { marginTop: 10, gap: 4 },
  launchPrices: { color: Colors.textPrimary, fontSize: 12, fontWeight: '700' },
  paidAddsTitle: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 6,
    marginBottom: 2,
  },
  bulletRow: { flexDirection: 'row', gap: 6, paddingRight: 4 },
  bulletMark: { color: Colors.secondary, fontSize: 12, lineHeight: 17 },
  bulletText: { flex: 1, color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  btn: {
    backgroundColor: Colors.secondary,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  btnText: { color: Colors.white, fontSize: 13, fontWeight: '700' },
});