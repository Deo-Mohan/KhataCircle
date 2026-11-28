/**
 * KhataCircle — Main Application Entry Point
 * Wires SafeAreaProvider, NavigationContainer, AppProvider DI Context, and RootNavigator.
 */

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { registerRootComponent } from 'expo';
import { AppProvider, useApp } from './context/AppContext';
import { RootNavigator } from './navigation/RootNavigator';

function ThemedNavigationApp() {
  const { isDarkMode } = useApp();

  const customDarkTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: '#090D16',
      card: '#111827',
      text: '#F8FAFC',
      border: '#1E293B',
      primary: '#6366F1',
    },
  };

  const customLightTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: '#FDFBF7',
      card: '#FFFFFF',
      text: '#0F172A',
      border: '#CBD5E1',
      primary: '#4F46E5',
    },
  };

  return (
    <NavigationContainer theme={isDarkMode ? customDarkTheme : customLightTheme}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemedNavigationApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}

// Register as Expo Root Component for mobile client launch
registerRootComponent(App);
