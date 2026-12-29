import type { Timestamp } from 'firebase/firestore';

/** How well-known the films should be. */
export type Taste = 'popular' | 'mixed' | 'arthouse';

/** One person's answers for "Pick for Us". `vibes` and `redLines` are English, for the AI. */
export interface CurationAnswers {
  vibes: string[];
  moodText: string;
  taste: Taste | null;
  favoriteFilm: string;
  redLines: string[];
  redLinesText: string;
}

/** The answers as the room stores them. */
export interface CurationResponse extends CurationAnswers {
  /** Null until the server has confirmed the write. */
  submittedAt: Timestamp | null;
}
