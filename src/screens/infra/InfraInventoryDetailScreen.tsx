import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { InventoryDetailMetric } from '../../navigation/types';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  fetchDevices,
  fetchTransactions,
  type DeviceRow,
  type TransactionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { InfraStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { InfraSubScreenLayout } from './InfraSubScreenLayout';

type P = NativeStackScreenProps<InfraStackParamList, 'InventoryDetail'>;

const mono = { fontFamily: 'monospace' as const };

type TxFilter = 'all' | 'ISSUED' | 'RETURNED' | 'MISSING';
type DevFilter = 'all' | 'ISSUED' | 'AVAILABLE' | 'OTHER';

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortTime(iso: string): string {
  const p = iso.trim().split(/[\sT]/)[1];
  return p ? p.slice(0, 5) : iso;
}

function displayDeviceNo(deviceNo: string): string {
  return deviceNo.replace(/^HHT-/i, 'HHT ');
}

function deviceOther(d: DeviceRow): boolean {
  return ['REPAIR', 'FAULTY', 'LOST'].includes(d.status);
}

function initialTxFilter(m: InventoryDetailMetric): TxFilter {
  if (m === 'section') {
    return 'all';
  }
  if (m === 'issued') {
    return 'ISSUED';
  }
  if (m === 'returned') {
    return 'RETURNED';
  }
  if (m === 'missing') {
    return 'MISSING';
  }
  return 'all';
}

export function InfraInventoryDetailScreen({ navigation, route }: P) {
  const { token } = useAuth();
  const { metric, sectionId } = route.params;
  const isDeviceMode = metric === 'total';

  const [txFilter, setTxFilter] = useState<TxFilter>(() =>
    initialTxFilter(metric),
  );
  const [devFilter, setDevFilter] = useState<DevFilter>('all');
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [loading, setLoading] = useState(true);

  const dateStr = useMemo(() => toYmd(new Date()), []);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    if (isDeviceMode) {
      const res = await fetchDevices(token);
      if (res.ok) {
        setDevices(res.data);
      }
    } else {
      const status = txFilter === 'all' ? undefined : txFilter;
      const res = await fetchTransactions(token, {
        date: dateStr,
        section_id: sectionId ?? undefined,
        status,
      });
      if (res.ok) {
        setTransactions(res.data);
      }
    }
    setLoading(false);
  }, [token, isDeviceMode, txFilter, dateStr, sectionId]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredDevices = useMemo(() => {
    if (!isDeviceMode) {
      return [];
    }
    if (devFilter === 'all') {
      return devices;
    }
    if (devFilter === 'ISSUED') {
      return devices.filter(d => d.status === 'ISSUED');
    }
    if (devFilter === 'AVAILABLE') {
      return devices.filter(d => d.status === 'AVAILABLE');
    }
    return devices.filter(deviceOther);
  }, [devices, devFilter, isDeviceMode]);

  const summaryLine = useMemo(() => {
    const label = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    if (isDeviceMode) {
      return `${label.toUpperCase()} — ${filteredDevices.length} DEVICES`;
    }
    const n = transactions.length;
    return `${label.toUpperCase()} — ${n} DEVICE${n === 1 ? '' : 'S'}`;
  }, [isDeviceMode, filteredDevices.length, transactions.length]);

  const renderTxItem = ({ item }: { item: TransactionRow }) => {
    const issued = shortTime(item.issue_time);
    const isIssued = item.status === 'ISSUED';
    const isReturned = item.status === 'RETURNED';
    const isMissing = item.status === 'MISSING';

    const borderColor = isMissing
      ? colors.accentDanger
      : isReturned
        ? colors.accentGreen
        : colors.accentWarn;
    const pillBg = borderColor;
    const pillText = colors.black;
    const pillLabel = isReturned ? 'DONE' : isMissing ? 'ALERT' : 'ISSUED';
    const sub =
      isMissing && !isReturned
        ? `Issued ${issued} · Not returned`
        : `Issued ${issued} · ${item.emp_code}`;

    return (
      <View style={[styles.txCard, { borderColor }]}>
        <View style={[styles.txBadge, { borderColor }]}>
          <Text style={[styles.txBadgeTxt, { color: borderColor }]}>
            {displayDeviceNo(item.device_no)}
          </Text>
        </View>
        <View style={styles.txMid}>
          <Text style={styles.txName}>{item.emp_name}</Text>
          <Text style={styles.txSub}>{sub}</Text>
        </View>
        <View style={[styles.pill, { backgroundColor: pillBg }]}>
          <Text style={[styles.pillTxt, { color: pillText }]}>{pillLabel}</Text>
        </View>
      </View>
    );
  };

  const renderDevItem = ({ item }: { item: DeviceRow }) => {
    const st = item.status;
    const borderColor =
      st === 'ISSUED'
        ? colors.accentWarn
        : st === 'AVAILABLE'
          ? colors.accentGreen
          : colors.accentDanger;
    return (
      <View style={[styles.txCard, { borderColor }]}>
        <View style={[styles.txBadge, { borderColor }]}>
          <Text style={[styles.txBadgeTxt, { color: borderColor }]}>
            {displayDeviceNo(item.device_no)}
          </Text>
        </View>
        <View style={styles.txMid}>
          <Text style={styles.txName}>{st}</Text>
          <Text style={styles.txSub} numberOfLines={1}>
            Barcode {item.barcode}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: borderColor }]}>
          <Text style={[styles.pillTxt, { color: colors.black }]}>{st}</Text>
        </View>
      </View>
    );
  };

  return (
    <InfraSubScreenLayout navigation={navigation} activeTab="inventory">
      <View style={styles.root}>
        {isDeviceMode ? (
          <View style={styles.tabRow}>
            {(
              [
                { key: 'all' as const, label: 'All' },
                { key: 'ISSUED' as const, label: 'Issued' },
                { key: 'AVAILABLE' as const, label: 'Avail' },
                { key: 'OTHER' as const, label: 'Repair' },
              ] as const
            ).map(({ key, label }) => {
              const active = devFilter === key;
              return (
                <Pressable
                  key={key}
                  style={[styles.tab, active && styles.tabOn]}
                  onPress={() => setDevFilter(key)}>
                  <Text style={[styles.tabTxt, active && styles.tabTxtOn]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.tabRow}>
            {(
              [
                ['all', 'All'],
                ['ISSUED', 'Issued'],
                ['RETURNED', 'Returned'],
                ['MISSING', 'Missing'],
              ] as const
            ).map(([key, label]) => {
              const active = txFilter === key;
              return (
                <Pressable
                  key={key}
                  style={[styles.tab, active && styles.tabOn]}
                  onPress={() => setTxFilter(key)}>
                  <Text style={[styles.tabTxt, active && styles.tabTxtOn]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.summary}>{summaryLine}</Text>

        {loading ? (
          <ActivityIndicator color={colors.accentCyan} style={styles.loader} />
        ) : isDeviceMode ? (
          <FlatList<DeviceRow>
            data={filteredDevices}
            keyExtractor={i => i.id}
            contentContainerStyle={styles.list}
            renderItem={renderDevItem}
            ListEmptyComponent={
              <Text style={styles.empty}>No records for this filter.</Text>
            }
          />
        ) : (
          <FlatList<TransactionRow>
            data={transactions}
            keyExtractor={i => i.id}
            contentContainerStyle={styles.list}
            renderItem={renderTxItem}
            ListEmptyComponent={
              <Text style={styles.empty}>No records for this filter.</Text>
            }
          />
        )}
      </View>
    </InfraSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgPrimary, paddingHorizontal: 16 },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    alignItems: 'center',
    backgroundColor: colors.bgSurface2,
  },
  tabOn: {
    borderColor: colors.accentCyan,
    backgroundColor: 'rgba(0, 212, 255, 0.12)',
  },
  tabTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  tabTxtOn: { color: colors.accentCyan },
  summary: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 12,
    ...mono,
  },
  loader: { marginTop: 24 },
  list: { paddingBottom: 120 },
  empty: {
    textAlign: 'center',
    color: colors.textTertiary,
    marginTop: 32,
    fontSize: 13,
  },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: colors.bgSurface2,
    gap: 10,
  },
  txBadge: {
    borderWidth: 2,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.bgPrimary,
  },
  txBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
    ...mono,
  },
  txMid: { flex: 1 },
  txName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  txSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
    ...mono,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  pillTxt: {
    fontSize: 10,
    fontWeight: '800',
  },
});
