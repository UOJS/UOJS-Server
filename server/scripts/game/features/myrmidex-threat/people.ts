import { creature, lootPack } from '@uojs/server/scripting';
import { bePerson } from '../../people/_people.ts';

/**
 * Britannian infantry, Sir Geoffrey's soldiers in the Myrmidex Pits (Time of
 * Legends, Publish 93: features/myrmidex-threat/index.ts sends them). Men in plate,
 * a kilt and a body sash, with a halberd: 2,400 hit points, 115 to 150
 * strength, 150 dexterity, 120 in the fighting skills, Tactics, Anatomy and
 * Resisting Spells; 7,500 fame and 4,500 karma; a rich loot pack (none for
 * the battle's waves). They are of the Eodonians' side: they go for the
 * Myrmidex's and leave the Eodonians' be, and in the pits anyone may attack
 * them. Their arms and armour are blessed and stay with them. Each swing,
 * half the time, is one of the halberd's two moves.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('britannian infantry', {
  name: 'a Britannian',
  bodies: [0x190],
  hits: [2400, 2400],
  damage: [12, 17],
  str: 132,
  dex: 150,
  int: 35,
  stepSeconds: 0.3,
  wrestling: 120,
  tactics: 120,
  anatomy: 120,
  skills: {
    'Resisting Spells': 120,
    Swordsmanship: 120,
    Fencing: 120,
    'Mace Fighting': 120,
  },
  resists: { physical: 25, fire: 15, cold: 10, poison: 15, energy: 10 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'attackable',
  fame: 7500,
  karma: 4500,
  loot: [...lootPack('rich')],
  since: 'tol',
  onSpawn(self) {
    bePerson(self, 'the Britannian', { skin: false });
    self.setHue(33779);
    self.setBaseStat('str', 115 + Math.floor(Math.random() * 36));
    self.setBaseStat('int', 25 + Math.floor(Math.random() * 20));
    for (const [graphic, layer, tint] of [
      [0x1415, 13, 0], // plate chest
      [0x1411, 4, 0], // plate legs
      [0x1410, 19, 0], // plate arms
      [0x1414, 7, 0], // plate gloves
      [0x1413, 10, 0], // plate gorget
      [0x1537, 24, 1175], // kilt
      [0x1541, 17, 1157], // body sash
      [0x143e, 2, 0], // halberd
    ] as const)
      self.dress(graphic, layer, { hue: tint }).set('blessed', true);
    self.data['weaponSkill'] = 'Swordsmanship';
    self.data['weaponMoves'] = ['WhirlwindAttack', 'ConcussionBlow'];
  },
  onDeath(self, killer, corpse) {
    self.engine
      .service<{ fallen(self: unknown, killer: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.fallen(self, killer, corpse);
  },
});
