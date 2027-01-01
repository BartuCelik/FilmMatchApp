import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import type { StackCardStyleInterpolator, StackNavigationOptions } from '@react-navigation/stack';
import { Easing } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Colors } from '../constants/Colors';
import HomeScreen from '../screens/HomeScreen';
import JoinRoomCodeScreen from '../screens/JoinRoomCodeScreen';
import ModeSelectionScreen from '../screens/ModeSelectionScreen';
import SwipeScreen from '../screens/SwipeScreen';
import AiCurationQuestionsScreen from '../screens/AiCurationQuestionsScreen';
import NameScreen from '../screens/NameScreen';
import RoomEndedScreen from '../screens/RoomEndedScreen';
import type { RootStackParamList } from './types';

const Stack = createStackNavigator<RootStackParamList>();

const transitionSpec: StackNavigationOptions['transitionSpec'] = {
  open: {
    animation: 'timing',
    config: { duration: 650, easing: Easing.bezier(0.2, 0.8, 0.2, 1) },
  },
  close: { animation: 'timing', config: { duration: 260, easing: Easing.out(Easing.ease) } },
};

/** The old screen fades out growing slightly, then the new one rises into its place. */
const riseTransition: StackCardStyleInterpolator = ({ current, next }) => ({
  cardStyle: {
    opacity: next
      ? next.progress.interpolate({
          inputRange: [0, 0.4],
          outputRange: [1, 0],
          extrapolate: 'clamp',
        })
      : current.progress.interpolate({
          inputRange: [0, 0.4, 0.9],
          outputRange: [0, 0, 1],
          extrapolate: 'clamp',
        }),
    transform: [
      { translateY: current.progress.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) },
      {
        scale: next ? next.progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) : 1,
      },
    ],
  },
});

export default function AppNavigator() {
  const reduceMotion = useReducedMotion();
  return (
    <Stack.Navigator
      initialRouteName="Home"
      screenOptions={{
        // Screens draw their own header.
        headerShown: false,
        // `flex` keeps a long list inside the window in the browser, where the page does not scroll.
        cardStyle: { flex: 1, backgroundColor: Colors.room },
        animation: reduceMotion ? 'none' : 'default',
        transitionSpec,
        cardStyleInterpolator: riseTransition,
      }}
    >
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Name" component={NameScreen} />
      <Stack.Screen name="JoinRoomCode" component={JoinRoomCodeScreen} />
      {/* Leaving a room asks first, which the edge swipe would skip; it also drags film cards. */}
      <Stack.Group screenOptions={{ gestureEnabled: false }}>
        <Stack.Screen name="ModeSelection" component={ModeSelectionScreen} />
        <Stack.Screen name="AiCurationQuestions" component={AiCurationQuestionsScreen} />
        <Stack.Screen name="Swipe" component={SwipeScreen} />
      </Stack.Group>
      <Stack.Screen name="RoomEnded" component={RoomEndedScreen} />
    </Stack.Navigator>
  );
}
