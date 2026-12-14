import { aquarium } from "./aquarium";
import { cats } from "./cats";
import { aurora, galaxy, matrix, meteors, sakura } from "./effects";
import { butterflies } from "./butterflies";
import { crabs } from "./crabs";
import { cranes } from "./cranes";
import { dragonflies } from "./dragonflies";
import { frogs } from "./frogs";
import { jellyfish } from "./jellyfish";
import { koi } from "./koi";
import { bats, bees, fireflies, turtles } from "./wildlife";

export const ANIMALS = {
  galaxy,
  aquarium,
  cats,
  sakura,
  turtles,
  aurora,
  bees,
  meteors,
  bats,
  matrix,
  fireflies,
  cranes,
  koi,
  butterflies,
  jellyfish,
  dragonflies,
  frogs,
  crabs,
};

export type AnimalKey = keyof typeof ANIMALS;

export const ANIMAL_KEYS = Object.keys(ANIMALS) as AnimalKey[];
