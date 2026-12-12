import {
  castsSpells,
  creature,
  lootPack,
  poisonBite,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';

/**
 * The warriors of Kotl City's battle simulation, from Time of Legends
 * (Publish 94; game/features/kotl-city/ calls them up): the spectral Kotl warrior (a
 * lizardman's body) and the spectral myrmidex warrior, both of colour 2951.
 * Each goes for people on sight, casts spells, poisons with its blows
 * (deadly), and no poison up to deadly harms it; and each side goes for the
 * other's warriors on sight. A kill counts four times its fame toward an
 * Artifact of the Kotl.
 *
 * Each comes in two builds, by where it appears: on the city's bare ground,
 * 330 to 360 hit points and resisting 40 to 50 of physical harm, 30 to 40 of
 * fire and cold, 90 to 100 of poison and 80 to 90 of energy; on its built
 * floor, 1,200 to 1,400 hit points and next to nothing (1 to 10, poison 8 to
 * 10, energy 5 to 10). The second is laid on by the simulation as it calls
 * one up (`floorBuild`).
 */

/** Each side's foes: the other side's warriors. */
const FOES: Readonly<Record<string, string>> = {
  spectralkotlwarrior: 'spectralmyrmidexwarrior',
  spectralmyrmidexwarrior: 'spectralkotlwarrior',
};

/** A warrior not fighting goes for the nearest of the other side within ten tiles that it can see. */
function onThink(self: Creature): void {
  if (self.fighting || self.dead) return;
  const foe = FOES[self.kind];
  const found = self
    .nearby(10)
    .find((other) => other.kind === foe && !other.dead && self.lineTo(other));
  if (found) self.attack(found);
}

const warrior = (name: string, bodies: number[], sound: number): CreatureScript => ({
  name,
  bodies,
  hue: 2951,
  hits: [330, 360],
  damage: [18, 22],
  stepSeconds: 0.4,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [90, 100],
    energy: [80, 90],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound,
  fame: 16000,
  karma: -16000,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('rich', 2)],
  onThink,
  since: 'tol',
});

export default [
  creature('spectral kotl warrior', warrior('a spectral kotl warrior', [0x24], 417)),
  creature('spectral myrmidex warrior', warrior('a spectral myrmidex warrior', [1403], 959)),
];
