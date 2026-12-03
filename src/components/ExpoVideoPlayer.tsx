import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useVideoPlayer, VideoContentFit, VideoView } from 'expo-video';

interface ExpoVideoPlayerProps {
  uri: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: VideoContentFit;
  nativeControls?: boolean;
  shouldPlay?: boolean;
  isLooping?: boolean;
  isMuted?: boolean;
}

export function ExpoVideoPlayer({
  uri,
  style,
  contentFit = 'cover',
  nativeControls = true,
  shouldPlay = false,
  isLooping = false,
  isMuted = false,
}: ExpoVideoPlayerProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = isLooping;
    p.muted = isMuted;
    if (shouldPlay) p.play();
  });

  useEffect(() => {
    player.muted = isMuted;
  }, [player, isMuted]);

  useEffect(() => {
    player.loop = isLooping;
  }, [player, isLooping]);

  useEffect(() => {
    if (shouldPlay) {
      player.play();
    } else {
      player.pause();
    }
  }, [player, shouldPlay]);

  return (
    <VideoView
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls={nativeControls}
    />
  );
}
