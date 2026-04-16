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
  adminCreateEmployee,
  fetchSections,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminEmployeeNew'>;

export function AdminEmployeeNewScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [empCode, setEmpCode] = useState('');
  const [name, setName] = useState('');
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
    if (!token || !empCode.trim() || !name.trim() || !sectionId) {
      Alert.alert('Validation', 'Fill employee code, name, and section.');
      return;
    }
    setLoading(true);
    const r = await adminCreateEmployee(token, {
      emp_code: empCode.trim(),
      name: name.trim(),
      section_id: sectionId,
    });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Success', r.message ?? 'Employee created');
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
      <Text style={styles.label}>Employee code</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. EMP1099"
        placeholderTextColor={colors.textTertiary}
        value={empCode}
        onChangeText={setEmpCode}
        autoCapitalize="characters"
      />
      <Text style={styles.label}>Display name</Text>
      <TextInput
        style={styles.input}
        placeholder="Full name"
        placeholderTextColor={colors.textTertiary}
        value={name}
        onChangeText={setName}
      />
      <Text style={styles.label}>Section</Text>
      <View style={styles.pickList}>
        {sections.map(s => (
          <Pressable
            key={s.id}
            style={[
              styles.pick,
              sectionId === s.id && styles.pickOn,
            ]}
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
          <Text style={styles.saveText}>Create employee</Text>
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
