import { creature, lootPack } from '@uojs/server/scripting';

const RAMPAGE = 740;
const FISTS_OF_FURY = 741;
interface MasteryArts {
  creatureUse(creature: unknown, spell: number): boolean;
  has(who: unknown, spell: number): boolean;
}

/**
 * An anchisaur, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * lumbering quadriped". Goes for people on sight. Its moves are Disarm and
 * Paralyzing Blow (game/creatures/_creature-moves.ts). Its body yields 6 meat and 11 hides.
 *
 * Now and then in a fight (every 45 to 70 seconds) it uses Wrestling's
 * mastery: Rampage, or, half the time or while it rampages already, Fists
 * of Fury (game/skills/mastery-abilities.ts), as a master of the third level does.
 *
 * Left out: the publish's "infectious breath", in no source with numbers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('anchisaur', {
  name: 'an anchisaur',
  bodies: [1292],
  hits: [2663, 3718],
  damage: [16, 19],
  str: 476,
  dex: 176,
  int: 397,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 100,
  anatomy: 100,
  skills: { 'Resisting Spells': 110, 'Detecting Hidden': 80, Parrying: 80 },
  resists: {
    physical: [3, 4],
    fire: [3, 4],
    cold: [1, 1],
    poison: [2, 3],
    energy: [2, 3],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 8000,
  karma: -8000,
  treasureLevel: 1,
  carves: { meat: 6, hides: 11, dragonBlood: 6 },
  sound: 422,
  loot: [...lootPack('filthy rich')],
  since: 'tol',
  onThink(self) {
    if (!self.target || self.target.dead) return;
    const next = Number(self.data['nextMastery'] ?? 0);
    if (self.engine.now() < next) return;
    const arts = self.engine.service<MasteryArts>('mastery-abilities');
    if (!arts) return;
    arts.creatureUse(
      self,
      arts.has(self, RAMPAGE) || Math.random() > 0.5 ? FISTS_OF_FURY : RAMPAGE,
    );
    self.data['nextMastery'] = self.engine.now() + 45 + Math.floor(Math.random() * 26);
  },
});
