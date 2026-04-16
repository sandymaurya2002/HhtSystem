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
  adminDeleteTeamLead,
  fetchAdminTeamLeads,
  type AdminTlRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminTeamLeads'>;

export function AdminTeamLeadsScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [rows, setRows] = useState<AdminTlRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await fetchAdminTeamLeads(token);
    if (r.ok) {
      setRows(r.data.filter(x => x.active !== 0));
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

  const onDelete = (item: AdminTlRow) => {
    Alert.alert(
      'Remove team lead',
      `Deactivate TL account ${item.username}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (!token) {
              return;
            }
            const r = await adminDeleteTeamLead(token, item.id);
            if (r.ok) {
              Alert.alert('Done', r.message ?? 'Team lead removed');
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
        onPress={() => navigation.navigate('AdminTeamLeadNew')}>
        <Text style={styles.addBtnText}>+ Add team lead</Text>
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
                  {item.username}
                  {item.employee_code ? ` · ${item.employee_code}` : ''}
                  {item.section_name ? ` · ${item.section_name}` : ''}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  navigation.navigate('AdminTlSection', {
                    tlId: item.id,
                    tlName: item.name,
                    currentSectionId: item.section_id ?? null,
                  })
                }
                style={styles.secBtn}>
                <Text style={styles.secBtnText}>Section</Text>
              </Pressable>
              <Pressable onPress={() => onDelete(item)} style={styles.del}>
                <Text style={styles.delText}>Delete</Text>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>No team leads found.</Text>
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
  secBtn: { padding: 8, marginRight: 4 },
  secBtnText: { color: colors.accentWarn, fontSize: 12 },
  del: { padding: 8 },
  delText: { color: colors.accentDanger, fontSize: 12 },
  empty: { textAlign: 'center', color: colors.textTertiary, marginTop: 32 },
});
