/**
 * KhataCircle — Main Application Entry Point
 * Wires SafeAreaProvider, NavigationContainer, AppProvider DI Context, and RootNavigator.
 */

import { useRef, type ComponentRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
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
    <SafeAreaProvider>
      <AppProvider>
        <ThemedNavigationApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}

// Register as Expo Root Component for mobile client launch
registerRootComponent(App);
