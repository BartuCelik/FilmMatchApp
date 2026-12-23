import React from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { CardBack } from './CardBack';
import { Poster } from './Poster';
import { SWIPE_THRESHOLD } from './swipeGesture';
import { useCardFlip } from './useCardFlip';

const follow = (pan, inputRange, outputRange) =>
  pan.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

/** Glows and stamps that show which way the card is being dragged. */
function SwipeFeedback({ pan }) {
  const { t } = useI18n();
  const likeGlow = { opacity: follow(pan, [0, 80, 180], [0, 0.2, 0.45]) };
  const nopeGlow = { opacity: follow(pan, [-180, -80, 0], [0.45, 0.2, 0]) };
  // Stamps fade in with the drag and are fully opaque by the swipe threshold.
  const likeStamp = {
    opacity: follow(pan, [16, SWIPE_THRESHOLD], [0, 1]),
    transform: [{ rotate: '-14deg' }, { scale: follow(pan, [0, SWIPE_THRESHOLD], [1.25, 1]) }],
  };
  const nopeStamp = {
    opacity: follow(pan, [-SWIPE_THRESHOLD, -16], [1, 0]),
    transform: [{ rotate: '14deg' }, { scale: follow(pan, [-SWIPE_THRESHOLD, 0], [1, 1.25]) }],
  };

  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.likeGlow, likeGlow]}
      />
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.nopeGlow, nopeGlow]}
      />
      <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampLike, likeStamp]}>
        <Text style={[styles.stampText, styles.stampLikeText]}>{t('swipe_stamp_like')}</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampNope, nopeStamp]}>
        <Text style={[styles.stampText, styles.stampNopeText]}>{t('swipe_stamp_nope')}</Text>
      </Animated.View>
    </>
  );
}

function MovieTag({ movie, ownSource }) {
  const { t } = useI18n();
  let label = null;
  let isRating = false;
  if (movie.source === 'common') label = t('swipe_tag_common');
  else if (movie.source === 'userA' || movie.source === 'userB') {
    label = t(movie.source === ownSource ? 'swipe_tag_mine' : 'swipe_tag_partner');
  } else if (movie.score > 0) {
    label = `★ ${movie.score.toFixed(1)}`;
    isRating = true;
  }
  if (!label) return null;
  return (
    <View style={[styles.tagPill, isRating && styles.ratingPill]}>
      <Text style={[styles.tagText, isRating && styles.ratingText]}>{label}</Text>
    </View>
  );
}

function CardFront({ movie, providers, ownSource, onPress }) {
  const { t } = useI18n();
  const description = movie.reason || movie.overview || t('swipe_no_overview');
  return (
    <Pressable
      style={styles.face}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${movie.title}. ${description}`}
      accessibilityHint={t('swipe_flip_hint')}
    >
      <Poster movie={movie} style={styles.poster} />
      <Ionicons
        name="information-circle-outline"
        size={26}
        color={Colors.textPrimary}
        style={styles.flipIcon}
      />
      <LinearGradient colors={['transparent', 'rgba(23,14,16,0.95)']} style={styles.meta}>
        <Text style={styles.title} numberOfLines={1}>
          {movie.title}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {description}
        </Text>
        <View style={styles.tagRow}>
          <MovieTag movie={movie} ownSource={ownSource} />
        </View>
        <View style={styles.providersRow}>
          {providers.slice(0, 2).map((provider) => (
            <View key={provider.id} style={styles.providerBubble}>
              <Image
                source={{ uri: provider.logo }}
                style={styles.providerLogo}
                resizeMode="cover"
              />
            </View>
          ))}
          {providers.length > 2 ? (
            <View style={styles.providerPlus}>
              <Text style={styles.providerPlusText}>+{providers.length - 2}</Text>
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </Pressable>
  );
}

/**
 * The film on top of the deck; a tap turns it over. `ownSource` says which of userA/userB this
 * user is. Give it a key per film, so the next one starts on its front.
 */
export function SwipeCard({ movie, style, gesture, providers, ownSource }) {
  const { flipped, flip, rotateY } = useCardFlip();
  const { pan, panHandlers } = gesture;
  const dragStyle = {
    transform: [
      { perspective: 1000 },
      { translateX: pan },
      { rotateZ: follow(pan, [-240, 0, 240], ['-12deg', '0deg', '12deg']) },
      { rotateY },
    ],
  };

  return (
    <Animated.View style={[style, dragStyle]} {...panHandlers}>
      {flipped ? (
        <CardBack movie={movie} providers={providers} onPress={flip} />
      ) : (
        <CardFront movie={movie} providers={providers} ownSource={ownSource} onPress={flip} />
      )}
      <SwipeFeedback pan={pan} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  face: { flex: 1 },
  flipIcon: { position: 'absolute', top: 14, right: 14 },
  poster: { width: '100%', flex: 1 },
  likeGlow: { backgroundColor: 'rgba(34, 197, 94, 0.35)' },
  nopeGlow: { backgroundColor: 'rgba(248, 113, 113, 0.35)' },
  stamp: {
    position: 'absolute',
    top: 34,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(23,14,16,0.35)',
  },
  stampLike: { left: 22, borderColor: Colors.matchBright },
  stampNope: { right: 22, borderColor: Colors.accent },
  stampText: { fontSize: 34, fontWeight: '900', letterSpacing: 2 },
  stampLikeText: { color: Colors.matchBright },
  stampNopeText: { color: Colors.accent },
  meta: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  title: { color: Colors.textPrimary, fontSize: 30, fontFamily: Fonts.display },
  description: { color: Colors.textSecondary, fontSize: 15, lineHeight: 20, marginTop: 4 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tagPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(23,14,16,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  tagText: { color: Colors.textPrimary, fontSize: 12, fontWeight: '600' },
  ratingPill: { backgroundColor: Colors.gold, borderColor: Colors.gold },
  ratingText: { color: Colors.background, fontWeight: '700' },
  providersRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  providerBubble: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerLogo: { width: 20, height: 20, borderRadius: 10 },
  providerPlus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerPlusText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    marginTop: -1,
  },
});
