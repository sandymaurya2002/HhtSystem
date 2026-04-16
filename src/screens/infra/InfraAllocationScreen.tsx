import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  createAllocation,
  fetchDeviceByScanOrLookup,
  fetchSections,
  type AllocationCreateResult,
  type DeviceRow,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { InfraStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { InfraSubScreenLayout } from './InfraSubScreenLayout';

type P = NativeStackScreenProps<InfraStackParamList, 'Allocation'>;

type Shift = 'MO' | 'AF' | 'NT';

const mono = { fontFamily: 'monospace' as const };

function formatAllocationDate(d: Date): string {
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

export function InfraAllocationScreen({ navigation }: P) {
  const { token } = useAuth();
  const inputRef = useRef<TextInput>(null);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [sectionPickerOpen, setSectionPickerOpen] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    null,
  );
  const [shift, setShift] = useState<Shift>('MO');
  const [qtyText, setQtyText] = useState('1');
  const [binNumberText, setBinNumberText] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [selectedDevices, setSelectedDevices] = useState<DeviceRow[]>([]);
  /** Last resolved device — shown when lookup cannot add (wrong status / duplicate / over qty). */
  const [previewDevice, setPreviewDevice] = useState<DeviceRow | null>(null);
  const [allocationDate, setAllocationDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSection = useMemo(
    () => sections.find(s => s.id === selectedSectionId) ?? null,
    [sections, selectedSectionId],
  );

  const qty = useMemo(() => {
    const n = parseInt(qtyText, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [qtyText]);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    setError(null);
    const secRes = await fetchSections(token);
    if (secRes.ok) {
      setSections(secRes.data);
      setSelectedSectionId(prev => prev ?? secRes.data[0]?.id ?? null);
    } else {
      setError(secRes.message);
    }
    setLoading(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    setSelectedDevices(prev =>
      prev.length > qty ? prev.slice(0, qty) : prev,
    );
  }, [qty]);

  const teamLeadId = selectedSection?.team_lead_id ?? null;
  const tlName = selectedSection?.tl_name ?? '—';

  const onLookup = async () => {
    if (!token) {
      return;
    }
    setError(null);
    const raw = scanInput.trim();
    if (!raw) {
      setError('Scan or type a barcode / HHT number.');
      return;
    }
    setLookupLoading(true);
    const res = await fetchDeviceByScanOrLookup(token, raw);
    setLookupLoading(false);

    if (!res.ok) {
      setPreviewDevice(null);
      setError(res.message);
      return;
    }

    const d = res.data;

    if (d.status !== 'AVAILABLE') {
      setPreviewDevice(d);
      if (d.status === 'ISSUED') {
        setError(
          `${d.device_no} is already allocated to a section (status ISSUED). It cannot be scanned again for allocation until it is returned to the pool (e.g. via Return HHT from TL).`,
        );
      } else {
        setError(
          `${d.device_no} is ${d.status} — only AVAILABLE devices can be allocated.`,
        );
      }
      return;
    }
    if (selectedDevices.some(x => x.id === d.id)) {
      setPreviewDevice(d);
      setError(`${d.device_no} is already in this allocation list.`);
      return;
    }
    if (selectedDevices.length >= qty) {
      setPreviewDevice(d);
      setError(`Already selected ${qty} device(s). Increase quantity or remove one.`);
      return;
    }
    setPreviewDevice(null);
    setSelectedDevices(prev => [...prev, d]);
    setError(null);
    setScanInput('');
  };

  const onAllocationDateChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (date) {
      setAllocationDate(date);
    }
  };

  const removeSelected = (id: string) => {
    setSelectedDevices(prev => prev.filter(x => x.id !== id));
    setPreviewDevice(p => (p?.id === id ? null : p));
  };

  const onConfirm = async () => {
    setError(null);
    if (!token || !selectedSectionId || !teamLeadId) {
      setError('Select a section with an assigned team lead.');
      return;
    }
    if (qty < 1) {
      setError('Enter a valid quantity (at least 1).');
      return;
    }
    const ids = selectedDevices.map(d => d.id);
    if (ids.length !== qty) {
      setError(
        `Add exactly ${qty} device(s) via scan or input (${ids.length} added).`,
      );
      return;
    }
    const binCode = binNumberText.trim();
    if (!binCode) {
      setError('Scan or enter a bin number.');
      return;
    }

    setSubmitting(true);
    const res = await createAllocation(token, {
      section_id: selectedSectionId,
      team_lead_id: teamLeadId,
      shift,
      qty,
      device_ids: ids,
      date: toYmd(allocationDate),
      bin_code: binCode,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    const payload = res.data as AllocationCreateResult;
    const binFromApi =
      typeof payload.bin_code === 'string' && payload.bin_code.trim() !== ''
        ? payload.bin_code.trim()
        : binCode;

    setSelectedDevices([]);
    setPreviewDevice(null);
    setQtyText('1');
    setBinNumberText('');
    setAllocationDate(new Date());
    navigation.navigate('AllocationConfirm', {
      result: { ...payload, bin_code: binFromApi },
    });
  };

  return (
    <InfraSubScreenLayout navigation={navigation} activeTab="home">
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accentCyan} size="large" />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>SECTION</Text>
          <Pressable
            style={styles.selectBtn}
            onPress={() => setSectionPickerOpen(true)}>
            <Text style={styles.selectBtnText}>
              {selectedSection?.name ?? 'Choose section'}
            </Text>
            <Text style={styles.chev}>▼</Text>
          </Pressable>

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

          <Text style={styles.label}>TEAM LEAD</Text>
          <View style={styles.readonlyBox}>
            <Text style={styles.readonlyText}>{tlName}</Text>
          </View>

          <Text style={styles.label}>QUANTITY</Text>
          <TextInput
            style={styles.qtyInput}
            keyboardType="number-pad"
            value={qtyText}
            onChangeText={setQtyText}
            placeholder="1"
            placeholderTextColor={colors.textTertiary}
          />
          <View>
            <Text style={styles.label}>BIN NUMBER (FIRST)</Text>
            <TextInput
              style={styles.qtyInput}
              keyboardType="number-pad"
              value={binNumberText}
              onChangeText={setBinNumberText}
              placeholder="Scan or enter bin number"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          {selectedDevices.length < qty ? (
            <>
              <Text style={styles.label}>HHT DEVICE</Text>
              <Pressable
                style={[styles.scanFieldShell, lookupLoading && styles.scanFieldShellDim]}
                onPress={() => inputRef.current?.focus()}
                disabled={lookupLoading}>
                <View style={styles.scanFieldRow}>
                  <Text style={styles.scanIcon}>▮</Text>
                  <TextInput
                    ref={inputRef}
                    style={styles.scanFieldInput}
                    value={scanInput}
                    onChangeText={setScanInput}
                    placeholder="Scan barcode / QR or type HHT number"
                    placeholderTextColor={colors.textTertiary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onSubmitEditing={onLookup}
                    returnKeyType="done"
                    editable={!lookupLoading}
                  />
                  {lookupLoading ? (
                    <ActivityIndicator color={colors.accentCyan} size="small" />
                  ) : null}
                </View>
              </Pressable>
            </>
          ) : null}

          {selectedDevices.length > 0 ? (
            <View style={styles.statusCard}>
              <Text style={styles.statusCardNo}>
                {selectedDevices[selectedDevices.length - 1]!.device_no}
              </Text>
              <View style={styles.statusCardRight}>
                <View style={[styles.statusDot, styles.dotOk]} />
                <Text style={[styles.statusLbl, styles.lblOk]}>Available</Text>
              </View>
            </View>
          ) : null}

          {selectedDevices.length > 0 ? (
            <>
              <Text style={styles.label}>DATE</Text>
              <Pressable
                style={styles.dateField}
                onPress={() => setShowDatePicker(true)}
                accessibilityRole="button">
                <Text style={styles.dateFieldText}>
                  {formatAllocationDate(allocationDate)}
                </Text>
                <Text style={styles.dateFieldIcon} accessibilityLabel="Open calendar">
                  📅
                </Text>
              </Pressable>
            </>
          ) : null}

          {previewDevice ? (
            <View style={styles.previewCard}>
              <View style={styles.previewLeft}>
                <Text style={styles.previewNo}>{previewDevice.device_no}</Text>
                <Text style={[styles.previewBar, mono]}>{previewDevice.barcode}</Text>
              </View>
              <View style={styles.previewRight}>
                <View
                  style={[
                    styles.statusDot,
                    previewDevice.status === 'AVAILABLE'
                      ? styles.dotOk
                      : styles.dotOther,
                  ]}
                />
                <Text
                  style={[
                    styles.statusLbl,
                    previewDevice.status === 'AVAILABLE'
                      ? styles.lblOk
                      : styles.lblBad,
                  ]}>
                  {previewDevice.status === 'AVAILABLE'
                    ? 'Available'
                    : previewDevice.status}
                </Text>
              </View>
            </View>
          ) : null}

          {selectedDevices.length > 0 ? (
            <View style={styles.chosenBlock}>
              <Text style={styles.chosenTitle}>
                In this allocation ({selectedDevices.length} / {qty})
              </Text>
              <View style={styles.chipWrap}>
                {selectedDevices.map(d => (
                  <View key={d.id} style={styles.chip}>
                    <Text style={[styles.chipText, mono]}>{d.device_no}</Text>
                    <Pressable
                      hitSlop={8}
                      onPress={() => removeSelected(d.id)}
                      accessibilityLabel={`Remove ${d.device_no}`}>
                      <Text style={styles.chipX}>×</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.confirmBtn, submitting && styles.confirmDisabled]}
            onPress={onConfirm}
            disabled={submitting}>
            <Text style={styles.confirmText}>
              {submitting ? 'CONFIRMING…' : 'CONFIRM ALLOCATION →'}
            </Text>
          </Pressable>
        </ScrollView>
      )}

      <Modal visible={sectionPickerOpen} transparent animationType="fade">
        <View style={styles.modalWrap}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setSectionPickerOpen(false)}
          />
          <View style={styles.modalCenter} pointerEvents="box-none">
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Section</Text>
              <FlatList
                data={sections}
                keyExtractor={i => i.id}
                renderItem={({ item }) => (
                  <Pressable
                    style={styles.modalRow}
                    onPress={() => {
                      setSelectedSectionId(item.id);
                      setSectionPickerOpen(false);
                      setSelectedDevices([]);
                      setPreviewDevice(null);
                      setScanInput('');
                      setAllocationDate(new Date());
                    }}>
                    <Text style={styles.modalRowText}>{item.name}</Text>
                  </Pressable>
                )}
              />
            </View>
          </View>
        </View>
      </Modal>

      {Platform.OS === 'android' && showDatePicker ? (
        <DateTimePicker
          value={allocationDate}
          mode="date"
          display="default"
          onChange={onAllocationDateChange}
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
            accessibilityLabel="Close date picker"
          />
          <View style={styles.dateSheet}>
            <View style={styles.dateSheetHeader}>
              <Pressable onPress={() => setShowDatePicker(false)}>
                <Text style={styles.dateDone}>Done</Text>
              </Pressable>
            </View>
            <DateTimePicker
              value={allocationDate}
              mode="date"
              display="spinner"
              themeVariant="dark"
              onChange={(_e, d) => {
                if (d) {
                  setAllocationDate(d);
                }
              }}
            />
          </View>
        </View>
      </Modal>
    </InfraSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgPrimary,
  },
  label: {
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
    marginBottom: 6,
    textTransform: 'uppercase',
    ...mono,
  },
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
  selectBtnText: { fontSize: 13, color: colors.textPrimary },
  chev: { color: colors.textSecondary, fontSize: 10 },
  readonlyBox: {
    backgroundColor: colors.bgCard,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    padding: 12,
    marginBottom: 16,
  },
  readonlyText: { fontSize: 13, color: colors.textPrimary },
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
  qtyInput: {
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: colors.textPrimary,
    marginBottom: 16,
  },
  scanFieldShell: {
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accentCyan,
    backgroundColor: 'rgba(0, 212, 255, 0.06)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  scanFieldShellDim: { opacity: 0.75 },
  scanFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanIcon: {
    fontSize: 14,
    color: colors.accentCyan,
    ...mono,
  },
  scanFieldInput: {
    flex: 1,
    minHeight: 36,
    paddingVertical: 4,
    fontSize: 13,
    color: colors.textPrimary,
  },
  statusCard: {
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
  statusCardNo: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statusCardRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateField: {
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
  dateFieldText: { fontSize: 15, color: colors.textPrimary },
  dateFieldIcon: { fontSize: 16 },
  dateWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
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
  dateSheetHeader: {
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
  previewCard: {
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
  previewLeft: { flex: 1 },
  previewNo: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  previewBar: { fontSize: 10, color: colors.textSecondary, marginTop: 4 },
  previewRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusLbl: { fontSize: 12, fontWeight: '600', ...mono },
  lblOk: { color: colors.accentGreen },
  lblBad: { color: colors.accentWarn },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: colors.accentGreen },
  dotOther: { backgroundColor: colors.accentWarn },
  chosenBlock: { marginBottom: 12 },
  chosenTitle: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: 8,
    ...mono,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.chipPurpleBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  chipText: { color: colors.accentPurple, fontSize: 11, fontWeight: '600' },
  chipX: {
    fontSize: 16,
    color: colors.textSecondary,
    fontWeight: '700',
    lineHeight: 18,
  },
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
  confirmDisabled: { opacity: 0.6 },
  confirmText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '700',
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
});
