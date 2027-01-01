import React from 'react';
import { Platform } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { SceneColors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';

const SCREEN_BOTTOM = 'V250 Q322 254 318 254 H72 Q68 254 68 250Z';

/** Two people on a sofa, lit by the film they are watching. */
export function HomeScene({ width, height }: { width: number; height: number }) {
  const { t } = useI18n();
  const [wallNear, wallFar, wallEdge] = SceneColors.wall;
  const [filmTop, filmMiddle, filmBottom] = SceneColors.film;
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 390 470"
      preserveAspectRatio="xMidYMax slice"
      // On web react-native-svg passes this to the DOM, where React rejects a boolean.
      accessible={Platform.OS === 'web' ? undefined : true}
      accessibilityRole="image"
      accessibilityLabel={t('home_scene')}
    >
      <Defs>
        <RadialGradient id="wall" cx="50%" cy="42%" rx="62%" ry="62%">
          <Stop offset="0" stopColor={wallNear} />
          <Stop offset="0.55" stopColor={wallFar} />
          <Stop offset="1" stopColor={wallEdge} />
        </RadialGradient>
        <LinearGradient id="film" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={filmTop} />
          <Stop offset="0.5" stopColor={filmMiddle} />
          <Stop offset="1" stopColor={filmBottom} />
        </LinearGradient>
      </Defs>

      <Rect width="390" height="470" fill="url(#wall)" />
      <Rect x="62" y="104" width="266" height="156" rx="8" fill={SceneColors.frame} />
      <Rect x="68" y="110" width="254" height="144" rx="4" fill="url(#film)" />
      <Circle cx="246" cy="176" r="26" fill={SceneColors.sun} />
      <Path d={`M68 216 Q130 186 190 210 T322 200 ${SCREEN_BOTTOM}`} fill={SceneColors.hillFar} />
      <Path d={`M68 236 Q160 216 322 234 ${SCREEN_BOTTOM}`} fill={SceneColors.hillNear} />
      <Path d="M84 262H306L318 270H72ZM40 300H350V306H40Z" fill={SceneColors.shelf} />

      <Path d="M26 470V366Q26 344 48 344H342Q364 344 364 366V470Z" fill={SceneColors.sofa} />
      <Path
        d="M26 366Q26 344 48 344H342Q364 344 364 366V372Q364 352 342 352H48Q26 352 26 372Z"
        fill={SceneColors.sofaEdge}
      />
      <G fill={SceneColors.people}>
        <Circle cx="152" cy="312" r="30" />
        <Path d="M104 402Q104 344 152 344Q200 344 200 402Z" />
        <Circle cx="222" cy="318" r="28" />
        <Path d="M194 320Q190 284 224 286Q256 288 251 330Q250 350 256 356H190Q196 346 194 320Z" />
        <Path d="M178 402Q178 350 224 350Q270 350 270 402Z" />
      </G>
      <Path
        d="M124 302Q130 281 152 281Q172 281 179 299M198 302Q204 285 224 285Q244 286 250 304"
        fill="none"
        stroke={SceneColors.rimLight}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
      <Path
        d="M8 470V390Q8 374 26 374Q46 374 46 392V470ZM344 470V392Q344 374 364 374Q382 374 382 390V470Z"
        fill={SceneColors.armrest}
      />
    </Svg>
  );
}
