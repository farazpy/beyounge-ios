import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Palette } from '../theme/colors';
import { LiveApi } from '../services/apiClient';
import { MusicTrack } from '../types/models';
import { withReadTimeout } from '../utils/withReadTimeout';
import { useToast } from '../state/ToastContext';

interface MusicPickerBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (track: MusicTrack) => void;
}

export function MusicPickerBottomSheet({
  visible,
  onClose,
  onSelect,
}: MusicPickerBottomSheetProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [tracksQuery, setTracksQuery] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchErrorQuery, setSearchErrorQuery] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const soundRef = useRef<AudioPlayer | null>(null);

  const stopAudio = () => {
    if (soundRef.current) {
      try {
        soundRef.current.pause();
        soundRef.current.remove();
      } catch {
        // ignore cleanup
      }
      soundRef.current = null;
    }
    setPlayingId(null);
  };

  useEffect(() => {
    if (!visible) {
      void stopAudio();
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      setLoading(true);
      setSearchErrorQuery(null);
      withReadTimeout(LiveApi.searchMusic(query.trim()))
        .then((items) => { if (active) { setTracks(items); setTracksQuery(query.trim()); setHasLoaded(true); } })
        .catch(() => { if (active) { setTracks([]); setSearchErrorQuery(query.trim()); } })
        .finally(() => { if (active) setLoading(false); });
    }, 300);
    return () => { active = false; clearTimeout(t); };
  }, [visible, query, attempt]);

  useEffect(() => {
    return () => {
      void stopAudio();
    };
  }, []);

  const togglePreview = (track: MusicTrack) => {
    if (playingId === track.id) {
      stopAudio();
      return;
    }
    stopAudio();
    if (!track.streamUrl) { showToast('Preview is unavailable for this track.', 'info'); return; }
    try {
      const player = createAudioPlayer(track.streamUrl);
      soundRef.current = player;
      player.play();
      setPlayingId(track.id);
    } catch {
      stopAudio();
      showToast('Could not play this preview.', 'error');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Add Workout Music (Audius)</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View
            style={[
              styles.searchRow,
              { backgroundColor: colors.background, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search trending workout tracks..."
              placeholderTextColor={colors.textTertiary}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>

          {searchErrorQuery === query.trim() && !loading ? (
            <Pressable accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)}><Text accessibilityLiveRegion="polite" style={{ color: colors.text, paddingVertical: 20, textAlign: 'center' }}>Could not load tracks. Tap to retry.</Text></Pressable>
          ) : loading || !hasLoaded || tracksQuery !== query.trim() ? (
            <ActivityIndicator accessibilityLabel="Loading tracks" size="large" color={Palette.purple} style={{ marginVertical: 30 }} />
          ) : (
            <FlatList
              data={tracksQuery === query.trim() ? tracks : []}
              keyExtractor={(item) => item.id}
              ListEmptyComponent={<Text style={{ color: colors.textSecondary, paddingVertical: 20, textAlign: 'center' }}>No tracks found.</Text>}
              renderItem={({ item }) => {
                const isPlaying = playingId === item.id;
                return (
                  <View style={[styles.trackRow, { borderColor: colors.border }]}>
                    {item.coverUrl ? (
                      <Image source={{ uri: item.coverUrl }} style={styles.cover} />
                    ) : (
                      <View style={[styles.cover, { backgroundColor: Palette.purple + '22', alignItems: 'center', justifyContent: 'center' }]}>
                        <Ionicons name="musical-notes" size={20} color={Palette.purple} />
                      </View>
                    )}
                    <View style={styles.info}>
                      <Text numberOfLines={1} style={[styles.trackTitle, { color: colors.text }]}>
                        {item.title}
                      </Text>
                      <Text numberOfLines={1} style={[styles.trackArtist, { color: colors.textSecondary }]}>
                        {item.artist}
                      </Text>
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={`${isPlaying ? 'Stop' : 'Play'} ${item.title} preview`} onPress={() => togglePreview(item)} style={styles.iconBtn}>
                      <Ionicons
                        name={isPlaying ? 'pause-circle' : 'play-circle'}
                        size={30}
                        color={Palette.purple}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Use ${item.title}`}
                      onPress={() => {
                        void stopAudio();
                        onSelect(item);
                        onClose();
                      }}
                      style={[styles.pickBtn, { backgroundColor: Palette.purple }]}
                    >
                      <Text style={styles.pickText}>Use</Text>
                    </Pressable>
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '72%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 17, fontWeight: '800' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14 },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cover: { width: 46, height: 46, borderRadius: 10 },
  info: { flex: 1 },
  trackTitle: { fontSize: 14, fontWeight: '700' },
  trackArtist: { fontSize: 12, marginTop: 2 },
  iconBtn: { padding: 4 },
  pickBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  pickText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
});
