/**
 * Which creatures barding cannot touch in the eras before Samurai Empire: those immune to
 * every bard's skill, those that cannot be provoked, those that cannot be calmed and those
 * that peacemaking played to all about leaves alone, with those that depend on the era read
 * for these eras. By kind, written without spaces ("demonknight"). Not a script itself:
 * game/skills/barding.ts reads it.
 */

/**
 * Immune to every bard's skill before Samurai Empire; from it on, open to
 * them but neither provoked nor calmed by peacemaking played to all about.
 */
export const BARD_IMMUNE_BEFORE_SE: ReadonlySet<string> = new Set([
  'abysmalhorror',
  'abyssalabomination',
  'barracoon',
  'bonedemon',
  'darknightcreeper',
  'demonicjailor',
  'demonknight',
  'fleshrenderer',
  'impaler',
  'lordoaks',
  'neira',
  'shadowknight',
  'thebutcher',
  'usagralemballem',
]);

/** Immune to every bard's skill. */
export const BARD_IMMUNE: ReadonlySet<string> = new Set([
  'anlorvaglem',
  'anlorzen',
  'anzuanord',
  'ballem',
  'basefamiliar',
  'basevendor',
  'betballem',
  'blackrockautomaton',
  'chaosguard',
  'crimsondragon',
  'eliteninja',
  'firerabbit',
  'golem',
  'khaldunrevenant',
  'kotlautomaton',
  'medusa',
  'meraktus',
  'obsidianwyvern',
  'orderguard',
  'pumpkinhead',
  'putridundeadgargoyle',
  'relanord',
  'revenant',
  'ronin',
  'wyvernrenowned',
]);

/** Immune before Age of Shadows only. */
export const BARD_IMMUNE_BEFORE_AOS: ReadonlySet<string> = new Set([
  'anlorlem',
  'betrayer',
  'bogthing',
  'chaosdragoon',
  'chaosdragoonelite',
  // The clockwork scorpion, which as someone's pet is deaf to bards in every era (barding.ts).
  'clockworkscorpion',
  'exodusminion',
  'exodusoverseer',
  'gargoyledestroyer',
  'gargoyleguardian',
  'juggernaut',
  'jukalord',
  'meercaptain',
  'meereternal',
  'meerwarrior',
  'orcbrute',
  'ortanord',
  'stonemonster',
  'tangle',
  'vasanord',
  // Shadowguard's Virtuebane (Time of Legends), "immune to all barding, as primary or secondary target".
  'virtuebane',
  'vorpalbunny',
  'whippingvine',
]);

/** Cannot be provoked, nor provoked against. */
export const UNPROVOKABLE: ReadonlySet<string> = new Set([
  'ancientlich',
  'ancientlichrenowned',
  'anlorlem',
  'anlorvaglem',
  'ballem',
  'betballem',
  'chiefparoxysmus',
  'crimsondragon',
  'darkguardian',
  'dreadhorn',
  'harrower',
  'harrowertentacles',
  'ilhenir',
  'khaldunsummoner',
  'khaldunzealot',
  'ladymelisande',
  'meraktus',
  'monstrousinterredgrizzle',
  // Time of Legends' Myrmidex Queen and Zipactriotl (the Myrmidex Threat, Publish 93).
  'myrmidexqueen',
  'zipactriotl',
  'pumpkinhead',
  'putridundeadgargoyle',
  'shimmeringeffusion',
  'silvani',
  'travesty',
  'twaulo',
]);

/** Cannot be calmed. */
export const UNCALMABLE: ReadonlySet<string> = new Set([
  'crimsondragon',
  'fandancer',
  'ilhenir',
  'meraktus',
]);

/** Not calmed by peacemaking played to all about. */
export const AREA_PEACE_IMMUNE: ReadonlySet<string> = new Set(['pumpkinhead']);
