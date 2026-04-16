import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  fetchAlertSummary,
  fetchInfraDashboard,
  fetchTlReturnSummary,
  type InfraBySectionRow,
  type InfraDashboard,
  type TlReturnSummary,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { InfraStackParamList, InventoryDetailMetric } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { InfraSubScreenLayout } from './InfraSubScreenLayout';
import { todayYmd } from '../../utils/dateYmd';

type P = NativeStackScreenProps<InfraStackParamList, 'Inventory'>;

const mono = { fontFamily: 'monospace' as const };

const SECTION_DOT_COLORS = [
  colors.accentCyan,
  colors.accentGreen,
  colors.accentWarn,
  colors.accentDanger,
];

function shiftLabel(): string {
  const h = new Date().getHours();
  if (h < 12) {
    return 'MORNING SHIFT';
  }
  if (h < 17) {
    return 'AFTERNOON SHIFT';
  }
  return 'NIGHT SHIFT';
}

function headerDate(): string {
  return new Date()
    .toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .toUpperCase();
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function MiniBar({
  pct,
  color,
  trackColor,
}: {
  pct: number;
  color: string;
  trackColor?: string;
}) {
  const p = Math.min(100, Math.max(0, pct));
  return (
    <View style={[styles.miniTrack, trackColor ? { backgroundColor: trackColor } : null]}>
      <View style={[styles.miniFill, { width: `${p}%`, backgroundColor: color }]} />
    </View>
  );
}

export function InfraInventoryScreen({ navigation }: P) {
  const { token, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [dash, setDash] = useState<InfraDashboard | null>(null);
  /** `/api/tl-returns/summary` — devices allocated to TLs vs returned to Infra (same date as dashboard). */
  const [tlSummary, setTlSummary] = useState<TlReturnSummary | null>(null);
  const [missingHint, setMissingHint] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    setLoadError(null);
    const date = todayYmd();
    const [d, a, tl] = await Promise.all([
      fetchInfraDashboard(token, date),
      fetchAlertSummary(token),
      fetchTlReturnSummary(token, date),
    ]);
    if (d.ok) {
      const raw = d.data;
      const rows = Array.isArray(raw.by_section) ? raw.by_section : [];
      setDash({
        ...raw,
        by_section: rows.map(row => ({
          section_id: String(row.section_id ?? ''),
          name: String(row.name ?? '—'),
          issued: Number(row.issued) || 0,
          returned: Number(row.returned) || 0,
        })),
        total_devices: Number(raw.total_devices) || 0,
        available: Number(raw.available) || 0,
        in_repair: Number(raw.in_repair) || 0,
        faulty: Number(raw.faulty) || 0,
        in_service_devices: Number(raw.in_service_devices) || 0,
        fleet_ready_pct: Number(raw.fleet_ready_pct) || 0,
        issued_today: Number(raw.issued_today) || 0,
        returned_today: Number(raw.returned_today) || 0,
        missing_today: Number(raw.missing_today) || 0,
        transactions_day_total: Number(raw.transactions_day_total) || 0,
        utilisation_pct: Number(raw.utilisation_pct) || 0,
        return_rate_pct: Number(raw.return_rate_pct) || 0,
        missing_share_day_pct: Number(raw.missing_share_day_pct) || 0,
      });
    } else {
      setDash(null);
      setLoadError(d.message);
    }
    if (a.ok) {
      setMissingHint(a.data.critical + a.data.warning);
    }
    if (tl.ok) {
      setTlSummary({
        issued: Number(tl.data.issued) || 0,
        returned: Number(tl.data.returned) || 0,
        pending: Number(tl.data.pending) || 0,
      });
    } else {
      setTlSummary(null);
    }
    setLoading(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const total = dash?.total_devices ?? 0;

  /** KPIs come only from /api/dashboard/infra — same SQL as the DB (avoids overriding with an empty /api/transactions response). */
  const issued = dash?.issued_today ?? 0;
  const returned = dash?.returned_today ?? 0;
  const missing = dash?.missing_today ?? 0;
  const txDayTotal = dash?.transactions_day_total ?? 0;

  const util = round1(dash?.utilisation_pct ?? 0);
  const retRate = round1(dash?.return_rate_pct ?? 0);
  const missingBar = round1(dash?.missing_share_day_pct ?? 0);

  const displaySections: InfraBySectionRow[] = dash?.by_section ?? [];

  const openDetail = (
    metric: InventoryDetailMetric,
    sectionId?: string | null,
    sectionName?: string | null,
  ) => {
    navigation.navigate('InventoryDetail', {
      metric,
      sectionId: sectionId ?? null,
      sectionName: sectionName ?? null,
    });
  };

  const inService = dash?.in_service_devices ?? 0;
  const fleetReady = dash?.fleet_ready_pct ?? 0;
  const repairFaulty = (dash?.in_repair ?? 0) + (dash?.faulty ?? 0);

  return (
    <InfraSubScreenLayout navigation={navigation} activeTab="inventory">
      <View style={styles.screenInner}>
        <View
          style={[
            styles.topBar,
            { paddingTop: Math.max(insets.top, 12) },
          ]}>
          <Text style={styles.topTitle}>Supervisor Overview</Text>
          <Pressable onPress={logout} hitSlop={8} style={styles.signOutHit}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
        <Text style={styles.dateShift}>
          {headerDate()} · {shiftLabel()}
        </Text>
        {/* <Text style={styles.screenTitle}>Supervisor Overview</Text> */}

        {loading ? (
          <ActivityIndicator color={colors.accentCyan} style={styles.loader} />
        ) : null}

        {loadError ? (
          <Text style={styles.loadError}>{loadError}</Text>
        ) : null}

        {dash && !loading ? (
          <>
            {(missing > 0 || missingHint > 0) ? (
              <View style={styles.alertBanner}>
                <Text style={styles.alertText}>
                  ⚠{' '}
                  {missing > 0 ? missing : missingHint}{' '}
                  device
                  {(missing > 0 ? missing : missingHint) === 1
                    ? ''
                    : 's'}{' '}
                  not returned — alert sent to TLs
                </Text>
              </View>
            ) : null}

            <View style={styles.grid}>
              <Pressable
                style={[styles.card, styles.cardNeutral]}
                onPress={() => openDetail('total')}>
                <Text style={styles.cardLabelMuted}>TOTAL HHTS</Text>
                <Text style={styles.cardVal}>{total}</Text>
                <Text style={styles.cardSub}>
                  {inService} in service
                  {repairFaulty > 0
                    ? ` · ${repairFaulty} repair / faulty`
                    : ''}
                </Text>
                <MiniBar pct={fleetReady} color={colors.textTertiary} />
              </Pressable>

              <Pressable
                style={[styles.card, styles.cardIssued]}
                onPress={() => openDetail('issued')}>
                <Text style={[styles.cardLabel, styles.lblIssued]}>
                  ISSUED TO STAFF
                </Text>
                <Text style={[styles.cardVal, styles.valIssued]}>
                  {issued}
                </Text>
                <Text style={styles.cardSub}>
                  TL → employee today · {util}% utilisation
                </Text>
                <MiniBar pct={util} color={colors.accentWarn} />
              </Pressable>

              <Pressable
                style={[styles.card, styles.cardRet]}
                onPress={() => openDetail('returned')}>
                <Text style={[styles.cardLabel, styles.lblCyan]}>RETURNED</Text>
                <Text style={[styles.cardVal, styles.valGreen]}>{returned}</Text>
                <Text style={styles.cardSub}>{retRate}% return rate</Text>
                <MiniBar pct={retRate} color={colors.accentGreen} />
              </Pressable>

              <Pressable
                style={[styles.card, styles.cardMiss]}
                onPress={() => openDetail('missing')}>
                <Text style={[styles.cardLabel, styles.lblCyan]}>MISSING</Text>
                <Text style={[styles.cardVal, styles.valRed]}>{missing}</Text>
                <Text style={styles.cardSub}>
                  {txDayTotal > 0
                    ? `${missingBar}% of today's activity`
                    : 'Pending after 20:00'}
                </Text>
                <MiniBar pct={missingBar} color={colors.accentDanger} />
              </Pressable>
            </View>

            {tlSummary ? (
              <View style={styles.tlPoolBlock}>
                <Text style={styles.tlPoolTitle}>TL ALLOCATION POOL · TODAY</Text>
                <Text style={styles.tlPoolSub}>
                  /api/tl-returns/summary — devices with TLs vs returned to Infra (not
                  “Issued to staff” above).
                </Text>
                <View style={styles.tlPoolRow}>
                  <View style={[styles.tlPoolCard, styles.tlPoolCardWarn]}>
                    <Text style={[styles.tlPoolNum, styles.tlPoolNumWarn]}>
                      {tlSummary.issued}
                    </Text>
                    <Text style={[styles.tlPoolLbl, styles.tlPoolLblWarn]}>
                      ALLOCATED
                    </Text>
                  </View>
                  <View style={[styles.tlPoolCard, styles.tlPoolCardOk]}>
                    <Text style={[styles.tlPoolNum, styles.tlPoolNumOk]}>
                      {tlSummary.returned}
                    </Text>
                    <Text style={[styles.tlPoolLbl, styles.tlPoolLblOk]}>
                      RETURNED
                    </Text>
                  </View>
                  <View style={[styles.tlPoolCard, styles.tlPoolCardPen]}>
                    <Text style={[styles.tlPoolNum, styles.tlPoolNumPen]}>
                      {tlSummary.pending}
                    </Text>
                    <Text style={[styles.tlPoolLbl, styles.tlPoolLblPen]}>
                      PENDING
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            <Text style={styles.bySectionHdr}>BY SECTION</Text>
            {displaySections.map((row, i) => (
              <Pressable
                key={row.section_id || row.name}
                style={styles.sectionRow}
                onPress={() =>
                  openDetail('section', row.section_id, row.name)
                }>
                <View style={styles.sectionLead}>
                  <View
                    style={[
                      styles.sectionDot,
                      {
                        backgroundColor:
                          SECTION_DOT_COLORS[i % SECTION_DOT_COLORS.length],
                      },
                    ]}
                  />
                  <Text style={styles.sectionName} numberOfLines={1}>
                    {row.name}
                  </Text>
                </View>
                <Text style={styles.sectionStats}>
                  {`${row.issued} to staff · ${row.returned} back`}
                </Text>
              </Pressable>
            ))}
          </>
        ) : null}
        </ScrollView>
      </View>
    </InfraSubScreenLayout>
  );
}

const styles = StyleSheet.create({
  screenInner: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
    backgroundColor: colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderCyan,
  },
  topTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  signOutHit: { paddingVertical: 4, paddingLeft: 12 },
  signOut: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.accentCyan,
  },
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  content: {
    padding: 16,
    paddingBottom: 120,
  },
  dateShift: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 6,
    ...mono,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 16,
  },
  loader: { marginVertical: 24 },
  loadError: {
    color: colors.accentDanger,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
    paddingVertical: 8,
  },
  alertBanner: {
    backgroundColor: colors.chipMissingBg,
    borderWidth: 1,
    borderColor: colors.accentDanger,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  alertText: {
    color: colors.accentDanger,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  card: {
    width: '47%',
    flexGrow: 1,
    maxWidth: '48%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    backgroundColor: colors.bgSurface2,
  },
  cardNeutral: { borderColor: colors.borderCyan },
  cardIssued: { borderColor: colors.accentWarn },
  cardRet: { borderColor: colors.accentGreen },
  cardMiss: { borderColor: colors.accentDanger },
  cardLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  cardLabelMuted: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  lblIssued: { color: colors.accentWarn },
  lblCyan: { color: colors.accentCyan },
  cardVal: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  valIssued: { color: colors.accentWarn },
  valGreen: { color: colors.accentGreen },
  valRed: { color: colors.accentDanger },
  cardSub: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: 10,
  },
  miniTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.bgPrimary,
    overflow: 'hidden',
  },
  miniFill: { height: '100%', borderRadius: 2 },
  tlPoolBlock: {
    marginBottom: 20,
    paddingBottom: 4,
  },
  tlPoolTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.accentCyan,
    marginBottom: 6,
    ...mono,
  },
  tlPoolSub: {
    fontSize: 10,
    lineHeight: 15,
    color: colors.textTertiary,
    marginBottom: 12,
  },
  tlPoolRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tlPoolCard: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    backgroundColor: colors.bgSurface2,
  },
  tlPoolCardWarn: { borderColor: colors.accentWarn },
  tlPoolCardOk: { borderColor: colors.accentGreen },
  tlPoolCardPen: { borderColor: colors.accentDanger },
  tlPoolNum: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 4,
    ...mono,
  },
  tlPoolNumWarn: { color: colors.accentWarn },
  tlPoolNumOk: { color: colors.accentGreen },
  tlPoolNumPen: { color: colors.accentDanger },
  tlPoolLbl: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  tlPoolLblWarn: { color: colors.accentWarn },
  tlPoolLblOk: { color: colors.accentGreen },
  tlPoolLblPen: { color: colors.accentDanger },
  bySectionHdr: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 10,
    ...mono,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderCyan,
    gap: 12,
  },
  sectionLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  sectionDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  sectionName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  sectionStats: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    flexShrink: 0,
    ...mono,
  },
});
