import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';

export function DetailModal({ visible, movie, onClose }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.detailCard}>
          <Text style={styles.title}>{movie?.title || ''}</Text>
          {movie?.reason ? <Text style={styles.body}>{movie.reason}</Text> : null}
          <Text style={styles.body}>{movie?.overview || t('swipe_no_overview')}</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>{t('swipe_close')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export function ProvidersModal({ visible, providers, onClose }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* Takes the press, so only a tap outside the card closes the modal. */}
        <Pressable style={styles.providersCard} onPress={() => {}}>
          <Text style={styles.title}>{t('swipe_providers')}</Text>
          <View style={styles.grid}>
            {providers.map((provider) => (
              <View key={provider.id} style={styles.gridItem}>
                <View style={styles.logoBubble}>
                  <Image source={{ uri: provider.logo }} style={styles.logo} />
                </View>
                <Text style={styles.providerName} numberOfLines={1}>
                  {provider.name}
                </Text>
              </View>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: { color: Colors.textPrimary, fontSize: 22, fontFamily: Fonts.display },
  detailCard: {
    width: '100%',
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
  },
  body: { color: Colors.textSecondary, fontSize: 15, marginTop: 10, lineHeight: 22 },
  closeButton: {
    marginTop: 16,
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.surface2,
  },
  closeText: { color: Colors.textPrimary, fontWeight: '600' },
  providersCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: 'rgba(35,21,24,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 18,
  },
  grid: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridItem: { width: 72, alignItems: 'center' },
  logoBubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: { width: 30, height: 30, borderRadius: 15 },
  providerName: { marginTop: 6, color: Colors.textSecondary, fontSize: 11, textAlign: 'center' },
});
