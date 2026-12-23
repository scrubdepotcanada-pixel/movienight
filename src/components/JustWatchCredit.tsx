/** Shown next to every streaming/rent/buy listing: that data comes from JustWatch via TMDB. */
export default function JustWatchCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-gray-400 ${className}`}>
      Streaming data:{" "}
      <a href="https://www.justwatch.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">JustWatch</a>
    </p>
  );
}
