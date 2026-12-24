import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DeckCard } from './DeckCard';

const MAX_WIDTH = 420;
const MAX_HEIGHT = 640;
/** Room above the top card for the edges of the two behind it. */
const STACK_EDGE = 32;
/** Two cards may still be flying off; the third one behind fades in during a drag. */
const KEEP_BEFORE = 2;
const DRAW_AFTER = 3;

export function Deck({ movies, currentIndex, exits, deck, ownSource, onSwipe }) {
  const [area, setArea] = useState(null);
  const size = area && {
    width: Math.min(area.width, MAX_WIDTH),
    height: Math.min(area.height - STACK_EDGE, MAX_HEIGHT),
  };
  const first = Math.max(0, currentIndex - KEEP_BEFORE);

  return (
    <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
      {size
        ? movies
            .slice(first, currentIndex + DRAW_AFTER + 1)
            .map((movie, i) => (
              <DeckCard
                key={movie.id}
                movie={movie}
                position={first + i}
                isTop={first + i === currentIndex}
                exit={exits[first + i] ?? null}
                size={size}
                deck={deck}
                ownSource={ownSource}
                onSwipe={onSwipe}
              />
            ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({ area: { flex: 1, alignItems: 'center' } });
