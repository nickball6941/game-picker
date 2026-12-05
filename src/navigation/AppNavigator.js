import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useMemo } from 'react';
import { NavigationContainer, DarkTheme as NavDarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme';

import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import GamePoolScreen from '../screens/GamePoolScreen';
import SessionScreen from '../screens/SessionScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SettingsScreen from '../screens/SettingsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  Home: ['planet', 'planet-outline'],
  Games: ['game-controller', 'game-controller-outline'],
  Profile: ['person-circle', 'person-circle-outline'],
  Settings: ['settings', 'settings-outline'],
};

function TabIcon({ routeName, focused, color, size }) {
  const t = useTheme();
  const [on, off] = TAB_ICONS[routeName] || ['ellipse', 'ellipse-outline'];
  return (
    <View style={focused && t.effects.glow ? t.shadows.glow(color, 0.6) : null}>
      <Ionicons name={focused ? on : off} size={size} color={color} />
    </View>
  );
}

function useHeaderOptions() {
  const t = useTheme();
  return useMemo(
    () => ({
      headerStyle: { backgroundColor: t.colors.bg },
      headerShadowVisible: false,
      headerTintColor: t.colors.text,
      headerTitleStyle: {
        fontFamily: t.fonts.heading,
        fontSize: t.effects.glow ? 17 : 18,
        color: t.colors.text,
        ...(t.fonts.heading ? null : { fontWeight: '700' }),
      },
    }),
    [t]
  );
}

function MainTabs() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const header = useHeaderOptions();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...header,
        tabBarStyle: {
          backgroundColor: t.colors.tabBar,
          borderTopColor: t.colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          // Clear the Android gesture bar / iOS home indicator.
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: 8 + insets.bottom,
        },
        tabBarLabelStyle: {
          fontFamily: t.fonts.bodySemi,
          fontSize: t.effects.glow ? 12 : 11,
          letterSpacing: t.effects.glow ? 0.8 : 0,
        },
        tabBarActiveTintColor: t.colors.primary,
        tabBarInactiveTintColor: t.colors.tabInactive,
        tabBarIcon: ({ focused, color, size }) => (
          <TabIcon routeName={route.name} focused={focused} color={color} size={size} />
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Lobby' }} />
      <Tab.Screen name="Games" component={GamePoolScreen} options={{ title: 'Game Pool' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();
  const t = useTheme();
  const header = useHeaderOptions();

  // react-navigation theme follows the app theme (backgrounds, cards, borders).
  const navTheme = useMemo(
    () => ({
      ...NavDarkTheme,
      dark: t.dark,
      colors: {
        ...NavDarkTheme.colors,
        primary: t.colors.primary,
        background: t.colors.bg,
        card: t.colors.bg,
        text: t.colors.text,
        border: t.colors.border,
        notification: t.colors.secondary,
      },
    }),
    [t]
  );

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.bg }}>
        <ActivityIndicator size="large" color={t.colors.primary} />
        <Text style={{ color: t.colors.textSecondary, marginTop: 16, fontFamily: t.fonts.bodySemi }}>Loading...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={header}>
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="Session" component={SessionScreen} options={{ title: 'Game Session' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
