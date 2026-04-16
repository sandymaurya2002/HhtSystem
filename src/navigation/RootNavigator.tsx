import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { LoginScreen } from '../screens/LoginScreen';
import { colors } from '../theme/colors';
import { theme } from '../theme/theme';
import { AdminNavigator } from './AdminNavigator';
import { InfraNavigator } from './InfraNavigator';
import { TlNavigator } from './TlNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { ready, token, isInfra, isAdmin } = useAuth();

  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.accentCyan} />
      </View>
    );
  }

  const stackKey = token
    ? isAdmin
      ? 'admin'
      : isInfra
        ? 'infra'
        : 'tl'
    : 'login';

  return (
    <NavigationContainer>
      <Stack.Navigator
        key={stackKey}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.navigation.contentBackground },
        }}>
        {!token ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : isAdmin ? (
          <Stack.Screen name="AdminApp" component={AdminNavigator} />
        ) : isInfra ? (
          <Stack.Screen name="InfraApp" component={InfraNavigator} />
        ) : (
          <Stack.Screen name="TlApp" component={TlNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
