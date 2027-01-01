import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colors, FilmPalettes } from '../../constants/Colors';
import type { FilmPalette } from '../../constants/Colors';
import { RoomLight } from './RoomLight';

interface Props {
  palette?: FilmPalette;
  /** Replaces the still light. */
  light?: ReactNode;
  children: ReactNode;
}

/** The dark room every screen takes place in. */
export function Room({ palette = FilmPalettes.drama, light, children }: Props) {
  return (
    <View style={styles.room}>
      {light ?? <RoomLight palette={palette} style={styles.stillLight} />}
      <SafeAreaView style={styles.content} edges={['top', 'bottom']}>
        {children}
      </SafeAreaView>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, backgroundColor: Colors.room },
  stillLight: { opacity: 0.6 },
  content: { flex: 1 },
});
