import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { InfraAlertsScreen } from '../screens/AlertsScreen';
import { InfraAllocationConfirmScreen } from '../screens/infra/InfraAllocationConfirmScreen';
import { InfraAllocationScreen } from '../screens/infra/InfraAllocationScreen';
import { InfraInventoryDetailScreen } from '../screens/infra/InfraInventoryDetailScreen';
import { InfraInventoryScreen } from '../screens/infra/InfraInventoryScreen';
import { InfraReturnFromTlConfirmScreen } from '../screens/infra/InfraReturnFromTlConfirmScreen';
import { InfraReturnFromTlScreen } from '../screens/infra/InfraReturnFromTlScreen';
import { InfraHomeScreen } from '../screens/InfraHomeScreen';
import { colors } from '../theme/colors';
import { theme } from '../theme/theme';
import type { InfraStackParamList } from './types';

const Stack = createNativeStackNavigator<InfraStackParamList>();

function headerRightLogout(onLogout: () => void) {
  return () => (
    <Pressable onPress={onLogout} style={styles.hdrBtn}>
      <Text style={styles.hdrBtnText}>Sign out</Text>
    </Pressable>
  );
}

export function InfraNavigator() {
  const { logout } = useAuth();
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.navigation.headerBackground },
        headerTintColor: theme.navigation.headerTint,
        headerTitleStyle: { color: colors.textPrimary, fontSize: 14 },
        contentStyle: { backgroundColor: theme.navigation.contentBackground },
      }}>
      <Stack.Screen name="InfraHome" options={{ headerShown: false }}>
        {props => <InfraHomeScreen {...props} />}
      </Stack.Screen>
      <Stack.Screen
        name="Allocation"
        component={InfraAllocationScreen}
        options={{
          title: 'Allocate HHTs',
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="AllocationConfirm"
        component={InfraAllocationConfirmScreen}
        options={{
          title: 'Allocation done',
          headerBackVisible: false,
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="ReturnFromTl"
        component={InfraReturnFromTlScreen}
        options={{
          title: 'Return from TL',
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="ReturnFromTlConfirm"
        component={InfraReturnFromTlConfirmScreen}
        options={{
          title: 'Return recorded',
          headerBackVisible: false,
          headerRight: headerRightLogout(logout),
        }}
      />
      <Stack.Screen
        name="Inventory"
        component={InfraInventoryScreen}
        options={{
          /** Custom header in screen (matches Alerts/Home) so bottom nav + safe area match. */
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="InventoryDetail"
        component={InfraInventoryDetailScreen}
        getId={({ params }) =>
          `${params.metric}-${params.sectionId ?? 'all'}`
        }
        options={({ route }) => ({
          title:
            route.params.metric === 'section' && route.params.sectionName
              ? `Today's Status — ${route.params.sectionName}`
              : route.params.metric === 'total'
                ? 'Device inventory'
                : "Today's HHT activity",
          headerRight: headerRightLogout(logout),
        })}
      />
      <Stack.Screen
        name="Alerts"
        component={InfraAlertsScreen}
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
