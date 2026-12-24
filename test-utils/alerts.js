import { act } from '@testing-library/react-native';
import { Alert } from 'react-native';

/** Presses a button of the last system alert; needs `jest.spyOn(Alert, 'alert')`. */
export const pressInAlert = (label) => {
  const [, , buttons] = Alert.alert.mock.calls.at(-1);
  return act(async () => buttons.find(({ text }) => text === label).onPress?.());
};
