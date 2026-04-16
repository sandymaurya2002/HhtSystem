/**
 * HHT · MGT — React Native (TypeScript)
 * UI aligned with `hht-system` Android Kotlin app + Flask backend.
 *
 * @format
 */

import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { theme } from './src/theme/theme';

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={theme.statusBar.barStyle}
        backgroundColor={theme.statusBar.backgroundColor}
      />
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default App;
