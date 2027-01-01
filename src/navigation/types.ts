import type { StackNavigationProp, StackScreenProps } from '@react-navigation/stack';

/** The screens and what each one is opened with. */
export type RootStackParamList = {
  Home: undefined;
  Name: { next: 'create' | 'join' };
  JoinRoomCode: undefined;
  ModeSelection: { nextRound: true } | undefined;
  AiCurationQuestions: undefined;
  Swipe: undefined;
  /** `missing`: the room no longer exists. `isHost`: whether this person created it. */
  RoomEnded: { reason: 'ended' | 'missing'; isHost: boolean };
};

export type RootNavigation = StackNavigationProp<RootStackParamList>;

export type ScreenProps<Name extends keyof RootStackParamList> = StackScreenProps<
  RootStackParamList,
  Name
>;
