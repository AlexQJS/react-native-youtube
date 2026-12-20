import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { VideoCard } from '../components/VideoCard';
import { VideoItem } from '../types/youtube';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

describe('VideoCard channel avatar', () => {
  const baseVideo: VideoItem = {
    id: 'test_vid_avatar',
    title: 'Test Video Title',
    thumbnail: 'https://example.com/thumb.jpg',
    channelId: 'UC_test',
    channelTitle: 'Test Channel',
    publishedAt: '2026-10-18T10:00:00Z',
  };

  it('muestra la foto de perfil del canal junto a su nombre', async () => {
    const { getByTestId, getByText, queryByTestId } = await render(
      <VideoCard
        video={{
          ...baseVideo,
          channelThumbnail: 'https://example.com/channel-avatar.jpg',
        }}
        onPress={jest.fn()}
      />
    );

    const avatar = getByTestId('video-channel-avatar-test_vid_avatar');
    expect(avatar.props.source).toEqual({
      uri: 'https://example.com/channel-avatar.jpg',
    });
    expect(getByText('Test Channel')).toBeTruthy();
    expect(
      queryByTestId('video-channel-avatar-fallback-test_vid_avatar')
    ).toBeNull();
  });

  it('muestra la inicial del canal si el vídeo no trae foto de perfil', async () => {
    const { getByTestId, queryByTestId } = await render(
      <VideoCard video={baseVideo} onPress={jest.fn()} />
    );

    expect(
      getByTestId('video-channel-avatar-fallback-test_vid_avatar')
    ).toBeTruthy();
    expect(queryByTestId('video-channel-avatar-test_vid_avatar')).toBeNull();
  });

  it('pulsar la foto o el nombre del canal sigue abriendo el canal', async () => {
    const handleVideoPress = jest.fn();
    const handleChannelPress = jest.fn();
    const { getByTestId } = await render(
      <VideoCard
        video={{
          ...baseVideo,
          channelThumbnail: 'https://example.com/channel-avatar.jpg',
        }}
        onPress={handleVideoPress}
        onPressChannel={handleChannelPress}
      />
    );

    fireEvent.press(getByTestId('video-channel-pressable-test_vid_avatar'));

    expect(handleChannelPress).toHaveBeenCalledTimes(1);
    expect(handleChannelPress).toHaveBeenCalledWith('UC_test', 'Test Channel');
    expect(handleVideoPress).not.toHaveBeenCalled();
  });
});
