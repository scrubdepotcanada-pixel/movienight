type Video = { site: string; type: string; key: string; official?: boolean };

export function youtubeTrailer(videos: Video[] = []): string | null {
  const trailers = videos.filter(video =>
    video.site === "YouTube" && video.type === "Trailer" && /^[\w-]{11}$/.test(video.key)
  );
  return (trailers.find(video => video.official) ?? trailers[0])?.key ?? null;
}
