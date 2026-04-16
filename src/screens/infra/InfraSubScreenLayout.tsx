import type { NavigationProp } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { InfraBottomNav } from '../../components/InfraBottomNav';
import type { InfraStackParamList } from '../../navigation/types';

type Nav = NavigationProp<InfraStackParamList>;

type Tab = 'home' | 'inventory' | 'alerts';

export function InfraSubScreenLayout({
  navigation,
  activeTab,
  children,
}: {
  navigation: Nav;
  activeTab: Tab;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.root}>
      {children}
      <InfraBottomNav
        active={activeTab}
        onHome={() => navigation.navigate('InfraHome')}
        onInventory={() => navigation.navigate('Inventory')}
        onAlerts={() => navigation.navigate('Alerts')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
