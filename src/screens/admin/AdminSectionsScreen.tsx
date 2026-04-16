import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  adminDeleteSection,
  fetchAdminSections,
  type AdminSectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminSections'>;

export function AdminSectionsScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [rows, setRows] = useState<AdminSectionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await fetchAdminSections(token);
    if (r.ok) {
      setRows(r.data.filter(s => s.active !== 0));
    } else {
      Alert.alert('Error', r.message);
    }
    setLoading(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onDelete = (item: AdminSectionRow) => {
    Alert.alert(
      'Remove section',
      `Remove “${item.name}”?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (!token) {
              return;
            }
            const r = await adminDeleteSection(token, item.id);
            if (r.ok) {
              Alert.alert('Done', r.message ?? 'Section removed');
              load();
            } else {
              Alert.alert('Error', r.message);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={styles.root}>
      <Pressable
        style={styles.addBtn}
        onPress={() => navigation.navigate('AdminSectionForm', {})}>
        <Text style={styles.addBtnText}>+ Add section</Text>
      </Pressable>
      {loading ? (
        <ActivityIndicator color={colors.accentWarn} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={it => it.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Pressable
                style={styles.rowMain}
                onPress={() =>
                  navigation.navigate('AdminSectionForm', { sectionId: item.id })
                }>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  {[item.floor, item.slug].filter(Boolean).join(' · ') ||
                    '—'}
                </Text>
                {item.tl_name ? (
                  <Text style={styles.tl}>TL: {item.tl_name}</Text>
                ) : null}
              </Pressable>
              <Pressable onPress={() => onDelete(item)} style={styles.del}>
                <Text style={styles.delText}>Delete</Text>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>No sections found.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary },
  addBtn: {
    margin: 16,
    padding: 14,
    backgroundColor: colors.accentPurpleDark,
    borderRadius: 10,
    alignItems: 'center',
  },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    backgroundColor: colors.bgSurface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  rowMain: { flex: 1 },
  name: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },
  tl: { fontSize: 11, color: colors.accentWarn, marginTop: 4 },
  del: { padding: 8 },
  delText: { color: colors.accentDanger, fontSize: 12 },
  empty: { textAlign: 'center', color: colors.textTertiary, marginTop: 32 },
});
