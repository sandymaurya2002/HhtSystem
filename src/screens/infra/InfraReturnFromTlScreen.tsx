import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createTlReturn,
  fetchTlReturnPreview,
  fetchTlReturnSummary,
  type TlReturnPreview,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { InfraStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { InfraSubScreenLayout } from './InfraSubScreenLayout';
import { todayYmd } from '../../utils/dateYmd';

type P = NativeStackScreenProps<InfraStackParamList, 'ReturnFromTl'>;

type Shift = 'MO' | 'AF' | 'NT';

const mono = { fontFamily: 'monospace' as const };

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return (parts[0]![0] + parts[parts.length - 1]![0]).toUpperCase();
}

/** Server sends UTC `YYYY-MM-DD HH:MM:SS`. */
function parseAllocatedAtUtc(s: string): Date {
  const [datePart, timePart = '00:00:00'] = s.trim().split(' ');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [hh, mm, ss = 0] = timePart.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, hh, mm, ss));
}

function formatAllocatedClock(s: string): string {
  const dt = parseAllocatedAtUtc(s);
  return dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function durationOutLabel(allocatedAt: string): string {
  const start = parseAllocatedAtUtc(allocatedAt).getTime();
  const mins = Math.max(0, Math.floor((Date.now() - start) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

type Condition = 'OK' | 'FAULTY' | 'REPAIR';

export function InfraReturnFromTlScreen({ navigation }: P) {
  const { token, logout } = useAuth();
  const binRef = useRef<TextInput>(null);
  const inputRef = useRef<TextInput>(null);

  const [summary, setSummary] = useState({
    issued: 0,
    returned: 0,
    pending: 0,
  });
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [shift, setShift] = useState<Shift>('MO');
  const [binCode, setBinCode] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [preview, setPreview] = useState<TlReturnPreview | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [condition, setCondition] = useState<Condition>('OK');
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: 'Return HHT from TL',
      headerRight: () => (
        <View style={styles.headerRight}>
          <View style={styles.shiftBadge}>
            <Text style={styles.shiftBadgeText}>END OF SHIFT</Text>
          </View>
          <Pressable onPress={logout} style={styles.hdrSignOut}>
            <Text style={styles.hdrSignOutText}>Sign out</Text>
          </Pressable>
        </View>
      ),
    });
  }, [navigation, logout]);

  const loadSummary = useCallback(async () => {
    if (!token) {
      return;
    }
    setSummaryLoading(true);
    const res = await fetchTlReturnSummary(token, todayYmd());
    setSummaryLoading(false);
    if (res.ok) {
      const d = res.data;
      setSummary({
        issued: Number(d?.issued) || 0,
        returned: Number(d?.returned) || 0,
        pending: Number(d?.pending) || 0,
      });
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      loadSummary();
    }, [loadSummary]),
  );

  const onLookup = async () => {
    if (!token) {
      return;
    }
    setError(null);
    const bin = binCode.trim();
    if (!bin) {
      setError('Scan or enter bin number first.');
      binRef.current?.focus();
      return;
    }
    const raw = scanInput.trim();
    if (!raw) {
      setError('Scan or type a barcode / HHT number.');
      return;
    }
    setLookupLoading(true);
    const res = await fetchTlReturnPreview(token, raw);
    setLookupLoading(false);
    if (!res.ok) {
      setPreview(null);
      setError(res.message);
      return;
    }
    setPreview(res.data);
    setCondition('OK');
    setError(null);
  };

  const onRecordReturn = async () => {
    if (!token || !preview) {
      return;
    }
    if (!binCode.trim()) {
      setError('Scan or enter bin number first.');
      binRef.current?.focus();
      return;
    }
    setError(null);
    setSubmitting(true);
    const res = await createTlReturn(token, {
      device_no: preview.device_no,
      condition,
      shift,
      bin_code: binCode.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPreview(null);
    setScanInput('');
    await loadSummary();
    navigation.navigate('ReturnFromTlConfirm', { result: res.data });
  };

  const sectionShort = (full: string) => {
    const part = full.split(/\s+/)[0] ?? full;
    return part.length > 14 ? part.slice(0, 14) : part;
  };

  return (
    <InfraSubScreenLayout navigation={navigation} activeTab="home">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.statsHint}>
          Devices in TL pool today (Infra allocation). Inventory “Issued to staff” counts
          TL → employee only.
        </Text>
        <View style={styles.statsRow}>
          <View style={[styles.statCard, styles.statIssued]}>
            <Text style={[styles.statNum, styles.statIssuedTxt]}>
              {summaryLoading ? '—' : summary.issued}
            </Text>
            <Text style={[styles.statLbl, styles.statIssuedTxt]}>ALLOCATED</Text>
          </View>
          <View style={[styles.statCard, styles.statRet]}>
            <Text style={[styles.statNum, styles.statRetTxt]}>
              {summaryLoading ? '—' : summary.returned}
            </Text>
            <Text style={[styles.statLbl, styles.statRetTxt]}>RETURNED</Text>
          </View>
          <View style={[styles.statCard, styles.statPen]}>
            <Text style={[styles.statNum, styles.statPenTxt]}>
              {summaryLoading ? '—' : summary.pending}
            </Text>
            <Text style={[styles.statLbl, styles.statPenTxt]}>PENDING</Text>
          </View>
        </View>

        <Text style={styles.labelMuted}>SHIFT</Text>
        <View style={styles.shiftRow}>
          {(['MO', 'AF', 'NT'] as const).map(s => (
            <Pressable
              key={s}
              style={[styles.shiftChip, shift === s && styles.shiftChipOn]}
              onPress={() => setShift(s)}>
              <Text
                style={[
                  styles.shiftChipText,
                  shift === s && styles.shiftChipTextOn,
                ]}>
                {s}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.labelMuted}>BIN (SCAN FIRST)</Text>
        <TextInput
          ref={binRef}
          style={styles.binInput}
          value={binCode}
          onChangeText={t => {
            setBinCode(t);
            if (preview) {
              setPreview(null);
            }
          }}
          placeholder="Scan or enter bin number"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="number-pad"
          returnKeyType="next"
          onSubmitEditing={() => inputRef.current?.focus()}
        />

        <Pressable
          style={[styles.scanShell, lookupLoading && styles.scanShellDim]}
          onPress={() => inputRef.current?.focus()}
          disabled={lookupLoading}>
          <Text style={styles.scanChipIcon}>▣</Text>
          <Text style={styles.scanTitle}>Scan HHT Barcode / QR</Text>
          <Text style={styles.scanHint}>
            Point camera at device or enter number below
          </Text>
        </Pressable>

        <Text style={styles.labelOr}>OR ENTER HHT NUMBER</Text>
        <View style={styles.inputRow}>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={scanInput}
            onChangeText={t => {
              setScanInput(t);
              if (preview) {
                setPreview(null);
              }
            }}
            placeholder="e.g. HHT-0023 or BAR00000023"
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={onLookup}
            returnKeyType="done"
            editable={!lookupLoading}
          />
          {preview ? (
            <View style={styles.foundPill}>
              <Text style={styles.foundCheck}>✓</Text>
              <Text style={styles.foundText}>Found</Text>
            </View>
          ) : lookupLoading ? (
            <ActivityIndicator color={colors.accentGreen} style={styles.inputSpinner} />
          ) : null}
        </View>

        {preview ? (
          <View style={styles.deviceCard}>
            <Text style={styles.deviceCardHdr}>DEVICE INFO — AUTO FETCHED</Text>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{initials(preview.tl_name)}</Text>
              </View>
              <View style={styles.profileMeta}>
                <Text style={styles.tlName}>{preview.tl_name}</Text>
                <Text style={styles.tlSub} numberOfLines={1}>
                  TL • {preview.tl_username} •{' '}
                  <Text style={styles.tlSubCyan}>
                    {sectionShort(preview.section_name)}
                  </Text>
                </Text>
              </View>
            </View>

            <View style={styles.kv}>
              <Text style={styles.kk}>HHT Device</Text>
              <Text style={styles.kvVal}>{preview.device_no}</Text>
            </View>
            <View style={styles.kv}>
              <Text style={styles.kk}>Allocated At</Text>
              <Text style={styles.kvVal}>{formatAllocatedClock(preview.allocated_at)}</Text>
            </View>
            <View style={styles.kv}>
              <Text style={styles.kk}>Section</Text>
              <Text style={[styles.kvVal, styles.kvCyan]}>
                {sectionShort(preview.section_name)}
              </Text>
            </View>
            <View style={styles.kv}>
              <Text style={styles.kk}>Duration Out</Text>
              <View style={styles.durPill}>
                <Text style={styles.durPillTxt}>
                  {durationOutLabel(preview.allocated_at)}
                </Text>
              </View>
            </View>

            <Text style={styles.condHdr}>DEVICE CONDITION</Text>
            <View style={styles.condRow}>
              {(['OK', 'FAULTY', 'REPAIR'] as const).map(c => (
                <Pressable
                  key={c}
                  style={[
                    styles.condBtn,
                    condition === c && styles.condBtnOn,
                  ]}
                  onPress={() => setCondition(c)}>
                  <Text
                    style={[
                      styles.condBtnText,
                      condition === c && styles.condBtnTextOn,
                    ]}>
                    {c}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              style={[styles.recordBtn, submitting && styles.recordBtnOff]}
              onPress={onRecordReturn}
              disabled={submitting}>
              <Text style={styles.recordBtnText}>
                {submitting ? 'RECORDING…' : 'RECORD RETURN'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </InfraSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shiftBadge: {
    borderWidth: 1,
    borderColor: colors.accentGreen,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(0, 255, 148, 0.08)',
  },
  shiftBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.accentGreen,
    letterSpacing: 0.5,
  },
  hdrSignOut: { paddingHorizontal: 6, paddingVertical: 4 },
  hdrSignOutText: {
    color: colors.accentWarn,
    fontSize: 11,
    fontWeight: '600',
  },
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
  },
  statsHint: {
    fontSize: 10,
    lineHeight: 15,
    color: colors.textTertiary,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    backgroundColor: colors.bgSurface2,
  },
  statIssued: { borderColor: colors.accentWarn },
  statIssuedTxt: { color: colors.accentWarn },
  statRet: { borderColor: colors.accentGreen },
  statRetTxt: { color: colors.accentGreen },
  statPen: { borderColor: colors.accentDanger },
  statPenTxt: { color: colors.accentDanger },
  statNum: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 4,
    ...mono,
  },
  statLbl: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  labelMuted: {
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
    marginBottom: 6,
    textTransform: 'uppercase',
    ...mono,
  },
  shiftRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  shiftChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface2,
    alignItems: 'center',
  },
  shiftChipOn: {
    borderColor: colors.accentCyan,
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
  },
  shiftChipText: { ...mono, fontSize: 12, color: colors.textSecondary },
  shiftChipTextOn: { color: colors.accentCyan, fontWeight: '700' },
  binInput: {
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.accentGreen,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: colors.textPrimary,
    marginBottom: 14,
    ...mono,
  },
  scanShell: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accentGreen,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    backgroundColor: 'rgba(0, 255, 148, 0.06)',
    marginBottom: 10,
  },
  scanShellDim: { opacity: 0.7 },
  scanChipIcon: {
    fontSize:28,
    color: colors.accentGreen,
    marginBottom: 8,
    ...mono,
  },
  scanTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.accentGreen,
    marginBottom: 6,
  },
  scanHint: {
    fontSize: 11,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  labelOr: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.accentGreen,
    marginBottom: 8,
    letterSpacing: 1,
    ...mono,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: colors.textPrimary,
  },
  foundPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  foundCheck: { color: colors.accentGreen, fontWeight: '700', fontSize: 14 },
  foundText: {
    color: colors.accentGreen,
    fontWeight: '700',
    fontSize: 12,
  },
  inputSpinner: { marginRight: 8 },
  deviceCard: {
    borderWidth: 1,
    borderColor: colors.accentGreen,
    borderRadius: 12,
    padding: 14,
    backgroundColor: colors.bgSurface2,
    marginBottom: 12,
  },
  deviceCardHdr: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.accentGreen,
    letterSpacing: 0.8,
    marginBottom: 14,
    ...mono,
  },
  profileRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.chipPurpleBg,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarTxt: {
    color: colors.accentPurple,
    fontWeight: '800',
    fontSize: 16,
  },
  profileMeta: { flex: 1, justifyContent: 'center' },
  tlName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tlSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
  },
  tlSubCyan: { color: colors.accentCyan },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderCyan,
  },
  kk: { fontSize: 12, color: colors.textSecondary },
  kvVal: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  kvCyan: { color: colors.accentCyan, fontWeight: '700' },
  durPill: {
    backgroundColor: colors.chipIssuedBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.accentWarn,
  },
  durPillTxt: {
    color: colors.black,
    fontSize: 12,
    fontWeight: '800',
    ...mono,
  },
  condHdr: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.accentPurple,
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 10,
    ...mono,
  },
  condRow: { flexDirection: 'row', gap: 8 },
  condBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.textTertiary,
    alignItems: 'center',
    backgroundColor: colors.bgPrimary,
  },
  condBtnOn: {
    borderColor: colors.accentGreen,
    backgroundColor: 'rgba(0, 255, 148, 0.1)',
  },
  condBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  condBtnTextOn: { color: colors.accentGreen },
  recordBtn: {
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.accentGreen,
    alignItems: 'center',
  },
  recordBtnOff: { opacity: 0.65 },
  recordBtnText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  error: {
    color: colors.accentDanger,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
});
