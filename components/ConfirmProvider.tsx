/**
 * In-app confirm dialog (web-safe). Registers with lib/dialogs so confirmAction() never relies on
 * window.confirm, which many browsers block or skip without calling back.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Colors } from '../constants/Colors';
import { registerConfirmHandler } from '../lib/dialogs';

type Pending = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
  resolve: (ok: boolean) => void;
};

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registerConfirmHandler((req) => {
      return new Promise<boolean>((resolve) => {
        setPending({ ...req, resolve });
      });
    });
    return () => registerConfirmHandler(null);
  }, []);

  const close = useCallback((ok: boolean) => {
    setPending((p) => {
      p?.resolve(ok);
      return null;
    });
  }, []);

  return (
    <>
      {children}
      {Platform.OS === 'web' ? (
        <Modal visible={!!pending} transparent animationType="fade" onRequestClose={() => close(false)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet} accessibilityRole="alert">
              <Text style={styles.title}>{pending?.title}</Text>
              <Text style={styles.message}>{pending?.message}</Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => close(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, pending?.destructive && styles.confirmDestructive]}
                  onPress={() => close(true)}
                  accessibilityRole="button"
                  accessibilityLabel={pending?.confirmLabel ?? 'Confirm'}
                >
                  <Text style={styles.confirmText}>{pending?.confirmLabel ?? 'OK'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 20,
  },
  title: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary, marginBottom: 8 },
  message: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, marginBottom: 20 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  confirmBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  confirmDestructive: { backgroundColor: Colors.error },
  confirmText: { fontSize: 14, fontWeight: '700', color: Colors.white },
});