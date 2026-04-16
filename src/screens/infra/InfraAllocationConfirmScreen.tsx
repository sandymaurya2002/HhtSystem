import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AllocationCreateResult } from '../../api/client';
import type { InfraStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type P = NativeStackScreenProps<InfraStackParamList, 'AllocationConfirm'>;

const mono = { fontFamily: 'monospace' as const };

function shiftLabel(shift: string): string {
  const m: Record<string, string> = {
    MO: 'Morning',
    AF: 'Afternoon',
    NT: 'Night',
  };
  return m[shift] ?? shift;
}

function sectionShort(full: string): string {
  const part = full.split(/\s+/)[0] ?? full;
  return part.length > 12 ? part.slice(0, 12) : part;
}

function timeFromAllocatedAt(iso: string): string {
  const parts = iso.trim().split(/[\sT]/);
  const last = parts[parts.length - 1];
  if (last && /^\d{2}:\d{2}/.test(last)) {
    return last.slice(0, 8);
  }
  return iso;
}

function binFromResult(r: AllocationCreateResult): string {
  const v = r.bin_code;
  if (typeof v === 'string' && v.trim() !== '') {
    return v.trim();
  }
  return '—';
}

export function InfraAllocationConfirmScreen({ navigation, route }: P) {
  const r = route.params.result;

  const onAnother = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 1,
        routes: [{ name: 'InfraHome' }, { name: 'Allocation' }],
      }),
    );
  };

  const onHome = () => {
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

      <Text style={styles.title}>HHTs Allocated to TL</Text>
      <Text style={styles.subLine}>
        {r.qty} device{r.qty === 1 ? '' : 's'} assigned to {r.tl_name}
      </Text>
      <Text style={styles.meta}>
        {r.section} · {shiftLabel(r.shift)} shift
      </Text>

      <View style={styles.card}>
        <Row k="Doc No" v={r.doc_no} />
        <Row k="Bin" v={binFromResult(r)} />
        <Row k="TL Name" v={r.tl_name} />
        <Row k="Section" v={sectionShort(r.section)} />
        <Row k="Shift" v={shiftLabel(r.shift)} />
        <Row k="Devices" v={`${r.qty} x HHT`} />
        <Row k="Time" v={timeFromAllocatedAt(r.allocated_at)} />
        <Row k="Allocated By" v={r.allocated_by_username || '—'} highlight />
      </View>

      <Pressable style={styles.btnSecondary} onPress={onAnother}>
        <Text style={styles.btnSecondaryText}>Allocate to Another TL</Text>
      </Pressable>
      <Pressable style={styles.btnSecondary} onPress={onHome}>
        <Text style={styles.btnSecondaryText}>Back to Home</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({
  k,
  v,
  highlight,
}: {
  k: string;
  v: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowKey}>{k}</Text>
      <Text
        style={[styles.rowVal, mono, highlight && styles.rowValHi]}>
        {v}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  inner: {
    padding: 20,
    paddingTop: 48,
    alignItems: 'center',
  },
  iconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: colors.accentPurple,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  check: { fontSize: 28, color: colors.textWhite, fontWeight: '700' },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  subLine: {
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  meta: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  card: {
    width: '100%',
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    padding: 16,
    marginBottom: 28,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderCyan,
  },
  rowKey: { fontSize: 11, color: colors.textSecondary, flex: 1 },
  rowVal: {
    fontSize: 12,
    color: colors.textPrimary,
    textAlign: 'right',
    flex: 1.2,
    fontWeight: '600',
  },
  rowValHi: { color: colors.accentPurple },
  btnSecondary: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    marginBottom: 10,
    alignItems: 'center',
  },
  btnSecondaryText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
});
