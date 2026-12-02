import type { Being, Thing } from '@uojs/server/scripting';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';

/**
 * Makes a thing an artifact: its name by the client's number, its colour (one
 * of its hues at random), its properties, skill bonuses, slayers and damage
 * kinds, what its armour resists, and its condition. Paragons, Doom and
 * Mondain's Legacy's minor artifacts give artifacts this way.
 *
 * Here too is what paragons and Mondain's Legacy's named creatures share:
 * how likely an artifact is, and who has earned the chance of one.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export function dressArtifact(made: Thing, artifact: Artifact): void {
  made.set('cliloc', artifact.cliloc);
  made.setHue(artifact.hues[Math.floor(Math.random() * artifact.hues.length)] ?? 0);
  if (artifact.properties) made.set('properties', { ...artifact.properties });
  if (artifact.skillBonuses) made.set('skillBonuses', { ...artifact.skillBonuses });
  if (artifact.slayer) made.set('slayer', artifact.slayer);
  if (artifact.slayer2) made.set('slayer2', artifact.slayer2);
  if (artifact.damageKinds) made.set('damageKinds', { ...artifact.damageKinds });
  // Its armour resists what the artifact does in place of its kind's, and anything added besides.
  const resists: Record<string, number> = { ...(artifact.resists ?? {}) };
  // What its graphic resists already: armour's, or clothing's (a hat's) by its look.
  const own = made.arms?.resists ?? made.engine.resistsOf(made.graphic);
  for (const [kind, value] of Object.entries(artifact.baseResists ?? {}))
    resists[kind] = (resists[kind] ?? 0) + value - (own?.[kind as keyof typeof own] ?? 0);
  for (const kind of Object.keys(resists)) if (resists[kind] === 0) delete resists[kind];
  if (Object.keys(resists).length > 0) made.set('resists', resists);
  if (artifact.durability) {
    made.set('hits', artifact.durability);
    made.set('maxHits', artifact.durability);
  }
  made.set('artifact', true);
}

/**
 * The chance of an artifact from a creature of so much fame, for someone of
 * so much luck: one in max(10, 100 × (0.83 − log10(fame / 6000 + 0.001)))
 * scaled by (100 − √luck) / 100, each step rounded to three places as the
 * game rounds it, the fame held at 32,000. A paragon's, and a named creature's
 * of Mondain's Legacy.
 */
export function artifactChance(fame: number, luck: number): number {
  const famed = Math.min(32000, fame);
  const log =
    Math.round(Math.log10(Math.round((famed / 6000) * 1000) / 1000 + 0.001) * 1000) / 1000;
  return 1 / ((Math.max(10, 100 * (0.83 - log)) * (100 - Math.sqrt(Math.max(0, luck)))) / 100);
}

/**
 * Who has earned the chance of an artifact from a creature that has just
 * died: each player with a right to its loot (game/combat/corpses.ts, from Samurai Empire
 * on), or where nobody has one (an earlier era) its killer, or its killer's
 * master for a pet's kill. Only players, and with `alive`, only the living.
 */
export function earnedBy(
  victim: Being,
  killer: Being | undefined,
  find: { being(serial: number): Being | undefined },
  rights: readonly number[] | undefined,
  alive = false,
): Being[] {
  const named = (rights ?? []).flatMap((serial) => {
    const who = find.being(serial);
    return who?.isPlayer ? [who] : [];
  });
  const by =
    killer && !killer.isPlayer && killer.masterSerial !== undefined
      ? find.being(killer.masterSerial)
      : killer;
  const earned = named.length > 0 ? named : by?.isPlayer && !by.is(victim) ? [by] : [];
  return alive ? earned.filter((who) => !who.dead) : earned;
}
