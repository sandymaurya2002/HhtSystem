import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

type Tab = 'home' | 'status' | 'alerts';

type Props = {
  active: Tab;
  onHome: () => void;
  onStatus: () => void;
  onAlerts: () => void;
};

const NAV_ROW_H = 56;

const mono = { fontFamily: 'monospace' as const };

export function TlBottomNav({
  active,
  onHome,
  onStatus,
  onAlerts,
}: Props) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 0);

  return (
    <View style={[styles.bar, { paddingBottom: bottomPad }]}>
      <View style={styles.navRow}>
        <Pressable style={styles.navItem} onPress={onHome}>
          <Text
            style={[
              styles.navIcon,
              active === 'home' ? styles.iconActiveTl : styles.iconIdle,
            ]}>
            ⌂
          </Text>
          <Text
            style={[
              styles.navLabel,
              active === 'home' ? styles.labelActiveTl : styles.labelIdle,
            ]}>
            Home
          </Text>
        </Pressable>
        <Pressable style={styles.navItem} onPress={onStatus}>
          <Text
            style={[
              styles.navIcon,
              active === 'status' ? styles.iconActiveTl : styles.iconIdle,
            ]}>
            HHT
          </Text>
          <Text
            style={[
              styles.navLabel,
              active === 'status' ? styles.labelActiveTl : styles.labelIdle,
            ]}>
            Status
          </Text>
        </Pressable>
        <Pressable style={styles.navItem} onPress={onAlerts}>
          <View style={styles.iconSlot}>
            <Text style={[styles.navIcon, styles.iconIdle]}>🔔</Text>
          </View>
          <Text style={[styles.navLabel, styles.labelIdle]}>Alerts</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgSurface2,
    borderTopWidth: 1,
    borderTopColor: colors.borderCyan,
  },
  navRow: {
    height: NAV_ROW_H,
    flexDirection: 'row',
  },
  navItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconSlot: {
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navIcon: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
    lineHeight: 20,
  },
  navLabel: {
    fontSize: 8,
    ...mono,
  },
  iconActiveTl: { color: colors.navActiveTl },
  iconIdle: { color: colors.navInactive },
  labelActiveTl: { color: colors.navActiveTl },
  labelIdle: { color: colors.navInactive },
});
