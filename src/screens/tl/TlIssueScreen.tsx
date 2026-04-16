import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createIssueHht,
  fetchDeviceByScanOrLookup,
  fetchEmployees,
  type DeviceRow,
  type EmployeeRow,
  type IssueHhtResult,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { TlStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { TlSubScreenLayout } from './TlSubScreenLayout';

type P = NativeStackScreenProps<TlStackParamList, 'Issue'>;
type Shift = 'MO' | 'AF' | 'NT';

const mono = { fontFamily: 'monospace' as const };

function formatIssueDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleString('en-GB', { month: 'long' });
  const y = d.getFullYear();
  return `${day} ${month} ${y}`;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeIssueResult(raw: IssueHhtResult): IssueHhtResult {
  return {
    doc_no: String(raw.doc_no ?? ''),
    transaction_id: String(raw.transaction_id ?? ''),
    device_no: String(raw.device_no ?? ''),
    employee_name: String(raw.employee_name ?? ''),
    emp_code: String(raw.emp_code ?? ''),
    section_name: String(raw.section_name ?? ''),
    issue_date: String(raw.issue_date ?? ''),
    issue_time: String(raw.issue_time ?? ''),
    shift: String(raw.shift ?? ''),
    issue_bin_code: String(raw.issue_bin_code ?? ''),
    device_id: raw.device_id != null ? String(raw.device_id) : undefined,
    employee_id: raw.employee_id != null ? String(raw.employee_id) : undefined,
    section_id: raw.section_id != null ? String(raw.section_id) : undefined,
  };
}

function deviceStatusLabel(d: DeviceRow): { text: string; ok: boolean } {
  if (d.status === 'AVAILABLE') {
    return { text: 'Available', ok: true };
  }
  if (d.status === 'ISSUED') {
    return { text: 'Ready to issue', ok: true };
  }
  return { text: d.status, ok: false };
}

export function TlIssueScreen({ navigation }: P) {
  const { token, user } = useAuth();
  const binInputRef = useRef<TextInput>(null);
  const inputRef = useRef<TextInput>(null);
  const sectionId = user?.section_id ?? null;
  const sectionName = user?.section_name ?? 'Your section';

  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [empPickerOpen, setEmpPickerOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    null,
  );
  const [shift, setShift] = useState<Shift>('MO');
  const [binCode, setBinCode] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [device, setDevice] = useState<DeviceRow | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [issueDate, setIssueDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingEmps, setLoadingEmps] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    if (!token || !sectionId) {
      setLoadingEmps(false);
      return;
    }
    setLoadingEmps(true);
    const res = await fetchEmployees(token, { section_id: sectionId });
    if (res.ok) {
      setEmployees(res.data);
      setSelectedEmployeeId(prev => prev ?? res.data[0]?.id ?? null);
    } else {
      setError(res.message);
    }
    setLoadingEmps(false);
  }, [token, sectionId]);

  useFocusEffect(
    useCallback(() => {
      loadEmployees();
    }, [loadEmployees]),
  );

  const selectedEmp = employees.find(e => e.id === selectedEmployeeId) ?? null;

  const onLookupDevice = async () => {
    if (!token) {
      return;
    }
    setError(null);
    if (!binCode.trim()) {
      setError('Scan or enter bin number first.');
      binInputRef.current?.focus();
      return;
    }
    const raw = scanInput.trim();
    if (!raw) {
      setError('Scan or type a barcode / HHT number.');
      return;
    }
    setLookupLoading(true);
    const res = await fetchDeviceByScanOrLookup(token, raw);
    setLookupLoading(false);
    if (!res.ok) {
      setDevice(null);
      setError(res.message);
      return;
    }
    const d = res.data;
    if (d.status !== 'AVAILABLE' && d.status !== 'ISSUED') {
      setDevice(d);
      setError(`Device is ${d.status} — cannot issue.`);
      return;
    }
    setDevice(d);
    setError(null);
  };

  const onDateChange = (_e: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (date) {
      setIssueDate(date);
    }
  };

  const onConfirm = async () => {
    setError(null);
    if (!token || !sectionId || !selectedEmployeeId || !device) {
      setError('Choose employee and scan a valid HHT.');
      return;
    }
    if (!binCode.trim()) {
      setError('Scan or enter bin number first.');
      binInputRef.current?.focus();
      return;
    }
    if (device.status !== 'AVAILABLE' && device.status !== 'ISSUED') {
      setError('Device cannot be issued in its current state.');
      return;
    }
    setSubmitting(true);
    const res = await createIssueHht(token, {
      device_id: device.id,
      employee_id: selectedEmployeeId,
      section_id: sectionId,
      shift,
      date: toYmd(issueDate),
      issue_bin_code: binCode.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    const trimmedBin = binCode.trim();
    const normalized = normalizeIssueResult(res.data);
    const issue_bin_code =
      normalized.issue_bin_code.trim() !== ''
        ? normalized.issue_bin_code.trim()
        : trimmedBin;

    setScanInput('');
    setDevice(null);
    setSelectedEmployeeId(employees[0]?.id ?? null);
    navigation.navigate('IssueConfirm', {
      result: { ...normalized, issue_bin_code },
    });
  };

  const st = device ? deviceStatusLabel(device) : null;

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
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {loadingEmps ? (
          <ActivityIndicator color={colors.accentCyan} style={styles.loader} />
        ) : null}

        <Text style={styles.label}>SECTION</Text>
        <View style={styles.readonlyBox}>
          <Text style={styles.readonlyText}>{sectionName}</Text>
        </View>

        <Text style={styles.label}>SHIFT</Text>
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

        <Text style={styles.label}>EMPLOYEE</Text>
        <Pressable
          style={styles.selectBtn}
          onPress={() => setEmpPickerOpen(true)}
          disabled={employees.length === 0}>
          <Text style={styles.selectBtnText} numberOfLines={1}>
            {selectedEmp
              ? `${selectedEmp.name} (${selectedEmp.emp_code})`
              : 'No employees in section'}
          </Text>
          <Text style={styles.chev}>▼</Text>
        </Pressable>

        <Text style={styles.label}>BIN (SCAN FIRST)</Text>
        <TextInput
          ref={binInputRef}
          style={styles.binInput}
          value={binCode}
          onChangeText={t => {
            setBinCode(t);
            if (device) {
              setDevice(null);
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

        <Text style={styles.label}>HHT DEVICE</Text>
        <Pressable
          style={[
            styles.scanFieldShell,
            lookupLoading && styles.scanFieldShellDim,
          ]}
          onPress={() => inputRef.current?.focus()}
          disabled={lookupLoading}>
          <View style={styles.scanFieldRow}>
            <Text style={styles.scanIcon}>▮</Text>
            <TextInput
              ref={inputRef}
              style={styles.scanFieldInput}
              value={scanInput}
              onChangeText={t => {
                setScanInput(t);
                if (device) {
                  setDevice(null);
                }
              }}
              placeholder="Scan barcode / QR or type HHT number"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={onLookupDevice}
              returnKeyType="done"
              editable={!lookupLoading}
            />
            {lookupLoading ? (
              <ActivityIndicator color={colors.accentCyan} size="small" />
            ) : null}
          </View>
        </Pressable>

        {device ? (
          <View style={styles.deviceRow}>
            <Text style={styles.deviceNo}>{device.device_no}</Text>
            <View style={styles.deviceRight}>
              <View
                style={[styles.dot, st?.ok ? styles.dotOk : styles.dotBad]}
              />
              <Text
                style={[
                  styles.statusTxt,
                  st?.ok ? styles.statusOk : styles.statusBad,
                ]}>
                {st?.text}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={styles.label}>DATE</Text>
        <Pressable
          style={styles.dateField}
          onPress={() => setShowDatePicker(true)}
          accessibilityRole="button">
          <Text style={styles.dateFieldText}>{formatIssueDate(issueDate)}</Text>
          <Text style={styles.dateIcon}>📅</Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={[styles.confirmBtn, submitting && styles.confirmOff]}
          onPress={onConfirm}
          disabled={submitting}>
          <Text style={styles.confirmTxt}>
            {submitting ? 'CONFIRMING…' : 'CONFIRM ISSUE →'}
          </Text>
        </Pressable>
      </ScrollView>

      <Modal visible={empPickerOpen} transparent animationType="fade">
        <View style={styles.modalWrap}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setEmpPickerOpen(false)}
          />
          <View style={styles.modalCenter} pointerEvents="box-none">
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Employee</Text>
              <FlatList
                data={employees}
                keyExtractor={i => i.id}
                renderItem={({ item }) => (
                  <Pressable
                    style={styles.modalRow}
                    onPress={() => {
                      setSelectedEmployeeId(item.id);
                      setEmpPickerOpen(false);
                    }}>
                    <Text style={styles.modalRowText}>
                      {item.name} ({item.emp_code})
                    </Text>
                  </Pressable>
                )}
              />
            </View>
          </View>
        </View>
      </Modal>

      {Platform.OS === 'android' && showDatePicker ? (
        <DateTimePicker
          value={issueDate}
          mode="date"
          display="default"
          onChange={onDateChange}
        />
      ) : null}

      <Modal
        visible={Platform.OS === 'ios' && showDatePicker}
        transparent
        animationType="fade">
        <View style={styles.dateWrap}>
          <Pressable
            style={styles.dateBackdrop}
            onPress={() => setShowDatePicker(false)}
          />
          <View style={styles.dateSheet}>
            <View style={styles.dateHdr}>
              <Pressable onPress={() => setShowDatePicker(false)}>
                <Text style={styles.dateDone}>Done</Text>
              </Pressable>
            </View>
            <DateTimePicker
              value={issueDate}
              mode="date"
              display="spinner"
              themeVariant="dark"
              onChange={(_e, d) => d && setIssueDate(d)}
            />
          </View>
        </View>
      </Modal>
    </TlSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  content: { padding: 16, paddingBottom: 120 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.bgPrimary,
  },
  errBig: { color: colors.accentDanger, fontSize: 14, textAlign: 'center' },
  loader: { marginVertical: 16 },
  label: {
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
    marginBottom: 6,
    textTransform: 'uppercase',
    ...mono,
  },
  readonlyBox: {
    backgroundColor: colors.bgSurface2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 12,
    marginBottom: 16,
  },
  readonlyText: { fontSize: 14, color: colors.textPrimary },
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
  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  selectBtnText: { fontSize: 14, color: colors.textPrimary, flex: 1 },
  chev: { color: colors.textSecondary, fontSize: 10 },
  binInput: {
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: colors.textPrimary,
    marginBottom: 16,
    ...mono,
  },
  scanFieldShell: {
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accentCyan,
    backgroundColor: 'rgba(0, 212, 255, 0.06)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  scanFieldShellDim: { opacity: 0.75 },
  scanFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanIcon: { fontSize: 14, color: colors.accentCyan, ...mono },
  scanFieldInput: {
    flex: 1,
    minHeight: 36,
    paddingVertical: 4,
    fontSize: 14,
    color: colors.textPrimary,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    marginBottom: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface2,
  },
  deviceNo: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    ...mono,
  },
  deviceRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: colors.accentGreen },
  dotBad: { backgroundColor: colors.accentWarn },
  statusTxt: { fontSize: 12, fontWeight: '600', ...mono },
  statusOk: { color: colors.accentGreen },
  statusBad: { color: colors.accentWarn },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    marginBottom: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface2,
  },
  dateFieldText: { fontSize: 15, color: colors.textPrimary },
  dateIcon: { fontSize: 16 },
  error: {
    color: colors.accentDanger,
    fontSize: 12,
    marginBottom: 12,
    lineHeight: 18,
  },
  confirmBtn: {
    backgroundColor: colors.accentCyan,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  confirmOff: { opacity: 0.65 },
  confirmTxt: {
    color: colors.black,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  modalWrap: { flex: 1 },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  modalCenter: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    maxHeight: '55%',
    backgroundColor: colors.bgSurface2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    paddingVertical: 8,
  },
  modalTitle: {
    ...mono,
    fontSize: 11,
    color: colors.accentCyan,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  modalRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderCyan,
  },
  modalRowText: { color: colors.textPrimary, fontSize: 14 },
  dateWrap: { flex: 1, justifyContent: 'flex-end' },
  dateBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  dateSheet: {
    backgroundColor: colors.bgSurface2,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    paddingBottom: 24,
  },
  dateHdr: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  dateDone: {
    color: colors.accentCyan,
    fontWeight: '700',
    fontSize: 16,
  },
});
