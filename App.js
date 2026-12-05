import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { ThemeProvider, useTheme, APP_FONTS } from './src/theme';

function ThemedStatusBar() {
  const theme = useTheme();
  return <StatusBar style={theme.statusBar} backgroundColor={theme.colors.bg} />;
}

export default function App() {
  // Fonts are bundled locally, so this resolves almost immediately. If loading
  // fails we still render, falling back to the system font.
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider fontsReady={!!fontsLoaded}>
      <AuthProvider>
        <ThemedStatusBar />
        <AppNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}
