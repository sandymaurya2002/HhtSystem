import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  fetchAdminDashboard,
  fetchAdminTeamLeads,
  fetchDevices,
  fetchEmployees,
  fetchSections,
  type AdminDashboard,
} from '../../api/client';
import { ScreenScroll } from '../../components/ScreenScroll';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminDashboard'>;

export function AdminDashboardScreen({ navigation }: Props) {
  const { token, user, logout } = useAuth();
  const [dash, setDash] = useState<AdminDashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setRefreshing(true);
    const primary = await fetchAdminDashboard(token);
    const d =
      primary.ok &&
      primary.data != null &&
      typeof (primary.data as AdminDashboard).employees === 'number'
        ? primary.data
        : null;

    if (d) {
      setDash(d);
      setRefreshing(false);
      return;
    }

    const [e, sec, dev, tl] = await Promise.all([
      fetchEmployees(token),
      fetchSections(token),
      fetchDevices(token),
      fetchAdminTeamLeads(token),
    ]);
    setDash({
      users_total: 0,
      employees: e.ok ? e.data.length : 0,
      sections: sec.ok ? sec.data.length : 0,
      devices: dev.ok ? dev.data.length : 0,
      team_leads: tl.ok ? tl.data.filter(u => u.active !== 0).length : 0,
    });
    setRefreshing(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <View style={styles.root}>
      <ScreenScroll refreshing={refreshing} onRefresh={load}>
        <View style={styles.top}>
          <Text style={styles.title}>Admin</Text>
          <Text style={styles.sub}>
            {user?.name ?? user?.username ?? '—'}
          </Text>
          <Pressable onPress={logout} style={styles.outBtn}>
            <Text style={styles.outBtnText}>Sign out</Text>
          </Pressable>
        </View>

        <View style={styles.kpis}>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>
              {dash ? String(dash.employees) : '…'}
            </Text>
            <Text style={styles.kpiLbl}>Employees</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>
              {dash ? String(dash.team_leads) : '…'}
            </Text>
            <Text style={styles.kpiLbl}>Team leads</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>
              {dash ? String(dash.devices) : '…'}
            </Text>
            <Text style={styles.kpiLbl}>Devices</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>
              {dash ? String(dash.sections) : '…'}
            </Text>
            <Text style={styles.kpiLbl}>Sections</Text>
          </View>
        </View>

        <Text style={styles.hdr}>MANAGEMENT</Text>

        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('AdminEmployees')}>
          <Text style={styles.cardIcon}>👨‍💼</Text>
          <View style={styles.cardMid}>
            <Text style={styles.cardTitle}>Employee management</Text>
            <Text style={styles.cardHint}>
              Add, remove, and list employees
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('AdminTeamLeads')}>
          <Text style={styles.cardIcon}>👨‍🏫</Text>
          <View style={styles.cardMid}>
            <Text style={styles.cardTitle}>Team lead management</Text>
            <Text style={styles.cardHint}>
              Create TL accounts, assign sections / employees
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('AdminDevices')}>
          <Text style={styles.cardIcon}>📱</Text>
          <View style={styles.cardMid}>
            <Text style={styles.cardTitle}>HHT device management</Text>
            <Text style={styles.cardHint}>
              Register devices and custodian assignment
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={styles.card}
          onPress={() => navigation.navigate('AdminSections')}>
          <Text style={styles.cardIcon}>🏢</Text>
          <View style={styles.cardMid}>
            <Text style={styles.cardTitle}>Section management</Text>
            <Text style={styles.cardHint}>
              Work areas, naming, and TL linkage
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>
      </ScreenScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary },
  top: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.accentWarn,
    flex: 1,
    minWidth: 120,
  },
  sub: { fontSize: 12, color: colors.textSecondary, width: '100%' },
  outBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  outBtnText: { color: colors.accentCyan, fontSize: 12 },
  kpis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 20,
  },
  kpi: {
    flexGrow: 1,
    minWidth: '22%',
    backgroundColor: colors.bgSurface2,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  kpiLbl: { fontSize: 9, color: colors.textTertiary, letterSpacing: 0.5 },
  hdr: {
    fontSize: 10,
    letterSpacing: 1,
    color: colors.textTertiary,
    marginHorizontal: 20,
    marginBottom: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    backgroundColor: colors.bgSurface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  cardIcon: { fontSize: 28, marginRight: 12 },
  cardMid: { flex: 1 },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  cardHint: { fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
  chev: { fontSize: 22, color: colors.textTertiary },
});
