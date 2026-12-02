import { creature } from '@uojs/server/scripting';
import { look, type Look } from '../_giver.ts';

/**
 * The Queen's court in the Royal City's palace, from Stygian Abyss on, none
 * of whom can be hurt:
 *
 * - Zhah the Gargoyle Queen: a gargoyle woman with a tiara of horns, in
 *   leather (chest, arms, legs and kilt), talons and cloth wing armour, all
 *   of one bright blue, a serpentstone staff in hand.
 * - Xeninlor the Security Advisor: a gargoyle man who stands where he is, in
 *   a cloth chest, kilt and legs each of a neutral colour, with a
 *   serpentstone staff.
 * - Prassel the Security Liason: a human man, with hair and a beard, in a
 *   tunic and short pants each of a neutral colour and boots, a halberd in
 *   hand. A human in the gargoyles' city, and stays one.
 *
 * Their looks are here so that a quest's file can name them as givers
 * (`mlQuester('xeninlor', ...)`): the kinds are `queenzhah`, `xeninlor` and
 * `prassel`, as the world's spawn points name them.
 */
const BLUE = 0x4f2;

export const ZHAH: Look = {
  name: 'Zhah',
  title: 'the Gargoyle Queen',
  female: true,
  race: 'gargoyle',
  hair: [0x42ab, 'hair'],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x41d8, 3, BLUE], // leather talons
    [0x303, 13, BLUE], // female gargish leather chest
    [0x305, 4, BLUE], // female gargish leather legs
    [0x45a4, 20, BLUE], // gargish cloth wing armor
    [0x301, 19, BLUE], // female gargish leather arms
    [0x310, 24, BLUE], // female gargish leather kilt
    [0x0906, 2, 0], // serpent stone staff
  ],
};

export const XENINLOR: Look = {
  name: 'Xeninlor',
  title: 'the Security Advisor',
  female: false,
  race: 'gargoyle',
  hair: ['random', 'hair'],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x0406, 13, 'neutral'], // gargish cloth chest
    [0x0408, 24, 'neutral'], // gargish cloth kilt
    [0x040a, 4, 'neutral'], // gargish cloth legs
    [0x0906, 2, 0], // serpent stone staff
  ],
};

export const PRASSEL: Look = {
  name: 'Prassel',
  title: 'the Security Liason',
  female: false,
  hair: ['random', 'hair'],
  beard: ['random', 'hair'],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x1fa1, 17, 'neutral'], // a tunic
    [0x152e, 4, 'neutral'], // short pants
    [0x170b, 3, 0], // boots
    [0x143e, 2, 0], // a halberd
  ],
};

export default [
  creature('queen zhah', look(ZHAH)),
  creature('xeninlor', look(XENINLOR)),
  creature('prassel', look(PRASSEL)),
];
