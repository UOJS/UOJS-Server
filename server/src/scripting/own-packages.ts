import { registerHooks } from 'node:module';

/**
 * Lets a shard's own scripts import the server's packages wherever they are
 * kept. A script says `import { system } from '@uojs/server/scripting'`, and
 * Node looks for that package upwards from the script's own folder: found for
 * scripts kept inside the server's folder, and not for a `scriptsDir` anywhere
 * else (another drive, a folder of a hosted service's own). Where Node does
 * not find one of the server's packages from where the script is, it is
 * looked for again from here, where the server itself finds it.
 */
const FROM_HERE = import.meta.url;

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('@uojs/') || context.parentURL === FROM_HERE) throw error;
      return nextResolve(specifier, { ...context, parentURL: FROM_HERE });
    }
  },
});
