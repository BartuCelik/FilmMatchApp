import { useEffect, useEffectEvent, useState } from 'react';
import { saveSignOfLife } from '../../services/voteService';

const BEAT_MS = 20000;
/** A single beat can get lost on a slow connection. */
const MISSED_BEATS = 3;

/**
 * Regularly tells the partner that this phone is still here, and says whether the partner has gone
 * quiet. Beats are counted instead of comparing times, because the clocks of two phones differ and
 * timers stand still while the app is in the background.
 */
export function usePartnerAway({ sessionId, userId, expiresAt, partnerSeenAt, synced }) {
  const [quiet, setQuiet] = useState({ seenAt: null, beats: 0 });

  const beat = useEffectEvent(() => {
    // Without a connection nothing arrives from the partner either, and beats would only pile up.
    if (!synced) return;
    saveSignOfLife({ sessionId, userId, expiresAt }).catch(() => {});
    setQuiet((prev) => ({
      seenAt: partnerSeenAt,
      beats: prev.seenAt === partnerSeenAt ? prev.beats + 1 : 1,
    }));
  });

  useEffect(() => {
    if (!sessionId || !userId) return undefined;
    const timer = setInterval(() => beat(), BEAT_MS);
    return () => clearInterval(timer);
  }, [sessionId, userId]);

  return quiet.seenAt === partnerSeenAt && quiet.beats >= MISSED_BEATS;
}
