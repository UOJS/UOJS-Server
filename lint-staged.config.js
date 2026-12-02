// What the pre-commit hook does with the files being committed: formats them with Prettier.
// A large commit is formatted in batches, as Windows refuses a command line of more than about 8,000 characters.
const BATCH = 40;

export default {
  '*.{ts,mjs,js,json,css,html}': (files) => {
    const commands = [];
    for (let at = 0; at < files.length; at += BATCH) {
      const batch = files.slice(at, at + BATCH).map((file) => JSON.stringify(file));
      commands.push(`prettier --write --ignore-unknown ${batch.join(' ')}`);
    }
    return commands;
  },
};
