// Everybody here is one of these: a person, an animal, a thing with a face, or a model somebody brought that has bones like a person. What's different about each of them is in here.
import { cleanLook } from "../suck/editor.js";
import { EMOTES, freshLook, randomLook } from "../suck/looks.js";
import * as animals from "./animal-kit.js";
import { ANIMALS, animalLook } from "./animals.js";
import { cleanFigure, figureKit, freshFigure, planOf, randomFigure } from "./figure.js";
import { DOING, thingKit, TRICKS } from "./thing.js";
import { cleanThing, freshThing, randomThing, THINGS } from "./things.js";

const MOVES = [["idle", "stand"], ["idle_talking", "talk"], ["wave", "wave"], ["dance", "dance"], ["laugh", "laugh"], ["jacks", "jumping jacks"], ["mickey", "bounce"], ["robot", "robot"]];

export const sortOf = (look) => (["animal", "thing", "figure"].includes(look?.kind) ? look.kind : "person");
// Something to look at until a model has arrived, or instead of one.
export const boxed = (look) => (look.kind === "figure" ? { ...freshThing("box"), name: look.name, size: look.size } : { ...look, thing: "box", model: "", turn: 0, upright: 0 });
// What a file turns into. With bones like a person's it moves like one, anything else gets a face, arms and legs.
export const fromModel = async (model, name, more = {}) => {
  const called = name.replaceAll("_", " ").slice(0, 24);
  try { await planOf(model); return freshFigure(model, called); } catch (problem) { console.info(name, problem.message); return { ...freshThing("own"), model, name: called, ...more }; }
};
// Someone new, but still made of the same file.
export const surprise = (sorts, look) => {
  if (look.kind === "figure") return randomFigure(look);
  const other = sorts.of(look).random();
  if (look.kind !== "thing" || look.thing !== "own") return other;
  return { ...look, ...Object.fromEntries(Object.entries(randomThing(true)).filter(([key]) => !["thing", "model", "name", "size", "turn", "upright", "eyeHigh", "eyeApart", "mouthHigh", "faceSide"].includes(key))) };
};

export const makeSorts = (kit, about) => {
  const sorts = {
    person: { kit: () => kit, clean: (look) => cleanLook(look, kit.sliders.list), fresh: () => freshLook(), random: () => ({ ...randomLook(kit.sliders.list), size: 1 }), word: () => "person", doing: MOVES, tricks: EMOTES },
    animal: { kit: (look) => animals.animalKit(look, about), clean: animals.cleanAnimal, fresh: () => animalLook("dog"), random: animals.randomAnimal, word: (look) => ANIMALS[look.base].label, doing: animals.DOING, tricks: [...animals.DOING.slice(1), ...animals.TRICKS] },
    figure: { kit: () => figureKit(kit), clean: cleanFigure, fresh: () => freshFigure(), random: () => freshFigure(), word: (look) => look.name || "model", doing: MOVES, tricks: EMOTES },
    thing: { kit: (look) => thingKit(look, about), clean: cleanThing, fresh: () => freshThing(), random: randomThing, word: (look) => THINGS[look.thing]?.[0] ?? (look.name || "model"), doing: DOING, tricks: [...DOING.slice(1), ...TRICKS] },
  };
  return { ...sorts, of: (look) => sorts[sortOf(look)], clean: (look) => sorts[sortOf(look)].clean(look) };
};
