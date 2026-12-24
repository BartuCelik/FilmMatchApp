import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { AppText } from './AppText';
import { PrivacyLink } from './PrivacyLink';

// TMDB API terms require this exact notice wherever TMDB data is used.
const TMDB_NOTICE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

/** TMDB attribution + privacy policy link, shown on the home screen (#23). */
export function LegalFooter({ style }) {
  return (
    <View style={[styles.wrap, style]}>
      <AppText variant="caption" style={styles.notice}>
        {TMDB_NOTICE}
      </AppText>
      <PrivacyLink />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 4 },
  notice: { textAlign: 'center', color: Colors.placeholder },
});
