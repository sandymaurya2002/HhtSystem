import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

type Tab = 'home' | 'inventory' | 'alerts';

type Props = {
  active: Tab;
  onHome: () => void;
  onInventory: () => void;
  onAlerts: () => void;
};

const NAV_ROW_H = 56;

const mono = { fontFamily: 'monospace' as const };

export function InfraBottomNav({
  active,
  onHome,
  onInventory,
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
              active === 'home' ? styles.iconActiveInfra : styles.iconIdle,
            ]}>
            ⌂
          </Text>
          <Text
            style={[
              styles.navLabel,
              active === 'home' ? styles.labelActiveInfra : styles.labelIdle,
            ]}>
            Home
          </Text>
        </Pressable>
        <Pressable style={styles.navItem} onPress={onInventory}>
          <Text
            style={[
              styles.navIcon,
              active === 'inventory' ? styles.iconActiveInfra : styles.iconIdle,
            ]}>
            ⊞
          </Text>
          <Text
            style={[
              styles.navLabel,
              active === 'inventory' ? styles.labelActiveInfra : styles.labelIdle,
            ]}>
            Inventory
          </Text>
        </Pressable>
        <Pressable style={styles.navItem} onPress={onAlerts}>
          <View style={styles.iconSlot}>
            <Text
              style={[
                styles.navIcon,
                active === 'alerts' ? styles.iconAlert : styles.iconIdle,
              ]}>
              🔔
            </Text>
          </View>
          <Text
            style={[
              styles.navLabel,
              active === 'alerts' ? styles.labelAlert : styles.labelIdle,
            ]}>
            Alerts
          </Text>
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
  /** Fixed height row so icons stay aligned; bottom padding absorbs system nav inset. */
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
    fontSize: 20,
    marginBottom: 2,
    lineHeight: 22,
  },
  navLabel: {
    fontSize: 8,
    ...mono,
  },
  iconActiveInfra: { color: colors.navActiveInfra },
  iconIdle: { color: colors.navInactive },
  iconAlert: { color: colors.accentDanger },
  labelActiveInfra: { color: colors.navActiveInfra },
  labelIdle: { color: colors.navInactive },
  labelAlert: { color: colors.accentDanger },
});
