import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { IssueHhtResult } from '../../api/client';
import type { TlStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type P = NativeStackScreenProps<TlStackParamList, 'IssueConfirm'>;

const mono = { fontFamily: 'monospace' as const };

function sectionShort(full: string): string {
  const part = full.trim().split(/\s+/)[0] ?? full;
  return part.length > 12 ? part.slice(0, 12) : part;
}

function clockFromIssueTime(iso: string): string {
  const p = iso.trim().split(/[\sT]/)[1];
  return p && p.length >= 8 ? p.slice(0, 8) : iso;
}

function formatIssueDateYmd(ymd: string): string {
  const s = ymd.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) {
    return s || '—';
  }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function binLabel(r: IssueHhtResult): string {
  const v = r.issue_bin_code;
  if (typeof v === 'string' && v.trim() !== '') {
    return v.trim();
  }
  return '—';
}

export function TlIssueConfirmScreen({ navigation, route }: P) {
  const r = route.params.result;

  const onAnother = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 1,
        routes: [{ name: 'TlHome' }, { name: 'Issue' }],
      }),
    );
  };

  const onHome = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'TlHome' }],
      }),
    );
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.inner}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.clock}>{clockFromIssueTime(r.issue_time)}</Text>

      <View style={styles.iconRing}>
        <Text style={styles.check}>✓</Text>
      </View>

      <Text style={styles.title}>HHT Issued Successfully</Text>
      <Text style={styles.sub}>Transaction saved to SAP.</Text>
      <Text style={styles.sub}>Document number generated.</Text>

      <View style={styles.card}>
        <Row k="Doc Number" v={r.doc_no} />
        <Row k="Bin" v={binLabel(r)} />
        <Row k="HHT Device" v={r.device_no} />
        <Row k="Issued To" v={r.emp_code} />
        <Row
          k="Issue date"
          v={r.issue_date ? formatIssueDateYmd(r.issue_date) : '—'}
        />
        <Row k="Time" v={clockFromIssueTime(r.issue_time)} />
        <Row k="Section" v={sectionShort(r.section_name || '—')} />
        <Row k="Shift" v={r.shift} />
      </View>

      <Pressable style={styles.btn} onPress={onAnother}>
        <Text style={styles.btnText}>Issue Another HHT</Text>
      </Pressable>
      <Pressable style={styles.btn} onPress={onHome}>
        <Text style={styles.btnText}>Back to Home</Text>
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
    paddingTop: 24,
    paddingBottom: 48,
    alignItems: 'center',
  },
  clock: {
    alignSelf: 'flex-start',
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 16,
    ...mono,
  },
  iconRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    borderColor: colors.accentGreen,
    backgroundColor: 'rgba(0, 255, 148, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  check: { fontSize: 40, color: colors.accentGreen, fontWeight: '700' },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 10,
  },
  sub: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    width: '100%',
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 16,
    marginTop: 24,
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
  rowKey: { fontSize: 12, color: colors.textPrimary, flex: 1 },
  rowVal: {
    fontSize: 12,
    color: colors.accentCyan,
    textAlign: 'right',
    flex: 1.2,
    fontWeight: '600',
  },
  btn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    marginBottom: 10,
    alignItems: 'center',
  },
  btnText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
});
