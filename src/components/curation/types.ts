import type { TranslationKey } from '../../i18n/strings';
import type { CurationAnswers } from '../../models/curation';
import type { SessionMode } from '../../models/session';

/** What each question gets. */
export interface StepProps {
  answers: CurationAnswers;
  onChange: (changes: Partial<CurationAnswers>) => void;
}

/** An answer to tap. */
export interface SignalOption {
  /** What the AI receives: the wording of the Worker prompt, whatever the app language. */
  signal: string;
  labelKey: TranslationKey;
}

/** For the screens that offer the modes without the AI. */
export interface SwitchModeProps {
  switchingMode: boolean;
  onSwitchMode: (mode: Exclude<SessionMode, 'ai'>) => void;
}
