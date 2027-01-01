import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Colors } from '../../constants/Colors';
import { AppText } from './AppText';
import { PrivacyLink } from './PrivacyLink';

// TMDB API terms require this exact notice wherever TMDB data is used.
const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

interface Props {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** TMDB attribution + privacy policy link, shown on the home screen (#23). `children` follow the link. */
export function LegalFooter({ style, children }: Props) {
  return (
    <View style={[styles.wrap, style]}>
      <AppText variant="caption" style={styles.notice}>
        {TMDB_NOTICE}
      </AppText>
      <View style={styles.links}>
        <PrivacyLink />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
  notice: { textAlign: 'center', color: Colors.placeholder },
});
