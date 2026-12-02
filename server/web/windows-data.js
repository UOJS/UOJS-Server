// What the panel's Windows page works out, apart from drawing it: which
// windows match what is typed, what is under the pointer in a window drawn,
// what pressing a part of it does, what the inspector says of a part, which
// of the client's art and hues match a search, and what is copied. Plain
// functions of plain data, with no page in them, so the server's tests run
// them as they are (test/windows-page.test.ts). The page is app.js; this is
// loaded before it, and is `UojsWindows` there.

'use strict';

globalThis.UojsWindows = (() => {
  /** What each of the client's commands is called on the page. */
  const KIND_WORDS = {
    resizepic: 'Frame (nine pictures stretched)',
    gumppic: 'Picture',
    gumppictiled: 'Picture tiled',
    gumppichued: 'Picture in a hue',
    gumppicphued: 'Picture partly hued',
    tilepic: 'Item art',
    tilepichue: 'Item art in a hue',
    tilepicasgumppic: 'Item art as a picture',
    picinpic: 'Part of a picture',
    picinpichued: 'Part of a picture in a hue',
    picinpicphued: 'Part of a picture partly hued',
    button: 'Button',
    buttontileart: 'Button with item art',
    checkbox: 'Tick box',
    radio: 'Round button',
    text: 'Words',
    croppedtext: 'Words cut to a width',
    htmlgump: 'Markup',
    xmfhtmlgump: "Client's words (cliloc)",
    xmfhtmlgumpcolor: "Client's words in a colour",
    xmfhtmltok: "Client's words with arguments",
    textentry: 'Box to type in',
    textentrylimited: 'Box to type in (limited)',
    checkertrans: 'See-through patch',
    tooltip: 'Tooltip',
    itemproperty: "A thing's properties",
  };

  /** Parts that do something when pressed. */
  const PRESSABLE = new Set(['button', 'buttontileart', 'checkbox', 'radio']);
  const TYPED = new Set(['textentry', 'textentrylimited']);

  const lower = (text) => String(text ?? '').toLowerCase();

  /**
   * The windows that match what was typed: by the window's name or what is
   * said of it (every preview then), or by a preview's own name (those
   * previews alone). In the catalogue's order.
   */
  function findWindows(windows, typed) {
    const words = lower(typed).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return windows;
    const has = (text) => words.every((word) => lower(text).includes(word));
    const found = [];
    for (const set of windows) {
      if (has(`${set.window} ${set.description ?? ''}`)) found.push(set);
      else {
        const previews = set.previews.filter((one) =>
          has(`${set.window} ${one.name} ${one.description ?? ''}`),
        );
        if (previews.length > 0) found.push({ ...set, previews });
      }
    }
    return found;
  }

  /** Where one preview is read from, in a theme or its own. */
  function previewPath(window, preview, theme) {
    const query = new URLSearchParams({ window, preview });
    if (theme) query.set('theme', theme);
    return `/api/windows/preview?${query}`;
  }

  /** Where the checker's findings on one preview are read from, in a theme or its own. */
  function checksPath(window, preview, theme) {
    return previewPath(window, preview, theme).replace(
      '/api/windows/preview?',
      '/api/windows/checks?',
    );
  }

  /**
   * The findings in the order they are listed: errors before warnings, then
   * those on the page shown before those on others, then top to bottom. A
   * finding with no page is on every page.
   */
  function sortFindings(findings, page) {
    const onPage = (finding) => !finding.page || finding.page === page;
    return [...findings].sort(
      (a, b) =>
        (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1) ||
        Number(!onPage(a)) - Number(!onPage(b)) ||
        (a.at?.y ?? -1) - (b.at?.y ?? -1) ||
        (a.at?.x ?? -1) - (b.at?.x ?? -1),
    );
  }

  /** What the checker found, in a few words: "2 errors, 1 warning", or that it found nothing. */
  function checkSummary(check) {
    if (!check) return '';
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const found =
      check.errors + check.warnings === 0
        ? 'Nothing found'
        : [
            check.errors > 0 ? count(check.errors, 'error', 'errors') : null,
            check.warnings > 0 ? count(check.warnings, 'warning', 'warnings') : null,
          ]
            .filter(Boolean)
            .join(', ');
    return `${found}, checked ${check.withArt ? "with your client's art and words" : "without the client's art (no client folder)"}`;
  }

  /** The pages a window drawn has, by number: at least the first. */
  function pagesOf(parts) {
    const pages = [...new Set(parts.map((part) => part.page).filter((page) => page > 0))];
    return pages.length > 0 ? pages.sort((a, b) => a - b) : [1];
  }

  const inside = (part, x, y) =>
    x >= part.x && y >= part.y && x < part.x + part.width && y < part.y + part.height;

  /**
   * The part under a point of a window drawn, on the page shown: one that
   * does something (a button, a tick, a box to type in) before what it lies
   * on, and otherwise the one drawn last. Nothing outside every part.
   */
  function partAt(parts, x, y) {
    let found;
    let foundActive = false;
    for (const part of parts) {
      if (!part.shown || part.width <= 0 || part.height <= 0 || !inside(part, x, y)) continue;
      const active = PRESSABLE.has(part.kind) || TYPED.has(part.kind);
      if (active || !foundActive) {
        found = part;
        foundActive = active;
      }
    }
    return found;
  }

  /** A fresh look at a window: the first of its pages, its ticks as the layout has them, nothing pressed. */
  function freshView(parts) {
    return { page: pagesOf(parts ?? [])[0], checked: {}, pressed: undefined };
  }

  /**
   * What pressing a part does, as the client would: a page button turns to
   * its page, a tick changes, a round button is chosen and the others of its
   * group are not, and a button that answers closes the window with its
   * number (`answer`, which the page says what it stands for). The view is
   * not changed; a new one is given.
   */
  function press(view, part, parts) {
    const next = { page: view.page, checked: { ...view.checked }, pressed: undefined };
    const onNow = (one) => (next.checked[one.id] !== undefined ? next.checked[one.id] : one.on);
    if (part.kind === 'button' || part.kind === 'buttontileart') {
      if (part.type === 'page') {
        if (part.toPage > 0) next.page = part.toPage;
        return { view: next };
      }
      return { view: next, answer: part.id };
    }
    if (part.kind === 'checkbox') next.checked[part.id] = !onNow(part);
    else if (part.kind === 'radio') {
      for (const other of parts)
        if (other.kind === 'radio' && (other.group ?? 0) === (part.group ?? 0))
          next.checked[other.id] = other.id === part.id;
    }
    return { view: next };
  }

  /**
   * What a button's number stands for, in words: the script's own value
   * (`stands`, as JSON: `true`, `"okay"`, `{"buy":3}`) where the server
   * says it, or else the name the button is given the server by, quoted.
   */
  function buttonValue(preview, id) {
    const button = preview?.buttons?.find((one) => one.id === id);
    if (!button) return undefined;
    return button.stands ?? `“${button.value}”`;
  }

  /** The preview a button's number leads to, as the preview says: `{ window, preview, missing? }`, or nothing. */
  function buttonLead(preview, id) {
    return preview?.buttons?.find((one) => one.id === id)?.leads;
  }

  /** A preview led to, in words: its name alone in the same window, else the window's too. */
  function leadWords(lead, window) {
    return lead.window === window ? `“${lead.preview}”` : `“${lead.window}: ${lead.preview}”`;
  }

  /**
   * The trail of previews followed by pressing buttons that lead on, with the
   * one now shown last. Going to a preview already on the trail goes back to
   * it; any other starts a trail of its own, unless it was led to.
   */
  function followTrail(trail, to, led) {
    const at = trail.findIndex((step) => step.window === to.window && step.preview === to.preview);
    if (at >= 0) return trail.slice(0, at + 1);
    const step = { window: to.window, preview: to.preview };
    return led ? [...trail, step] : [step];
  }

  /** The boxes a part was laid out in, the innermost first (none for a window placed by hand). */
  function boxesAround(boxes, part) {
    return (boxes ?? [])
      .filter(
        (box) =>
          box.x <= part.x &&
          box.y <= part.y &&
          box.x + box.width >= part.x + part.width &&
          box.y + box.height >= part.y + part.height,
      )
      .sort((a, b) => b.depth - a.depth);
  }

  const boxWords = (box) =>
    `${box.name ? `${box.name} (${box.kind})` : box.kind} at ${box.x}, ${box.y}, ${box.width} × ${box.height}${box.theme ? `, in ${box.theme}` : ''}`;

  /**
   * What the inspector says of a part, as [label, words] rows: its kind,
   * place and size, page, number, what it does, its state, its words, its
   * command as the client is sent it, and the boxes it was laid out in.
   */
  function describePart(part, preview, commands, view) {
    const rows = [
      ['Kind', KIND_WORDS[part.kind] ? `${KIND_WORDS[part.kind]} (${part.kind})` : part.kind],
    ];
    rows.push(['Place', `${part.x}, ${part.y}`]);
    rows.push(['Size', `${part.width} × ${part.height}`]);
    rows.push(['Page', part.page === 0 ? 'Every page' : `Page ${part.page}`]);
    if (part.id !== undefined) rows.push(['Number', String(part.id)]);
    if (part.kind === 'button' || part.kind === 'buttontileart') {
      if (part.type === 'page')
        rows.push([
          'Does',
          part.toPage > 0 ? `Turns to page ${part.toPage}` : 'Nothing (a page button to no page)',
        ]);
      else {
        const value = buttonValue(preview, part.id);
        rows.push([
          'Does',
          value !== undefined ? `Answers with ${value}` : `Answers with button ${part.id}`,
        ]);
        const lead = buttonLead(preview, part.id);
        if (lead)
          rows.push([
            'Leads to',
            `${leadWords(lead, preview.window)}${lead.missing ? ' (not declared)' : ''}`,
          ]);
      }
    }
    if (part.kind === 'checkbox' || part.kind === 'radio') {
      const on = view?.checked?.[part.id] ?? part.on;
      const names = preview?.checks ?? [];
      const name = names[part.id - 1];
      rows.push([
        'State',
        `${on ? 'On' : 'Off'}${part.kind === 'radio' ? `, group ${part.group ?? 0}` : ''}`,
      ]);
      if (name !== undefined) rows.push(['Stands for', `“${name}”`]);
    }
    if (TYPED.has(part.kind)) {
      const name = (preview?.entries ?? [])[part.id - 1];
      if (name !== undefined) rows.push(['Stands for', `“${name}”`]);
    }
    if (part.text !== undefined && part.text !== '') rows.push(['Text', part.text]);
    if (part.faded) rows.push(['Faded', 'Half see-through, under a see-through patch']);
    const command = commands?.[part.command];
    if (command) rows.push(['Sent as', `{ ${command.join(' ')} }`]);
    const around = boxesAround(preview?.boxes, part);
    if (around.length > 0) rows.push(['Laid out in', around.slice(0, 4).map(boxWords).join('; ')]);
    return rows;
  }

  /** A part in a line, for the list of parts. */
  function partLine(part) {
    const words = part.text ? `: ${part.text.replace(/<[^>]*>/g, '').slice(0, 40)}` : '';
    const kind = (KIND_WORDS[part.kind] ?? part.kind).replace(/ \(.*\)$/, '');
    return `${kind}${part.id !== undefined ? ` ${part.id}` : ''}${words}`;
  }

  // ---- the client's art and hues ----------------------------------------------------------------

  /** Every number in runs of [first, last]. */
  function expandRuns(runs) {
    const ids = [];
    for (const [first, last] of runs ?? []) for (let id = first; id <= last; id++) ids.push(id);
    return ids;
  }

  /**
   * The numbers that begin a frame, as `resizepic` draws one: nine pictures
   * in a row (`sizes` beside `ids`) that fit together, the three across the
   * top as tall as each other and those across the foot, the three down the
   * left as wide as each other and those down the right. None until the
   * sizes are known.
   */
  function frameSets(ids, sizes) {
    if (!sizes) return [];
    const sizeOf = new Map(ids.map((id, i) => [id, sizes[i]]));
    return ids.filter((id) => {
      const s = [];
      for (let i = 0; i < 9; i++) {
        const size = sizeOf.get(id + i);
        if (!size || size[0] === 0 || size[1] === 0) return false;
        s.push(size);
      }
      const same = (a, b, c, at) => s[a][at] === s[b][at] && s[b][at] === s[c][at];
      // Nine of one size are a row of icons or buttons, not a frame (a frame's corners and edges differ).
      const uniform = s.every((size) => size[0] === s[0][0] && size[1] === s[0][1]);
      return (
        !uniform &&
        same(0, 1, 2, 1) &&
        same(6, 7, 8, 1) &&
        same(0, 3, 6, 0) &&
        same(2, 5, 8, 0) &&
        s[1][0] === s[7][0] &&
        s[3][1] === s[5][1]
      );
    });
  }

  const number = (word) => {
    const n = /^0x[0-9a-f]+$/i.test(word)
      ? parseInt(word, 16)
      : /^\d+$/.test(word)
        ? Number(word)
        : NaN;
    return Number.isInteger(n) ? n : undefined;
  };

  /**
   * What was typed in an art browser's search: a number (`9270`, `0x2436`),
   * a range of numbers (`9000-9100`, `0x100 to 0x1ff`), or words.
   */
  function parseSearch(typed) {
    const text = String(typed ?? '')
      .trim()
      .toLowerCase();
    if (text === '') return { kind: 'all' };
    const one = number(text);
    if (one !== undefined) return { kind: 'number', id: one };
    const range = /^(\S+)\s*(?:-|–|to|\.\.)\s*(\S+)$/.exec(text);
    if (range) {
      const from = number(range[1]);
      const to = number(range[2]);
      if (from !== undefined && to !== undefined)
        return { kind: 'range', from: Math.min(from, to), to: Math.max(from, to) };
    }
    return { kind: 'words', words: text.split(/\s+/).filter(Boolean) };
  }

  /**
   * The numbers an art browser shows for a search, of those the client has:
   * from a number on (that one first, if it has it), a range, or for words
   * the item art whose names have them all (`names` beside `ids`).
   */
  function artMatching(ids, typed, names) {
    const asked = parseSearch(typed);
    if (asked.kind === 'all') return ids;
    if (asked.kind === 'number') return ids.filter((id) => id >= asked.id);
    if (asked.kind === 'range') return ids.filter((id) => id >= asked.from && id <= asked.to);
    if (!names) return [];
    return ids.filter((_id, i) => {
      const name = lower(names[i]);
      return asked.words.every((word) => name.includes(word));
    });
  }

  /** A 15-bit colour of the client's as red, green and blue from 0 to 255. */
  function rgbOf(color) {
    const scale = (n) => Math.round((n * 255) / 31);
    return [scale((color >> 10) & 31), scale((color >> 5) & 31), scale(color & 31)];
  }

  const hexByte = (n) => n.toString(16).padStart(2, '0');
  const cssOf = (color) => `#${rgbOf(color).map(hexByte).join('')}`;

  /**
   * One hue as the hue browser shows it: its number (the first of hues.mul
   * is 1), its name, each of its 32 shades with its 15-bit colour and RGB,
   * and the colour it is shown by (its 23rd shade, as the Decorate page's
   * swatches are).
   */
  function hueInfo(colors, names, hue) {
    if (!colors || hue < 1 || hue > colors.length / 32) return undefined;
    const shades = [];
    for (let i = 0; i < 32; i++) {
      const color = colors[(hue - 1) * 32 + i] ?? 0;
      shades.push({ color, rgb: cssOf(color) });
    }
    const main = shades[22];
    return {
      hue,
      name: names?.[hue - 1] ?? '',
      shades,
      color: main.color,
      rgb: main.rgb,
    };
  }

  /** The hues whose number or name match what was typed. */
  function huesMatching(count, names, typed) {
    const asked = parseSearch(typed);
    const all = Array.from({ length: count }, (_, i) => i + 1);
    if (asked.kind === 'all') return all;
    if (asked.kind === 'number') return asked.id >= 1 && asked.id <= count ? [asked.id] : [];
    if (asked.kind === 'range') return all.filter((h) => h >= asked.from && h <= asked.to);
    return all.filter((h) => asked.words.every((word) => lower(names?.[h - 1]).includes(word)));
  }

  const hex = (n) => `0x${n.toString(16)}`;

  /**
   * What can be copied of a picture for windows: its number, and how a
   * window or theme names it (a frame, a picture, a button's pair where the
   * next one is the same size).
   */
  function gumpCopies(id, { frame = false, pair = false } = {}) {
    return [
      ['Number', String(id)],
      ['Hex', hex(id)],
      ...(frame ? [['As a frame', `{ resize: ${id} }`]] : []),
      ['As a picture', `{ picture: ${id} }`],
      ['As tiled', `{ tiled: ${id} }`],
      ...(pair ? [['As a button', `[${id}, ${id + 1}]`]] : []),
    ];
  }

  /** What can be copied of item art. */
  function itemCopies(id, hue = 0) {
    return [
      ['Number', String(id)],
      ['Hex', hex(id)],
      ['As item art', hue > 0 ? `item(${hex(id)}, { hue: ${hex(hue)} })` : `item(${hex(id)})`],
    ];
  }

  /** What can be copied of a hue: its number, and as a theme's tone (its hue, with the colour it is known by). */
  function hueCopies(info) {
    return [
      ['Number', String(info.hue)],
      ['Hex', hex(info.hue)],
      ['As a tone', `{ hue: ${hex(info.hue)}, rgb: '${info.rgb}' }`],
    ];
  }

  return {
    KIND_WORDS,
    findWindows,
    previewPath,
    checksPath,
    sortFindings,
    checkSummary,
    pagesOf,
    partAt,
    freshView,
    press,
    buttonValue,
    buttonLead,
    leadWords,
    followTrail,
    boxesAround,
    describePart,
    partLine,
    expandRuns,
    frameSets,
    parseSearch,
    artMatching,
    rgbOf,
    hueInfo,
    huesMatching,
    gumpCopies,
    itemCopies,
    hueCopies,
  };
})();
