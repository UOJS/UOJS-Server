import { tellRefusal } from '../network/outgoing/items.ts';
import { systemMessage } from '../network/outgoing/world.ts';
import type { GameLoop } from './game-loop.ts';
import { disrupt } from './hiding.ts';
import type { Mobile } from './mobile.ts';
import { SKILL_NAMES } from './skills.ts';
import type { World } from './world.ts';

/**
 * Using a skill from the skill list.
 *
 * What each skill does is a script (server/scripts/game/skills). What is
 * here is what every skill shares: the dead use none, one clock covers them
 * all (a skill used is a pause before any other, as in the game), none may
 * be used while a spell is in the making, and using one breaks whatever
 * quiet state the user was in. A skill no script speaks for answers that it
 * cannot be used directly, which is also what the game says of the skills
 * that never could be.
 */
export class SkillUseSystem {
  private readonly world: World;
  private readonly loop: GameLoop;

  constructor(world: World, loop: GameLoop) {
    this.world = world;
    this.loop = loop;
  }

  /**
   * Set by the script system: has a skill's script do what the skill does.
   * The pause before the next skill in milliseconds, or undefined if no
   * script speaks for that skill.
   */
  scripted: ((mobile: Mobile, skill: number) => number | undefined) | undefined;
  /** Set by the script system: whether a script speaks for a skill. */
  isScripted: ((skill: number) => boolean) | undefined;

  private tell(mobile: Mobile, text: string): void {
    mobile.client?.send(systemMessage(text));
  }

  /** A player has chosen a skill from their list. */
  use(mobile: Mobile, skill: number): void {
    if (mobile.dead) return this.tell(mobile, 'You cannot do that while dead.');
    if (!this.isScripted?.(skill)) return this.tell(mobile, 'That skill cannot be used directly.');
    const forbidden = this.world.forbidden?.('skill', mobile, SKILL_NAMES[skill] ?? '');
    if (forbidden !== undefined) return tellRefusal(mobile.client, forbidden);
    // One clock for every skill, and none while a spell is in the making.
    if (this.loop.now() < mobile.nextSkillAt || mobile.castTimer || mobile.spellTarget) {
      return this.tell(mobile, 'You must wait a few moments to use another skill.');
    }
    disrupt(this.world, mobile);
    mobile.nextSkillAt = this.loop.now() + (this.scripted?.(mobile, skill) ?? 0);
  }
}
