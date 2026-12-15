import { VideoItem } from '../types/youtube';

/**
 * Elimina vídeos duplicados por id conservando la primera aparición.
 * El feed agrega varias fuentes (canales, búsquedas) y el mismo vídeo
 * puede venir repetido; sin esto FlatList recibe claves duplicadas.
 */
export function dedupeVideos(videos: VideoItem[]): VideoItem[] {
  const seen = new Set<string>();
  const unique: VideoItem[] = [];
  for (const video of videos) {
    if (!video?.id || seen.has(video.id)) {
      continue;
    }
    seen.add(video.id);
    unique.push(video);
  }
  return unique;
}

/** Ordena del más reciente al más antiguo; fechas inválidas van al final. */
export function sortVideosByPublishedDesc(videos: VideoItem[]): VideoItem[] {
  return [...videos].sort((a, b) => {
    const timeA = new Date(a.publishedAt).getTime();
    const timeB = new Date(b.publishedAt).getTime();
    const safeA = Number.isFinite(timeA) ? timeA : 0;
    const safeB = Number.isFinite(timeB) ? timeB : 0;
    return safeB - safeA;
  });
}

/**
 * Añade vídeos nuevos al final de la lista actual sin duplicar ids y
 * sin reordenar lo que el usuario ya está viendo (paginación estable).
 * Devuelve la misma referencia si no hay nada nuevo que añadir.
 */
export function appendUniqueVideos(
  current: VideoItem[],
  incoming: VideoItem[]
): VideoItem[] {
  const seen = new Set(current.map((video) => video.id));
  const additions = incoming.filter(
    (video) => video?.id && !seen.has(video.id)
  );
  if (additions.length === 0) {
    return current;
  }
  return [...current, ...additions];
}
