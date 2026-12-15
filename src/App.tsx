/**
 * KhataCircle — Main Application Entry Point
 * Wires SafeAreaProvider, NavigationContainer, AppProvider DI Context, and RootNavigator.
 */

import { Component, useRef, type ComponentRef, type ErrorInfo, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { registerRootComponent } from 'expo';
import { useFonts } from 'expo-font';
import {
  Fraunces_400Regular,
  Fraunces_600SemiBold,
  Fraunces_700Bold,
  Fraunces_800ExtraBold,
} from '@expo-google-fonts/fraunces';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { AppProvider, useApp } from './context/AppContext';
import { RootNavigator } from './navigation/RootNavigator';
import { UndoSnackbarHost } from './components/UndoSnackbar';
import { MagicNotificationHost } from './components/MagicNotification';
import { ModalBlurOverlayHost } from './components/BlurredModalBackdrop';

function ThemedNavigationApp() {
  const { isDarkMode, colors } = useApp();
  const blurTargetRef = useRef<ComponentRef<typeof View> | null>(null);

  const customDarkTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: colors.canvas,
      card: colors.surface1,
      text: colors.inkPrimary,
      border: colors.borderSubtle,
      primary: colors.brandPrimary,
    },
  };

  const customLightTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.canvas,
      card: colors.surface1,
      text: colors.inkPrimary,
      border: colors.borderSubtle,
      primary: colors.brandPrimary,
    },
  };

  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
        <NavigationContainer theme={isDarkMode ? customDarkTheme : customLightTheme}>
          <StatusBar style={isDarkMode ? 'light' : 'dark'} />
          <RootNavigator />
          <MagicNotificationHost />
          <UndoSnackbarHost />
        </NavigationContainer>
      </BlurTargetView>
      <ModalBlurOverlayHost blurTarget={blurTargetRef} />
    </View>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  override state = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected application error' };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KhataCircle ErrorBoundary:', error, info.componentStack);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <View style={errorStyles.container}>
          <Text style={errorStyles.emoji}>⚠️</Text>
          <Text style={errorStyles.title}>Something went wrong</Text>
          <Text style={errorStyles.message}>{this.state.errorMessage}</Text>
          <TouchableOpacity
            style={errorStyles.button}
            onPress={() => this.setState({ hasError: false, errorMessage: '' })}
          >
            <Text style={errorStyles.buttonText}>Reload App</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#FAF7F2',
  },
  emoji: { fontSize: 40, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '800', color: '#1E1B4B', marginBottom: 8 },
  message: { fontSize: 14, color: '#475569', textAlign: 'center', marginBottom: 20 },
  button: {
    backgroundColor: '#4338CA',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    Fraunces_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <AppProvider>
          <ThemedNavigationApp />
        </AppProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

// Register as Expo Root Component for mobile client launch
registerRootComponent(App);
