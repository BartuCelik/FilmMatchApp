import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';

const CARD_MAX_HEIGHT = 560;
const GHOST_ROOM = 24; // top padding of the stack so the farthest ghost's peek fits

/**
 * Measures the free area and draws the ghost cards behind the top one.
 * `children` receives the card style and returns the top card.
 */
export function CardStack({ remaining, children }) {
  // 0 until onLayout fires; nothing is drawn before that.
  const [stackHeight, setStackHeight] = useState(0);
  const height = stackHeight > 0 ? Math.min(CARD_MAX_HEIGHT, stackHeight - GHOST_ROOM) : 0;

  const ghost = (scale, peek, style) => (
    <View
      pointerEvents="none"
      style={[
        styles.card,
        styles.ghost,
        style,
        {
          height,
          transform: [{ translateY: -((height * (1 - scale)) / 2 + peek) }, { scale }],
        },
      ]}
    />
  );

  return (
    <View
      style={styles.stack}
      onLayout={(e) => setStackHeight(Math.round(e.nativeEvent.layout.height))}
    >
      {height > 0 ? (
        <>
          {remaining >= 3 ? ghost(0.88, 24, styles.ghostFar) : null}
          {remaining >= 2 ? ghost(0.94, 12, styles.ghostNear) : null}
          {/* Own layer: iOS would otherwise cut the turning card where it passes the ghosts. */}
          <View style={styles.top} collapsable={false}>
            {children([styles.card, { height }])}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    flex: 1,
    paddingTop: GHOST_ROOM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: { width: '100%', alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  ghost: { position: 'absolute', backgroundColor: Colors.surface2 },
  ghostNear: { opacity: 0.55 },
  ghostFar: { opacity: 0.3 },
});
