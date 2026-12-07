export interface Genre {
  name: string;
  slug: string;
  id: number;
  emoji: string;
  description: string;
}

export const GENRES: Genre[] = [
  {
    name: "Action",
    slug: "action",
    id: 28,
    emoji: "💥",
    description:
      "High-energy movies packed with stunts, chases, and fight scenes. Think explosions, heroes on a mission, and edge-of-your-seat thrills from start to finish.",
  },
  {
    name: "Comedy",
    slug: "comedy",
    id: 35,
    emoji: "😂",
    description:
      "Movies that make you laugh out loud. From slapstick and rom-coms to dry wit and satire, comedy is the perfect pick when you want to unwind and have fun.",
  },
  {
    name: "Drama",
    slug: "drama",
    id: 18,
    emoji: "🎭",
    description:
      "Character-driven stories that pull you in emotionally. Drama covers everything from family struggles to courtroom battles, with performances that stick with you long after the credits.",
  },
  {
    name: "Horror",
    slug: "horror",
    id: 27,
    emoji: "👻",
    description:
      "Scares, suspense, and things that go bump in the night. Horror movies range from creepy slow burns to jump-scare thrill rides. Not for the faint of heart.",
  },
  {
    name: "Sci-Fi",
    slug: "sci-fi",
    id: 878,
    emoji: "🚀",
    description:
      "Futuristic worlds, space travel, and mind-bending technology. Sci-fi movies explore big ideas about humanity, AI, and the unknown. Great for fans of imagination and wonder.",
  },
  {
    name: "Romance",
    slug: "romance",
    id: 10749,
    emoji: "💕",
    description:
      "Love stories that warm your heart. Whether it is a first crush or a second chance, romance movies deliver butterflies, grand gestures, and happy endings.",
  },
  {
    name: "Thriller",
    slug: "thriller",
    id: 53,
    emoji: "🔪",
    description:
      "Tense, gripping stories full of twists and suspense. Thrillers keep you guessing until the very last scene. Perfect for movie nights when you want to be on the edge of your seat.",
  },
  {
    name: "Animation",
    slug: "animation",
    id: 16,
    emoji: "🎨",
    description:
      "Colorful, creative movies for all ages. From Pixar classics to anime epics, animated films tell powerful stories with stunning visuals. Families love this genre.",
  },
  {
    name: "Documentary",
    slug: "documentary",
    id: 99,
    emoji: "🎥",
    description:
      "Real stories from the real world. Documentaries cover true crime, nature, history, sports, and more. Learn something new while being thoroughly entertained.",
  },
  {
    name: "Fantasy",
    slug: "fantasy",
    id: 14,
    emoji: "🧙",
    description:
      "Magic, mythical creatures, and epic quests. Fantasy movies transport you to other worlds with rich lore and unforgettable adventures. A favorite for families and dreamers.",
  },
  {
    name: "Family",
    slug: "family",
    id: 10751,
    emoji: "👨‍👩‍👧‍👦",
    description:
      "Movies the whole family can enjoy together. Family films are age-appropriate, heartwarming, and fun for kids and adults alike. The go-to genre for movie night.",
  },
  {
    name: "Mystery",
    slug: "mystery",
    id: 9648,
    emoji: "🔍",
    description:
      "Whodunits, puzzles, and hidden clues. Mystery movies challenge you to solve the case before the characters do. Great for viewers who love to think and piece things together.",
  },
];

export function getGenreBySlug(slug: string): Genre | undefined {
  return GENRES.find((g) => g.slug === slug);
}
