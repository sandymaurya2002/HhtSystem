import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  adminDeleteEmployee,
  adminPatchEmployee,
  fetchEmployees,
  fetchSections,
  type EmployeeRow,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminEmployees'>;

export function AdminEmployeesScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [moveEmp, setMoveEmp] = useState<EmployeeRow | null>(null);
  const [sections, setSections] = useState<SectionRow[]>([]);

  const loadSections = useCallback(async () => {
    if (!token) {
      return;
    }
    const r = await fetchSections(token);
    if (r.ok) {
      setSections(r.data);
    }
  }, [token]);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await fetchEmployees(token);
    if (r.ok) {
      setRows(r.data);
    } else {
      Alert.alert('Error', r.message);
    }
    setLoading(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
      loadSections();
    }, [load, loadSections]),
  );

  const applySection = async (sid: string) => {
    if (!token || !moveEmp) {
      return;
    }
    const r = await adminPatchEmployee(token, moveEmp.id, { section_id: sid });
    setMoveEmp(null);
    if (r.ok) {
      Alert.alert('Updated', r.message ?? 'Section updated');
      load();
    } else {
      Alert.alert('Error', r.message);
    }
  };

  const onDelete = (item: EmployeeRow) => {
    Alert.alert(
      'Remove employee',
      `Remove ${item.name} (${item.emp_code})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (!token) {
              return;
            }
            const r = await adminDeleteEmployee(token, item.id);
            if (r.ok) {
              Alert.alert('Done', r.message ?? 'Employee removed');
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
        onPress={() => navigation.navigate('AdminEmployeeNew')}>
        <Text style={styles.addBtnText}>+ Add employee</Text>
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
              <View style={styles.rowMain}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  {item.emp_code}
                  {item.section_name ? ` · ${item.section_name}` : ''}
                </Text>
              </View>
              <Pressable onPress={() => setMoveEmp(item)} style={styles.secBtn}>
                <Text style={styles.secBtnText}>Section</Text>
              </Pressable>
              <Pressable onPress={() => onDelete(item)} style={styles.del}>
                <Text style={styles.delText}>Delete</Text>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>No employees found.</Text>
          }
        />
      )}
      <Modal visible={!!moveEmp} transparent animationType="fade">
        <Pressable style={styles.modalBg} onPress={() => setMoveEmp(null)}>
          <Pressable style={styles.modalBox} onPress={e => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Assign to section (TL pool)</Text>
            <FlatList
              data={sections}
              keyExtractor={s => s.id}
              style={{ maxHeight: 320 }}
              renderItem={({ item: s }) => (
                <Pressable
                  style={styles.modalRow}
                  onPress={() => applySection(s.id)}>
                  <Text style={styles.modalRowText}>{s.name}</Text>
                </Pressable>
              )}
            />
            <Pressable
              style={styles.modalCancel}
              onPress={() => setMoveEmp(null)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
  secBtn: { padding: 8, marginRight: 4 },
  secBtnText: { color: colors.accentWarn, fontSize: 12 },
  del: { padding: 8 },
  delText: { color: colors.accentDanger, fontSize: 12 },
  empty: { textAlign: 'center', color: colors.textTertiary, marginTop: 32 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalBox: {
    backgroundColor: colors.bgSurface2,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: 12,
    fontSize: 15,
  },
  modalRow: { paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.borderCyan },
  modalRowText: { color: colors.textPrimary, fontSize: 13 },
  modalCancel: { marginTop: 12, alignItems: 'center' },
  modalCancelText: { color: colors.accentCyan, fontSize: 14 },
});
