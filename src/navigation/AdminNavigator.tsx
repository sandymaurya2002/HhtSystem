import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';
import { AdminDeviceAssignScreen } from '../screens/admin/AdminDeviceAssignScreen';
import { AdminDeviceNewScreen } from '../screens/admin/AdminDeviceNewScreen';
import { AdminDevicesScreen } from '../screens/admin/AdminDevicesScreen';
import { AdminEmployeeNewScreen } from '../screens/admin/AdminEmployeeNewScreen';
import { AdminEmployeesScreen } from '../screens/admin/AdminEmployeesScreen';
import { AdminSectionFormScreen } from '../screens/admin/AdminSectionFormScreen';
import { AdminSectionsScreen } from '../screens/admin/AdminSectionsScreen';
import { AdminTeamLeadNewScreen } from '../screens/admin/AdminTeamLeadNewScreen';
import { AdminTeamLeadsScreen } from '../screens/admin/AdminTeamLeadsScreen';
import { AdminTlSectionScreen } from '../screens/admin/AdminTlSectionScreen';
import { colors } from '../theme/colors';
import { theme } from '../theme/theme';
import type { AdminStackParamList } from './types';

const Stack = createNativeStackNavigator<AdminStackParamList>();

function headerRightLogout(onLogout: () => void) {
  return () => (
    <Pressable onPress={onLogout} style={styles.hdrBtn}>
      <Text style={styles.hdrBtnText}>Sign out</Text>
    </Pressable>
  );
}

export function AdminNavigator() {
  const { logout } = useAuth();
  const hdr = { headerRight: headerRightLogout(logout) };
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.navigation.headerBackground },
        headerTintColor: theme.navigation.adminHeaderTint,
        headerTitleStyle: { color: colors.textPrimary, fontSize: 14 },
        contentStyle: { backgroundColor: theme.navigation.contentBackground },
      }}>
      <Stack.Screen
        name="AdminDashboard"
        component={AdminDashboardScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AdminEmployees"
        component={AdminEmployeesScreen}
        options={{ title: 'Employees', ...hdr }}
      />
      <Stack.Screen
        name="AdminEmployeeNew"
        component={AdminEmployeeNewScreen}
        options={{ title: 'New employee', ...hdr }}
      />
      <Stack.Screen
        name="AdminTeamLeads"
        component={AdminTeamLeadsScreen}
        options={{ title: 'Team leads', ...hdr }}
      />
      <Stack.Screen
        name="AdminTeamLeadNew"
        component={AdminTeamLeadNewScreen}
        options={{ title: 'New team lead', ...hdr }}
      />
      <Stack.Screen
        name="AdminTlSection"
        component={AdminTlSectionScreen}
        options={{ title: 'Assign section', ...hdr }}
      />
      <Stack.Screen
        name="AdminDevices"
        component={AdminDevicesScreen}
        options={{ title: 'HHT devices', ...hdr }}
      />
      <Stack.Screen
        name="AdminDeviceNew"
        component={AdminDeviceNewScreen}
        options={{ title: 'Register HHT', ...hdr }}
      />
      <Stack.Screen
        name="AdminDeviceAssign"
        component={AdminDeviceAssignScreen}
        options={{ title: 'Assign device', ...hdr }}
      />
      <Stack.Screen
        name="AdminSections"
        component={AdminSectionsScreen}
        options={{ title: 'Sections', ...hdr }}
      />
      <Stack.Screen
        name="AdminSectionForm"
        component={AdminSectionFormScreen}
        options={{ title: 'Section', ...hdr }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  hdrBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  hdrBtnText: { color: theme.navigation.adminHeaderTint, fontSize: 12 },
});
