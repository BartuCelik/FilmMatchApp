import React from 'react';
import { useFonts } from 'expo-font';
import { BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed/800ExtraBold';
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium';
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold';
import { HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk/700Bold';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Colors } from './src/constants/Colors';
import { AppPreferencesProvider } from './src/context/AppPreferencesContext';
import AppNavigator from './src/navigation/AppNavigator';

// The room shows between two screens while one replaces the other.
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: Colors.room } };

export default function App() {
  const [loaded, error] = useFonts({
    BarlowCondensed_800ExtraBold,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
  });
  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppPreferencesProvider>
          <NavigationContainer theme={theme}>
            <AppNavigator />
          </NavigationContainer>
        </AppPreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
