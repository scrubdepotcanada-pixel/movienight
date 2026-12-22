// Editorial comparisons stay useful when regional streaming catalogs rotate.
type Shortlist = {
  question: string;
  films: [id: number, title: string, reason: string][];
};

export const shortlists: Partial<Record<string, Shortlist>> = {
  action: {
    question: "Which hero has to make a comeback?",
    films: [
      [49026, "The Dark Knight Rises", "Bruce Wayne has to rebuild his strength before he can return to Gotham. Choose this for a long siege and a bruising rivalry."],
      [82702, "How to Train Your Dragon 2", "Hiccup faces a dragon army from the air. The flying scenes are exhilarating, but a death in the family makes this a heavier sequel."],
    ],
  },
  animation: {
    question: "Do you want songs or visual comedy?",
    films: [
      [10681, "WALL·E", "Watch a lonely robot try to hold hands. Most of the early jokes work without a word of dialogue."],
      [10144, "The Little Mermaid", "Try the 1989 animated musical for a singing crab and an underwater orchestra. The sea witch brings a few scares."],
    ],
  },
  comedy: {
    question: "How dark do you like your comedy?",
    films: [
      [22794, "Cloudy with a Chance of Meatballs", "For family slapstick, start with a machine that turns the weather forecast into a dinner menu."],
      [639988, "No Other Choice", "For adults, a desperate job seeker treats a hiring contest as a chance to eliminate his rivals. Expect violence alongside the satire."],
    ],
  },
  drama: {
    question: "Which coming-of-age story fits tonight?",
    films: [
      [21334, "Children of Heaven", "A brother and sister share one pair of shoes. A race to get to school on time brings the pressures of poverty into focus."],
      [235, "Stand by Me", "Four boys follow a railway line in search of a body. Save this R-rated story of grief and friendship for older viewers."],
    ],
  },
  family: {
    question: "Which adventure can the family share?",
    films: [
      [12, "Finding Nemo", "Take an ocean trip with a worried father and a forgetful guide. The opening loss and shark encounter may upset sensitive children."],
      [10437, "The Muppet Christmas Carol", "Gonzo narrates Scrooge’s journey through three Christmases. The songs lighten the mood, though the final ghost can be frightening."],
    ],
  },
  fantasy: {
    question: "What kind of world do you want to explore?",
    films: [
      [19995, "Avatar", "Explore a moon where towering trees and floating mountains become the setting for a military conflict. Choose this for a longer, more intense evening."],
      [38757, "Tangled", "A runaway princess steps outside her tower for the first time. Choose this for a musical road trip and a lake full of lanterns."],
    ],
  },
  horror: {
    question: "Do you prefer a chase or a slow reveal?",
    films: [
      [396535, "Train to Busan", "Every carriage door buys a few seconds of safety in this fast Korean zombie thriller."],
      [838209, "Exhuma", "A burial site investigation turns into supernatural horror. Watch the rituals closely for clues to what lies underground."],
    ],
  },
  mystery: {
    question: "Which ensemble mystery should you try?",
    films: [
      [392044, "Murder on the Orient Express", "Try the 2017 adaptation for a snowbound train, a precise timetable and a detective who tests each passenger’s alibi."],
      [661374, "Glass Onion", "Pick this island mystery for a louder group of suspects. A second look at an early encounter changes the meaning of several jokes."],
    ],
  },
  romance: {
    question: "A fairy tale or a complicated romance?",
    films: [
      [2493, "The Princess Bride", "Westley crosses a fire swamp for Buttercup. Pick this for playful dialogue and a fencing duel worth quoting."],
      [705996, "Decision to Leave", "A detective falls for a suspect. Look for small gestures of care during the investigation in this melancholy Korean mystery."],
    ],
  },
  "sci-fi": {
    question: "Which time-travel movie should you watch next?",
    films: [
      [165, "Back to the Future Part II", "Watch the original first. The sequel revisits the school dance from new angles as Marty tries to repair the timeline."],
      [696806, "The Adam Project", "Start here for a standalone story. A pilot teams up with his younger self and gets a second chance to talk to his father."],
    ],
  },
  thriller: {
    question: "Whose story can you trust?",
    films: [
      [1422, "The Departed", "Two infiltrators try to expose each other in Boston. Choose this for organized crime, sudden violence and a race against time."],
      [60243, "A Separation", "A dispute between a caregiver and an employer in Tehran turns on what each person knew. The tension builds through testimony and conflicting loyalties."],
    ],
  },
};
