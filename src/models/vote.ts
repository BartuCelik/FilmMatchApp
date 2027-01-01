/** Which way a card leaves the deck: right is a like. */
export type SwipeDirection = 'left' | 'right';

export type Vote = 'like' | 'dislike';

/** The votes of each person: user id, then film id. */
export type VotesByUser = Record<string, Record<string, Vote>>;
