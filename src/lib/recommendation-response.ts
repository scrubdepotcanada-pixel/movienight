import { RECOMMENDATION_STREAM_TYPE, type RecommendationStage } from "./recommendation-progress";

/** `partial` sends early, already-checked picks to streaming clients while the AI is still working. */
type Generate = (progress: (stage: RecommendationStage) => void, canceled: () => boolean, partial: (data: object) => void) => Promise<Response>;

export function recommendationResponse(request: Request, generate: Generate) {
  let canceled = false;
  const isCanceled = () => canceled || request.signal.aborted;
  if (!request.headers.get("accept")?.includes(RECOMMENDATION_STREAM_TYPE)) {
    return generate(() => {}, isCanceled, () => {});
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        if (!isCanceled()) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const result = await generate((stage) => send({ type: "progress", stage }), isCanceled, (data) => send({ type: "partial", data }));
        if (result.ok && !isCanceled()) {
          send({ type: "result", data: await result.json(), timing: result.headers.get("Server-Timing") });
        } else {
          send({ type: "error", status: result.status });
        }
      } catch (error) {
        if (!isCanceled()) {
          console.error("Recommendation generation failed", error instanceof Error ? error.name : "Unknown");
          send({ type: "error", status: 500 });
        }
      } finally {
        if (!canceled) controller.close();
      }
    },
    cancel() {
      canceled = true;
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": RECOMMENDATION_STREAM_TYPE,
      "Cache-Control": "private, no-store, no-transform",
    },
  });
}
