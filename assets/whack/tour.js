// The tour: six places with four levels each, and somebody big at the end of every one.
export const WORLDS = [
  { name: "my desk", look: { place: "desk", light: "day", weather: "none", who: "mole" }, levels: [
    { name: "hello", note: "Only the middle row, and nobody is in a hurry.", rules: { keys: "middle", speed: "slow", long: 30, mix: {} }, stars: [260, 600, 1300] },
    { name: "the whole alphabet", note: "All the letters now. And somebody brought bombs.", rules: { keys: "letters", speed: "slow", long: 40, mix: { bomb: 0.16 } }, stars: [400, 700, 2000] },
    { name: "hard hats", note: "The tin ones need two hits.", rules: { keys: "letters", speed: "slow", long: 45, mix: { tin: 0.55, bomb: 0.12, crew: 1 } }, stars: [350, 1200, 2600] },
    { name: "the big mole", note: "He took the esc key, so there’s no way out.", rules: { mode: "boss", keys: "letters", long: 90, health: 28 } },
  ] },
  { name: "the garden", look: { place: "garden", light: "day", weather: "petals", who: "rabbit" }, levels: [
    { name: "runners", note: "The green ones don’t stay on one key.", rules: { keys: "letters", speed: "slow", long: 45, mix: { runner: 1.4, bomb: 0.1 } }, stars: [650, 1900, 4500] },
    { name: "spelling", note: "Type the word, in the right order.", rules: { mode: "words", keys: "letters", speed: "slow", long: 45, size: [3, 4] }, stars: [1000, 2300, 5500] },
    { name: "big families", note: "Hit one, and two small ones come up next door.", rules: { keys: "letters", speed: "slow", long: 45, mix: { mum: 0.9, gold: 0.12, bomb: 0.12 } }, stars: [700, 1800, 5000] },
    { name: "the big rabbit", note: "Watch his paws.", rules: { mode: "boss", keys: "letters", long: 90, health: 34 } },
  ] },
  { name: "the beach", look: { place: "beach", light: "evening", weather: "none", who: "frog" }, levels: [
    { name: "copy me", note: "Remember who came up, then press the same keys.", rules: { mode: "copy", keys: "middle" }, stars: [150, 440, 910] },
    { name: "thunder", note: "The purple ones hit everybody else for you.", look: { weather: "rain", light: "night" }, rules: { keys: "letters", speed: "normal", long: 45, mix: { bolt: 0.35, tin: 0.2, bomb: 0.16 } }, stars: [450, 2100, 6500] },
    { name: "numbers too", note: "One more row to reach.", rules: { keys: "numbers", speed: "slow", long: 50, mix: { gold: 0.1, runner: 0.2, bomb: 0.14, clock: 0.08 } }, stars: [1200, 3500, 5500] },
    { name: "the big frog", note: "He throws faster.", rules: { mode: "boss", keys: "letters", long: 90, health: 40 } },
  ] },
  { name: "the snow", look: { place: "snow", light: "day", weather: "snow", who: "penguin" }, levels: [
    { name: "cold fingers", note: "Blue ones slow everything down, and here you need that.", rules: { keys: "letters", speed: "fast", long: 45, mix: { ice: 0.24, bomb: 0.12 } }, stars: [300, 900, 2500] },
    { name: "don’t blink", note: "Three lives, and only quick ones.", rules: { mode: "lives", keys: "middle", speed: "fast", mix: { gold: 0.3, heart: 0.06 } }, stars: [250, 1900, 10000] },
    { name: "longer words", note: "These take both hands.", rules: { mode: "words", keys: "letters", speed: "normal", long: 60, size: [5, 7] }, stars: [1500, 3500, 8000] },
    { name: "the big penguin", note: "Don’t let him keep his fingers there.", rules: { mode: "boss", keys: "letters", long: 90, health: 46 } },
  ] },
  { name: "space", look: { place: "space", light: "night", weather: "none", who: "robot" }, levels: [
    { name: "heavy", note: "Orange ones make your hammer huge for a while.", rules: { keys: "letters", speed: "normal", long: 50, mix: { strong: 0.3, tin: 0.35, bomb: 0.1 } }, stars: [650, 3500, 5500] },
    { name: "every key", note: "Commas too.", rules: { keys: "everything", speed: "normal", long: 60, mix: { gold: 0.12, runner: 0.2, mum: 0.15, bomb: 0.16, clock: 0.06 } }, stars: [850, 3500, 7000] },
    { name: "copy me again", note: "All the letters this time.", rules: { mode: "copy", keys: "letters" }, stars: [150, 275, 650] },
    { name: "the big robot", note: "No feelings, but he does have fingers.", rules: { mode: "boss", keys: "letters", long: 90, health: 54 } },
  ] },
  { name: "the arcade", look: { place: "neon", light: "party", weather: "none", who: "mix" }, levels: [
    { name: "rush hour", note: "Everybody at once.", rules: { keys: "letters", speed: "fast", long: 60, mix: { gold: 0.12, strong: 0.06, bolt: 0.06, bomb: 0.12 } }, stars: [450, 3500, 8000] },
    { name: "careful", note: "Nearly half of them are bombs.", rules: { keys: "letters", speed: "normal", long: 45, mix: { bomb: 0.8, gold: 0.18 } }, stars: [500, 1400, 3500] },
    { name: "all of it", note: "Everything I made, for a minute and a half.", rules: { keys: "numbers", speed: "normal", long: 90, mix: null }, stars: [850, 5000, 13000] },
    { name: "the last one", note: "After this you’re done. I didn’t make more.", rules: { mode: "boss", keys: "letters", long: 110, health: 64 } },
  ] },
];
export const LEVELS = WORLDS.flatMap((world, w) => world.levels.map((level, l) => ({ ...level, world, id: `${w + 1}-${l + 1}`, look: { ...world.look, ...level.look }, rules: { mode: "minute", speed: "normal", long: 60, mix: null, ...level.rules } })));

// Words with every letter on the board.
export const WORDS = "cat dog sun hat key pig fox owl bee jam mud toy zip mole hole frog jump snow fish king wind lamp milk bird cake game luck rope star moon duck gold bomb quiz yoga desk word beach bread pizza tiger zebra melon music plant quick robot smile storm train viola wagon juice globe chair hammer rabbit pocket jungle banana wizard button cheese garden monkey planet puzzle rocket sleepy tunnel violet yellow bubble keyboard dolphin fingers penguin tickles volcano walking".split(" ");

export const BADGES = [
  ["first", "the first one", "Hit somebody."],
  ["ten", "ten in a row", "Hit ten in a row."],
  ["thirty", "thirty in a row", "Hit thirty in a row."],
  ["quick", "faster than me", "Hit somebody within 0.3 seconds."],
  ["clean", "clean", "Play a whole round with twenty hits and no wrong key."],
  ["thousand", "a thousand", "Get 1000 points in one round."],
  ["many", "three thousand", "Get 3000 points in one round."],
  ["fever", "too hot", "Fill the bar on the left."],
  ["storm", "lightning", "Hit four with one purple one."],
  ["runner", "got you", "Catch a runner on his last key."],
  ["family", "sorry", "Hit both small ones after the big one."],
  ["brave", "careful", "End a round with no bombs, when five came up."],
  ["words", "spelling", "Get ten words in one round."],
  ["memory", "good memory", "Copy eight in the right order."],
  ["boss", "esc", "Get the key back from the big one."],
  ["home", "nobody got away", "End a round of a minute with nobody getting away."],
  ["tour", "all the way", "Finish the last level."],
  ["stars", "every star", "Get all three stars on every level."],
  ["yours", "yours", "Change something about how it looks."],
  ["boom", "oops", "Set off five bombs in one round."],
];
