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
  adminDeleteDevice,
  fetchAdminDevices,
  type AdminDeviceRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminDevices'>;

export function AdminDevicesScreen({ navigation }: Props) {
  const { token } = useAuth();
  const [rows, setRows] = useState<AdminDeviceRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await fetchAdminDevices(token);
    if (r.ok) {
      setRows(r.data.filter(d => d.active !== 0));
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

  const onDelete = (item: AdminDeviceRow) => {
    Alert.alert(
      'Remove device',
      `Remove ${item.device_no} from the register?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (!token) {
              return;
            }
            const r = await adminDeleteDevice(token, item.id);
            if (r.ok) {
              Alert.alert('Done', r.message ?? 'Device removed');
              load();
            } else {
              Alert.alert('Error', r.message);
            }
          },
        },
      ],
    );
  };

  const holderLine = (item: AdminDeviceRow) => {
    if (!item.holder_type || !item.holder_id) {
      return 'No custodian';
    }
    if (item.holder_type === 'EMPLOYEE') {
      return `Employee: ${item.holder_employee_name ?? item.holder_id}`;
    }
    return `TL: ${item.holder_tl_name ?? item.holder_id}`;
  };

  return (
    <View style={styles.root}>
      <Pressable
        style={styles.addBtn}
        onPress={() => navigation.navigate('AdminDeviceNew')}>
        <Text style={styles.addBtnText}>+ Register HHT</Text>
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
                <Text style={styles.name}>{item.device_no}</Text>
                <Text style={styles.meta}>
                  {item.barcode} · {item.status}
                </Text>
                <Text style={styles.holder}>{holderLine(item)}</Text>
              </View>
              <Pressable
                onPress={() =>
                  navigation.navigate('AdminDeviceAssign', {
                    deviceId: item.id,
                    deviceNo: item.device_no,
                  })
                }
                style={styles.secBtn}>
                <Text style={styles.secBtnText}>Assign</Text>
              </Pressable>
              <Pressable onPress={() => onDelete(item)} style={styles.del}>
                <Text style={styles.delText}>Delete</Text>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>No devices found.</Text>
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
  holder: { fontSize: 11, color: colors.accentWarn, marginTop: 4 },
  secBtn: { padding: 8, marginRight: 4 },
  secBtnText: { color: colors.accentCyan, fontSize: 12 },
  del: { padding: 8 },
  delText: { color: colors.accentDanger, fontSize: 12 },
  empty: { textAlign: 'center', color: colors.textTertiary, marginTop: 32 },
});
