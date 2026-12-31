import { addressOf, led } from "../shared/led.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import { battles } from "./all.ts";
import * as alesia from "./alesia.plans.ts";
import * as cannae from "./cannae.plans.ts";
import * as carrhae from "./carrhae.plans.ts";
import * as gaugamela from "./gaugamela.plans.ts";
import * as hydaspes from "./hydaspes.plans.ts";
import * as issus from "./issus.plans.ts";
import * as leuctra from "./leuctra.plans.ts";
import * as marathon from "./marathon.plans.ts";
import * as pharsalus from "./pharsalus.plans.ts";
import * as plataea from "./plataea.plans.ts";
import * as pydna from "./pydna.plans.ts";
import * as teutoburg from "./teutoburg.plans.ts";
import * as thermopylae from "./thermopylae.plans.ts";
import * as trasimene from "./trasimene.plans.ts";
import * as trebia from "./trebia.plans.ts";
import { brew, type Recipe, type Trial } from "./trials.ts";
import * as zama from "./zama.plans.ts";

/** What a general does when he comes back after a defeat. */
export interface Return {
  /** In a few words, to choose it by. */
  name: string;
  /** What he does differently, for whoever has to beat it. */
  says: string;
  plan: Plan;
}

type Chosen = [name: string, says: string, recipe: Recipe];

/** What each general tries, put together from the trials of his own side. The mildest plan comes first, since he takes the first that beats the player's. */
const chosen: Record<string, [Trial[], ...Chosen[]]> = {
  cannae: [cannae.others,
    ["his left horse waits", "Now the allied horse stays where it is, while the legions come on.", { "": "The Roman horse waits for Hasdrubal", "roman-horse": "Varro's plan" }],
    ["his light troops stay behind", "Now his light troops stay put, and the legions come on past them.", { "": "own", velites: "hold" }],
    ["his second lines watch your Libyans", "Now his second lines turn on your Libyans, and the triarii guard his back.", { "": "The second lines turn on the Libyans" }],
  ],
  "thermopylae/persia": [thermopylae.trials,
    ["his allies queue behind him", "Now all his allies stand in the pass behind the Spartans, and nobody goes home.", { "": "The Spartans in front, all the allies queued behind them" }],
  ],
  carrhae: [carrhae.others,
    ["his horse rides at your archers", "Now his horse rides at your archers, and Publius marches out beside it.", { "": "The horse goes for the archers, the foot stands", publius: "The whole army marches at the camels" }],
    ["his allied horse rides out", "Now the allied horse rides straight out before the square.", { "": "own", "allied-horse": "The whole army marches at the camels" }],
  ],
  "carrhae/rome": [carrhae.trials,
    ["his lancers ride at Publius", "Now his lancers in mail ride at Publius at once, and the archers close the ring.", { "": "Ring, lancers go for Publius's horse at once" }],
    ["all his archers in front", "Now all his archers gather before the front of your square.", { "": "All archers before the front of the square" }],
  ],
  pydna: [pydna.others,
    ["his Guard meets your elephants", "Now his Guard turns on your elephants, with the Gauls beside it.", { "": "The Guard meets the elephants, the Gauls stand beside it, the Paeonians wait" }],
    ["his horse rides round", "Now half his horse rides round your left wing, while the Guard meets your elephants.", { "": "The same, but the King's horse goes round the left wing" }],
    ["all his pikes at once", "Now his whole army comes on at once.", { "": "Everyone straight ahead" }],
  ],
  "pydna/macedon": [pydna.trials,
    ["his left wing attacks too", "Now the allies on his left attack as well.", { "": "The left wing attacks as well", greeks: "hold", first: "The men at the stream stand" }],
  ],
  marathon: [marathon.others,
    ["his sea wing gives ground", "Now the wing by the sea gives ground before yours.", { "": "The wings give ground before the Greek wings", inland: "hold" }],
    ["his sea wing marches inland", "Now the wing by the sea marches away inland, behind the others.", { "": "own", sea: "Everybody marches off inland", horse: "The wings give ground before the Greek wings" }],
  ],
  trebia: [trebia.others,
    ["he waits for you", "Now his foot waits for you, and the Roman horse goes to look for Mago.", { "": "Nobody moves", "horse-right": "The horse goes for Mago together" }],
  ],
  "trebia/rome": [trebia.trials,
    ["as it was in history", "Now he fights as he did in history.", { "": "Hannibal's plan" }],
    ["his elephants at your horse", "Now his elephants go for your horse.", { "": "The elephants go for the horse" }],
    ["everyone straight ahead", "Now everyone comes straight at you, but for the slingers and spearmen.", { "": "Everyone straight ahead", light: "Nobody moves" }],
  ],
  zama: [zama.others,
    ["he halts half way", "Now his whole army stops half way, and waits for you there.", { "": "Everyone 150 m straight ahead" }],
  ],
  gaugamela: [gaugamela.others,
    ["more horse guards him", "Now the horse beside him stays there to guard him.", { "": "The horse beside the king stays with him" }],
    ["his foot fills the gap", "Now the Persians on foot fill the hole beside him, and his horse stays to guard him.", { "": "The hole filled, the horse beside the king stays with him" }],
    ["only his wings attack", "Now only his wings attack.", { "": "Only the wings attack" }],
  ],
  pharsalus: [pharsalus.others,
    ["all his horse at yours", "Now all his horse goes straight for yours.", { "": "own", labienus: "at horse" }],
    ["his horse comes straight on", "Now his horse comes straight on, and rides round nobody.", { "": "own", labienus: "Everyone straight ahead" }],
    ["his last horse at your fourth line", "Now the last line of his horse goes for your fourth line.", { "": "own", "labienus-4": "at fourth" }],
  ],
  trasimene: [trasimene.others,
    ["his horse searches the hills", "Now his horse rides ahead into the hills, to look for yours.", { "": "The horse rides ahead into the hills" }],
  ],
  "trasimene/rome": [trasimene.trials,
    ["his northern Gauls lie closer", "Now the northern Gauls lie closer to the road, and the Libyans come down it to meet you.", { "": "The Gauls lie closer to the road", "gauls-south": "The Iberians strike the head of the column" }],
    ["all his Gauls lie closer", "Now all his Gauls lie closer to the road, and the southern ones wait there for you.", { "": "The Gauls lie closer to the road", "gauls-south": "hold", light: "The Libyans go to meet the column", iberians: "Hannibal's ambush" }],
  ],
  plataea: [plataea.others,
    ["his horse stays at home", "Now his horse stays where it is.", { "": "own", horse: "hold" }],
    ["his Greeks at the Athenians", "Now all his Greeks go for the Athenians together.", { "": "All the Greeks of the King at the Athenians" }],
    ["his Persians draw back", "Now his Persians draw back, while the others go for the Athenians.", { "": "The Persians draw back while the Athenians are beaten" }],
  ],
  issus: [issus.others,
    ["his horse meets you at the river", "Now the horse beside him meets you at the river.", { "": "Kinsmen and left horse meet Alexander at the river" }],
    ["his men come down the mountain", "Now his men on the mountain come down at your Companions.", { "": "own", mountain: "at companions" }],
    ["his Cardacians cross the river", "Now the Cardacians on his left cross the river to meet your pikes.", { "": "own", "cardaces-left": "at phalanx-right" }],
  ],
  leuctra: [leuctra.others,
    ["his allies come round", "Now his allies come round against the side of your column.", { "": "The king stands and the allies come round", "laconian-horse": "hold", spartans: "own" }],
    ["his allies hang back", "Now only his Spartans attack, and his allies stand.", { "": "The regiments attack, the allies stand" }],
    ["he waits for you", "Now he waits for you, and only his horse rides out.", { "": "Nobody moves but the horse" }],
  ],
  alesia: [alesia.others,
    ["both his armies at one place", "Now the men of Alesia climb where the army outside climbs too.", { "": "The men of Alesia climb beside the guards" }],
    ["his last wave meets the horse", "Now his last wave turns on your horse.", { "": "The last wave turns on the horse" }],
  ],
  "alesia/gaul": [alesia.trials,
    ["his horse at your first wave", "Now his horse rides at your first wave.", { "": "own", horse: "at first" }],
    ["his horse stays in camp", "Now his horse stays where it is.", { "": "The horse stays where it is" }],
  ],
  teutoburg: [teutoburg.others,
    ["the Seventeenth goes into the wood", "Now the Seventeenth Legion goes into the wood to fight you there.", { "": "own", seventeen: "Everyone into the wood" }],
    ["the Eighteenth goes into the wood", "Now the Eighteenth Legion, his own, goes into the wood to fight you there.", { "": "own", eighteen: "Everyone into the wood" }],
  ],
  "teutoburg/rome": [teutoburg.trials,
    ["he leaves the baggage alone", "Now nobody stops to plunder your baggage.", { "": "The Bructeri leave the baggage alone" }],
    ["everyone at your head", "Now nearly all his men go for the head of your column.", { "": "Everyone at the head of the column", companions: "Nobody moves" }],
    ["as it was in history", "Now he fights as he did in history.", { "": "Arminius's plan" }],
  ],
  hydaspes: [hydaspes.others,
    ["all his right horse at Coenus", "Now all his right horse goes for Coenus.", { "": "The right horse at Coenus" }],
    ["his left horse at the Bactrians", "Now his left horse goes for your men of Bactria and Scythia.", { "": "own", "horse-left": "at eastern-horse" }],
    ["his elephants at your pikes", "Now all his elephants go for your pikes, and the foot on his right stays.", { "": "own", elephants: "at phalanx", "foot-right": "hold" }],
  ],
};

const planned = ([trials, ...plans]: [Trial[], ...Chosen[]], { armies: [own, foe], ...battle }: Scenario): Return[] =>
  plans.map(([name, says, recipe]) => ({ name, says, plan: brew({ ...battle, armies: [foe, own] }, trials, recipe) }));

/** The further plans of the general whom the player fights, by the address of the side that the player leads. Each beats some good plan and loses to another, see `returns.test.ts`. */
export const returns: Record<string, Return[]> = Object.fromEntries(battles.flatMap((battle) => ([0, 1] as Side[]).flatMap((side) => {
  const plans = chosen[addressOf(battle, side)];
  return plans ? [[addressOf(battle, side), planned(plans, led(battle, side))]] : [];
})));
