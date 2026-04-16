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
  adminCreateTeamLead,
  fetchSections,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminTeamLeadNew'>;

export function AdminTeamLeadNewScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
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
    if (!token || !username.trim() || !password.trim() || !name.trim()) {
      Alert.alert('Validation', 'Username, password, and name are required.');
      return;
    }
    setLoading(true);
    const r = await adminCreateTeamLead(token, {
      username: username.trim(),
      password: password.trim(),
      name: name.trim(),
      employee_code: employeeCode.trim() || null,
      section_id: sectionId ?? undefined,
    });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Success', r.message ?? 'Team lead created');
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
      <Text style={styles.label}>Username</Text>
      <TextInput
        style={styles.input}
        autoCapitalize="none"
        placeholder="Login id"
        placeholderTextColor={colors.textTertiary}
        value={username}
        onChangeText={setUsername}
      />
      <Text style={styles.label}>Password</Text>
      <TextInput
        style={styles.input}
        secureTextEntry
        placeholder="Initial password"
        placeholderTextColor={colors.textTertiary}
        value={password}
        onChangeText={setPassword}
      />
      <Text style={styles.label}>Display name</Text>
      <TextInput
        style={styles.input}
        placeholder="Full name"
        placeholderTextColor={colors.textTertiary}
        value={name}
        onChangeText={setName}
      />
      <Text style={styles.label}>Employee code</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. EMP5001"
        placeholderTextColor={colors.textTertiary}
        value={employeeCode}
        onChangeText={setEmployeeCode}
        autoCapitalize="characters"
      />
      <Text style={styles.label}>Primary section</Text>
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
          <Text style={styles.saveText}>Create team lead</Text>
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
