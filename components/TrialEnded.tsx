/**
 * Shown in place of a tab once the free trial is over and there is no subscription.
 * Resources (with the medical disclaimer) stays open. Copy lives in constants/Plans.ts.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../constants/Colors';
import { SUBSCRIBE_URL, TRIAL_ENDED_COPY } from '../constants/Plans';
import { useAccess } from '../context/AccessContext';
import { useAuth } from '../context/AuthContext';

export function AccessChecking() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );
}

export default function TrialEnded() {
  const { isGuest, recheck } = useAccess();
  const { user, signOut } = useAuth();
  const router = useRouter();

  return (
    <ScrollView style={styles.safe} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Ionicons name="leaf-outline" size={36} color={Colors.primary} />
        <Text style={styles.title} accessibilityRole="header">{TRIAL_ENDED_COPY.title}</Text>
        <Text style={styles.body}>{TRIAL_ENDED_COPY.body}</Text>
        <Text style={styles.body}>
          {isGuest ? TRIAL_ENDED_COPY.guestNextStep : TRIAL_ENDED_COPY.memberNextStep(user?.email ?? '')}
        </Text>

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => void Linking.openURL(SUBSCRIBE_URL)}
          accessibilityRole="link"
        >
          <Text style={styles.primaryText}>{TRIAL_ENDED_COPY.subscribeCta}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={isGuest ? () => void signOut() : recheck}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>
            {isGuest ? TRIAL_ENDED_COPY.guestCta : TRIAL_ENDED_COPY.recheckCta}
          </Text>
        </TouchableOpacity>

        {!isGuest ? (
          <TouchableOpacity style={styles.linkBtn} onPress={() => void signOut()} accessibilityRole="button">
            <Text style={styles.linkText}>{TRIAL_ENDED_COPY.switchAccountCta}</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.note}>{TRIAL_ENDED_COPY.dataNote}</Text>
        <TouchableOpacity
          style={styles.linkBtn}
          onPress={() => router.push('/(tabs)/resources')}
          accessibilityRole="button"
        >
          <Text style={styles.linkText}>{TRIAL_ENDED_COPY.resourcesCta}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg },
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.bgCard,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
  },
  title: { color: Colors.textPrimary, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  body: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  primaryBtn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: Colors.primaryDark,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  primaryText: { color: Colors.white, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  secondaryBtn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    borderColor: Colors.primary,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  secondaryText: { color: Colors.primary, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  linkBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  linkText: { color: Colors.secondary, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  note: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4 },
});
