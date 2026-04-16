import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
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
  createEmployeeReturn,
  fetchEmployeeReturnPreview,
  type EmployeeReturnPreview,
  type EmployeeReturnResult,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { TlStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { TlSubScreenLayout } from './TlSubScreenLayout';

type P = NativeStackScreenProps<TlStackParamList, 'Return'>;

const mono = { fontFamily: 'monospace' as const };

type Condition = 'OK' | 'FAULTY' | 'REPAIR';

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

/** Server sends `YYYY-MM-DD HH:MM:SS` (UTC storage). */
function parseIssueUtc(s: string): Date {
  const [datePart, timePart = '00:00:00'] = s.trim().split(' ');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [hh, mm, ss = 0] = timePart.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, hh, mm, ss));
}

function formatIssuedClock(s: string): string {
  return parseIssueUtc(s).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function shiftLabel(code: string): string {
  const u = code.trim().toUpperCase();
  if (u === 'MO') {
    return 'Morning';
  }
  if (u === 'AF') {
    return 'Afternoon';
  }
  if (u === 'NT') {
    return 'Night';
  }
  return code;
}

function deviceBadge(no: string): string {
  return no.replace(/^HHT-/i, 'HHT ').trim();
}

function normalizeReturnResult(raw: EmployeeReturnResult): EmployeeReturnResult {
  return {
    doc_no: String(raw.doc_no ?? ''),
    transaction_id: String(raw.transaction_id ?? ''),
    device_no: String(raw.device_no ?? ''),
    employee_name: String(raw.employee_name ?? ''),
    emp_code: String(raw.emp_code ?? ''),
    section_id: String(raw.section_id ?? ''),
    section_name: String(raw.section_name ?? ''),
    issue_time: String(raw.issue_time ?? ''),
    return_time: String(raw.return_time ?? ''),
    duration: String(raw.duration ?? ''),
    condition: String(raw.condition ?? ''),
    recorded_by_username: String(raw.recorded_by_username ?? ''),
    progress_returned: Number(raw.progress_returned ?? 0),
    progress_total: Number(raw.progress_total ?? 0),
    progress_pending: Number(raw.progress_pending ?? 0),
    return_bin_code: String(raw.return_bin_code ?? ''),
  };
}

export function TlReturnScreen({ navigation }: P) {
  const { token, user } = useAuth();
  const binRef = useRef<TextInput>(null);
  const inputRef = useRef<TextInput>(null);
  const sectionId = user?.section_id ?? null;

  const [binCode, setBinCode] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [preview, setPreview] = useState<EmployeeReturnPreview | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [condition, setCondition] = useState<Condition>('OK');
  const [error, setError] = useState<string | null>(null);

  const onLookup = async () => {
    if (!token) {
      return;
    }
    setError(null);
    if (!binCode.trim()) {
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
    const res = await fetchEmployeeReturnPreview(token, raw);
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

  const onConfirmReturn = async () => {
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
    const res = await createEmployeeReturn(token, {
      device_no: preview.device_no,
      condition,
      return_bin_code: binCode.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPreview(null);
    setScanInput('');
    navigation.navigate('ReturnConfirm', {
      result: normalizeReturnResult(res.data),
    });
  };

  if (!sectionId) {
    return (
      <TlSubScreenLayout navigation={navigation} activeTab="home">
        <View style={styles.centered}>
          <Text style={styles.errBig}>
            No section assigned to your account. Contact IT infra.
          </Text>
        </View>
      </TlSubScreenLayout>
    );
  }

  return (
    <TlSubScreenLayout navigation={navigation} activeTab="home">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.labelOr}>BIN (SCAN FIRST)</Text>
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
          <Text style={styles.scanTitle}>Scan HHT Barcode</Text>
          <Text style={styles.scanHint}>
            Point camera at device barcode or enter number manually below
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
            placeholder="e.g. HHT-0023 or barcode"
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
            </View>
          ) : lookupLoading ? (
            <ActivityIndicator color={colors.accentGreen} style={styles.inputSpinner} />
          ) : null}
        </View>

        {preview ? (
          <View style={styles.deviceCard}>
            <View style={styles.badgeRow}>
              <View style={styles.hhtBadge}>
                <Text style={styles.hhtBadgeTxt}>{deviceBadge(preview.device_no)}</Text>
              </View>
            </View>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{initials(preview.employee_name)}</Text>
              </View>
              <View style={styles.profileMeta}>
                <Text style={styles.empName}>{preview.employee_name}</Text>
                <Text style={styles.empSub} numberOfLines={2}>
                  {preview.emp_code} · {preview.section_name}
                </Text>
              </View>
            </View>

            <View style={styles.kvRow}>
              <View style={styles.kvHalf}>
                <Text style={styles.kk}>Issued Time</Text>
                <Text style={styles.kvVal}>{formatIssuedClock(preview.issue_time)}</Text>
              </View>
              <View style={styles.kvHalf}>
                <Text style={styles.kk}>Shift</Text>
                <Text style={styles.kvVal}>{shiftLabel(preview.shift)}</Text>
              </View>
            </View>
            <View style={styles.kvRow}>
              <View style={styles.kvHalf}>
                <Text style={styles.kk}>Duration</Text>
                <View style={styles.durPill}>
                  <Text style={styles.durPillTxt}>{preview.duration}</Text>
                </View>
              </View>
            </View>

            <Text style={styles.condHdr}>DEVICE CONDITION</Text>
            <View style={styles.condRow}>
              {(['OK', 'FAULTY', 'REPAIR'] as const).map(c => (
                <Pressable
                  key={c}
                  style={[styles.condBtn, condition === c && styles.condBtnOn]}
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
              style={[styles.confirmBtn, submitting && styles.confirmOff]}
              onPress={onConfirmReturn}
              disabled={submitting}>
              <Text style={styles.confirmBtnText}>
                {submitting ? 'CONFIRMING…' : 'CONFIRM RETURN ✓'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </TlSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  scrollContent: { padding: 16, paddingBottom: 120 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.bgPrimary,
  },
  errBig: { color: colors.accentDanger, fontSize: 14, textAlign: 'center' },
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
    fontSize: 28,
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
    color: colors.accentCyan,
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
  foundPill: { paddingHorizontal: 4 },
  foundCheck: { color: colors.accentGreen, fontWeight: '700', fontSize: 18 },
  inputSpinner: { marginRight: 8 },
  deviceCard: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 16,
    marginBottom: 12,
  },
  badgeRow: { marginBottom: 12 },
  hhtBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
    borderWidth: 1,
    borderColor: colors.accentCyan,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  hhtBadgeTxt: {
    ...mono,
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentCyan,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarTxt: { color: colors.accentCyan, fontWeight: '800', fontSize: 14 },
  profileMeta: { flex: 1 },
  empName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  empSub: { fontSize: 12, color: colors.textSecondary },
  kvRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  kvHalf: { flex: 1 },
  kk: {
    fontSize: 10,
    color: colors.textTertiary,
    marginBottom: 4,
    letterSpacing: 0.6,
    ...mono,
  },
  kvVal: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  durPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 193, 7, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  durPillTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accentWarn,
    ...mono,
  },
  condHdr: {
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
    marginBottom: 8,
    marginTop: 4,
    ...mono,
  },
  condRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  condBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface2,
    alignItems: 'center',
  },
  condBtnOn: {
    borderColor: colors.accentGreen,
    backgroundColor: 'rgba(0, 255, 148, 0.12)',
  },
  condBtnText: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  condBtnTextOn: { color: colors.accentGreen, fontWeight: '800' },
  confirmBtn: {
    backgroundColor: colors.accentGreen,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
  },
  confirmOff: { opacity: 0.6 },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.bgPrimary,
    letterSpacing: 0.5,
  },
  error: {
    color: colors.accentDanger,
    fontSize: 13,
    marginTop: 8,
  },
});
