/** TMDB attribution required by TMDB's API terms, plus the JustWatch credit for streaming data. */
export default function DataAttribution({ className = "" }: { className?: string }) {
  return (
    <div className={`mx-auto flex max-w-5xl flex-col items-center gap-2 text-center text-xs text-gray-400 ${className}`}>
      <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" aria-label="The Movie Database (TMDB)">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/tmdb-logo.svg" alt="The Movie Database (TMDB)" width={110} height={14} className="h-[14px] w-[110px]" />
      </a>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>
        Streaming availability data provided by{" "}
        <a href="https://www.justwatch.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">JustWatch</a>.
      </p>
    </div>
  );
}
