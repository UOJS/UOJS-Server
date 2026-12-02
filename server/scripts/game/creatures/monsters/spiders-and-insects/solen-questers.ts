import { creature, type CreatureScript } from '@uojs/server/scripting';

/**
 * The solens who give quests, from Age of Shadows on (game/features/solen-hives/index.ts):
 * an ambitious solen queen of each colony, red and black,
 * and each colony's Solen Matriarch. Like all questers they cannot be hurt
 * and never fight; unlike most, they move about their chamber. The black
 * colony's are darker. They are spawned in the hives.
 */
const quester = (name: string, body: number, hue: number | undefined): CreatureScript => ({
  name,
  bodies: [body],
  ...(hue !== undefined ? { hue } : {}),
  hits: [100, 100],
  damage: [1, 1],
  stepSeconds: 0.8,
  wrestling: 100,
  aggroRange: 0,
  invulnerable: true,
  sounds: { idle: 0x10d },
  since: 'aos',
});

export default [
  creature('red ambitious solen queen', quester('an ambitious solen queen', 0x30f, undefined)),
  creature('black ambitious solen queen', quester('an ambitious solen queen', 0x30f, 0x453)),
  creature('red solen matriarch', quester('the solen matriarch', 0x328, undefined)),
  creature('black solen matriarch', quester('the solen matriarch', 0x328, 0x44e)),
];
