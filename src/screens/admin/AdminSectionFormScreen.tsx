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
  adminCreateSection,
  adminPatchSection,
  fetchAdminSections,
  fetchAdminTeamLeads,
  type AdminSectionRow,
  type AdminTlRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminSectionForm'>;

export function AdminSectionFormScreen({ route, navigation }: Props) {
  const sectionId = route.params?.sectionId;
  const editMode = !!sectionId;
  const { token } = useAuth();
  const [name, setName] = useState('');
  const [floor, setFloor] = useState('');
  const [slug, setSlug] = useState('');
  const [tls, setTls] = useState<AdminTlRow[]>([]);
  const [tlId, setTlId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [boot, setBoot] = useState(!!sectionId);

  useEffect(() => {
    (async () => {
      if (!token) {
        return;
      }
      const tl = await fetchAdminTeamLeads(token);
      if (tl.ok) {
        setTls(tl.data.filter(x => x.active !== 0));
      }
      if (sectionId) {
        const s = await fetchAdminSections(token);
        if (s.ok) {
          const row = s.data.find((x: AdminSectionRow) => x.id === sectionId);
          if (row) {
            setName(row.name);
            setFloor(row.floor ?? '');
            setSlug(row.slug ?? '');
            setTlId(row.team_lead_id ?? null);
          }
        }
      }
      setBoot(false);
    })();
  }, [token, sectionId]);

  const submit = async () => {
    if (!token || !name.trim()) {
      Alert.alert('Validation', 'Name is required.');
      return;
    }
    setLoading(true);
    if (editMode && sectionId) {
      const r = await adminPatchSection(token, sectionId, {
        name: name.trim(),
        floor: floor.trim() || null,
        slug: slug.trim() || null,
        team_lead_id: tlId,
      });
      setLoading(false);
      if (r.ok) {
        Alert.alert('Saved', r.message ?? 'Section updated');
        navigation.goBack();
      } else {
        Alert.alert('Error', r.message);
      }
    } else {
      const r = await adminCreateSection(token, {
        name: name.trim(),
        floor: floor.trim() || null,
        slug: slug.trim() || null,
      });
      setLoading(false);
      if (r.ok) {
        const newId = r.data.id;
        if (tlId) {
          await adminPatchSection(token, newId, { team_lead_id: tlId });
        }
        Alert.alert('Success', r.message ?? 'Section created');
        navigation.goBack();
      } else {
        Alert.alert('Error', r.message);
      }
    }
  };

  if (boot) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color={colors.accentWarn} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.inner}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. MSA Section"
        placeholderTextColor={colors.textTertiary}
        value={name}
        onChangeText={setName}
      />
      <Text style={styles.label}>Floor / area</Text>
      <TextInput
        style={styles.input}
        placeholder="Optional"
        placeholderTextColor={colors.textTertiary}
        value={floor}
        onChangeText={setFloor}
      />
      <Text style={styles.label}>Slug / code</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. INFRA, TL — optional label"
        placeholderTextColor={colors.textTertiary}
        value={slug}
        onChangeText={setSlug}
        autoCapitalize="characters"
      />
      <Text style={styles.label}>Team lead for section</Text>
      <View style={styles.pickList}>
        <Pressable
          style={[styles.pick, tlId === null && styles.pickOn]}
          onPress={() => setTlId(null)}>
          <Text style={[styles.pickText, tlId === null && styles.pickTextOn]}>
            None
          </Text>
        </Pressable>
        {tls.map(t => (
          <Pressable
            key={t.id}
            style={[styles.pick, tlId === t.id && styles.pickOn]}
            onPress={() => setTlId(t.id)}>
            <Text
              style={[styles.pickText, tlId === t.id && styles.pickTextOn]}>
              {t.name}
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
          <Text style={styles.saveText}>
            {editMode ? 'Save changes' : 'Create section'}
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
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
