import { cannae } from "../battles/cannae.ts";
import { trasimene } from "../battles/trasimene.ts";
import { trebia } from "../battles/trebia.ts";
import type { War } from "./war.ts";

/** `id-1` up to `id-n`. */
const each = (id: string, n: number, from = 1) => Array.from({ length: n }, (_, i) => `${id}-${from + i}`);
/** At Cannae every fourth company of the centre was Iberian (Polybius 3.114 has them stand by turns with the Gauls). */
const mixed = (ids: string[], share: number) => ids.map((id): [string, number] => [id, share]);

/**
 * From the Trebia to Cannae. Which body stood where follows its arms and people. That these were the same men in each battle
 * is a guess, and so are the names of the two Gallic bodies, though both peoples marched with him.
 */
export const hannibal: War = {
  id: "hannibal",
  title: "Hannibal's war",
  army: "Carthage",
  bodies: {
    "libyans-1": "First Libyans",
    "libyans-2": "Second Libyans",
    iberians: "Iberians",
    insubres: "Insubrian Gauls",
    boii: "Boian Gauls",
    light: "Slingers and spearmen",
    horse: "Gallic and Iberian horse",
    numidians: "Numidian horse",
  },
  chapters: [
    {
      battle: trebia,
      story: "You have brought this army over the Alps, and the snow has kept half of it. Those who stand here will follow you as far as you can lead them. Rome has many armies. You have one.",
      units: {
        "libyans-1": ["africans-1"],
        "libyans-2": ["africans-2"],
        iberians: ["iberians-1", "iberians-2"],
        insubres: ["celts-1", "celts-2"],
        boii: ["celts-3", "celts-4"],
        light: each("light", 3),
        horse: ["heavy-left", "heavy-right"],
        numidians: ["numidians-left", "numidians-right"],
      },
    },
    {
      battle: trasimene,
      story: "The winter has killed the elephants, and the marshes of the Arno have cost you an eye. But the Gauls have seen Rome beaten, and every body of your army has grown. A new consul follows you along the lake.",
      units: {
        "libyans-1": ["africans-front-1", "africans-rear-1"],
        "libyans-2": ["africans-front-2", "africans-rear-2"],
        iberians: ["iberians-1", "iberians-2"],
        insubres: ["gauls-north-1", "gauls-north-2"],
        boii: ["gauls-south-1", "gauls-south-2"],
        light: ["light-1", "light-2"],
        horse: ["heavy-front", "heavy-rear"],
        numidians: ["numidians-1", "numidians-2"],
      },
      joined: { men: 6000, who: "Gauls" },
    },
    {
      battle: cannae,
      story: "Hardly one Roman came back from the lake. Now Rome sends out the greatest army it ever raised, and every man in it is new to you. In your own line stand those who have been with you since the Alps.",
      units: {
        "libyans-1": ["libyans-1", "libyans-2"],
        "libyans-2": ["libyans-3", "libyans-4"],
        iberians: mixed(each("centre", 10), 0.25),
        insubres: mixed(each("centre", 5), 0.75),
        boii: mixed(each("centre", 5, 6), 0.75),
        light: each("light", 4),
        horse: ["hasdrubal-1", "hasdrubal-2"],
        numidians: ["numidians-1", "numidians-2"],
      },
      joined: { men: 6000, who: "men from the south of Italy" },
    },
  ],
  end: "Rome has no army left in Italy. Your men look at the open road to the city, and then at you.",
};
