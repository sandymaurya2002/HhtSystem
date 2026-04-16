import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  fetchAlertSummary,
  fetchAlerts,
  resolveAlert,
  type AlertRow,
  type AlertSummary,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { InfraStackParamList, TlStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { InfraSubScreenLayout } from './infra/InfraSubScreenLayout';
import { TlSubScreenLayout } from './tl/TlSubScreenLayout';

const mono = { fontFamily: 'monospace' as const };

type AlertTab = 'CRITICAL' | 'WARNING' | 'INFO' | 'DONE';

type InfraAlertsProps = NativeStackScreenProps<InfraStackParamList, 'Alerts'>;
type TlAlertsProps = NativeStackScreenProps<TlStackParamList, 'Alerts'>;

function headerDateLabel(): string {
  const d = new Date();
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function shortClock(iso: string): string {
  const p = iso.trim().split(/[\sT]/)[1];
  return p && p.length >= 5 ? p.slice(0, 5) : iso.slice(0, 5);
}

function tabAccent(tab: AlertTab): string {
  if (tab === 'CRITICAL') {
    return colors.accentDanger;
  }
  if (tab === 'WARNING') {
    return colors.accentWarn;
  }
  if (tab === 'INFO') {
    return colors.accentCyan;
  }
  return colors.accentGreen;
}

function typeLabel(t: string): string {
  const u = t.toUpperCase();
  if (u === 'WARNING') {
    return 'WARNING';
  }
  if (u === 'INFO') {
    return 'INFO';
  }
  return 'CRITICAL';
}

function cardAccent(type: string): {
  icon: string;
  border: string;
  labelColor: string;
  primaryBtn: string;
} {
  const u = type.toUpperCase();
  if (u === 'WARNING') {
    return {
      icon: '⚠',
      border: colors.accentWarn,
      labelColor: colors.accentWarn,
      primaryBtn: colors.accentWarn,
    };
  }
  if (u === 'INFO') {
    return {
      icon: 'ℹ',
      border: colors.accentCyan,
      labelColor: colors.accentCyan,
      primaryBtn: colors.accentGreen,
    };
  }
  return {
    icon: '🚨',
    border: colors.accentDanger,
    labelColor: colors.accentDanger,
    primaryBtn: colors.accentDanger,
  };
}

function primaryActionLabel(type: string): string {
  const u = type.toUpperCase();
  if (u === 'CRITICAL') {
    return 'Mark Missing';
  }
  if (u === 'WARNING') {
    return 'Remind TL';
  }
  return 'View';
}

type BodyProps = {
  navigation: InfraAlertsProps['navigation'] | TlAlertsProps['navigation'];
  role: 'infra' | 'tl';
};

function AlertsBody({ navigation, role: _role }: BodyProps) {
  const insets = useSafeAreaInsets();
  const { token, logout } = useAuth();
  const [tab, setTab] = useState<AlertTab>('CRITICAL');
  const [summary, setSummary] = useState<AlertSummary | null>(null);
  const [list, setList] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dateStr = useMemo(() => headerDateLabel(), []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    const [sumRes, listRes] = await Promise.all([
      fetchAlertSummary(token),
      tab === 'DONE'
        ? fetchAlerts(token, { resolved: 1 })
        : fetchAlerts(token, { type: tab, resolved: 0 }),
    ]);

    let err: string | null = null;
    if (!sumRes.ok) {
      err = sumRes.message;
      setSummary(null);
    } else {
      setSummary(sumRes.data);
    }
    if (!listRes.ok) {
      err = err ? `${err} · ${listRes.message}` : listRes.message;
      setList([]);
    } else {
      setList(listRes.data);
    }
    setError(err);
    setLoading(false);
    setRefreshing(false);
  }, [token, tab]);

  useFocusEffect(
    useCallback(() => {
      if (!token) {
        return;
      }
      setLoading(true);
      load();
    }, [load, token]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const onResolve = async (id: string) => {
    if (!token) {
      return;
    }
    setBusyId(id);
    const res = await resolveAlert(token, id);
    setBusyId(null);
    if (!res.ok) {
      Alert.alert('Could not dismiss', res.message);
      return;
    }
    load();
  };

  const onPrimaryAction = (item: AlertRow) => {
    Alert.alert(
      primaryActionLabel(item.type),
      'This action will be connected to workflows (missing flag, messaging, links) in a follow-up.',
      [{ text: 'OK' }],
    );
  };

  const tabs: { key: AlertTab; label: string; count: number }[] = [
    {
      key: 'CRITICAL',
      label: 'CRITICAL',
      count: summary?.critical ?? 0,
    },
    {
      key: 'WARNING',
      label: 'WARN',
      count: summary?.warning ?? 0,
    },
    {
      key: 'INFO',
      label: 'INFO',
      count: summary?.info ?? 0,
    },
    {
      key: 'DONE',
      label: 'DONE',
      count: summary?.resolved ?? 0,
    },
  ];

  const listEmpty =
    !loading && list.length === 0 ? (
      <Text style={styles.empty}>No alerts in this category.</Text>
    ) : null;

  return (
    <View style={styles.flex}>
      <View style={[styles.topPad, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Text style={styles.bell}>🔔</Text>
            <Text style={styles.screenTitle}>Alert Centre</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.dateHdr}>{dateStr}</Text>
            <Pressable onPress={logout} hitSlop={8}>
              <Text style={styles.signOut}>Sign out</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <Kpi label="CRITICAL" value={summary?.critical ?? '—'} color={colors.accentDanger} />
          <Kpi label="WARNING" value={summary?.warning ?? '—'} color={colors.accentWarn} />
          <Kpi label="INFO" value={summary?.info ?? '—'} color={colors.accentCyan} />
          <Kpi label="RESOLVED" value={summary?.resolved ?? '—'} color={colors.accentGreen} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}>
          {tabs.map(t => {
            const on = tab === t.key;
            const ac = tabAccent(t.key);
            return (
              <Pressable
                key={t.key}
                style={[styles.tab, on && { borderBottomColor: ac }]}
                onPress={() => setTab(t.key)}>
                <View style={styles.tabInner}>
                  <Text style={[styles.tabText, on && { color: ac }]}>
                    {t.label}
                  </Text>
                  {t.key !== 'DONE' && t.count > 0 ? (
                    <View style={[styles.tabBadge, { borderColor: ac }]}>
                      <Text style={[styles.tabBadgeTxt, { color: ac }]}>
                        {t.count}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator color={colors.accentCyan} style={styles.loader} />
      ) : null}

      <FlatList
        data={list}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accentCyan}
          />
        }
        ListEmptyComponent={listEmpty}
        renderItem={({ item }) => {
          const resolved = item.resolved === 1;
          const ca = cardAccent(item.type);
          const label = resolved ? 'RESOLVED' : typeLabel(item.type);
          const labelCol = resolved ? colors.accentGreen : ca.labelColor;
          return (
            <View style={[styles.card, { borderLeftColor: ca.border }]}>
              <View style={styles.cardTop}>
                <View style={[styles.iconBox, { borderColor: ca.border }]}>
                  <Text style={styles.iconTxt}>{resolved ? '✓' : ca.icon}</Text>
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardMsg}>{item.message}</Text>
                  <View style={styles.cardMetaRow}>
                    <Text style={styles.cardMeta}>
                      {shortClock(
                        resolved && item.resolved_at
                          ? item.resolved_at
                          : item.created_at,
                      )}{' '}
                      · {resolved ? 'Resolved' : 'System'}
                    </Text>
                    <Text style={[styles.cardStatus, { color: labelCol }]}>
                      {label}
                    </Text>
                  </View>
                </View>
              </View>
              {!resolved ? (
                <View style={styles.actions}>
                  <Pressable
                    style={[styles.btnPrimary, { borderColor: ca.primaryBtn }]}
                    onPress={() => onPrimaryAction(item)}>
                    <Text style={[styles.btnPrimaryTxt, { color: ca.primaryBtn }]}>
                      {primaryActionLabel(item.type)}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.btnGhost}
                    disabled={busyId === item.id}
                    onPress={() => onResolve(item.id)}>
                    <Text style={styles.btnGhostTxt}>
                      {busyId === item.id ? '…' : 'Dismiss'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}

function Kpi({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: string;
}) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiVal, { color }]}>{value}</Text>
      <Text style={styles.kpiLbl}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgPrimary },
  topPad: { paddingHorizontal: 16, paddingBottom: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  bell: { fontSize: 18 },
  screenTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.accentCyan,
  },
  headerRight: { alignItems: 'flex-end', gap: 4 },
  dateHdr: {
    fontSize: 12,
    color: colors.textSecondary,
    ...mono,
  },
  signOut: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentWarn,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kpi: {
    flex: 1,
    backgroundColor: colors.bgSurface2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
    ...mono,
  },
  kpiLbl: {
    fontSize: 8,
    fontWeight: '700',
    color: colors.textTertiary,
    letterSpacing: 0.6,
  },
  tabScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 8,
  },
  tab: {
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    paddingBottom: 8,
    marginRight: 4,
  },
  tabInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    letterSpacing: 0.3,
  },
  tabBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabBadgeTxt: { fontSize: 10, fontWeight: '800', ...mono },
  errorBanner: {
    color: colors.accentDanger,
    fontSize: 12,
    marginBottom: 8,
  },
  loader: { marginTop: 16 },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 88,
  },
  empty: {
    textAlign: 'center',
    color: colors.textTertiary,
    marginTop: 32,
    fontSize: 14,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 3,
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: colors.bgSurface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTxt: { fontSize: 18 },
  cardBody: { flex: 1, minWidth: 0 },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  cardMsg: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  cardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardMeta: {
    fontSize: 11,
    color: colors.textTertiary,
    flex: 1,
    ...mono,
  },
  cardStatus: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  btnPrimary: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  btnPrimaryTxt: { fontSize: 12, fontWeight: '700' },
  btnGhost: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  btnGhostTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});

export function InfraAlertsScreen({ navigation }: InfraAlertsProps) {
  return (
    <InfraSubScreenLayout navigation={navigation} activeTab="alerts">
      <AlertsBody navigation={navigation} role="infra" />
    </InfraSubScreenLayout>
  );
}

export function TlAlertsScreen({ navigation }: TlAlertsProps) {
  return (
    <TlSubScreenLayout navigation={navigation} activeTab="alerts">
      <AlertsBody navigation={navigation} role="tl" />
    </TlSubScreenLayout>
  );
}
