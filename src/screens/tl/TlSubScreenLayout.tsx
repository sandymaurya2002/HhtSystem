import type { NavigationProp } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TlBottomNav } from '../../components/TlBottomNav';
import type { TlStackParamList } from '../../navigation/types';

type Nav = NavigationProp<TlStackParamList>;

type Tab = 'home' | 'status' | 'alerts';

export function TlSubScreenLayout({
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
      <TlBottomNav
        active={activeTab}
        onHome={() => navigation.navigate('TlHome')}
        onStatus={() => navigation.navigate('Status')}
        onAlerts={() => navigation.navigate('Alerts')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
