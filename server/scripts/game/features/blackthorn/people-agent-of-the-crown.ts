import { creature, type Being } from '@uojs/server/scripting';
import { LAYER, bePerson } from '../../people/_people.ts';

/**
 * An Agent of the Crown (Publishes 84 and 85: "NPCs located in each loyalty
 * city"; from Publish 85 "in Castle Blackthorn in Trammel and within the
 * loyalty cities in Felucca"), placed by the world's spawns. "the Agent Of
 * The Crown": a man in a chain tunic and thigh boots of a dark blue, an obi
 * and body sash of red, a gold ring and an epaulette; he cannot be harmed,
 * stands where he is, and raises any ghost who comes near as a shrine's
 * healer does. Double-clicked he shows the artifacts bearing the crest of
 * Blackthorn he gives for points; his menu turns in Minax's artifacts and
 * claims Blackthorn's (game/features/blackthorn/index.ts). His tooltip
 * says "Minax Artifact Turn in Officer".
 */
export default creature('agent of the crown', {
  name: 'the Agent Of The Crown',
  bodies: [400],
  hits: [1000, 1000],
  damage: [10, 23],
  str: 350,
  dex: 125,
  int: 250,
  aggroRange: 0,
  invulnerable: true,
  healer: true,
  notoriety: 'innocent',
  fame: 1000,
  karma: 10000,
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the Agent Of The Crown');
    self.data['cantWalk'] = true;
    self.dress(0x13bf, LAYER.innerTorso, { hue: 2106 }); // chain tunic
    self.dress(0x1711, LAYER.shoes, { hue: 2106 }); // thigh boots
    self.dress(0x27a0, LAYER.waist, { hue: 1775 }); // obi
    self.dress(0x1541, LAYER.middleTorso, { hue: 1775 }); // body sash
    self.dress(0x108a, 8); // gold ring
    self.dress(0x9985, LAYER.outerTorso); // epaulette
  },
  onThink(self) {
    self.engine.offerLife(self);
  },
  onUse(self, by) {
    self.engine
      .service<{ showRewards(agent: Being, by: Being): void }>('blackthorn-dungeon')
      ?.showRewards(self, by);
  },
});
