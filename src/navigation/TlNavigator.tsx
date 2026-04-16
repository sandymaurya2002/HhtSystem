import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { TlHomeScreen } from '../screens/TlHomeScreen';
import { TlAlertsScreen } from '../screens/AlertsScreen';
import { TlIssueConfirmScreen } from '../screens/tl/TlIssueConfirmScreen';
import { TlIssueScreen } from '../screens/tl/TlIssueScreen';
import { TlReturnConfirmScreen } from '../screens/tl/TlReturnConfirmScreen';
import { TlReturnScreen } from '../screens/tl/TlReturnScreen';
import { TlStatusScreen } from '../screens/tl/TlStatusScreen';
import { colors } from '../theme/colors';
import { theme } from '../theme/theme';
import type { TlStackParamList } from './types';

const Stack = createNativeStackNavigator<TlStackParamList>();

function headerRightLogout(onLogout: () => void) {
  return () => (
    <Pressable onPress={onLogout} style={styles.hdrBtn}>
      <Text style={styles.hdrBtnText}>Sign out</Text>
    </Pressable>
  );
}

export function TlNavigator() {
  const { logout } = useAuth();
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.navigation.headerBackground },
        headerTintColor: theme.navigation.headerTint,
        headerTitleStyle: { color: colors.textPrimary, fontSize: 14 },
        contentStyle: { backgroundColor: theme.navigation.contentBackground },
      }}>
      <Stack.Screen name="TlHome" options={{ headerShown: false }}>
        {props => <TlHomeScreen {...props} />}
      </Stack.Screen>
      <Stack.Screen
        name="Issue"
        component={TlIssueScreen}
        options={{
          title: 'Issue HHT Device',
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="IssueConfirm"
        component={TlIssueConfirmScreen}
        options={{
          title: 'Transaction Success',
          headerBackVisible: false,
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="Return"
        component={TlReturnScreen}
        options={{
          title: 'Return HHT Device',
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="ReturnConfirm"
        component={TlReturnConfirmScreen}
        options={{
          title: 'Return Recorded',
          headerBackVisible: false,
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="Status"
        component={TlStatusScreen}
        options={{
          title: 'Status',
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="Alerts"
        component={TlAlertsScreen}
        options={{
          title: 'Alerts',
          headerRight: headerRightLogout(logout),
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  hdrBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  hdrBtnText: { color: theme.navigation.headerTint, fontSize: 12, fontWeight: '600' },
});
