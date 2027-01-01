import { useState } from 'react';
import type { TranslationKey } from '../../i18n/strings';
import type { CurationAnswers } from '../../models/curation';
import { updateCurationResponses } from '../../services/curationService';
import { errorKey } from '../../services/errors';

const EMPTY_ANSWERS: CurationAnswers = {
  vibes: [],
  moodText: '',
  taste: null,
  favoriteFilm: '',
  redLines: [],
  redLinesText: '',
};

interface Options {
  sessionId: string | undefined;
  userId: string | null;
}

/**
 * The answers of this person until they are saved. The screen holds them, not the questions: the
 * room shows an answer before the server has accepted it, and the questions return if it does not.
 */
export function useCurationAnswers({ sessionId, userId }: Options) {
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitErrorKey, setSubmitErrorKey] = useState<TranslationKey | null>(null);

  const changeAnswers = (changes: Partial<CurationAnswers>) =>
    setAnswers((prev) => ({ ...prev, ...changes }));

  const submit = async () => {
    if (!sessionId || !userId) {
      setSubmitErrorKey('curation_save_failed');
      return;
    }
    setSubmitErrorKey(null);
    setSubmitting(true);
    try {
      await updateCurationResponses(sessionId, userId, {
        ...answers,
        moodText: answers.moodText.trim(),
        favoriteFilm: answers.favoriteFilm.trim(),
        redLinesText: answers.redLinesText.trim(),
      });
      setSubmitted(true);
    } catch (e) {
      setSubmitErrorKey(errorKey(e, 'curation_save_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return { answers, changeAnswers, submit, submitting, submitted, submitErrorKey };
}
