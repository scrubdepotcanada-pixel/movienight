export interface SeededMovieContext {
  limit: number;
  returnedCount: number;
  region: string;
  maxRating: string | null;
  genreId: number | null;
  providerId: number | null;
  broadenedGenre: boolean;
  reusedCount: number;
  catalogCount: number;
}

export const RECOMMENDATION_STEPS = [
  "Matching your taste",
  "Checking ratings and streaming availability",
  "Preparing your picks",
] as const;

export type RecommendationStage = 0 | 1 | 2;
export const RECOMMENDATION_STREAM_TYPE = "application/x-ndjson";

export async function readRecommendationProgress<T>(response: Response, onStage: (stage: RecommendationStage) => void,
  onPartial?: (data: unknown) => void): Promise<T> {
  if (!response.ok) throw new Error("Recommendations unavailable");
  if (!response.body || !response.headers.get("content-type")?.includes(RECOMMENDATION_STREAM_TYPE)) {
    return response.json() as Promise<T>;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.type === "progress" && (event.stage === 0 || event.stage === 1 || event.stage === 2)) onStage(event.stage);
        if (event.type === "partial" && onPartial) onPartial(event.data);
        if (event.type === "error") throw new Error("Recommendations unavailable");
        if (event.type === "result") return event.data as T;
      }
    }
    throw new Error("Recommendation stream ended before results");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
