import type { Timestamp } from 'firebase/firestore';
import type { CurationResponse } from './curation';
import type { PoolFilm } from './film';

export type SessionStatus = 'waiting_for_partner' | 'active' | 'completed';

/** What the two people swipe; 'ai' is "Pick for Us". */
export type SessionMode = 'ai' | 'movie' | 'tv' | 'cinema';

/** error: can be tried again; failed: no attempts left; limit: the AI is used up for today. */
export type AiStatus = 'idle' | 'generating' | 'ready' | 'error' | 'failed' | 'limit';

/**
 * A room, stored in Firestore as sessions/{id}. Optional fields are written later than the room
 * itself, or are missing in rooms of older versions. Server times are null until confirmed.
 */
export interface Session {
  code: string;
  hostId: string;
  /** User ids, the host first. */
  participants: string[];
  sessionStatus: SessionStatus;
  isDisbanded?: boolean;
  createdAt: Timestamp | null;
  expiresAt?: Timestamp;
  /** By user id. */
  avatars: Record<string, string>;
  /** Country (ISO 3166) the platforms and cinemas are for. */
  region?: string;
  /** TMDB provider ids. */
  platforms?: number[];
  selectedMode?: SessionMode;
  /** The room of the next round. */
  nextSessionId?: string;

  /** By user id. */
  curationResponses?: Record<string, CurationResponse>;
  aiStatus: AiStatus;
  aiAttempts?: number;
  aiStartedAt?: Timestamp | null;
  aiGeneratorId?: string;
  moviePool?: PoolFilm[];
  aiMoviePoolGeneratedAt?: Timestamp | null;
}
