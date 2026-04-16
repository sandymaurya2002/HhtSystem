import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  fetchAlertSummary,
  fetchInfraDashboard,
  type AlertSummary,
  type InfraDashboard,
} from '../api/client';
import { InfraBottomNav } from '../components/InfraBottomNav';
import { ScreenScroll } from '../components/ScreenScroll';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import type { InfraStackParamList } from '../navigation/types';
import { todayYmd } from '../utils/dateYmd';

type Props = NativeStackScreenProps<InfraStackParamList, 'InfraHome'>;

const mono = { fontFamily: 'monospace' as const };

export function InfraHomeScreen({ navigation }: Props) {
  const { token, user } = useAuth();
  const [dash, setDash] = useState<InfraDashboard | null>(null);
  const [alerts, setAlerts] = useState<AlertSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setRefreshing(true);
    const [d, a] = await Promise.all([
      fetchInfraDashboard(token, todayYmd()),
      fetchAlertSummary(token),
    ]);
    if (d.ok) {
      setDash(d.data);
    }
    if (a.ok) {
      setAlerts(a.data);
    }
    setRefreshing(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const dateStr = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const crit = alerts?.critical ?? 0;
  const warn = alerts?.warning ?? 0;
  const alertTotal = crit + warn;

  return (
    <View style={styles.root}>
      <ScreenScroll refreshing={refreshing} onRefresh={load}>
        <View style={styles.topBar}>
          <Text style={styles.appNameTop}>HHT · MG123</Text>
          <Text style={styles.topUser} numberOfLines={1}>
            IT INFRA · {user?.name ?? user?.username ?? '—'}
          </Text>
        </View>

        <View style={styles.greeting}>
          <Text style={styles.greetName}>{user?.name ?? '—'}</Text>
          <Text style={styles.greetRolePurple}>DC IT INFRA MANAGER</Text>
          <Text style={styles.greetDate}>
            {dateStr} · Morning Shift
          </Text>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <Text style={styles.kpiVal}>{dash?.total_devices ?? '—'}</Text>
            <Text style={styles.kpiLbl}>TOTAL HHTs</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiGreen]}>
              {dash?.available ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>AVAILABLE</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiWarn]}>
              {dash?.in_repair ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>IN REPAIR</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiDanger]}>
              {dash?.faulty ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>FAULTY</Text>
          </View>
        </View>

        <Text style={styles.actionsHdr}>ACTIONS</Text>
        <View style={styles.actionsGap} />

        <Pressable
          style={[styles.actionCard, styles.cardPurple]}
          onPress={() => navigation.navigate('Allocation')}>
          <View style={styles.actionIconPurple}>
            <Text style={styles.actionPlus}>+</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Allocate HHTs to Section TL</Text>
            <Text style={styles.actionDesc}>
              Assign device pool to team leads
            </Text>
          </View>
          <Text style={styles.badgePurple}>
            {dash?.available ?? '—'}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.actionCard, styles.cardGreen]}
          onPress={() => navigation.navigate('ReturnFromTl')}>
          <View style={styles.actionIconGreen}>
            <Text style={styles.actionCheck}>✓</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Return HHT from TL</Text>
            <Text style={styles.actionDesc}>Collect devices back from sections</Text>
          </View>
          <Text style={styles.badgeGreen}>
            {dash?.issued_today ?? '—'}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.actionCard, styles.cardDark]}
          onPress={() => navigation.navigate('Inventory')}>
          <View style={styles.actionIconCyan}>
            <Text style={styles.actionGrid}>⊞</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Device Inventory</Text>
            <Text style={styles.actionDesc}>View &amp; update device status</Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={[styles.actionCard, styles.cardDark]}
          onPress={() => navigation.navigate('Alerts')}>
          <View style={styles.actionIconBell}>
            <Text>🔔</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Alerts</Text>
            <Text style={styles.actionDesc}>
              {crit} critical · {warn} warnings
            </Text>
          </View>
          <Text style={styles.badgeDanger}>{alertTotal}</Text>
        </Pressable>

        <View style={styles.footerPad} />
      </ScreenScroll>
      <InfraBottomNav
        active="home"
        onHome={() => navigation.navigate('InfraHome')}
        onInventory={() => navigation.navigate('Inventory')}
        onAlerts={() => navigation.navigate('Alerts')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 14,
    backgroundColor: colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderCyan,
  },
  appNameTop: {
    flex: 1,
    fontSize: 13,
    letterSpacing: 2,
    color: colors.accentCyan,
    ...mono,
  },
  topUser: {
    maxWidth: '45%',
    fontSize: 10,
    color: colors.textSecondary,
  },
  greeting: {
    padding: 14,
    backgroundColor: colors.bgSurface2,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderPurple,
  },
  greetName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  greetRolePurple: {
    marginTop: 2,
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentPurple,
    textTransform: 'uppercase',
    ...mono,
  },
  greetDate: { marginTop: 2, fontSize: 10, color: colors.textSecondary },
  kpiRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 6,
  },
  kpi: {
    flex: 1,
    backgroundColor: colors.bgSurface2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 10,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    ...mono,
  },
  kpiGreen: { color: colors.accentGreen },
  kpiWarn: { color: colors.accentWarn },
  kpiDanger: { color: colors.accentDanger },
  kpiLbl: {
    fontSize: 8,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  actionsHdr: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.bgSurface2,
    color: colors.textSecondary,
    fontSize: 10,
    ...mono,
  },
  actionsGap: { height: 8 },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 10,
    padding: 12,
    borderRadius: 10,
  },
  cardPurple: {
    backgroundColor: colors.chipPurpleBg,
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  cardGreen: {
    backgroundColor: colors.chipReturnedBg,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  cardDark: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  actionIconPurple: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.chipPurpleBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionPlus: { fontSize: 20, color: colors.accentPurple, fontWeight: '700' },
  actionIconGreen: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.chipReturnedBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionCheck: { fontSize: 16, color: colors.accentGreen, fontWeight: '700' },
  actionIconCyan: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 212, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionGrid: { fontSize: 16, color: colors.accentCyan, fontWeight: '700' },
  actionIconBell: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.chipMissingBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionMid: { flex: 1 },
  actionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  actionDesc: {
    marginTop: 2,
    fontSize: 10,
    color: colors.textSecondary,
  },
  badgePurple: {
    ...mono,
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentPurple,
    backgroundColor: colors.chipPurpleBg,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  badgeGreen: {
    ...mono,
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentGreen,
    backgroundColor: colors.chipReturnedBg,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeDanger: {
    ...mono,
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentDanger,
    backgroundColor: colors.chipMissingBg,
    borderWidth: 1,
    borderColor: colors.borderDanger,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  chev: { fontSize: 18, color: colors.textTertiary },
  footerPad: { height: 80 },
});
