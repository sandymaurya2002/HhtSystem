import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  adminCreateDevice,
  fetchSections,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminDeviceNew'>;

export function AdminDeviceNewScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [deviceNo, setDeviceNo] = useState('');
  const [barcode, setBarcode] = useState('');
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) {
        return;
      }
      const r = await fetchSections(token);
      if (r.ok) {
        setSections(r.data);
      }
    })();
  }, [token]);

  const submit = async () => {
    if (!token || !deviceNo.trim() || !barcode.trim()) {
      Alert.alert('Validation', 'Device number and barcode are required.');
      return;
    }
    setLoading(true);
    const r = await adminCreateDevice(token, {
      device_no: deviceNo.trim(),
      barcode: barcode.trim(),
      section_id: sectionId ?? undefined,
    });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Success', r.message ?? 'Device registered');
      navigation.goBack();
    } else {
      Alert.alert('Error', r.message);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.inner}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>HHT number</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. HHT-9999"
        placeholderTextColor={colors.textTertiary}
        value={deviceNo}
        onChangeText={setDeviceNo}
      />
      <Text style={styles.label}>Barcode</Text>
      <TextInput
        style={styles.input}
        placeholder="Scan or type barcode"
        placeholderTextColor={colors.textTertiary}
        value={barcode}
        onChangeText={setBarcode}
      />
      <Text style={styles.label}>Home section (optional)</Text>
      <View style={styles.pickList}>
        <Pressable
          style={[styles.pick, sectionId === null && styles.pickOn]}
          onPress={() => setSectionId(null)}>
          <Text
            style={[styles.pickText, sectionId === null && styles.pickTextOn]}>
            None
          </Text>
        </Pressable>
        {sections.map(s => (
          <Pressable
            key={s.id}
            style={[styles.pick, sectionId === s.id && styles.pickOn]}
            onPress={() => setSectionId(s.id)}>
            <Text
              style={[
                styles.pickText,
                sectionId === s.id && styles.pickTextOn,
              ]}>
              {s.name}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        style={[styles.save, loading && styles.saveDisabled]}
        onPress={submit}
        disabled={loading}>
        {loading ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <Text style={styles.saveText}>Register device</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary },
  inner: { padding: 16, paddingBottom: 40 },
  label: {
    fontSize: 10,
    color: colors.accentWarn,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 8,
    padding: 12,
    color: colors.textPrimary,
    marginBottom: 14,
  },
  pickList: { gap: 8, marginBottom: 20 },
  pick: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface,
  },
  pickOn: {
    borderColor: colors.accentWarn,
    backgroundColor: 'rgba(255, 184, 0, 0.12)',
  },
  pickText: { color: colors.textSecondary, fontSize: 13 },
  pickTextOn: { color: colors.textPrimary, fontWeight: '600' },
  save: {
    backgroundColor: colors.accentPurpleDark,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveDisabled: { opacity: 0.6 },
  saveText: { color: colors.white, fontWeight: '700', fontSize: 14 },
});
