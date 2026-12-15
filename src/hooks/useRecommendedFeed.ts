import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { storage } from '../services/storage';
import { youtubeService } from '../services/youtube';
import {
  FavoriteChannel,
  VideoItem,
  WatchHistoryItem,
  YouTubeAppError,
} from '../types/youtube';
import { appendUniqueVideos, dedupeVideos } from '../utils/feed';

export interface UseRecommendedFeedReturn {
  videos: VideoItem[];
  loading: boolean;
  refreshing: boolean;
  /** Cargando la siguiente página de recomendados */
  loadingMore: boolean;
  /** Quedan más recomendados por traer con loadMore */
  hasMore: boolean;
  error: YouTubeAppError | null;
  isOfflineData: boolean;
  lastUpdatedAt: number | null;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
}

/**
 * Hook to manage the Recommended "Feed" tab:
 * - Recommends videos tailored to user's favorite channels and watch history.
 * - Falls back to trending/popular YouTube content when no history/favorites exist.
 * - Utilizes local cache to prevent redundant network requests.
 * - Supports pull-to-refresh and pagination via loadMore (excluye los IDs
 *   ya mostrados y rota las consultas, sin duplicados ni reordenar la lista).
 * - Displays cached data with isOfflineData flag on network failures.
 * - `enabled` permite no cargar nada hasta que la pestaña se visita por
 *   primera vez; antes se lanzaban 4 búsquedas al abrir el feed aunque
 *   el usuario nunca entrara en esta pestaña.
 * - Los cambios de historial por ver un vídeo no relanzan la carga ni
 *   reordenan la lista bajo los pies del usuario; solo lo hacen los
 *   cambios de favoritos o un refresh manual.
 */
export function useRecommendedFeed(
  favorites: FavoriteChannel[] = [],
  history: WatchHistoryItem[] = [],
  enabled = true
): UseRecommendedFeedReturn {
  const favSignature = useMemo(
    () =>
      favorites
        .slice(0, 3)
        .map((f) => f.id)
        .sort()
        .join(','),
    [favorites]
  );
  const signature = useMemo(() => {
    const histPart = history
      .slice(0, 3)
      .map((h) => h.video.id)
      .sort()
      .join(',');
    return `${favSignature}|${histPart}`;
  }, [favSignature, history]);

  const initialSyncCache = useMemo(
    () => storage.getSyncRecommendedFeedCache(signature),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const hasInitialReadyCache = Boolean(
    initialSyncCache &&
      initialSyncCache.videos.length > 0 &&
      !initialSyncCache.isStale
  );

  const [videos, setVideos] = useState<VideoItem[]>(
    () => initialSyncCache?.videos ?? []
  );
  const [loading, setLoading] = useState<boolean>(() => !hasInitialReadyCache);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [error, setError] = useState<YouTubeAppError | null>(null);
  const [isOfflineData, setIsOfflineData] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(
    () => initialSyncCache?.updatedAt ?? null
  );

  const favoritesRef = useRef<FavoriteChannel[]>(favorites);
  favoritesRef.current = favorites;
  const historyRef = useRef<WatchHistoryItem[]>(history);
  historyRef.current = history;
  const videosRef = useRef<VideoItem[]>(videos);
  videosRef.current = videos;
  const signatureRef = useRef(signature);
  signatureRef.current = signature;

  const lastLoadedFavSignatureRef = useRef<string | null>(
    hasInitialReadyCache ? favSignature : null
  );
  const pageRef = useRef(0);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
    };
  }, []);

  const fetchRecommended = useCallback(
    async (forceRefresh = false) => {
      const generation = ++generationRef.current;
      const isCurrent = () =>
        mountedRef.current && generationRef.current === generation;
      const currentSignature = signatureRef.current;

      if (forceRefresh) {
        setRefreshing(true);
      } else if (lastLoadedFavSignatureRef.current !== favSignature) {
        setLoading(true);
      }

      setError(null);
      pageRef.current = 0;
      setHasMore(true);

      // 1. Check local cache first
      const cached = await storage.getRecommendedFeedCache(currentSignature);
      if (!isCurrent()) {
        return;
      }
      if (cached && cached.videos.length > 0 && !forceRefresh) {
        setVideos(dedupeVideos(cached.videos));
        setLastUpdatedAt(cached.updatedAt);

        if (!cached.isStale) {
          setIsOfflineData(false);
          setLoading(false);
          setRefreshing(false);
          lastLoadedFavSignatureRef.current = favSignature;
          return;
        }
      }

      // 2. Fetch fresh recommendations from YouTube service
      try {
        const freshVideos = await youtubeService.getRecommendedVideos({
          favorites: favoritesRef.current,
          history: historyRef.current,
        });
        if (!isCurrent()) {
          return;
        }

        setVideos(dedupeVideos(freshVideos));
        setIsOfflineData(false);
        const now = Date.now();
        setLastUpdatedAt(now);
        lastLoadedFavSignatureRef.current = favSignature;

        await storage.saveRecommendedFeedCache(freshVideos, currentSignature);
        await storage.saveCachedVideos(freshVideos);
      } catch (err) {
        if (!isCurrent()) {
          return;
        }
        const appError =
          err instanceof YouTubeAppError
            ? err
            : new YouTubeAppError(
                'No se pudieron cargar los vídeos recomendados.',
                'UNKNOWN_ERROR',
                true
              );

        if (cached && cached.videos.length > 0) {
          setVideos(dedupeVideos(cached.videos));
          setLastUpdatedAt(cached.updatedAt);
          setIsOfflineData(true);
          if (appError.code !== 'NETWORK_ERROR') {
            setError(appError);
          }
        } else {
          setError(appError);
          if (appError.code === 'NETWORK_ERROR') {
            setIsOfflineData(true);
          }
        }
      } finally {
        if (isCurrent()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [favSignature]
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    // Solo recargar automáticamente la primera vez o si cambian los
    // favoritos; el historial cambia al ver vídeos y no debe relanzar
    // la carga ni reordenar la lista.
    if (lastLoadedFavSignatureRef.current === favSignature) {
      setLoading(false);
      return;
    }
    fetchRecommended(false);
  }, [enabled, favSignature, fetchRecommended]);

  const refresh = useCallback(async () => {
    await fetchRecommended(true);
  }, [fetchRecommended]);

  const loadMore = useCallback(async () => {
    if (loadingMore || refreshing || !hasMore) {
      return;
    }
    const generation = generationRef.current;
    const isCurrent = () =>
      mountedRef.current && generationRef.current === generation;

    setLoadingMore(true);
    try {
      const nextPage = pageRef.current + 1;
      const moreVideos = await youtubeService.getRecommendedVideos({
        favorites: favoritesRef.current,
        history: historyRef.current,
        excludeIds: videosRef.current.map((video) => video.id),
        queryOffset: nextPage,
      });
      if (!isCurrent()) {
        return;
      }
      pageRef.current = nextPage;

      const merged = appendUniqueVideos(videosRef.current, moreVideos);
      if (merged === videosRef.current || moreVideos.length === 0) {
        // La fuente ya no devuelve vídeos nuevos: fin del feed.
        setHasMore(false);
      } else {
        setVideos(merged);
      }
    } catch {
      // Un fallo paginando no debe tumbar la lista ya cargada;
      // se marca fin para no reintentar en bucle al hacer scroll.
      if (isCurrent()) {
        setHasMore(false);
      }
    } finally {
      if (mountedRef.current) {
        setLoadingMore(false);
      }
    }
  }, [hasMore, loadingMore, refreshing]);

  return {
    videos,
    loading: enabled ? loading : false,
    refreshing,
    loadingMore,
    hasMore,
    error,
    isOfflineData,
    lastUpdatedAt,
    refresh,
    loadMore,
  };
}
