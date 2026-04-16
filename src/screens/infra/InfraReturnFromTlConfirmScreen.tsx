import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { InfraStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type P = NativeStackScreenProps<InfraStackParamList, 'ReturnFromTlConfirm'>;

const mono = { fontFamily: 'monospace' as const };

function timeFromReturnAt(s: string): string {
  const part = s.trim().split(/[\sT]/).pop() ?? s;
  return part.length >= 8 ? part.slice(0, 8) : part;
}

function sectionShort(full: string): string {
  const part = full.split(/\s+/)[0] ?? full;
  return part.length > 12 ? part.slice(0, 12) : part;
}

export function InfraReturnFromTlConfirmScreen({ navigation, route }: P) {
  const r = route.params.result;
  const total = r.progress_total;
  const done = r.progress_returned;
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  const pending = r.progress_pending;

  const onScanNext = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 1,
        routes: [{ name: 'InfraHome' }, { name: 'ReturnFromTl' }],
      }),
    );
  };

  const onOverview = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'InfraHome' }],
      }),
    );
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.inner}
      keyboardShouldPersistTaps="handled">
      <View style={styles.iconRing}>
        <Text style={styles.check}>✓</Text>
      </View>

      <Text style={styles.title}>Return Recorded</Text>
      <Text style={styles.subLine}>
        {r.device_no} received from {r.tl_name}
      </Text>
      <Text style={styles.meta}>Device status → Available</Text>

      <View style={styles.card}>
        <Row k="Doc No" v={r.doc_no} />
        <Row k="Bin" v={r.bin_code || '—'} />
        <Row k="HHT Device" v={r.device_no} />
        <Row k="Returned By" v={`${r.tl_name} (TL)`} />
        <Row k="Section" v={sectionShort(r.section_name || '—')} />
        <Row k="Condition" v={r.condition} />
        <Row k="Return Time" v={timeFromReturnAt(r.return_time)} />
        <Row k="Received By" v={r.received_by_username || r.received_by} />
      </View>

      <View style={styles.progressCard}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressTitle}>{"Today's Return Progress"}</Text>
          <Text style={styles.progressCount}>
            {done} / {total}
          </Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${pct}%` }]} />
        </View>
        {pending > 0 ? (
          <Text style={styles.warn}>
            ⚠ {pending} device{pending === 1 ? '' : 's'} still pending
          </Text>
        ) : (
          <Text style={styles.allClear}>All allocated devices returned</Text>
        )}
      </View>

      <Pressable style={styles.btnPrimary} onPress={onScanNext}>
        <Text style={styles.btnPrimaryText}>Scan Next Device</Text>
      </Pressable>
      <Pressable style={styles.btnSecondary} onPress={onOverview}>
        <Text style={styles.btnSecondaryText}>Back to Return Overview</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowKey}>{k}</Text>
      <Text style={[styles.rowVal, mono]}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  inner: {
    padding: 20,
    paddingTop: 36,
    paddingBottom: 48,
    alignItems: 'center',
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    borderColor: colors.accentGreen,
    backgroundColor: 'rgba(0, 255, 148, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  check: { fontSize: 32, color: colors.accentGreen, fontWeight: '700' },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  subLine: {
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  meta: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
  },
  card: {
    width: '100%',
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accentGreen,
    padding: 16,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderCyan,
  },
  rowKey: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  rowVal: {
    fontSize: 12,
    color: colors.accentGreen,
    textAlign: 'right',
    flex: 1.2,
    fontWeight: '600',
  },
  progressCard: {
    width: '100%',
    backgroundColor: colors.bgSurface2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 16,
    marginBottom: 20,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  progressCount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentGreen,
    ...mono,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.bgPrimary,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.accentGreen,
  },
  warn: {
    marginTop: 10,
    fontSize: 12,
    color: colors.accentDanger,
    fontWeight: '600',
  },
  allClear: {
    marginTop: 10,
    fontSize: 12,
    color: colors.textSecondary,
  },
  btnPrimary: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.accentGreen,
    marginBottom: 10,
    alignItems: 'center',
  },
  btnPrimaryText: {
    color: colors.accentGreen,
    fontSize: 13,
    fontWeight: '700',
  },
  btnSecondary: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    alignItems: 'center',
  },
  btnSecondaryText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
});
