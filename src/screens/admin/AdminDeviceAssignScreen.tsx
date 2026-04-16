import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  adminAssignDevice,
  fetchAdminTeamLeads,
  fetchEmployees,
  type AdminTlRow,
  type EmployeeRow,
} from '../../api/client';
import { ScreenScroll } from '../../components/ScreenScroll';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminDeviceAssign'>;

type Mode = 'choose' | 'employee' | 'tl';

export function AdminDeviceAssignScreen({ route, navigation }: Props) {
  const { deviceId, deviceNo } = route.params;
  const { token } = useAuth();
  const [mode, setMode] = useState<Mode>('choose');
  const [emps, setEmps] = useState<EmployeeRow[]>([]);
  const [tls, setTls] = useState<AdminTlRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) {
        return;
      }
      const [e, t] = await Promise.all([
        fetchEmployees(token),
        fetchAdminTeamLeads(token),
      ]);
      if (e.ok) {
        setEmps(e.data);
      }
      if (t.ok) {
        setTls(t.data.filter(x => x.active !== 0));
      }
    })();
  }, [token]);

  const assign = async (
    holderType: 'EMPLOYEE' | 'TEAM_LEAD',
    holderId: string,
  ) => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await adminAssignDevice(token, deviceId, {
      holder_type: holderType,
      holder_id: holderId,
    });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Success', r.message ?? 'Assignment saved');
      navigation.goBack();
    } else {
      Alert.alert('Error', r.message);
    }
  };

  const clearAssign = async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await adminAssignDevice(token, deviceId, {
      holder_type: null,
      holder_id: null,
    });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Cleared', r.message ?? 'Assignment cleared');
      navigation.goBack();
    } else {
      Alert.alert('Error', r.message);
    }
  };

  return (
    <ScreenScroll contentStyle={styles.inner}>
      <Text style={styles.hdr}>{deviceNo}</Text>
      <Text style={styles.sub}>
        Link this device to an employee or team lead for inventory visibility.
      </Text>
      {loading ? (
        <ActivityIndicator color={colors.accentWarn} style={{ marginTop: 24 }} />
      ) : null}
      {mode === 'choose' ? (
        <View style={styles.list}>
          <Pressable style={styles.btn} onPress={clearAssign}>
            <Text style={styles.btnText}>Clear assignment</Text>
          </Pressable>
          <Pressable style={styles.btn} onPress={() => setMode('employee')}>
            <Text style={styles.btnText}>Assign to employee</Text>
          </Pressable>
          <Pressable style={styles.btn} onPress={() => setMode('tl')}>
            <Text style={styles.btnText}>Assign to team lead</Text>
          </Pressable>
        </View>
      ) : null}
      {mode === 'employee' ? (
        <View style={styles.list}>
          <Pressable style={styles.back} onPress={() => setMode('choose')}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          {emps.map(e => (
            <Pressable
              key={e.id}
              style={styles.row}
              onPress={() => assign('EMPLOYEE', e.id)}>
              <Text style={styles.rowText}>
                {e.name} ({e.emp_code})
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {mode === 'tl' ? (
        <View style={styles.list}>
          <Pressable style={styles.back} onPress={() => setMode('choose')}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          {tls.map(t => (
            <Pressable
              key={t.id}
              style={styles.row}
              onPress={() => assign('TEAM_LEAD', t.id)}>
              <Text style={styles.rowText}>{t.name}</Text>
              <Text style={styles.rowSub}>{t.username}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 16, paddingBottom: 40 },
  hdr: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 16, lineHeight: 18 },
  list: { gap: 8 },
  btn: {
    padding: 14,
    backgroundColor: colors.bgSurface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  btnText: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  back: { marginBottom: 8 },
  backText: { color: colors.accentCyan, fontSize: 14 },
  row: {
    padding: 14,
    backgroundColor: colors.bgSurface2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  rowText: { fontSize: 14, color: colors.textPrimary },
  rowSub: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },
});
