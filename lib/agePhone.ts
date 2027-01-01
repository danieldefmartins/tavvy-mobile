import { AppState, Keyboard } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { AgePhone, createAgeSignal } from './ageSignal';

// Web and older builds have no phone part (modules/age-signal): then nothing ever happens.
const signal = createAgeSignal(requireOptionalNativeModule<AgePhone>('AgeSignal'), AsyncStorage);
const inFront = () => AppState.currentState === 'active' && !Keyboard.isVisible();

/** Once per start, only while the home page is in front. The phone part itself refuses when another window is open. */
export function startAgeSignal(onHome: () => boolean) { void signal.start(() => inFront() && onHome()); }
/** When somebody taps "Create account" or a Google/Apple button. */
export function isTooYoungForAccount() { Keyboard.dismiss(); return signal.under13(inFront); }
