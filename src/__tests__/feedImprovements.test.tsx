import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRecommendedFeed } from '../hooks/useRecommendedFeed';
import { storage } from '../services/storage';
import { youtubeService } from '../services/youtube';
import { VideoItem } from '../types/youtube';
import {
  appendUniqueVideos,
  dedupeVideos,
  sortVideosByPublishedDesc,
} from '../utils/feed';

function makeVideo(id: string, publishedAt = '2026-10-10T10:00:00Z'): VideoItem {
  return {
    id,
    title: `Vídeo ${id}`,
    thumbnail: `https://example.com/${id}.jpg`,
    channelId: 'UC_test',
    channelTitle: 'Canal Test',
    publishedAt,
  };
}

describe('Utilidades del feed', () => {
  it('dedupeVideos elimina duplicados por id conservando el primero', () => {
    const videos = [makeVideo('a'), makeVideo('b'), makeVideo('a')];
    expect(dedupeVideos(videos).map((v) => v.id)).toEqual(['a', 'b']);
  });

  it('sortVideosByPublishedDesc ordena de más reciente a más antiguo', () => {
    const videos = [
      makeVideo('viejo', '2026-10-01T10:00:00Z'),
      makeVideo('nuevo', '2026-10-12T10:00:00Z'),
      makeVideo('medio', '2026-10-05T10:00:00Z'),
    ];
    expect(sortVideosByPublishedDesc(videos).map((v) => v.id)).toEqual([
      'nuevo',
      'medio',
      'viejo',
    ]);
  });

  it('appendUniqueVideos añade sin duplicar ni reordenar lo ya mostrado', () => {
    const current = [makeVideo('a'), makeVideo('b')];
    const merged = appendUniqueVideos(current, [
      makeVideo('b'),
      makeVideo('c'),
    ]);
    expect(merged.map((v) => v.id)).toEqual(['a', 'b', 'c']);
    // Sin novedades devuelve la misma referencia (no re-renderiza la lista)
    expect(appendUniqueVideos(current, [makeVideo('a')])).toBe(current);
  });
});

describe('useRecommendedFeed: carga perezosa y paginación', () => {
  beforeEach(async () => {
    storage.resetMemoryCache();
    youtubeService.clearInFlightRequests();
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  it('con enabled=false no lanza ninguna petición hasta visitar la pestaña', async () => {
    const spy = jest
      .spyOn(youtubeService, 'getRecommendedVideos')
      .mockResolvedValue([makeVideo('rec_1')]);

    const { result, rerender } = await renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useRecommendedFeed([], [], enabled),
      { initialProps: { enabled: false } }
    );

    expect(spy).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);

    await act(async () => {
      rerender({ enabled: true });
    });

    await waitFor(() => {
      expect(result.current.videos.map((v) => v.id)).toEqual(['rec_1']);
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('loadMore añade la siguiente página sin duplicados y marca el fin', async () => {
    const spy = jest
      .spyOn(youtubeService, 'getRecommendedVideos')
      .mockImplementation(async (options) => {
        if (!options?.queryOffset) {
          return [makeVideo('rec_1'), makeVideo('rec_2')];
        }
        if (options.queryOffset === 1) {
          // La fuente devuelve uno repetido y uno nuevo
          return [makeVideo('rec_2'), makeVideo('rec_3')];
        }
        return [];
      });

    const { result } = await renderHook(() => useRecommendedFeed([], []));

    await waitFor(() => {
      expect(result.current.videos).toHaveLength(2);
    });
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.videos.map((v) => v.id)).toEqual([
      'rec_1',
      'rec_2',
      'rec_3',
    ]);
    // La segunda página excluyó los IDs ya mostrados
    expect(spy.mock.calls[1][0]?.excludeIds).toEqual(['rec_1', 'rec_2']);
    expect(spy.mock.calls[1][0]?.queryOffset).toBe(1);

    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.hasMore).toBe(false);
    expect(result.current.videos).toHaveLength(3);
  });
});
