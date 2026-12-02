import { system } from '@uojs/server/scripting';
import {
  blank,
  button,
  column,
  list,
  live,
  previews,
  sample,
  text,
  window,
  windowKind,
} from '../_ui/index.ts';

/**
 * What a shard adds that the client has no window for: skills that are not
 * in its list, and spells that are not in its book. Players see and use
 * theirs with these two commands, each of which is only there if there is
 * something to show. Each lists over pages, as many as fit, and stays open
 * as its pages are turned. Each is a kind of window of its own, so either
 * may stay open beside the other, and beside the game's windows.
 */

const SKILLS_WINDOW = windowKind(0x7d49, import.meta.url, "the shard's own skills");
const SPELLS_WINDOW = windowKind(0x7d44, import.meta.url, "the shard's own spells");

/** How tall either may be before its list goes on over pages. */
const MOST: readonly [number, number] = [1000, 440];

/** One of the shard's own skills, as its window shows it. */
interface SkillLine {
  name: string;
  points: number;
  usable: boolean;
}
type SkillPress = { use: string } | { page: number };

/** The shard's own skills, each with its points and, where it may be used, its button. */
const skillsSheet = (skills: readonly SkillLine[], page: number) =>
  window<SkillPress>(
    { title: 'Skills', width: 320, most: MOST, kind: SKILLS_WINDOW, gap: 'm' },
    text("These are this shard's own skills. Those of the game are in your skill list.", {
      wrap: true,
    }),
    list<SkillLine, SkillPress>({
      items: skills,
      page,
      rowHeight: 24,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (skill) => [
        text(`${skill.name}: ${skill.points.toFixed(1)}`, { crop: true, width: 'grow' }),
        skill.usable
          ? button<SkillPress>({ use: skill.name }, { label: `Use ${skill.name}` })
          : blank('pick'),
      ],
    }),
  );

/** One of the spells a player knows that no spellbook holds, as its window shows it. */
interface SpellLine {
  key: string;
  words: string;
  circle: number;
  reagents: readonly string[];
}
type SpellPress = { cast: string } | { page: number };

/** The spells someone knows that no spellbook holds: each one's words, circle and reagents, and its Cast. */
const spellsSheet = (spells: readonly SpellLine[], page: number) =>
  window<SpellPress>(
    { title: 'Spells', width: 340, most: MOST, kind: SPELLS_WINDOW, gap: 'm' },
    text(
      spells.length === 0
        ? 'You know no spells but those of the spellbook.'
        : 'Spells you have learnt that no spellbook holds. They are cast as any spell is.',
      { wrap: true },
    ),
    list<SpellLine, SpellPress>({
      items: spells,
      page,
      rowHeight: 62,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (spell) => [
        column<SpellPress>(
          { grow: 1, gap: 'xs' },
          text(`${spell.key}: ${spell.words}`, { crop: true, width: 'grow' }),
          text(
            `Circle ${spell.circle}${spell.reagents.length > 0 ? `, ${spell.reagents.join(', ')}` : ''}`,
            { crop: true, width: 'grow', tone: 'muted' },
          ),
          button<SpellPress>({ cast: spell.key }, { label: `Cast ${spell.key}` }),
        ),
      ],
    }),
  );

const SKILL_NAMES = ['Gardening', 'Shipwrighting', 'Astrology', 'Brewing', 'Falconry'];
previews(
  "the shard's own skills",
  {
    'a few': () =>
      skillsSheet(
        SKILL_NAMES.slice(0, 3).map((name, i) => ({
          name,
          points: 12.5 * (i + 1),
          usable: i !== 1,
        })),
        0,
      ),
    'many, the last page': () =>
      skillsSheet(
        Array.from({ length: 40 }, (_, i) => ({
          name: `${SKILL_NAMES[i % SKILL_NAMES.length]} ${i + 1}`,
          points: (i * 7.3) % 100,
          usable: i % 2 === 0,
        })),
        9,
      ),
  },
  {
    description: "The skills a shard adds to the game's own, with the skills command.",
    file: import.meta.url,
  },
);
previews(
  "the shard's own spells",
  {
    'none known': () => spellsSheet([], 0),
    'a few': () =>
      spellsSheet(
        sample.names(3).map((name, i) => ({
          key: `${name}'s Ward`,
          words: 'In Vas Sanct',
          circle: i + 1,
          reagents: i === 0 ? [] : ['garlic', 'ginseng', 'spiders silk'].slice(0, i + 1),
        })),
        0,
      ),
  },
  {
    description: 'The spells a player has learnt that no spellbook holds, with the spells command.',
    file: import.meta.url,
  },
);

export default system(
  'own-skills-and-spells',
  ({ engine, command }) => {
    if (engine.ownSkillNames().length > 0) {
      command('skills', {
        help: "the skills this shard adds to the game's own",
        run(by) {
          live<number, SkillPress>(by, {
            state: 0,
            draw: (page) =>
              skillsSheet(
                engine.ownSkills(by).map((skill) => ({
                  name: skill.name,
                  points: skill.points,
                  usable: skill.usable,
                })),
                page,
              ),
            answer: ({ pressed }) => {
              if ('page' in pressed) return pressed.page;
              engine.useOwnSkill(by, pressed.use);
              return undefined;
            },
          });
        },
      });
    }

    if (engine.newSpells().length > 0) {
      command('spells', {
        help: 'the spells you know that are not in the spellbook',
        run(by) {
          live<number, SpellPress>(by, {
            state: 0,
            draw: (page) =>
              spellsSheet(
                engine
                  .newSpells()
                  .filter((spell) => by.knows(spell.key))
                  .map((spell) => ({
                    key: spell.key,
                    words: spell.words,
                    circle: spell.circle,
                    reagents: spell.reagents,
                  })),
                page,
              ),
            answer: ({ pressed }) => {
              if ('page' in pressed) return pressed.page;
              // Asked again: it may have been unlearnt while the window was open.
              if (by.knows(pressed.cast)) by.cast(pressed.cast);
              return undefined;
            },
          });
        },
      });
    }
  },
  "The windows for skills and spells this shard adds to the client's own: [skills and [spells.",
);
