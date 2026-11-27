import React, { useEffect } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useAppStore } from './src/store/useAppStore';
import { THEME_PALETTES } from './src/theme/tokens';

export default function App() {
  const isReady = useAppStore((s) => s.isReady);
  const initError = useAppStore((s) => s.initError);
  const themeMode = useAppStore((s) => s.themeMode);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const palette = THEME_PALETTES[themeMode];

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  if (initError) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.background }]}>
        <Text style={[styles.title, { color: palette.danger }]}>Local Database Init Error</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>{initError}</Text>
      </SafeAreaView>
    );
  }

  if (!isReady) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Loading offline content.sqlite & user.sqlite...
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style={themeMode === 'tactical_dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1, backgroundColor: palette.background }}>
          <RootNavigator />
        </View>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
});
