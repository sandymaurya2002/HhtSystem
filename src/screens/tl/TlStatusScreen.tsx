import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fetchTransactions, type TransactionRow } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { TlStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { TlSubScreenLayout } from './TlSubScreenLayout';

type P = NativeStackScreenProps<TlStackParamList, 'Status'>;

const mono = { fontFamily: 'monospace' as const };

type FilterTab = 'all' | 'ISSUED' | 'RETURNED' | 'MISSING';

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sectionShort(name: string | undefined | null): string {
  if (!name?.trim()) {
    return 'Section';
  }
  const part = name.trim().split(/\s+/)[0] ?? name;
  return part.length > 14 ? part.slice(0, 14) : part;
}

function formatListDate(d: Date): string {
  const day = d.getDate();
  const mon = d.toLocaleString('en-GB', { month: 'short' }).toUpperCase();
  const y = d.getFullYear();
  return `${day} ${mon} ${y}`;
}

function hhmmFromTransaction(ts: string | undefined | null): string {
  if (!ts) {
    return '—';
  }
  const part = ts.trim().split(/[\sT]/)[1];
  if (part && part.length >= 5) {
    return part.slice(0, 5);
  }
  return ts.slice(0, 5);
}

function hhtNumericId(deviceNo: string): string {
  const n = deviceNo.replace(/^HHT-?/i, '').trim();
  if (/^\d+$/.test(n)) {
    return n.padStart(4, '0');
  }
  const m = /(\d{3,})$/.exec(n);
  return m ? m[1]!.padStart(4, '0').slice(-4) : n.slice(-4) || deviceNo;
}

function cardTheme(
  status: string,
): {
  boxBorder: string;
  boxBg: string;
  hhtColor: string;
  badgeBg: string;
  badgeText: string;
  badgeLabel: string;
} {
  const u = status.toUpperCase();
  if (u === 'RETURNED') {
    return {
      boxBorder: colors.accentGreen,
      boxBg: 'rgba(0, 255, 148, 0.08)',
      hhtColor: colors.accentGreen,
      badgeBg: colors.chipReturnedBg,
      badgeText: colors.chipReturnedText,
      badgeLabel: 'DONE',
    };
  }
  if (u === 'MISSING') {
    return {
      boxBorder: colors.accentDanger,
      boxBg: colors.chipMissingBg,
      hhtColor: colors.accentDanger,
      badgeBg: colors.chipMissingBg,
      badgeText: colors.chipMissingText,
      badgeLabel: 'ALERT',
    };
  }
  return {
    boxBorder: colors.accentWarn,
    boxBg: colors.chipIssuedBg,
    hhtColor: colors.accentWarn,
    badgeBg: colors.chipIssuedBg,
    badgeText: colors.chipIssuedText,
    badgeLabel: 'ISSUED',
  };
}

function subtitleForRow(row: TransactionRow): string {
  const st = row.status.toUpperCase();
  const issueT = hhmmFromTransaction(row.issue_time);
  if (st === 'RETURNED') {
    const retT = hhmmFromTransaction(row.return_time);
    return `Returned ${retT} · ${row.emp_code}`;
  }
  if (st === 'MISSING') {
    return `Issued ${issueT} · Not returned`;
  }
  return `Issued ${issueT} · ${row.emp_code}`;
}

export function TlStatusScreen({ navigation }: P) {
  const { token, user } = useAuth();
  const sectionId = user?.section_id ?? null;
  const sectionLabel = sectionShort(user?.section_name);

  const [tab, setTab] = useState<FilterTab>('all');
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listDate = useMemo(() => {
    const [y, m, d] = todayYmd().split('-').map(Number);
    return formatListDate(new Date(y, m - 1, d));
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: `Today's Status - ${sectionLabel}`,
    });
  }, [navigation, sectionLabel]);

  const load = useCallback(async () => {
    if (!token || !sectionId) {
      setLoading(false);
      return;
    }
    const date = todayYmd();
    const res = await fetchTransactions(
      token,
      tab === 'all' ? { date } : { date, status: tab },
    );
    if (!res.ok) {
      setError(res.message);
      setRows([]);
    } else {
      setError(null);
      setRows(res.data);
    }
    setLoading(false);
    setRefreshing(false);
  }, [token, sectionId, tab]);

  useFocusEffect(
    useCallback(() => {
      if (!token || !sectionId) {
        return;
      }
      setLoading(true);
      load();
    }, [load, token, sectionId]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  if (!sectionId) {
    return (
      <TlSubScreenLayout navigation={navigation} activeTab="status">
        <View style={styles.centered}>
          <Text style={styles.errBig}>
            No section assigned to your account. Contact IT infra.
          </Text>
        </View>
      </TlSubScreenLayout>
    );
  }

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'ISSUED', label: 'Issued' },
    { key: 'RETURNED', label: 'Returned' },
    { key: 'MISSING', label: 'Missing' },
  ];

  return (
    <TlSubScreenLayout navigation={navigation} activeTab="status">
      <View style={styles.root}>
        <View style={styles.tabRow}>
          {tabs.map(t => (
            <Pressable
              key={t.key}
              style={[styles.tab, tab === t.key && styles.tabOn]}
              onPress={() => setTab(t.key)}>
              <Text
                style={[
                  styles.tabText,
                  tab === t.key && styles.tabTextOn,
                ]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.dateBanner}>
          {listDate} — {rows.length} DEVICE{rows.length === 1 ? '' : 'S'}
        </Text>

        {loading && !refreshing ? (
          <ActivityIndicator
            color={colors.accentCyan}
            style={styles.loader}
          />
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <FlatList
          data={rows}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accentCyan}
            />
          }
          ListEmptyComponent={
            !loading ? (
              <Text style={styles.empty}>No transactions for this filter.</Text>
            ) : null
          }
          renderItem={({ item }) => {
            const th = cardTheme(item.status);
            const hid = hhtNumericId(item.device_no);
            return (
              <View style={styles.card}>
                <View
                  style={[
                    styles.hhtBox,
                    {
                      borderColor: th.boxBorder,
                      backgroundColor: th.boxBg,
                    },
                  ]}>
                  <Text style={[styles.hhtLbl, { color: th.hhtColor }]}>HHT</Text>
                  <Text style={[styles.hhtNum, { color: th.hhtColor }]}>
                    {hid}
                  </Text>
                </View>
                <View style={styles.cardMid}>
                  <Text style={styles.empName} numberOfLines={1}>
                    {item.emp_name}
                  </Text>
                  <Text style={styles.detail} numberOfLines={2}>
                    {subtitleForRow(item)}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: th.badgeBg }]}>
                  <Text style={[styles.badgeTxt, { color: th.badgeText }]}>
                    {th.badgeLabel}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      </View>
    </TlSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.bgPrimary,
  },
  errBig: { color: colors.accentDanger, fontSize: 14, textAlign: 'center' },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    backgroundColor: colors.bgSurface2,
    alignItems: 'center',
  },
  tabOn: {
    borderColor: colors.navActiveTl,
    backgroundColor: 'rgba(0, 212, 255, 0.12)',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabTextOn: {
    color: colors.navActiveTl,
    fontWeight: '800',
  },
  dateBanner: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentCyan,
    letterSpacing: 0.6,
    ...mono,
  },
  loader: { marginTop: 24 },
  error: {
    color: colors.accentDanger,
    fontSize: 13,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 72,
  },
  empty: {
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: 32,
    fontSize: 14,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  hhtBox: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
  },
  hhtLbl: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  hhtNum: {
    fontSize: 14,
    fontWeight: '800',
    ...mono,
  },
  cardMid: { flex: 1, minWidth: 0 },
  empName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  detail: {
    fontSize: 12,
    color: colors.textSecondary,
    ...mono,
  },
  badge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeTxt: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
