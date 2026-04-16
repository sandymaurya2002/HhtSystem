import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  fetchAlertSummary,
  fetchTlDashboard,
  type AlertSummary,
  type TlDashboard,
} from '../api/client';
import { ScreenScroll } from '../components/ScreenScroll';
import { TlBottomNav } from '../components/TlBottomNav';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import type { TlStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<TlStackParamList, 'TlHome'>;

const mono = { fontFamily: 'monospace' as const };

export function TlHomeScreen({ navigation }: Props) {
  const { token, user } = useAuth();
  const [dash, setDash] = useState<TlDashboard | null>(null);
  const [alertSummary, setAlertSummary] = useState<AlertSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setRefreshing(true);
    const [d, a] = await Promise.all([
      fetchTlDashboard(token),
      fetchAlertSummary(token),
    ]);
    if (d.ok) {
      setDash(d.data);
    }
    if (a.ok) {
      setAlertSummary(a.data);
    }
    setRefreshing(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sectionLabel = user?.section_name
    ? `TEAM LEAD · ${user.section_name}`
    : 'TEAM LEAD';

  const pendingAlerts = alertSummary?.critical ?? 0;

  return (
    <View style={styles.root}>
      <ScreenScroll refreshing={refreshing} onRefresh={load}>
        <View style={styles.topBar}>
          <Text style={styles.appNameTop}>HHT · MGT</Text>
          <Text style={styles.topUser} numberOfLines={1}>
            {user?.username ?? '—'}
          </Text>
        </View>

        <View style={styles.greetingCyan}>
          <Text style={styles.goodMorning}>Good morning,</Text>
          <Text style={styles.greetName}>{user?.name ?? '—'}</Text>
          <Text style={styles.greetRoleCyan}>{sectionLabel}</Text>
        </View>

        <View style={styles.allocBanner}>
          <View style={styles.allocDot} />
          <Text style={styles.allocText}>
            {dash?.allocated ?? 0} HHTs allocated — ready to issue
          </Text>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiWarn]}>
              {dash?.issued ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>ISSUED</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiGreen]}>
              {dash?.returned ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>RETURNED</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={[styles.kpiVal, styles.kpiDanger]}>
              {dash?.missing ?? '—'}
            </Text>
            <Text style={styles.kpiLbl}>MISSING</Text>
          </View>
        </View>

        <Text style={styles.actionsHdr}>ACTIONS</Text>
        <View style={styles.actionsGap} />

        <Pressable
          style={[styles.actionCard, styles.cardCyan]}
          onPress={() => navigation.navigate('Issue')}>
          <View style={styles.actionIconCyan}>
            <Text style={styles.actionPlus}>+</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Issue HHT</Text>
            <Text style={styles.actionDesc}>Assign device to employee</Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={[styles.actionCard, styles.cardGreen]}
          onPress={() => navigation.navigate('Return')}>
          <View style={styles.actionIconGreen}>
            <Text style={styles.actionCheck}>✓</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Return HHT</Text>
            <Text style={styles.actionDesc}>Scan or enter device number</Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>

        <Pressable
          style={[styles.actionCard, styles.cardDark]}
          onPress={() => navigation.navigate('Status')}>
          <View style={styles.actionIconDark}>
            <Text style={styles.actionGrid}>⊞</Text>
          </View>
          <View style={styles.actionMid}>
            <Text style={styles.actionTitle}>Current Status</Text>
            <Text style={styles.actionDesc}>View today&apos;s allocations</Text>
          </View>
          {pendingAlerts > 0 ? (
            <Text style={styles.badgeDanger}>{pendingAlerts}</Text>
          ) : null}
        </Pressable>

        <View style={styles.footerPad} />
      </ScreenScroll>
      <TlBottomNav
        active="home"
        onHome={() => navigation.navigate('TlHome')}
        onStatus={() => navigation.navigate('Status')}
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
    paddingTop: 48,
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
  greetingCyan: {
    padding: 14,
    backgroundColor: colors.bgSurface2,
    borderLeftWidth: 3,
    borderLeftColor: colors.accentCyan,
  },
  goodMorning: { fontSize: 11, color: colors.textSecondary },
  greetName: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  greetRoleCyan: {
    marginTop: 2,
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
           textTransform: 'uppercase',
    ...mono,
  },
  allocBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginTop: 10,
    padding: 10,
    backgroundColor: colors.chipPurpleBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderPurple,
  },
  allocDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accentPurple,
    marginRight: 8,
  },
  allocText: { flex: 1, fontSize: 10, color: colors.textSecondary },
  kpiRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 7,
  },
  kpi: {
    flex: 1,
    backgroundColor: colors.bgSurface2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 8,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    ...mono,
  },
  kpiWarn: { color: colors.accentWarn },
  kpiGreen: { color: colors.accentGreen },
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
  cardCyan: {
    backgroundColor: 'rgba(0, 212, 255, 0.08)',
    borderWidth: 1,
    borderColor: colors.borderCyan,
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
  actionIconCyan: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionPlus: { fontSize: 20, color: colors.accentCyan, fontWeight: '700' },
  actionIconGreen: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.chipReturnedBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionCheck: { fontSize: 16, color: colors.accentGreen, fontWeight: '700' },
  actionIconDark: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.bgSurface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionGrid: { fontSize: 16, color: colors.textSecondary },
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
  chev: { fontSize: 18, color: colors.textTertiary },
  badgeDanger: {
    ...mono,
    fontSize: 9,
    fontWeight: '700',
    color: colors.accentDanger,
    backgroundColor: colors.chipMissingBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  footerPad: { height: 80 },
});
