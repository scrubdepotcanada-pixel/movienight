// Editorial snapshot of US ratings, theatrical runtimes and posters from the movie catalog.
type Film = { title: string; year: number; minutes: number; rating: string; poster: string };

export const films: Record<number, Film> = {
  12: { title: "Finding Nemo", year: 2003, minutes: 100, rating: "G", poster: "/eHuGQ10FUzK1mdOY69wF5pGgEf5.jpg" },
  38: { title: "Eternal Sunshine of the Spotless Mind", year: 2004, minutes: 108, rating: "R", poster: "/5MwkWH9tYHv3mV9OdYTMR5qreIz.jpg" },
  62: { title: "2001: A Space Odyssey", year: 1968, minutes: 149, rating: "G", poster: "/ve72VxNqjGM69Uky4WTo2bK6rfq.jpg" },
  77: { title: "Memento", year: 2000, minutes: 113, rating: "R", poster: "/nzlv62aC0octS5AklAiWpXLX9Z0.jpg" },
  105: { title: "Back to the Future", year: 1985, minutes: 116, rating: "PG", poster: "/vN5B5WgYscRGcQpVhHl6p9DDTP0.jpg" },
  128: { title: "Princess Mononoke", year: 1997, minutes: 134, rating: "PG-13", poster: "/cMYCDADoLKLbB83g4WnJegaZimC.jpg" },
  129: { title: "Spirited Away", year: 2001, minutes: 125, rating: "PG", poster: "/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg" },
  137: { title: "Groundhog Day", year: 1993, minutes: 101, rating: "PG", poster: "/gCgt1WARPZaXnq523ySQEUKinCs.jpg" },
  155: { title: "The Dark Knight", year: 2008, minutes: 152, rating: "PG-13", poster: "/qJ2tW6WMUDux911r6m7haRef0WH.jpg" },
  165: { title: "Back to the Future Part II", year: 1989, minutes: 108, rating: "PG", poster: "/hQq8xZe5uLjFzSBt4LanNP7SQjl.jpg" },
  585: { title: "Monsters, Inc.", year: 2001, minutes: 92, rating: "G", poster: "/wFSpyMsp7H0ttERbxY7Trlv8xry.jpg" },
  686: { title: "Contact", year: 1997, minutes: 150, rating: "PG", poster: "/bCpMIywuNZeWt3i5UMLEIc0VSwM.jpg" },
  862: { title: "Toy Story", year: 1995, minutes: 81, rating: "G", poster: "/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg" },
  863: { title: "Toy Story 2", year: 1999, minutes: 92, rating: "G", poster: "/4rbcp3ng8n1MKHjpeqW0L7Fnpzz.jpg" },
  949: { title: "Heat", year: 1995, minutes: 170, rating: "R", poster: "/umSVjVdbVwtx5ryCA2QXL44Durm.jpg" },
  1124: { title: "The Prestige", year: 2006, minutes: 131, rating: "PG-13", poster: "/Ag2B2KHKQPukjH7WutmgnnSNurZ.jpg" },
  1422: { title: "The Departed", year: 2006, minutes: 151, rating: "R", poster: "/nT97ifVT2J1yMQmeq20Qblg61T.jpg" },
  2062: { title: "Ratatouille", year: 2007, minutes: 111, rating: "G", poster: "/t3vaWRPSf6WjDSamIkKDs1iQWna.jpg" },
  4935: { title: "Howl's Moving Castle", year: 2004, minutes: 119, rating: "PG", poster: "/13kOl2v0nD2OLbVSHnHk8GUFEhO.jpg" },
  8392: { title: "My Neighbor Totoro", year: 1988, minutes: 86, rating: "G", poster: "/rtGDOeG9LzoerkDGZF9dnVeLppL.jpg" },
  9479: { title: "The Nightmare Before Christmas", year: 1993, minutes: 76, rating: "PG", poster: "/oQffRNjK8e19rF7xVYEN8ew0j7b.jpg" },
  9502: { title: "Kung Fu Panda", year: 2008, minutes: 90, rating: "PG", poster: "/wWt4JYXTg5Wr3xBW2phBrMKgp3x.jpg" },
  10144: { title: "The Little Mermaid", year: 1989, minutes: 83, rating: "G", poster: "/plcZXvI310FkbwIptvd6rqk63LP.jpg" },
  10191: { title: "How to Train Your Dragon", year: 2010, minutes: 98, rating: "PG", poster: "/ygGmAO60t8GyqUo9xYeYxSZAR3b.jpg" },
  10315: { title: "Fantastic Mr. Fox", year: 2009, minutes: 87, rating: "PG", poster: "/bOVr292mwn3jxr1e0NmUPM1rcjo.jpg" },
  10437: { title: "The Muppet Christmas Carol", year: 1992, minutes: 86, rating: "G", poster: "/ssrV29QSVVJuemBHho0Qx7pFYak.jpg" },
  10674: { title: "Mulan", year: 1998, minutes: 88, rating: "G", poster: "/jAbexAtB0aSfP5Ay4TpWHARyVnG.jpg" },
  10681: { title: "WALL·E", year: 2008, minutes: 98, rating: "PG", poster: "/hbhFnRzzg6ZDmm8YAmxBnQpQIPh.jpg" },
  11324: { title: "Shutter Island", year: 2010, minutes: 138, rating: "R", poster: "/nrmXQ0zcZUL8jFLrakWc90IR8z9.jpg" },
  11544: { title: "Lilo & Stitch", year: 2002, minutes: 85, rating: "PG", poster: "/cFuLvQJPoZpuruAtN3rVnMmLIH8.jpg" },
  12429: { title: "Ponyo", year: 2008, minutes: 100, rating: "G", poster: "/yp8vEZflGynlEylxEesbYasc06i.jpg" },
  14160: { title: "Up", year: 2009, minutes: 96, rating: "PG", poster: "/mFvoEwSfLqbcWwFsDjQebn9bzFe.jpg" },
  14836: { title: "Coraline", year: 2009, minutes: 100, rating: "PG", poster: "/4jeFXQYytChdZYE9JYO7Un87IlW.jpg" },
  19995: { title: "Avatar", year: 2009, minutes: 162, rating: "PG-13", poster: "/gKY6q7SjCkAU6FqvqWybDYgUKIF.jpg" },
  22794: { title: "Cloudy with a Chance of Meatballs", year: 2009, minutes: 90, rating: "PG", poster: "/qhOhIKf7QEyQ5dMrRUqs5eTX1Oq.jpg" },
  27205: { title: "Inception", year: 2010, minutes: 148, rating: "PG-13", poster: "/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg" },
  37165: { title: "The Truman Show", year: 1998, minutes: 103, rating: "PG", poster: "/vuza0WqY239yBXOadKlGwJsZJFE.jpg" },
  38757: { title: "Tangled", year: 2010, minutes: 100, rating: "PG", poster: "/ym7Kst6a4uodryxqbGOxmewF235.jpg" },
  49026: { title: "The Dark Knight Rises", year: 2012, minutes: 165, rating: "PG-13", poster: "/hr0L2aueqlP2BYUblTTjmtn0hw4.jpg" },
  76341: { title: "Mad Max: Fury Road", year: 2015, minutes: 121, rating: "R", poster: "/ulcAi4dKpAjHwYGS08vNyx9H6I9.jpg" },
  82702: { title: "How to Train Your Dragon 2", year: 2014, minutes: 102, rating: "PG", poster: "/d13Uj86LdbDLrfDoHR5aDOFYyJC.jpg" },
  109445: { title: "Frozen", year: 2013, minutes: 102, rating: "PG", poster: "/itAKcobTYGpYT8Phwjd8c9hleTo.jpg" },
  116149: { title: "Paddington", year: 2014, minutes: 95, rating: "PG", poster: "/wpchRGhRhvhtU083PfX2yixXtiw.jpg" },
  120467: { title: "The Grand Budapest Hotel", year: 2014, minutes: 100, rating: "R", poster: "/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg" },
  137106: { title: "The Lego Movie", year: 2014, minutes: 100, rating: "PG", poster: "/lbctonEnewCYZ4FYoTZhs8cidAl.jpg" },
  157336: { title: "Interstellar", year: 2014, minutes: 169, rating: "PG-13", poster: "/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg" },
  269149: { title: "Zootopia", year: 2016, minutes: 109, rating: "PG", poster: "/hlK0e0wAQ3VLuJcsfIYPvb4JVud.jpg" },
  277834: { title: "Moana", year: 2016, minutes: 107, rating: "PG", poster: "/m5MDZOIFEFlxGiLuAzWzFSsWcye.jpg" },
  286217: { title: "The Martian", year: 2015, minutes: 141, rating: "PG-13", poster: "/5BHuvQ6p9kfc091Z8RiFNhCwL4b.jpg" },
  324857: { title: "Spider-Man: Into the Spider-Verse", year: 2018, minutes: 117, rating: "PG", poster: "/iiZZdoQBEYBv6id8su7ImL0oCbD.jpg" },
  329865: { title: "Arrival", year: 2016, minutes: 116, rating: "PG-13", poster: "/pEzNVQfdzYDzVK0XqxERIw2x2se.jpg" },
  335984: { title: "Blade Runner 2049", year: 2017, minutes: 164, rating: "R", poster: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg" },
  346648: { title: "Paddington 2", year: 2017, minutes: 104, rating: "PG", poster: "/1OJ9vkD5xPt3skC6KguyXAgagRZ.jpg" },
  353486: { title: "Jumanji: Welcome to the Jungle", year: 2017, minutes: 119, rating: "PG-13", poster: "/pSgXKPU5h6U89ipF7HBYajvYt7j.jpg" },
  354912: { title: "Coco", year: 2017, minutes: 105, rating: "PG", poster: "/6Ryitt95xrO8KXuqRGm1fUuNwqF.jpg" },
  392044: { title: "Murder on the Orient Express", year: 2017, minutes: 114, rating: "PG-13", poster: "/7GtdJU6iAg6fjQu3E3zta3bIAQh.jpg" },
  419430: { title: "Get Out", year: 2017, minutes: 104, rating: "R", poster: "/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg" },
  438631: { title: "Dune", year: 2021, minutes: 155, rating: "PG-13", poster: "/v1tRXZ4JtD2Iv6fjkPvT4GiwslV.jpg" },
  496243: { title: "Parasite", year: 2019, minutes: 133, rating: "R", poster: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg" },
  508442: { title: "Soul", year: 2020, minutes: 101, rating: "PG", poster: "/hm58Jw4Lw8OIeECIq5qyPYhAeRJ.jpg" },
  508943: { title: "Luca", year: 2021, minutes: 95, rating: "PG", poster: "/9x4i9uKGXt8IiiIF5Ey0DIoY738.jpg" },
  508965: { title: "Klaus", year: 2019, minutes: 97, rating: "PG", poster: "/q125RHUDgR4gjwh1QkfYuJLYkL.jpg" },
  546554: { title: "Knives Out", year: 2019, minutes: 131, rating: "PG-13", poster: "/pThyQovXQrw2m0s9x82twj48Jq4.jpg" },
  568124: { title: "Encanto", year: 2021, minutes: 102, rating: "PG", poster: "/4j0PNHkMr5ax3IA8tjtxcmPU3QT.jpg" },
  661374: { title: "Glass Onion: A Knives Out Mystery", year: 2022, minutes: 140, rating: "PG-13", poster: "/vDGr1YdrlfbU9wxTOdpf3zChmv9.jpg" },
  693134: { title: "Dune: Part Two", year: 2024, minutes: 167, rating: "PG-13", poster: "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg" },
  696806: { title: "The Adam Project", year: 2022, minutes: 106, rating: "PG-13", poster: "/wFjboE0aFZNbVOF05fzrka9Fqyx.jpg" },
  976573: { title: "Elemental", year: 2023, minutes: 102, rating: "PG", poster: "/4Y1WNkd88JXmGfhtWR7dmDAo1T2.jpg" },
  771: { title: "Home Alone", year: 1990, minutes: 103, rating: "PG", poster: "/onTSipZ8R3bliBdKfPtsDuHTdlL.jpg" },
  10603: { title: "George of the Jungle", year: 1997, minutes: 92, rating: "PG", poster: "/lWp8hUqE4oLPxsYgilXoYoVThfU.jpg" },
  11774: { title: "Lemony Snicket’s A Series of Unfortunate Events", year: 2004, minutes: 108, rating: "PG", poster: "/r7S57FpBsCljWc9fBUo2Iy5XGew.jpg" },
  290098: { title: "The Handmaiden", year: 2016, minutes: 145, rating: "R", poster: "/dLlH4aNHdnmf62umnInL8xPlPzw.jpg" },
  37181: { title: "About Elly", year: 2009, minutes: 119, rating: "NR", poster: "/ctLrMQrg3kss2JO7OIr7RVdN5an.jpg" },
  152780: { title: "The Past", year: 2013, minutes: 130, rating: "PG-13", poster: "/8nff89qjYN3Hck5G33xeRPsM8TZ.jpg" },
  672208: { title: "A Hero", year: 2021, minutes: 127, rating: "PG-13", poster: "/5VBPRWW13OJoiLA6suLofnjLKou.jpg" },
  375315: { title: "The Salesman", year: 2016, minutes: 125, rating: "PG-13", poster: "/x4PIuYU5ZMMXiTrheNR8vCTYPBf.jpg" },
  60243: { title: "A Separation", year: 2011, minutes: 123, rating: "PG-13", poster: "/xQadpnoLokxzN3hRpCPbBGpxsiz.jpg" },
  21334: { title: "Children of Heaven", year: 1997, minutes: 88, rating: "NR", poster: "/jWqh1CJWAEcxckMRrf6ARhIEh0R.jpg" },
};

export const guides = [
  {
    slug: "a-separation",
    seed: 60243,
    intro: "If A Separation kept changing your mind about who to believe, start with About Elly. If you worried most about Termeh, try The Past. All four films are directed by Asghar Farhadi.",
    picks: [
      { id: 37181, label: "A missing witness",
        reason: "Friends on a Caspian Sea holiday try to explain a disappearance. As in the staircase dispute in A Separation, the moment we missed matters most. Listen for who gets to speak for Elly. At 119 minutes, this is the only pick under two hours." },
      { id: 152780, label: "A teenager caught between adults",
        reason: "Ahmad returns to France to finalize a divorce. If Termeh’s silence in court stayed with you, watch Lucie weigh what to tell her mother about her new partner. Most of the dialogue is in French." },
      { id: 672208, label: "A whole city passes judgment",
        reason: "On leave from prison, Rahim tries to return a bag of gold coins. Compare the account he gives in private with the version that makes the evening news. Imagine Nader having to convince a TV audience as well as a judge." },
      { id: 375315, label: "A couple divided over justice",
        reason: "After an assault in their apartment, Rana and Emad disagree about what to do next. Watch for the point when Emad’s pursuit of justice stops reflecting Rana’s wishes. The film deals with sexual violence." },
    ],
  },
  {
    slug: "home-alone",
    seed: 771,
    intro: "For Kevin’s elaborate traps, try Paddington 2. For kids outsmarting a dangerous adult, try A Series of Unfortunate Events. All four picks are rated PG in the US.",
    picks: [
      { id: 346648, label: "A runaway train and a master of disguise",
        reason: "The Browns have to catch an actor who keeps changing identities. Watch how a pop-up book becomes a map for a chase. The underwater rescue is tense for younger viewers." },
      { id: 10603, label: "Big, predictable pratfalls",
        reason: "Kevin sets up a fall and waits for a burglar to walk into it. Here the audience can see the tree coming long before George does. Try this one if the kids prefer the jokes to the suspense." },
      { id: 11774, label: "A villain who underestimates children",
        reason: "Violet turns ordinary objects into escape devices while Klaus hunts for clues. The siblings lose their parents at the start, so save this darker comedy for kids comfortable with that premise." },
      { id: 116149, label: "A stranger in a very ordinary house",
        reason: "A bathroom, a toothbrush and a bear are enough to flood an entire floor. Choose this for the domestic chaos and the warmer story about finding a family. A museum chase adds a late scare." },
    ],
  },
  {
    slug: "parasite",
    seed: 496243,
    intro: "Watch The Handmaiden for another Korean thriller about deception in a wealthy household, or A Separation for a family dispute where every detail changes your verdict.",
    picks: [
      { id: 290098, label: "A con seen from both sides",
        reason: "A maid enters an heiress’s home with a secret assignment. When a familiar scene returns from a different angle, look at who can see through each door. Expect explicit sex and violence." },
      { id: 60243, label: "A job inside another family’s home",
        reason: "A caregiver and her employer give different accounts of an incident in a Tehran apartment. Listen for the exact moment each person learns a crucial fact. The suspense comes from testimony." },
      { id: 546554, label: "Who belongs in the house?",
        reason: "A wealthy family praises a nurse until an inheritance is at stake. Pick this if the awkward comedy of the Parks’ living room was the part you wanted more of." },
      { id: 120467, label: "Comedy on the edge of catastrophe",
        reason: "A lobby boy learns how a grand hotel keeps its guests comfortable as the world outside turns dangerous. The staff corridors and service lifts tell a second story about who makes luxury possible." },
    ],
  },
  {
    slug: "interstellar",
    seed: 157336,
    intro: "For the ache of a parent missing years of a child’s life, watch Arrival. For the pleasure of solving one impossible problem at a time, choose The Martian.",
    picks: [
      {
        id: 329865,
        label: "Time and family",
        reason: "A linguist working on first contact begins to see her daughter’s life in fragments. The quieter the film gets, the more those glimpses change the stakes of the mission.",
      },
      {
        id: 286217,
        label: "Engineering under pressure",
        reason: "Growing potatoes becomes a matter of survival on Mars. If you enjoyed watching Cooper line up a spinning spacecraft, the patient calculations here come with a welcome streak of dry humor.",
      },
      {
        id: 686,
        label: "A signal from home",
        reason: "A radio astronomer has to convince the world that a message deserves an answer. Listen for how memories of her father shape her willingness to make the journey.",
      },
      {
        id: 62,
        label: "The unknown",
        reason: "The long stretches of silence give you time to notice the scale of the machinery. Save this one for a night when you’re happy to argue about the ending.",
      },
    ],
  },
  {
    slug: "dune",
    seed: 438631,
    intro: "Continue Paul’s story with Dune: Part Two. For another desert civilization built around a scarce resource, try Mad Max: Fury Road.",
    picks: [
      {
        id: 693134,
        label: "Life among the Fremen",
        reason: "The first film shows Arrakis through a newcomer’s eyes. The sequel spends time with the people who live there and gives Chani her own reasons to question Paul’s rise.",
      },
      {
        id: 76341,
        label: "A fight over water",
        reason: "A ruler controls a desert population by opening and closing the taps. The politics play out in a relentless road chase with much more graphic action.",
      },
      {
        id: 335984,
        label: "Villeneuve’s sense of scale",
        reason: "A lone investigator crosses a ruined landscape in search of a secret about his origins. The orange haze and towering architecture make people look almost impossibly small.",
      },
      {
        id: 128,
        label: "An ecosystem in conflict",
        reason: "A young outsider walks into a struggle over a forest where both sides need the land to survive. Expect violent battles and a complicated view of who deserves to win.",
      },
    ],
  },
  {
    slug: "the-dark-knight",
    seed: 155,
    intro: "Watch Heat for the duel between a detective and a criminal who understand each other. Choose The Prestige for another Christopher Nolan rivalry that consumes both men.",
    picks: [
      {
        id: 949,
        label: "The city as a chessboard",
        reason: "Los Angeles takes Gotham’s place. A quiet conversation over coffee tells you as much about the two opponents as the elaborate robbery that puts them on a collision course.",
      },
      {
        id: 1124,
        label: "Obsession and sacrifice",
        reason: "Christian Bale plays a magician locked in a contest with a former colleague. Watch what each man is prepared to give up to keep the other guessing.",
      },
      {
        id: 1422,
        label: "A police force under pressure",
        reason: "Two infiltrators on opposite sides of a Boston crime ring race to expose each other. The tension comes from never knowing who can safely answer a phone.",
      },
      {
        id: 49026,
        label: "The consequences for Gotham",
        reason: "Return to a city living with the public story of Harvey Dent. The eight-year gap lets you see the cost of the choice Batman and Gordon made.",
      },
    ],
  },
  {
    slug: "coco",
    seed: 354912,
    intro: "Encanto pairs family secrets with songs you’ll hear differently the second time. For another imaginative journey beyond ordinary life, try Soul.",
    picks: [
      {
        id: 568124,
        label: "Songs that unlock a family secret",
        reason: "Each relative adds a different piece to the story of an absent uncle. Compare what the family sings about Bruno with what Mirabel discovers for herself.",
      },
      {
        id: 508442,
        label: "Music and the afterlife",
        reason: "A jazz pianist desperate to return to Earth has to explain what makes life worthwhile. The smallest sounds of a New York street end up competing with the big performance.",
      },
      {
        id: 277834,
        label: "Listening to ancestors",
        reason: "Moana learns a hidden chapter of her people’s history through a fleet of boats and a song. Like Miguel, she has to work out which family rules to carry forward.",
      },
      {
        id: 14160,
        label: "Remembering someone you love",
        reason: "Carl carries a whole marriage with him in the form of a house. The opening deals directly with loss, so choose Encanto if bereavement feels too close tonight.",
      },
    ],
  },
  {
    slug: "zootopia",
    seed: 269149,
    intro: "Try Monsters, Inc. for another city with its own bizarre infrastructure, or Fantastic Mr. Fox for a clever caper with a sharp-tongued fox.",
    picks: [
      {
        id: 585,
        label: "A city with a secret",
        reason: "An energy company runs on children’s screams. Two coworkers discover a conspiracy hiding inside a workplace where even the doors have a transport system.",
      },
      {
        id: 10315,
        label: "Animal instincts",
        reason: "A fox determined to pull off one last raid ropes his neighbors into a feud with three farmers. The dry exchanges reward viewers who liked Nick Wilde’s quick comebacks.",
      },
      {
        id: 976573,
        label: "Neighborhoods built for different bodies",
        reason: "A water inspector and a fire shopkeeper follow a leak through a city where a short train ride can be hazardous. Their investigation gradually turns into a romance.",
      },
      {
        id: 324857,
        label: "A rookie finding his feet",
        reason: "Miles has to earn the trust of experienced heroes while navigating a city he knows better than they do. Pick this for the energy of Judy’s first days on the job.",
      },
    ],
  },
  {
    slug: "inception",
    seed: 27205,
    intro: "The Prestige rewards a second viewing if you enjoy spotting planted clues. For a more intimate trip through a collapsing mind, try Eternal Sunshine of the Spotless Mind.",
    picks: [
      {
        id: 1124,
        label: "The rules of the trick",
        reason: "Two magicians build increasingly elaborate illusions. The opening explanation of a magic trick gives you a way to read the structure of the entire film.",
      },
      {
        id: 38,
        label: "Memories coming apart",
        reason: "A man changes his mind halfway through erasing a relationship. Familiar rooms disappear around him as he searches for a safe place to hide a memory.",
      },
      {
        id: 77,
        label: "A puzzle told backwards",
        reason: "A man with short-term memory loss relies on photographs and handwritten notes. Each new scene asks you to reconsider why you trusted the previous one.",
      },
      {
        id: 11324,
        label: "An unreliable investigation",
        reason: "A marshal searches a hospital on an isolated island. Like Cobb, he brings memories of his wife into a job that demands complete concentration. Expect disturbing imagery.",
      },
    ],
  },
  {
    slug: "arrival",
    seed: 329865,
    intro: "Contact is the closest match for the painstaking work of first contact. Interstellar shares Arrival’s fascination with time and the choices parents make.",
    picks: [
      {
        id: 686,
        label: "Listening before answering",
        reason: "A scientist picks a pattern out of radio noise and then has to defend its meaning in public. Choose it if the whiteboard scenes were your favorite part of Arrival.",
      },
      {
        id: 157336,
        label: "Time spent apart",
        reason: "A few hours on a distant planet cost a father years back home. The sequence of waiting video messages gives an enormous scientific idea an immediate human cost.",
      },
      {
        id: 38,
        label: "Knowing how a relationship ends",
        reason: "A couple’s memories slip away in reverse. This is the choice for viewers drawn to the question of whether love is worth the pain you can already see coming.",
      },
      {
        id: 335984,
        label: "Slow, visual science fiction",
        reason: "Denis Villeneuve lets a photograph, a date and a carved object carry a detective story. Allow a long evening for this darker investigation of memory and identity.",
      },
    ],
  },
  {
    slug: "knives-out",
    seed: 546554,
    intro: "Glass Onion brings back Benoit Blanc. For a new detective with an equally suspicious guest list, try Murder on the Orient Express.",
    picks: [
      {
        id: 661374,
        label: "Blanc on holiday",
        reason: "An invitation to a billionaire’s island arrives inside a puzzle box. Pay attention to who actually solves it and who gets the credit.",
      },
      {
        id: 392044,
        label: "A closed circle of suspects",
        reason: "A snowdrift strands a luxury train and gives Poirot time to question everyone on board. This is the most traditional clue-by-clue mystery on the list.",
      },
      {
        id: 120467,
        label: "An inheritance gone sideways",
        reason: "A valuable painting, a disputed will and a remarkably devoted concierge set off a chase across Europe. The pleasure lies in watching a huge cast squeeze into tiny comic roles.",
      },
      {
        id: 496243,
        label: "The people who run the house",
        reason: "A family gradually takes over the jobs in a wealthy household. If Marta’s view of the Thrombeys interested you most, watch how the stairs here separate people by class. The ending turns violent.",
      },
    ],
  },
  {
    slug: "back-to-the-future",
    seed: 105,
    intro: "Try The Adam Project for a time traveler confronting his family history, or Groundhog Day for the fun of learning exactly how to change an outcome.",
    picks: [
      {
        id: 696806,
        label: "Meeting your younger self",
        reason: "A pilot lands in his own childhood and gets a chance to see his parents from an adult perspective. The two versions of Adam bicker like siblings.",
      },
      {
        id: 137,
        label: "Small changes with big effects",
        reason: "A weather reporter wakes up to the same song every morning. Once you know the town’s routine, a step off the curb becomes a joke you can see coming.",
      },
      {
        id: 165,
        label: "More Hill Valley",
        reason: "The sequel revisits the school dance from a different angle. Watch the original first so you can track two versions of Marty trying to stay out of each other’s way.",
      },
      {
        id: 353486,
        label: "Adventure with mismatched heroes",
        reason: "Four students land inside a video game with unfamiliar bodies and a limited number of lives. Choose this for the comic panic of learning a strange world’s rules on the fly.",
      },
    ],
  },
  {
    slug: "the-truman-show",
    seed: 37165,
    intro: "Start with Groundhog Day for another cheerful town that feels like a trap. For a kid-friendly take on a manufactured reality, choose The Lego Movie.",
    picks: [
      {
        id: 137,
        label: "A suspiciously familiar morning",
        reason: "A broadcaster can predict every encounter in a small town. The comedy gradually becomes a question about how to live when tomorrow seems impossible.",
      },
      {
        id: 137106,
        label: "A world built from instructions",
        reason: "Emmet follows a daily routine down to his favorite song. The film lets younger viewers enjoy the chase while adults puzzle over who wrote the rules.",
      },
      {
        id: 38,
        label: "Jim Carrey in a quieter role",
        reason: "Carrey plays a man trying to hold onto private memories while technicians work on his mind. Look for the moment he starts deliberately going off script.",
      },
      {
        id: 419430,
        label: "Unease behind perfect manners",
        reason: "A photographer notices that people around him are behaving as if they’ve rehearsed their lines. This adult horror film takes the fear of being watched into much darker territory.",
      },
    ],
  },
  {
    slug: "spirited-away",
    seed: 129,
    intro: "Howl’s Moving Castle comes closest to the strange rules and shifting identities of the bathhouse. For a gentler first trip into Miyazaki’s worlds, try My Neighbor Totoro.",
    picks: [
      {
        id: 4935,
        label: "A curse and a new job",
        reason: "Sophie takes charge of a walking castle full of magical clutter. Like Chihiro, she earns the trust of difficult creatures by figuring out what they need.",
      },
      {
        id: 8392,
        label: "A quieter encounter with spirits",
        reason: "Two sisters discover an enormous neighbor in the woods. Long pauses and the sound of rain give the magic room to arrive. A parent’s illness may worry younger viewers.",
      },
      {
        id: 12429,
        label: "Magic spilling into everyday life",
        reason: "A little fish wants to live on land and brings the ocean with her. The waves have faces and personalities, making the flood both wonderful and frightening.",
      },
      {
        id: 128,
        label: "The dangerous side of the spirit world",
        reason: "A wounded traveler enters a forest whose gods have good reasons to distrust people. This is a much more violent choice for older viewers drawn to the polluted river spirit.",
      },
    ],
  },
  {
    slug: "encanto",
    seed: 568124,
    intro: "Choose Coco for another musical family mystery or Luca for a child trying to live up to family expectations.",
    picks: [
      {
        id: 354912,
        label: "The relative nobody mentions",
        reason: "A boy follows a photograph into the Land of the Dead. One song changes meaning as the family story unfolds, much like the competing accounts of Bruno.",
      },
      {
        id: 277834,
        label: "A daughter carrying a community",
        reason: "A future leader has a duty to stay home and a powerful reason to leave. Listen for how her grandmother’s advice returns when the voyage gets difficult.",
      },
      {
        id: 109445,
        label: "The pressure to be perfect",
        reason: "A sister hides a power she fears will hurt her family. If Luisa’s struggle to keep up appearances resonated, Elsa’s retreat into the mountains may feel familiar.",
      },
      {
        id: 508943,
        label: "Keeping part of yourself hidden",
        reason: "A sea monster spends a summer pretending to be human. The stakes feel small and personal as he negotiates friendship, school and the future his parents imagined.",
      },
    ],
  },
  {
    slug: "luca",
    seed: 508943,
    intro: "Try Ponyo for another friendship across the shoreline. For a summer of small discoveries in a new town, choose My Neighbor Totoro.",
    picks: [
      {
        id: 12429,
        label: "A friend from the sea",
        reason: "A boy carries a magical fish home in a bucket. Their delight in ordinary things, especially a bowl of noodles, captures the fun of Luca’s first meals on land.",
      },
      {
        id: 8392,
        label: "A summer outdoors",
        reason: "Two sisters explore the fields and woods beside their new home. Choose it for the unhurried stretches when finding a path through a hedge feels like a grand adventure.",
      },
      {
        id: 11544,
        label: "An outsider on an island",
        reason: "A lonely girl adopts a chaotic alien and tries to teach him how to belong. The sisters’ struggle to stay together gives this beach story a sharper emotional edge.",
      },
      {
        id: 976573,
        label: "Crossing a family boundary",
        reason: "A young woman expected to take over the family business meets someone who sees another future for her. This time the bond at the center is romantic.",
      },
    ],
  },
  {
    slug: "toy-story",
    seed: 862,
    intro: "Monsters, Inc. imagines another secret world behind a child’s bedroom door. For the closest continuation of Woody’s worries about growing up, choose Toy Story 2.",
    picks: [
      {
        id: 585,
        label: "A hidden workplace",
        reason: "A pair of professionals have to return a child to her room before anyone finds out. Their carefully organized world falls apart as soon as she gets loose.",
      },
      {
        id: 863,
        label: "What happens when a toy grows old?",
        reason: "Woody gets an offer that could keep him in perfect condition forever. Jessie’s memories show why the decision is harder than it first appears.",
      },
      {
        id: 137106,
        label: "Toys with a life of their own",
        reason: "A construction worker discovers that following the instructions has limits. Look at how ordinary household objects become mysterious artifacts in miniature hands.",
      },
      {
        id: 12,
        label: "Partners who drive each other crazy",
        reason: "A cautious clownfish and an impulsive travel companion cross an ocean together. Like Woody and Buzz, they survive by learning exactly when to trust the other’s instincts.",
      },
    ],
  },
  {
    slug: "paddington",
    seed: 116149,
    intro: "Paddington 2 is the natural next stop for the Brown family. For a different story about kindness changing an entire town, watch Klaus.",
    picks: [
      {
        id: 346648,
        label: "More of the Browns",
        reason: "A stolen pop-up book sends the family on a detective mission. A prison kitchen gives Paddington a fresh opportunity to win people over with marmalade.",
      },
      {
        id: 508965,
        label: "Kindness spreading through a town",
        reason: "A reluctant postman discovers that a small act of generosity can break a long feud. The snowy setting makes this a particularly good winter choice.",
      },
      {
        id: 11544,
        label: "An unusual adoption",
        reason: "Stitch is far less polite than Paddington. Watching a pair of sisters make room for a small whirlwind offers a rowdier version of the same generous idea of family.",
      },
      {
        id: 10315,
        label: "Meticulous visual jokes",
        reason: "A fox’s home is packed with tiny domestic details. Pick this if you loved watching the Brown house work like a dollhouse and enjoy a more mischievous hero.",
      },
    ],
  },
  {
    slug: "how-to-train-your-dragon",
    seed: 10191,
    intro: "For more flights with Toothless, go straight to How to Train Your Dragon 2. For another unlikely hero who succeeds by observing carefully, try Kung Fu Panda.",
    picks: [
      {
        id: 82702,
        label: "A bigger world for Hiccup",
        reason: "The sequel turns the bond between one rider and one dragon into a question about leading a whole community. A major loss makes this installment more intense.",
      },
      {
        id: 9502,
        label: "A different way to train",
        reason: "A teacher finally notices what motivates his most awkward pupil. A contest over a dumpling captures the same pleasure as Hiccup discovering how Toothless learns.",
      },
      {
        id: 277834,
        label: "Beyond the village boundary",
        reason: "A chief’s child challenges a rule designed to keep everyone safe. The open ocean offers the same rush as the first flight over Berk.",
      },
      {
        id: 19995,
        label: "Learning to fly together",
        reason: "An outsider has to understand a living landscape before he can ride its flying creatures. The military conflict makes this a longer, more intense choice for teens.",
      },
    ],
  },
  {
    slug: "ratatouille",
    seed: 2062,
    intro: "Watch Fantastic Mr. Fox for another animal with an irresistible appetite or Soul for a working artist trying to get one big break.",
    picks: [
      {
        id: 10315,
        label: "Food and temptation",
        reason: "A fox with a respectable job keeps sneaking back to the farm. The pleasure of a perfect bite is matched by the pleasure of planning an elaborate theft.",
      },
      {
        id: 508442,
        label: "An artist getting a chance",
        reason: "A music teacher lands a coveted gig and immediately risks losing it. Like Remy, he has to decide how much of his identity rests on professional recognition.",
      },
      {
        id: 22794,
        label: "Kitchen chaos",
        reason: "A young inventor makes meals fall from the sky. Choose this for children who loved the runaway kitchen scenes and would happily watch a pancake bury a school.",
      },
      {
        id: 976573,
        label: "A family business",
        reason: "A daughter who knows every corner of her father’s shop discovers a talent for glassmaking. The tension between loyalty and creative ambition echoes Remy’s arguments with his father.",
      },
    ],
  },
  {
    slug: "wall-e",
    seed: 10681,
    intro: "Start with Up for a nearly wordless love story. For a playful take on the things people leave in the ocean, try Ponyo.",
    picks: [
      {
        id: 14160,
        label: "A story told through objects",
        reason: "A mailbox, a pair of chairs and a scrapbook carry years of meaning. Watch how much you learn about a relationship before the adventure even begins.",
      },
      {
        id: 12429,
        label: "An ocean full of human leftovers",
        reason: "A small fish gets trapped in a jar near the shore. The rescue leads to a friendship that crosses species and a playful look at what humans leave behind.",
      },
      {
        id: 137106,
        label: "An ordinary worker breaks routine",
        reason: "A construction worker follows the same instructions every morning until he finds a mysterious object. The bright, talkative comedy makes a lively change of pace.",
      },
      {
        id: 62,
        label: "Machines in space",
        reason: "For older viewers who loved the long, quiet stretches aboard the ship, try this slow voyage into the unknown. Its computer is a far more unsettling presence than WALL·E.",
      },
    ],
  },
  {
    slug: "the-nightmare-before-christmas",
    seed: 9479,
    intro: "Coraline shares director Henry Selick’s eye for eerie handmade worlds. For a warmer Christmas story with ghosts and songs, choose The Muppet Christmas Carol.",
    picks: [
      {
        id: 14836,
        label: "A door into another world",
        reason: "A girl finds a better-looking version of her home with a disturbing condition attached. The button eyes and sustained danger make this the scariest family pick here.",
      },
      {
        id: 10437,
        label: "A holiday ghost story",
        reason: "A very serious Scrooge shares the screen with singing vegetables and a pair of heckling ghosts. The final spirit still delivers a genuine chill.",
      },
      {
        id: 10315,
        label: "The craft of stop motion",
        reason: "Watch the fur shift as the characters move through meticulously furnished tunnels. This is a drier comedy for anyone fascinated by the physical detail of Halloween Town.",
      },
      {
        id: 354912,
        label: "Music among the skeletons",
        reason: "A living boy crosses into a city of the dead. The bright streets and family celebrations offer a different way to imagine a world populated by skeletons.",
      },
    ],
  },
  {
    slug: "moana",
    seed: 277834,
    intro: "Choose Mulan for a daughter setting out to protect her family or Tangled for a musical journey with a reluctant traveling companion.",
    picks: [
      {
        id: 10674,
        label: "Leaving home for family",
        reason: "Mulan takes her father’s place in the army. The training songs are exuberant, but the discovery of a destroyed village gives the journey a serious turn.",
      },
      {
        id: 38757,
        label: "An unlikely traveling pair",
        reason: "A sheltered artist recruits a thief to help her reach a festival. Like Maui, he has to learn that his companion can handle more than he expects.",
      },
      {
        id: 568124,
        label: "Songs about responsibility",
        reason: "Mirabel tries to save a home that is literally cracking under family pressure. The songs give several relatives a chance to explain what the community expects of them.",
      },
      {
        id: 10144,
        label: "A view from beneath the waves",
        reason: "Ariel looks toward land with the same longing Moana feels for the horizon. Choose the animated original for a shorter musical with a memorable sea witch.",
      },
    ],
  },
];
