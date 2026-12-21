export const streamingGuides = [
  {
    provider: "netflix",
    slug: "family-movies-us",
    title: "Family Movies on Netflix US",
    description: "Find G and PG family movies included with Netflix in the United States. Compare runtimes and storylines before choosing a movie for the youngest viewer.",
    question: "How do I pick a Netflix movie for different ages?",
    answer: "Start with the youngest viewer’s rating limit. This list includes only G and PG titles in the family genre. For sensitive viewers, check the synopsis for themes like separation or peril and read Netflix’s content notes before starting.",
    genre: 10751,
    maxRating: "PG",
  },
  {
    provider: "disney-plus",
    slug: "movies-under-90-minutes-us",
    title: "Disney+ Movies Under 90 Minutes in the US",
    description: "Choose a Disney+ movie that fits a short evening. Compare US subscription picks from 60 to 89 minutes, with ratings and runtimes for each film.",
    question: "Which Disney+ movies fit before bedtime?",
    answer: "These movies run 60 to 89 minutes including credits. For a 7 p.m. start and an 8:30 bedtime, a 75-minute movie leaves 15 minutes for ads and pauses. Check the rating too, since this list includes movies for older viewers.",
    maxRuntime: 89,
    minRuntime: 60,
  },
  {
    provider: "hulu",
    slug: "thrillers-us",
    title: "Thrillers on Hulu in the US",
    description: "Find a thriller included with Hulu in the United States. Compare plots, running times and US ratings for a suspenseful movie night.",
    question: "How do I choose between a mystery and an action thriller?",
    answer: "For a puzzle to solve together, look for an investigation, a missing person or conflicting accounts in the synopsis. For a faster pace, look for a chase, an escape or a deadline. A thriller can also be a horror movie, so check Hulu’s content notes if you want to avoid gore.",
    genre: 53,
  },
  {
    provider: "prime-video",
    slug: "comedies-us",
    title: "Comedies Included With Prime Video in the US",
    description: "Browse comedies listed with a US Prime Video subscription. Check ratings and runtimes and see how to tell included titles from rentals and add-ons.",
    question: "How can I tell if a comedy is included with Prime?",
    answer: "Look for “Included with Prime” on the movie’s US listing. A rental price or a channel trial is a separate offer. These picks require a Prime Video subscription listing in the catalog. Check the offer on your account before starting the movie.",
    genre: 35,
  },
  {
    provider: "disney-plus",
    slug: "family-comedies-us",
    title: "Family Comedies on Disney+ in the US",
    description: "Compare G and PG comedies on Disney+ in the United States by runtime, plot and US rating. Find a funny movie for a mixed-age family night.",
    question: "How do we pick a comedy for both younger kids and adults?",
    answer: "For children who miss fast dialogue, look for a physical challenge like a race or a rescue. For older kids, try a mistaken identity or a character hiding a secret. This list checks the comedy genre and a US rating of G or PG. Read the Disney+ content notes for specific scares.",
    genre: 35,
    maxRating: "PG",
  },
  {
    provider: "netflix",
    slug: "korean-movies-us",
    title: "Korean Movies on Netflix US",
    description: "Find Korean-language movies included with US Netflix. Compare release years and runtimes and check how to watch with the original audio and English subtitles.",
    question: "How do I watch a Korean movie with English subtitles?",
    answer: "Start playback, open Audio & Subtitles, then choose Korean under audio and English under subtitles if offered. This list uses Korean as the original language, so an English movie dubbed into Korean won’t qualify. Audio options vary by title and profile. Check Netflix for maturity ratings, especially where NR means we have no US film rating.",
    language: "ko",
  },
];

export function guidePath(guide: typeof streamingGuides[number]) {
  return `/watch/${guide.provider}/${guide.slug}`;
}
