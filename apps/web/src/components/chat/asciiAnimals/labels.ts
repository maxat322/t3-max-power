import { msg } from "gt-react";
import type { AnimalKey } from "./animals";

export const ANIMAL_LABELS = {
  galaxy: msg("Galaxy"),
  aquarium: msg("Aquarium"),
  cats: msg("Cats"),
  sakura: msg("Cherry blossoms"),
  turtles: msg("Turtles"),
  aurora: msg("Northern lights"),
  bees: msg("Bees"),
  meteors: msg("Meteors"),
  bats: msg("Bats"),
  matrix: msg("Digital rain"),
  fireflies: msg("Fireflies"),
  cranes: msg("Cranes"),
  koi: msg("Koi carp"),
  butterflies: msg("Butterflies"),
  jellyfish: msg("Jellyfish"),
  dragonflies: msg("Dragonflies"),
  frogs: msg("Frogs"),
  crabs: msg("Crabs"),
} as const satisfies Record<AnimalKey, string>;
