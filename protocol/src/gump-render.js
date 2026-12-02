/**
 * Draws a window (a gump) as the ClassicUO client draws it, into a buffer of
 * RGBA pixels: from its layout and lines, exactly what the client is sent,
 * and the client's own art, hues and fonts. Plain JavaScript with no build
 * step, and nothing of Node's or a browser's in it, so the same file draws in
 * the server (image goldens, tests) and in the admin panel (`/gump-render.js`).
 * Its types are in gump-render.d.ts.
 *
 * The art comes from an `assets` object (GumpAssets): the server's reader of
 * the client folder (server/src/world/client-art.ts), or in the panel
 * `remoteAssets`, which fetches what a window needs from the server's art
 * endpoints (`/api/art/...`) first. In the panel:
 *
 *     const { remoteAssets, renderGump } = await import('/gump-render.js');
 *     const assets = remoteAssets({
 *       binary: (path) => fetch(path).then((r) => (r.ok ? r.arrayBuffer() : undefined)),
 *       json: (path) => fetch(path).then((r) => (r.ok ? r.json() : undefined)),
 *     });
 *     await assets.prepare(layout, lines);
 *     const drawn = renderGump(layout, lines, assets, { page: 1 });
 *     context.putImageData(new ImageData(drawn.data, drawn.width, drawn.height), 0, 0);
 *
 * `drawn.parts` says where each control is and what it is, for an inspector.
 *
 * What it does, as ClassicUO (BSD-2-Clause) does it:
 * - The commands are read as its gump parser reads them, and made into its
 *   controls in order; a command it does not know is passed over.
 * - Draw order: every control has a depth one more than the one before it,
 *   and a pixel is drawn over only by one of the same depth or deeper (the
 *   client's depth buffer). The client sends its pictures (gumppic,
 *   gumppictiled, buttons, ticks, item art) first and then everything else
 *   (frames, words, markup, the see-through patches), so where a picture lies
 *   over a frame laid out before it, the frame does not cover it; and a faded
 *   picture shows what is behind the window, not the frame under it.
 * - `checkertrans`: every control laid out before it, on its page or page 0,
 *   whose box overlaps it is drawn half see-through (those that draw with
 *   their alpha: frames, pictures, tiled pictures, buttons and plain words),
 *   and a black box at half strength is drawn over its own box, in its turn.
 *   Controls after it stay as they are.
 * - Hues: a picture's `hue=` is the hue numbered one more (the client adds
 *   one); its pixels take the hue's shade by their red, the darkest ones
 *   (red 0) the first hue's; partial hues only the grey pixels. Item art is
 *   hued by its hue as said, partially where tiledata says.
 * - Words of `text`, `croppedtext` and `textentry` are unicode font 1 with a
 *   black border, in the 31st shade of the hue numbered one more (no border
 *   when that is near black); markup (`htmlgump`, `xmfhtml*`) is font 1 with
 *   the client's tags, wrapped as it wraps, with its colours and backgrounds.
 * - Frames (`resizepic`) are nine pictures from a number: corners, the edges
 *   tiled, the centre tiled last.
 * - A markup box with a backing (`htmlgump ... 1 ...`) is framed in 0x2486;
 *   one that scrolls has the scroll bar (250 to 257) or the flag (0x828) at
 *   its right, scrolled to the top.
 * - The first box to type in has the caret, as the client focuses it.
 * - Tooltips and item properties show nothing until the pointer rests, so
 *   nothing of them is drawn.
 */

// ---- the client's numbers -----------------------------------------------------------------------

const UNICODE_SPACE_WIDTH = 8;
const MAX_HTML_TEXT_HEIGHT = 18;
const ITALIC_FONT_KOEFFICIENT = Math.fround(3.3);

const SOLID = 0x0001;
const ITALIC = 0x0002;
const INDENTION = 0x0004;
const BLACK_BORDER = 0x0008;
const UNDERLINE = 0x0010;
const FIXED = 0x0020;
const CROPPED = 0x0040;
const BQ = 0x0080;
const EXTRAHEIGHT = 0x0100;
const CROPTEXTURE = 0x0200;

const LEFT = 0;
const CENTER = 1;
const RIGHT = 2;

// The client's markup tags.
const T_NONE = 0;
const T_B = 1;
const T_I = 2;
const T_A = 3;
const T_U = 4;
const T_P = 5;
const T_BIG = 6;
const T_SMALL = 7;
const T_BODY = 8;
const T_BASEFONT = 9;
const T_H1 = 10;
const T_H2 = 11;
const T_H3 = 12;
const T_H4 = 13;
const T_H5 = 14;
const T_H6 = 15;
const T_BR = 16;
const T_BQ = 17;
const T_LEFT = 18;
const T_CENTER = 19;
const T_RIGHT = 20;
const T_DIV = 21;
const T_BODYBGCOLOR = 22;

const TAG_NAMES = {
  b: T_B,
  i: T_I,
  a: T_A,
  u: T_U,
  p: T_P,
  big: T_BIG,
  small: T_SMALL,
  body: T_BODY,
  basefont: T_BASEFONT,
  h1: T_H1,
  h2: T_H2,
  h3: T_H3,
  h4: T_H4,
  h5: T_H5,
  h6: T_H6,
  br: T_BR,
  bq: T_BQ,
  left: T_LEFT,
  center: T_CENTER,
  right: T_RIGHT,
  div: T_DIV,
};

/** The pictures the client draws for itself in windows. */
export const CLIENT_ART = Object.freeze({
  /** The frame of a markup box with a backing. */
  htmlBackground: 0x2486,
  /** The scroll bar: up (and pressed), down (and pressed), its track's top, middle and bottom, and the slider. */
  scrollBar: Object.freeze([250, 251, 252, 253, 254, 255, 256, 257]),
  /** The scroll flag (`htmlgump ... 2`): up, down and the flag. */
  scrollFlag: Object.freeze([0x824, 0x825, 0x828]),
});
const SCROLL_UP_0 = 251;
const SCROLL_UP_1 = 250;
const SCROLL_DOWN_0 = 253;
const SCROLL_BACK_0 = 257;
const SCROLL_BACK_1 = 256;
const SCROLL_BACK_2 = 255;
const SCROLL_SLIDER = 254;
const FLAG = 0x828;

/** Five bits of a colour to eight, as the client widens them. */
const WIDEN = [
  0x00, 0x08, 0x10, 0x18, 0x20, 0x29, 0x31, 0x39, 0x41, 0x4a, 0x52, 0x5a, 0x62, 0x6a, 0x73, 0x7b,
  0x83, 0x8b, 0x94, 0x9c, 0xa4, 0xac, 0xb4, 0xbd, 0xc5, 0xcd, 0xd5, 0xde, 0xe6, 0xee, 0xf6, 0xff,
];

/** A 15-bit colour as the client's 32-bit one: red in the low byte, then green and blue (0x00BBGGRR). */
export function color16To32(c) {
  return (WIDEN[(c >> 10) & 0x1f] | (WIDEN[(c >> 5) & 0x1f] << 8) | (WIDEN[c & 0x1f] << 16)) >>> 0;
}

const rgbaToArgb = (rgba) => ((rgba >>> 8) | (rgba << 24)) >>> 0;
const u32 = (n) => n >>> 0;
const sbyte = (n) => (n << 24) >> 24;

// ---- reading the layout -------------------------------------------------------------------------

/**
 * The commands of a layout, each as its words, as the client's parser reads
 * them: what is between `{` and `}`, split at spaces and commas, with what is
 * between `@` signs one word (the arguments of `xmfhtmltok`).
 */
export function parseLayout(layout) {
  const commands = [];
  for (const line of String(layout).split('\n')) {
    let at = 0;
    const end = line.length;
    while (at < end) {
      while (at < end && line[at] === ' ') at++;
      if (at >= end) break;
      let token = '';
      if (line[at] === '{') {
        at++;
        while (at < end && line[at] !== '}') token += line[at++];
        if (at < end) at++;
      } else {
        while (at < end && line[at] !== ' ' && line[at] !== '{') token += line[at++];
      }
      token = token.trim();
      if (token !== '') commands.push(commandWords(token));
    }
  }
  return commands.filter((words) => words.length > 0);
}

function commandWords(command) {
  const words = [];
  let at = 0;
  const end = command.length;
  const delimiter = (c) => c === ' ' || c === ',';
  while (at < end && delimiter(command[at])) at++;
  while (at < end) {
    let word = '';
    if (command[at] === '@') {
      at++;
      while (at < end && command[at] !== '@') word += command[at++];
      // The closing @ is read as another opening one, which finds nothing more on its own.
    } else {
      while (at < end && !delimiter(command[at]) && command[at] !== '@') word += command[at++];
    }
    if (word.length > 0) words.push(word);
    while (at < end && delimiter(command[at])) at++;
  }
  return words;
}

/** A whole number as the client's `int.Parse` reads it: NaN where it would refuse it. */
function int(word) {
  return typeof word === 'string' && /^\s*[+-]?\d+\s*$/.test(word) ? parseInt(word, 10) : NaN;
}

/** A number as the client's 16-bit parser reads it: decimal, or hexadecimal after 0x. */
function u16(word) {
  if (typeof word !== 'string') return NaN;
  const w = word.trim();
  if (/^0x[0-9a-f]+$/i.test(w)) return parseInt(w.slice(2), 16) & 0xffff;
  if (/^-\d+$/.test(w)) return parseInt(w, 10) & 0xffff;
  if (/^\+?\d+$/.test(w)) return parseInt(w, 10) & 0xffff;
  return NaN;
}

// ---- fonts and words ----------------------------------------------------------------------------

/** The fonts of the assets, with font 1 standing in for by font 0 where it is missing, as the client does. */
function fontsOf(assets) {
  const cache = new Map();
  return (font) => {
    if (cache.has(font)) return cache.get(font);
    let found = font >= 0 && font < 20 ? assets.font(font) : undefined;
    if (!found && font === 1) found = assets.font(0);
    cache.set(font, found);
    return found;
  };
}

/** A glyph with something to draw, or nothing. */
function glyphOf(face, code) {
  if (!face) return undefined;
  const glyph = face.glyph(code);
  return glyph && glyph.width > 0 && glyph.height > 0 ? glyph : undefined;
}

/** How wide words are in a unicode font, the widest of their lines. */
function widthUnicode(face, str) {
  if (!face || !str) return 0;
  let length = 0;
  let most = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    const glyph = glyphOf(face, c);
    if (c !== 13 && glyph) length += sbyte(glyph.offsetX + glyph.width + 1);
    else if (c === 32) length += UNICODE_SPACE_WIDTH;
    else if (c === 10) {
      most = Math.max(most, length);
      length = 0;
    }
  }
  return Math.max(most, length);
}

/** Words cut to a width, with "..." after them where `cropped`. */
function textByWidth(face, str, width, cropped) {
  if (!face || !str) return '';
  let out = '';
  if (cropped) {
    const dot = glyphOf(face, 46);
    if (dot) width -= dot.width * 3 + 3;
  }
  let length = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    const glyph = glyphOf(face, c);
    let w = 0;
    if (glyph) w = sbyte(glyph.offsetX + glyph.width + 1);
    else if (c === 32) w = UNICODE_SPACE_WIDTH;
    if (w !== 0) {
      length += w;
      if (length > width) break;
      out += str[i];
    }
  }
  return cropped ? out + '...' : out;
}

const newLine = (align) => ({
  align,
  width: 0,
  indent: 0,
  maxHeight: 0,
  charStart: 0,
  charCount: 0,
  data: [],
});

function setDataCount(data, count) {
  if (count < 0) count = 0;
  if (count < data.length) data.length = count;
  while (data.length < count) data.push({ ch: 0, font: 0, flags: 0, color: 0, link: 0 });
}

/** The state of the client's markup reader between one piece of words and the next. */
function markupState(using = false, color = 0xffffffff, backgroundColored = false) {
  return {
    using,
    color,
    backgroundColored,
    background: 0,
    margins: { x: 0, y: 0, width: 0, height: 0 },
    link: 0xff0000ff,
    visited: 0x0000ffff,
    links: 0,
  };
}

/**
 * Words broken into the client's lines: each with its letters (and their
 * fonts, styles and colours in markup), width, height and alignment. The
 * client's GetInfoUnicode, quirks and all.
 */
function lineInfo(st, fonts, font, str, align, flags, width, countret, countspaces) {
  st.link = 0xff0000ff;
  st.visited = 0x0000ffff;
  st.background = 0;
  st.margins = { x: 0, y: 0, width: 0, height: 0 };
  const face = fonts(font);
  if (!face) return null;
  if (st.using) return lineInfoHtml(st, fonts, font, str, align, flags, width);
  const lines = [];
  let ptr = newLine(align);
  lines.push(ptr);
  let indention = 0;
  let charCount = 0;
  let lastSpace = 0;
  let readWidth = 0;
  const newlineval = countret ? 1 : 0;
  const extra = flags & EXTRAHEIGHT ? 4 : 0;
  const isFixed = (flags & FIXED) !== 0;
  const isCropped = (flags & CROPPED) !== 0;
  const len = str.length;
  for (let i = 0; i < len; i++) {
    let si = str.charCodeAt(i);
    if (si === 10 && (isFixed || isCropped)) si = 0;
    const glyph = glyphOf(face, si);
    if (!glyph && si !== 32 && si !== 10 && si !== 13) continue;
    // A letter with no glyph counts as 1 here, as the client's empty glyph does.
    const charWidth = glyph ? glyph.offsetX + glyph.width + 1 : 1;
    const charHeight = glyph ? glyph.offsetY + glyph.height : 0;
    if (si === 32) {
      lastSpace = i;
      ptr.width += readWidth;
      readWidth = 0;
      ptr.charCount += charCount;
      charCount = 0;
    }
    let start = ptr.charStart;
    if (ptr.width + readWidth + charWidth > width || si === 10) {
      if (lastSpace === ptr.charStart && lastSpace === 0 && si !== 10) start++;
      if (si === 10) {
        ptr.width += readWidth;
        ptr.charCount += charCount + newlineval;
        lastSpace = i;
        if (ptr.width === 0) ptr.width = 1;
        if (ptr.maxHeight === 0) ptr.maxHeight = 14 + extra;
        setDataCount(ptr.data, ptr.charCount - newlineval);
        ptr = newLine(align);
        lines.push(ptr);
        ptr.charStart = i + 1;
        readWidth = 0;
        charCount = 0;
        indention = 0;
        ptr.indent = 0;
        continue;
      }
      if (lastSpace + 1 === start && !isFixed && !isCropped) {
        ptr.width += readWidth;
        ptr.charCount += charCount;
        if (ptr.width === 0) ptr.width = 1;
        if (ptr.maxHeight === 0) ptr.maxHeight = 14 + extra;
        ptr = newLine(align);
        lines.push(ptr);
        ptr.charStart = i;
        lastSpace = i - 1;
        charCount = 0;
        if (ptr.align === LEFT && flags & INDENTION) indention = 14;
        ptr.indent = indention;
        readWidth = indention;
      } else {
        if (isFixed) {
          ptr.data.push({ ch: si, font, flags, color: 0xffffffff, link: 0 });
          readWidth += si === 13 ? 0 : charWidth;
          if (charHeight > ptr.maxHeight) ptr.maxHeight = charHeight + extra;
          charCount++;
          ptr.width += readWidth;
          ptr.charCount += charCount;
        } else if (isCropped) {
          ptr.width += readWidth;
          ptr.charCount += charCount;
        }
        i = lastSpace + 1;
        si = i < len ? str.charCodeAt(i) : 0;
        if (ptr.width === 0) ptr.width = 1;
        else if (countspaces && si !== 0 && lastSpace - start === ptr.charCount) ptr.charCount++;
        if (ptr.maxHeight === 0) ptr.maxHeight = 14 + extra;
        charCount = 0;
        setDataCount(ptr.data, ptr.charCount);
        if (isFixed || isCropped) break;
        ptr = newLine(align);
        lines.push(ptr);
        ptr.charStart = i;
        charCount = 0;
        if (ptr.align === LEFT && flags & INDENTION) indention = 14;
        ptr.indent = indention;
        readWidth = indention;
      }
    }
    ptr.data.push({ ch: si, font, flags, color: 0xffffffff, link: 0 });
    if (si === 32) {
      readWidth += UNICODE_SPACE_WIDTH;
      if (ptr.maxHeight <= 0) ptr.maxHeight = 5 + extra;
    } else {
      readWidth += si === 13 ? 0 : charWidth;
      if (charHeight > ptr.maxHeight) ptr.maxHeight = charHeight + extra;
    }
    charCount++;
  }
  ptr.width += readWidth;
  ptr.charCount += charCount;
  if (readWidth === 0 && len !== 0) {
    const last = str.charCodeAt(len - 1);
    if (last === 10) ptr.charCount += newlineval;
    if (last === 10 || last === 13) {
      ptr.width = 1;
      ptr.maxHeight = 14;
    }
  }
  return lines;
}

/** The client's GetInfoHTML: markup broken into lines, each 18 tall. */
function lineInfoHtml(st, fonts, font, str, align, flags, width) {
  const data = htmlChars(st, fonts, font, str, align, flags);
  const len = data.length;
  if (len <= 0) return null;
  const lines = [];
  let ptr = newLine(align);
  lines.push(ptr);
  let indention = 0;
  let charCount = 0;
  let lastSpace = 0;
  let readWidth = 0;
  const isFixed = (flags & FIXED) !== 0;
  const isCropped = (flags & CROPPED) !== 0;
  ptr.align = data[0].align;
  for (let i = 0; i < len; i++) {
    let si = data[i].ch;
    const glyph = glyphOf(fonts(data[i].font), si);
    if (si === 13 || si === 10) si = si === 13 || isFixed || isCropped ? 0 : 10;
    if (!glyph && si !== 32 && si !== 10) continue;
    if (si === 32) {
      lastSpace = i;
      ptr.width += readWidth;
      readWidth = 0;
      ptr.charCount += charCount;
      charCount = 0;
    }
    let solidWidth = data[i].flags & SOLID;
    const charWidth = glyph ? glyph.offsetX + glyph.width + 1 : 1;
    if (ptr.width + readWidth + charWidth + solidWidth > width || si === 10) {
      if (lastSpace === ptr.charStart && lastSpace === 0 && si !== 10) ptr.charStart = 1;
      if (si === 10) {
        ptr.width += readWidth;
        ptr.charCount += charCount;
        lastSpace = i;
        if (ptr.width <= 0) ptr.width = 1;
        ptr.maxHeight = MAX_HTML_TEXT_HEIGHT;
        setDataCount(ptr.data, ptr.charCount);
        ptr = newLine(data[i].align);
        lines.push(ptr);
        ptr.charStart = i + 1;
        readWidth = 0;
        charCount = 0;
        indention = 0;
        ptr.indent = 0;
        continue;
      }
      if (lastSpace + 1 === ptr.charStart && !isFixed && !isCropped) {
        ptr.width += readWidth;
        ptr.charCount += charCount;
        if (ptr.width <= 0) ptr.width = 1;
        ptr.maxHeight = MAX_HTML_TEXT_HEIGHT;
        ptr = newLine(data[i].align);
        lines.push(ptr);
        ptr.charStart = i;
        lastSpace = i - 1;
        charCount = 0;
        if (ptr.align === LEFT && data[i].flags & INDENTION) indention = 14;
        ptr.indent = indention;
        readWidth = indention;
      } else {
        if (isFixed) {
          ptr.data.push({ ...data[i], ch: si });
          readWidth += charWidth;
          ptr.maxHeight = MAX_HTML_TEXT_HEIGHT;
          charCount++;
          ptr.width += readWidth;
          ptr.charCount += charCount;
        } else if (isCropped) {
          ptr.width += readWidth;
          ptr.charCount += charCount;
        }
        i = lastSpace + 1;
        if (i >= len) break;
        si = data[i].ch;
        solidWidth = data[i].flags & SOLID;
        if (ptr.width <= 0) ptr.width = 1;
        ptr.maxHeight = MAX_HTML_TEXT_HEIGHT;
        setDataCount(ptr.data, ptr.charCount);
        charCount = 0;
        if (isFixed || isCropped) break;
        ptr = newLine(data[i].align);
        lines.push(ptr);
        ptr.charStart = i;
        if (ptr.align === LEFT && data[i].flags & INDENTION) indention = 14;
        ptr.indent = indention;
        readWidth = indention;
      }
    }
    ptr.data.push({ ...data[i], ch: si });
    if (si === 32) readWidth += UNICODE_SPACE_WIDTH;
    else readWidth += charWidth + solidWidth;
    charCount++;
  }
  ptr.width += readWidth;
  ptr.charCount += charCount;
  ptr.maxHeight = MAX_HTML_TEXT_HEIGHT;
  return lines;
}

const tagInfo = () => ({ tag: T_NONE, align: LEFT, flags: 0, font: 0xff, color: 0, link: 0 });

/** The client's GetHTMLData: each letter of markup with the font, alignment, style and colour its tags give it. */
function htmlChars(st, fonts, font, str, align, flags) {
  const out = [];
  const base = { tag: T_NONE, align, flags, font, color: st.color, link: 0 };
  const stack = [{ ...base }];
  let current = { ...base };
  for (let i = 0; i < str.length; i++) {
    let si = str.charCodeAt(i);
    if (si === 60) {
      const read = readTag(st, str, i);
      i = read.i;
      const { tag, info } = read;
      let { endTag } = read;
      if (tag === T_NONE) continue;
      if (!endTag) {
        if (info.font === 0xff) info.font = stack[stack.length - 1].font;
        if (tag !== T_BODY) stack.push(info);
        else {
          stack.length = 0;
          out.length = 0;
          if (info.color !== 0) base.color = info.color;
          stack.push({ ...base });
        }
      } else if (stack.length > 1) {
        for (let j = stack.length - 1; j >= 1; j--)
          if (stack[j].tag === tag) {
            stack.splice(j, 1);
            break;
          }
      }
      current = currentTagInfo(fonts, stack);
      switch (tag) {
        case T_LEFT:
        case T_CENTER:
        case T_RIGHT:
          if (out.length !== 0) endTag = true;
          si = endTag ? 10 : 0;
          break;
        case T_P:
          si = endTag ? 10 : 0;
          break;
        case T_BODYBGCOLOR:
        case T_BR:
        case T_BQ:
          si = 10;
          break;
        default:
          si = 0;
      }
    }
    if (si !== 0)
      out.push({
        ch: si,
        font: current.font,
        align: current.align,
        flags: current.flags,
        color: current.color,
        link: current.link,
      });
  }
  return out;
}

function currentTagInfo(fonts, stack) {
  let info = tagInfo();
  for (const current of stack) {
    switch (current.tag) {
      case T_NONE:
        info = { ...current };
        break;
      case T_B:
      case T_I:
      case T_U:
      case T_P:
        info.flags |= current.flags;
        info.align = current.align;
        break;
      case T_A:
        info.flags |= current.flags;
        info.color = current.color;
        info.link = current.link;
        break;
      case T_BIG:
      case T_SMALL:
        if (current.font !== 0xff && fonts(current.font)) info.font = current.font;
        break;
      case T_BASEFONT:
        if (current.font !== 0xff && fonts(current.font)) info.font = current.font;
        if (current.color !== 0) info.color = current.color;
        break;
      case T_H1:
      case T_H2:
      case T_H4:
      case T_H5:
        info.flags |= current.flags;
        if (current.font !== 0xff && fonts(current.font)) info.font = current.font;
        break;
      case T_H3:
      case T_H6:
        if (current.font !== 0xff && fonts(current.font)) info.font = current.font;
        break;
      case T_BQ:
        info.color = current.color;
        info.flags |= current.flags;
        break;
      case T_LEFT:
      case T_CENTER:
      case T_RIGHT:
      case T_DIV:
        info.align = current.align;
        break;
    }
  }
  return info;
}

/** The client's ParseHTMLTag: the tag at `<`, whether it ends one, and what it gives. */
function readTag(st, str, from) {
  const len = str.length;
  let tag = T_NONE;
  let endTag = false;
  let i = from + 1;
  const info = tagInfo();
  if (i < len && str[i] === '/') {
    endTag = true;
    i++;
  }
  while (i < len && str[i] === ' ') i++;
  let j = i;
  for (; i < len; i++) {
    if (str[i] === '/') {
      endTag = true;
      break;
    }
    if (str[i] === ' ' || str[i] === '>') break;
  }
  if (j !== i && i < len) {
    const start = j;
    const nameLength = i - j;
    j = i;
    while (i < len && str[i] !== '>') i++;
    const name = str.slice(start, start + nameLength).toLowerCase();
    tag = Object.prototype.hasOwnProperty.call(TAG_NAMES, name) ? TAG_NAMES[name] : T_NONE;
    if (tag === T_NONE) {
      // The client looks for these anywhere in the markup, not in the tag.
      const lower = str.toLowerCase();
      if (lower.includes('bodybgcolor')) {
        tag = T_BODYBGCOLOR;
        j = lower.indexOf('bgcolor');
        endTag = false;
      } else if (lower.includes('basefont')) {
        tag = T_BASEFONT;
        j = lower.indexOf('color');
        endTag = false;
      } else if (lower.includes('bodytext')) {
        tag = T_BODY;
        j = lower.indexOf('text');
        endTag = false;
      }
    }
    if (!endTag) {
      fromTag(tag, info);
      if (i < len && j !== i) {
        switch (tag) {
          case T_BODYBGCOLOR:
          case T_BODY:
          case T_BASEFONT:
          case T_A:
          case T_DIV:
          case T_P: {
            const n = i - j;
            if (n >= 0 && str.length > j) fromContent(st, info, str.slice(j, j + n));
            break;
          }
        }
      }
    }
  }
  return { tag, endTag, info, i };
}

function fromTag(tag, info) {
  info.tag = tag;
  info.align = LEFT;
  info.flags = 0;
  info.font = 0xff;
  info.color = 0;
  info.link = 0;
  switch (tag) {
    case T_B:
      info.flags = SOLID;
      break;
    case T_I:
      info.flags = ITALIC;
      break;
    case T_U:
      info.flags = UNDERLINE;
      break;
    case T_P:
      info.flags = INDENTION;
      break;
    case T_BIG:
      info.font = 0;
      break;
    case T_SMALL:
      info.font = 2;
      break;
    case T_H1:
      info.flags = SOLID | UNDERLINE;
      info.font = 0;
      break;
    case T_H2:
      info.flags = SOLID;
      info.font = 0;
      break;
    case T_H3:
      info.font = 0;
      break;
    case T_H4:
      info.flags = SOLID;
      info.font = 2;
      break;
    case T_H5:
      info.flags = ITALIC;
      info.font = 2;
      break;
    case T_H6:
      info.font = 2;
      break;
    case T_BQ:
      info.flags = BQ;
      info.color = 0x008000ff;
      break;
    case T_LEFT:
      info.align = LEFT;
      break;
    case T_CENTER:
      info.align = CENTER;
      break;
    case T_RIGHT:
      info.align = RIGHT;
      break;
  }
}

const isSpace = (c) => c !== undefined && /\s/.test(c);
const trimStart = (s) => s.replace(/^\s+/, '');
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** The client's GetHTMLInfoFromContent: a tag's attributes. */
function fromContent(st, info, content) {
  let c = content;
  while (c.length > 0) {
    c = trimStart(c);
    if (c.length === 0) break;
    let command = '';
    for (let k = 0; k < c.length; k++) {
      const ch = c[k];
      if (isSpace(ch) || ch === '=' || ch === '\\') {
        command = c.slice(0, k);
        c = c.slice(k);
        break;
      }
    }
    if (command === '') break;
    c = trimStart(c);
    let value = '';
    if (c[0] === '=') {
      c = trimStart(c.slice(1));
      if (c[0] === '"') {
        const end = c.slice(1).indexOf('"') + 1;
        if (end > 0) {
          value = c.slice(1, end);
          c = c.slice(end + 1);
        }
      } else {
        let k = 0;
        for (; k < c.length; k++) {
          const ch = c[k];
          if (isSpace(ch) || ch === '\\' || ch === '<' || ch === '>' || ch === '=') break;
        }
        value = c.slice(0, k);
        c = c.slice(k);
      }
    }
    switch (info.tag) {
      case T_BODY:
      case T_BODYBGCOLOR:
        if (same(command, 'text')) info.color = readColor(value);
        else if (same(command, 'bgcolor')) {
          if (st.backgroundColored) st.background = readColor(value);
        } else if (same(command, 'link')) st.link = readColor(value);
        else if (same(command, 'vlink')) st.visited = readColor(value);
        else if (same(command, 'leftmargin')) st.margins.x = int(value) || 0;
        else if (same(command, 'topmargin')) st.margins.y = int(value) || 0;
        else if (same(command, 'rightmargin')) st.margins.width = int(value) || 0;
        else if (same(command, 'bottommargin')) st.margins.height = int(value) || 0;
        break;
      case T_BASEFONT:
        if (same(command, 'color')) info.color = readColor(value);
        else if (same(command, 'size')) {
          if (!/^\s*\+?\d+\s*$/.test(value) || parseInt(value, 10) > 255) {
            info.font = same(value, 'big') ? 4 : same(value, 'small') ? 0 : 1;
          } else {
            const size = parseInt(value, 10);
            info.font = size === 0 || size === 4 ? 1 : size < 4 ? 2 : 0;
          }
        }
        break;
      case T_A:
        if (same(command, 'href')) {
          info.flags = UNDERLINE;
          info.color = st.link;
          info.link = ++st.links;
        }
        break;
      case T_P:
      case T_DIV:
        if (same(command, 'align')) {
          if (same(value, 'left')) info.align = LEFT;
          else if (same(value, 'center')) info.align = CENTER;
          else if (same(value, 'right')) info.align = RIGHT;
        }
        break;
    }
    c = trimStart(c);
  }
}

const NAMED_COLORS = {
  red: 0x0000ffff,
  cyan: 0xffff00ff,
  blue: 0xff0000ff,
  darkblue: 0xa00000ff,
  lightblue: 0xe6d8adff,
  purple: 0x800080ff,
  yellow: 0x00ffffff,
  lime: 0x00ff00ff,
  magenta: 0xff00ffff,
  white: 0xfffefeff,
  silver: 0xc0c0c0ff,
  grey: 0x808080ff,
  gray: 0x808080ff,
  black: 0x010101ff,
  orange: 0x00a5ffff,
  brown: 0x2a2aa5ff,
  maroon: 0x000080ff,
  green: 0x008000ff,
  olive: 0x008080ff,
};

/** The client's ReadColorFromTextBuffer: `#RRGGBB`, a hexadecimal number, or a colour's name, as its colours are kept (0xBBGGRRAA). */
function readColor(buffer) {
  if (!buffer) return 0;
  if (buffer[0] === '#') {
    if (buffer.length <= 1) return 0;
    const start = buffer[1] === '0' && buffer[2] === 'x' ? 3 : 1;
    const hex = buffer.slice(start).trim();
    const cc = /^[0-9a-f]{1,8}$/i.test(hex) ? parseInt(hex, 16) >>> 0 : 0;
    return u32(
      ((cc & 0xff) << 24) | (((cc >>> 8) & 0xff) << 16) | (((cc >>> 16) & 0xff) << 8) | 0xff,
    );
  }
  if (/^\d/.test(buffer)) {
    const n = /^[0-9a-f]+$/i.test(buffer) ? parseInt(buffer, 16) : 0;
    return u32(n);
  }
  const named = NAMED_COLORS[buffer.toLowerCase()];
  return named === undefined ? 0 : named;
}

// ---- words as the client prepares them (RenderedText) -------------------------------------------

/**
 * Words prepared to draw, as the client's RenderedText: their size (the
 * client's texture's, 4 wider and taller than the words), their lines, and
 * a background colour from markup. Nothing to draw where `width` is 0.
 */
function prepareText(fonts, hues, options) {
  const {
    text,
    hue = 0xffff,
    font = 1,
    style = 0,
    align = LEFT,
    maxWidth = 0,
    cell = 30,
    html = false,
    htmlColor = 0xffffffff,
    backgroundColored = false,
  } = options;
  const prepared = {
    text,
    hue,
    font,
    style,
    cell,
    html,
    width: 0,
    height: 0,
    background: 0,
    lines: null,
  };
  if (!text) return prepared;
  const st = markupState(html, htmlColor, backgroundColored);
  const size = generateSize(st, fonts, font, text, maxWidth, align, style);
  if (size) {
    prepared.width = size.width;
    prepared.height = size.height;
    prepared.background = size.background;
  }
  let layoutText = text;
  const layoutWidth = maxWidth > 0 ? maxWidth : prepared.width;
  if (maxWidth > 0 && style & CROPPED && widthUnicode(fonts(font), text) > maxWidth)
    layoutText = textByWidth(fonts(font), text, maxWidth, true);
  prepared.lines = lineInfo(
    markupState(html, htmlColor, backgroundColored),
    fonts,
    font,
    layoutText,
    align,
    style,
    layoutWidth,
    true,
    true,
  );
  return prepared;
}

/** The client's GenerateUnicode, for the size of what it makes. */
function generateSize(st, fonts, font, str, width, align, flags) {
  if (!str) return null;
  if (flags & (FIXED | CROPPED | CROPTEXTURE)) {
    if (width === 0) return null;
    const face = fonts(font);
    if (widthUnicode(face, str) > width)
      return pixelsSize(
        st,
        fonts,
        font,
        textByWidth(face, str, width, (flags & CROPPED) !== 0),
        width,
        align,
        flags,
      );
  }
  return pixelsSize(st, fonts, font, str, width, align, flags);
}

function pixelsSize(st, fonts, font, str, width, align, flags) {
  const face = fonts(font);
  if (!face || str.length === 0) return null;
  if (width === 0) {
    width = widthUnicode(face, str);
    if (width === 0) return null;
  }
  let info = lineInfo(st, fonts, font, str, align, flags, width, false, false);
  if (!info) return null;
  if (st.using && (st.margins.x !== 0 || st.margins.width !== 0)) {
    let narrower = width - (st.margins.x + st.margins.width);
    if (narrower < 10) narrower = 10;
    info = lineInfo(st, fonts, font, str, align, flags, narrower, false, false);
    if (!info) return null;
  }
  width += 4;
  const height = st.using
    ? info.length * MAX_HTML_TEXT_HEIGHT
    : info.reduce((sum, line) => sum + line.maxHeight, 0);
  if (height === 0) return null;
  return {
    width,
    height: height + st.margins.y + st.margins.height + 4,
    background:
      st.using && st.backgroundColored && st.background !== 0
        ? rgbaToArgb(u32(st.background | 0xff))
        : 0,
  };
}

/** The colour of words in a hue: its shade numbered `cell`, or near black where there is no such hue. */
function polygoneColor(hues, cell, hue) {
  const count = hues ? hues.length >> 5 : 0;
  if (hue !== 0 && hue < count) return color16To32(hues[(hue - 1) * 32 + cell]);
  return 0xff010101;
}

/** The client's RenderSingleGlyphUnicode: one letter's pixels (0xAABBGGRR), with its border and style. */
function renderGlyph(face, code, hasBorder, isSolid, isItalic, charcolor) {
  if (!face) return { pixels: null, width: 0, height: 0, bearingX: 0, bearingY: 0, advance: 0 };
  if (code === 32)
    return {
      pixels: null,
      width: 0,
      height: 0,
      bearingX: 0,
      bearingY: 0,
      advance: UNICODE_SPACE_WIDTH,
    };
  const ch = glyphOf(face, code);
  if (!ch) return { pixels: null, width: 0, height: 0, bearingX: 0, bearingY: 0, advance: 0 };
  const dw = ch.width;
  const dh = ch.height;
  const italicExtra = isItalic ? Math.trunc(Math.fround(dh / ITALIC_FONT_KOEFFICIENT)) : 0;
  const pad = hasBorder ? 1 : 0;
  const solidShift = isSolid ? 1 : 0;
  const bufW = dw + italicExtra + solidShift + pad * 2;
  const bufH = dh + pad * 2;
  const data = new Uint32Array(bufW * bufH);
  if (charcolor === 0) charcolor = 0xfeffffff;
  const black = 0xff010101;
  const scanline = ((dw - 1) >> 3) + 1;
  const italicAt = (y) =>
    isItalic ? Math.trunc(Math.fround((dh - y) / ITALIC_FONT_KOEFFICIENT)) : 0;
  for (let y = 0, off = 0; y < dh; y++, off += scanline) {
    const italicOffset = italicAt(y);
    for (let x = 0; x < dw; x++) {
      if ((ch.bits[off + (x >> 3)] ?? 0) & (1 << (7 - (x & 7))))
        data[(y + pad) * bufW + (x + italicOffset + solidShift + pad)] = charcolor;
    }
  }
  if (isSolid) {
    let solidColor = black;
    if (solidColor === charcolor) solidColor = u32(solidColor + 1);
    for (let cy = 0; cy < dh; cy++) {
      const italicOffset = italicAt(cy);
      for (let cx = -1; cx < dw + 1; cx++) {
        const bx = cx + italicOffset + solidShift + pad;
        const by = cy + pad;
        if (bx < 0 || bx >= bufW || by < 0 || by >= bufH) continue;
        const block = by * bufW + bx;
        if (data[block] === 0 && data[block] !== solidColor) {
          let endX = cx < dw ? 2 : 1;
          if (endX === 2 && bx + 1 >= bufW) endX--;
          for (let x = 0; x < endX; x++) {
            const test = by * bufW + bx + x;
            if (test >= 0 && test < data.length && data[test] !== 0 && data[test] !== solidColor) {
              data[block] = solidColor;
              break;
            }
          }
        }
      }
    }
    for (let cy = 0; cy < dh; cy++) {
      const italicOffset = italicAt(cy);
      for (let cx = 0; cx < dw; cx++) {
        const block = (cy + pad) * bufW + cx + italicOffset + solidShift + pad;
        if (block >= 0 && block < data.length && data[block] === solidColor)
          data[block] = charcolor;
      }
    }
  }
  if (hasBorder) {
    for (let cy = 0; cy < bufH; cy++)
      for (let cx = 0; cx < bufW; cx++) {
        const block = cy * bufW + cx;
        if (data[block] !== 0) continue;
        let found = false;
        const startY = cy > 0 ? -1 : 0;
        const endY = cy < bufH - 1 ? 2 : 1;
        const startX = cx > 0 ? -1 : 0;
        const endX = cx < bufW - 1 ? 2 : 1;
        for (let ny = startY; ny < endY && !found; ny++)
          for (let nx = startX; nx < endX && !found; nx++) {
            const test = (cy + ny) * bufW + cx + nx;
            if (test >= 0 && test < data.length && data[test] !== 0 && data[test] !== black) {
              data[block] = black;
              found = true;
            }
          }
      }
  }
  return {
    pixels: data,
    width: bufW,
    height: bufH,
    bearingX: ch.offsetX + 1 - solidShift - pad,
    bearingY: ch.offsetY - pad,
    advance: dw + ch.offsetX + 1 + solidShift,
  };
}

const nearBlack = (c) => (c & 0xff) <= 8 && ((c >>> 8) & 0xff) <= 8 && ((c >>> 16) & 0xff) <= 8;

/**
 * Draws prepared words at a spot, as the client's DrawGlyphs does: a letter
 * is drawn whole where any of it falls within the clip (the words' own box
 * from `clipX`, `clipY`), and the surface's clip cuts it.
 */
function drawText(surface, ctx, prepared, x, y, depth, alpha, clipX = 0, clipY = 0, clipW, clipH) {
  if (!prepared.text || prepared.width <= 0 || prepared.height <= 0 || !prepared.lines) return;
  const cw = clipW ?? prepared.width;
  const ch = clipH ?? prepared.height;
  if (prepared.background !== 0)
    surface.fill(
      x - clipX,
      y - clipY,
      prepared.width,
      prepared.height,
      prepared.background,
      alpha,
      depth,
    );
  const baseColor =
    prepared.hue !== 0xffff
      ? rgbaToArgb(u32((polygoneColor(ctx.hues, prepared.cell, prepared.hue) << 8) | 0xff))
      : 0;
  const hasBorder = (prepared.style & BLACK_BORDER) !== 0;
  const isSolid = (prepared.style & SOLID) !== 0;
  const isItalic = (prepared.style & ITALIC) !== 0;
  let lineY = 0;
  for (const line of prepared.lines) {
    let w = 0;
    if (line.align === CENTER)
      w = Math.max(0, Math.trunc((prepared.width - 8) / 2) - Math.trunc(line.width / 2));
    else if (line.align === RIGHT) w = Math.max(0, prepared.width - 10 - line.width);
    else if (prepared.style & INDENTION) w = line.indent;
    for (const datum of line.data) {
      const si = datum.ch;
      if (si === 10 || si === 13) continue;
      let charFont = prepared.font;
      let charBorder = hasBorder;
      let charSolid = isSolid;
      let charItalic = isItalic;
      let charColor = baseColor;
      if (prepared.html) {
        charFont = datum.font;
        charBorder = (datum.flags & BLACK_BORDER) !== 0;
        charSolid = (datum.flags & SOLID) !== 0;
        charItalic = (datum.flags & ITALIC) !== 0;
        if (datum.color !== 0xffffffff) charColor = rgbaToArgb(datum.color);
      }
      if (charBorder && charColor !== 0 && nearBlack(charColor)) charBorder = false;
      const glyph = ctx.glyph(charFont, si, charBorder, charSolid, charItalic, charColor);
      if (si === 32) {
        w += glyph.advance;
        continue;
      }
      if (glyph.pixels) {
        const localX = w + glyph.bearingX;
        const localY = lineY + glyph.bearingY;
        if (
          localX + glyph.width > clipX &&
          localX < clipX + cw &&
          localY + glyph.height > clipY &&
          localY < clipY + ch
        )
          surface.pixels32(
            glyph.pixels,
            glyph.width,
            glyph.height,
            x + localX - clipX,
            y + localY - clipY,
            alpha,
            depth,
          );
      }
      w += glyph.advance;
    }
    lineY += line.maxHeight;
  }
}

/** The client's GetCaretPosUnicode, for a caret after the last letter. */
function caretAt(fonts, font, str, width, align, flags) {
  let x = align === CENTER ? width >> 1 : align === RIGHT ? width : 0;
  let y = 0;
  const face = fonts(font);
  if (!face || !str) return [x, y];
  if (width === 0) width = widthUnicode(face, str);
  const lines = lineInfo(markupState(), fonts, font, str, align, flags, width, false, false);
  if (!lines) return [x, y];
  const pos = str.length;
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    x =
      line.align === CENTER
        ? Math.max(0, (width - line.width) >> 1)
        : line.align === RIGHT
          ? width
          : 0;
    const len = line.charCount;
    if (line.charStart === pos) return [x, y];
    if (pos <= line.charStart + len && line.data.length >= len) {
      for (let i = 0; i < len; i++) {
        const c = line.data[i].ch;
        const glyph = glyphOf(face, c);
        if (c !== 13 && glyph) x += sbyte(glyph.offsetX + glyph.width + 1);
        else if (c === 32) x += UNICODE_SPACE_WIDTH;
        if (line.charStart + i + 1 === pos) return [x, y];
      }
    } else x = width;
    if (n + 1 < lines.length) y += line.maxHeight;
  }
  return [x, y];
}

// ---- the surface ----------------------------------------------------------------------------------

/**
 * Pixels being drawn, as the client's batcher draws them: premultiplied
 * colour, a depth for each pixel (a pixel is drawn only by something as deep
 * or deeper than what is there), and a clip.
 */
class Surface {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.color = new Float32Array(width * height * 4);
    this.depth = new Float32Array(width * height).fill(-Infinity);
    this.clip = { x0: 0, y0: 0, x1: width, y1: height };
    this.clips = [];
  }

  pushClip(x, y, w, h) {
    this.clips.push(this.clip);
    const c = this.clip;
    this.clip = {
      x0: Math.max(c.x0, x),
      y0: Math.max(c.y0, y),
      x1: Math.min(c.x1, x + w),
      y1: Math.min(c.y1, y + h),
    };
    return this.clip.x1 > this.clip.x0 && this.clip.y1 > this.clip.y0;
  }

  popClip() {
    this.clip = this.clips.pop() ?? { x0: 0, y0: 0, x1: this.width, y1: this.height };
  }

  /** One pixel: its colour (0 to 1, as the texture has it), drawn at a strength, if it is as deep as what is there. */
  blend(p, r, g, b, a, alpha, depth) {
    if (depth < this.depth[p]) return;
    const k = 1 - a * alpha;
    const i = p * 4;
    const c = this.color;
    c[i] = Math.min(1, r * alpha + c[i] * k);
    c[i + 1] = Math.min(1, g * alpha + c[i + 1] * k);
    c[i + 2] = Math.min(1, b * alpha + c[i + 2] * k);
    c[i + 3] = Math.min(1, a * alpha + c[i + 3] * k);
    this.depth[p] = depth;
  }

  /** A box of one colour (0xAABBGGRR). */
  fill(x, y, w, h, color, alpha, depth) {
    const a = (color >>> 24) / 255;
    if (a === 0 || alpha === 0) return;
    const r = (color & 0xff) / 255;
    const g = ((color >>> 8) & 0xff) / 255;
    const b = ((color >>> 16) & 0xff) / 255;
    const { x0, y0, x1, y1 } = this.clip;
    for (let py = Math.max(y0, y); py < Math.min(y1, y + h); py++)
      for (let px = Math.max(x0, x); px < Math.min(x1, x + w); px++)
        this.blend(py * this.width + px, r, g, b, a, alpha, depth);
  }

  /** 32-bit pixels (0xAABBGGRR, 0 clear) at a spot. */
  pixels32(data, w, h, x, y, alpha, depth) {
    if (alpha === 0) return;
    const { x0, y0, x1, y1 } = this.clip;
    for (let py = Math.max(y0, y); py < Math.min(y1, y + h); py++)
      for (let px = Math.max(x0, x); px < Math.min(x1, x + w); px++) {
        const c = data[(py - y) * w + (px - x)];
        const a = c >>> 24;
        if (a === 0) continue;
        this.blend(
          py * this.width + px,
          (c & 0xff) / 255,
          ((c >>> 8) & 0xff) / 255,
          ((c >>> 16) & 0xff) / 255,
          a / 255,
          alpha,
          depth,
        );
      }
  }

  /**
   * A picture's part (`src`: x, y, width, height) stretched over a box, or
   * repeated over it (`tiled`), through a hue.
   */
  picture(pic, x, y, w, h, src, hue, alpha, depth, tiled = false) {
    if (!pic || alpha === 0 || w <= 0 || h <= 0) return;
    const sx = src ? src[0] : 0;
    const sy = src ? src[1] : 0;
    const sw = src ? src[2] : pic.width;
    const sh = src ? src[3] : pic.height;
    if (sw <= 0 || sh <= 0) return;
    const { x0, y0, x1, y1 } = this.clip;
    const shade = hue.shade;
    for (let py = Math.max(y0, y); py < Math.min(y1, y + h); py++) {
      const ty = tiled ? sy + ((py - y) % sh) : sy + Math.floor(((py - y + 0.5) * sh) / h);
      if (ty < 0 || ty >= pic.height) continue;
      for (let px = Math.max(x0, x); px < Math.min(x1, x + w); px++) {
        const tx = tiled ? sx + ((px - x) % sw) : sx + Math.floor(((px - x + 0.5) * sw) / w);
        if (tx < 0 || tx >= pic.width) continue;
        const c16 = pic.pixels[ty * pic.width + tx];
        if (c16 === 0) continue;
        const c = shade ? shade(c16) : color16To32(c16);
        if (hue.spectral) {
          // The shader's spectral: black, as see-through as the pixel is light, whatever the control's alpha.
          const a = 1 - ((c & 0xff) / 255) * 1.5;
          if (a > 0) this.blend(py * this.width + px, 0, 0, 0, a, 1, depth);
          continue;
        }
        this.blend(
          py * this.width + px,
          (c & 0xff) / 255,
          ((c >>> 8) & 0xff) / 255,
          ((c >>> 16) & 0xff) / 255,
          1,
          alpha,
          depth,
        );
      }
    }
  }

  /** The pixels as straight RGBA bytes, over a colour if one is given. */
  toRGBA(background) {
    const out = new Uint8ClampedArray(this.width * this.height * 4);
    const c = this.color;
    for (let p = 0; p < this.width * this.height; p++) {
      const i = p * 4;
      let r = c[i];
      let g = c[i + 1];
      let b = c[i + 2];
      let a = c[i + 3];
      if (background) {
        const k = 1 - a;
        r += (background[0] / 255) * k;
        g += (background[1] / 255) * k;
        b += (background[2] / 255) * k;
        a = 1;
      } else if (a > 0) {
        r /= a;
        g /= a;
        b /= a;
      } else {
        r = g = b = 0;
      }
      out[i] = Math.round(Math.min(1, r) * 255);
      out[i + 1] = Math.round(Math.min(1, g) * 255);
      out[i + 2] = Math.round(Math.min(1, b) * 255);
      out[i + 3] = Math.round(Math.min(1, a) * 255);
    }
    return out;
  }
}

/**
 * The client's hue for a draw (ShaderHueTranslator and its shader): a hue
 * of 0 draws the art as it is; 0x8000 marks a partial hue; 0x4000 a spectral
 * one. `gump` for a window's own pictures, whose darkest pixels take the
 * first hue's shade.
 */
function hueOf(hues, hue, partial, gump) {
  hue &= 0xffff;
  if (hue & 0x8000) {
    partial = true;
    hue &= 0x7fff;
  }
  if (hue === 0) return { shade: undefined, spectral: false };
  if (hue & 0x4000) return { shade: undefined, spectral: true };
  const index = hue - 1;
  const count = hues ? hues.length >> 5 : 0;
  const shadeOf = (entry, red) => (entry < count ? color16To32(hues[entry * 32 + red]) : 0);
  return {
    spectral: false,
    shade: (c16) => {
      const red = (c16 >> 10) & 0x1f;
      if (partial && !(red === ((c16 >> 5) & 0x1f) && red === (c16 & 0x1f)))
        return color16To32(c16);
      // A window's picture: its darkest pixels take the first hue's shade, as the shader has it.
      const entry = gump && red === 0 ? 0 : index;
      return shadeOf(entry, red);
    },
  };
}

const NO_HUE = { shade: undefined, spectral: false };

// ---- the client's controls --------------------------------------------------------------------------

const HTML_TEXT_FONT = 1;

/** The windows' controls, made from the commands as the client makes them (PacketHandlers.CreateGump). */
function buildControls(commands, lines, assets, fonts, hues, options, problems) {
  const controls = [];
  const lineOf = (word) => {
    const n = int(word);
    return Number.isInteger(n) && n >= 0 && n < lines.length ? String(lines[n]) : '';
  };
  const number = (word, name, parse = int) => {
    const n = parse(word);
    if (Number.isNaN(n)) {
      problems.push(`${name}: "${word ?? ''}" is not a number the client reads`);
      return 0;
    }
    return n;
  };
  const gump = (id) => (Number.isInteger(id) ? assets.gump(id) : undefined);
  const labelFont = options.labelFont ?? 1;
  let page = 0;
  let group = 0;
  let focused = false;
  const add = (control, onPage = page) => {
    control.page = onPage;
    control.alpha = 1;
    control.index = controls.length;
    controls.push(control);
    return control;
  };
  for (let n = 0; n < commands.length; n++) {
    const words = commands[n];
    const name = (words[0] ?? '').toLowerCase();
    const at = (i) => number(words[i], `${name} ${i}`);
    const base = { command: n, words, kind: name };
    if (name === 'button' || name === 'buttontileart') {
      const normal = number(words[3], 'button art', u16);
      const pressed = number(words[4], 'button art', u16);
      const art = gump(normal);
      const control = {
        ...base,
        x: at(1),
        y: at(2),
        width: art ? art.width : 0,
        height: art ? art.height : 0,
        disposed: !art,
        atlas: true,
        normal,
        pressed,
        id: words.length >= 8 ? at(7) : 0,
        type: words.length >= 6 ? (at(5) === 0 ? 'page' : 'reply') : 'page',
        toPage: words.length >= 7 ? at(6) : 0,
      };
      if (name === 'buttontileart') {
        control.tile = number(words[8], 'buttontileart art', u16);
        control.tileHue = number(words[9], 'buttontileart hue', u16);
        control.tileX = at(10);
        control.tileY = at(11);
        if (!assets.item(control.tile) && !assets.item(0)) control.disposed = true;
      }
      add(control);
    } else if (name === 'checkertrans') {
      const control = add({
        ...base,
        x: at(1),
        y: at(2),
        width: at(3),
        height: at(4),
        atlas: false,
      });
      // Everything before it on its page (or on every page) that it overlaps is drawn half see-through.
      const x2 = control.x + control.width;
      const y2 = control.y + control.height;
      for (const child of controls) {
        const canDraw = child.page === 0 || child.page === page;
        const overlap =
          control.x < child.x + child.width &&
          child.x < x2 &&
          control.y < child.y + child.height &&
          child.y < y2;
        if (canDraw && overlap) child.alpha = 0.5;
      }
    } else if (name === 'croppedtext') {
      const width = at(3);
      add({
        ...base,
        x: at(1),
        y: at(2),
        width,
        height: at(4),
        atlas: false,
        text: prepareText(fonts, hues, {
          text: lineOf(words[6]),
          hue: (number(words[5], 'croppedtext hue', u16) + 1) & 0xffff,
          font: labelFont,
          style: width > 0 ? BLACK_BORDER | CROPPED : BLACK_BORDER,
          maxWidth: width,
        }),
      });
    } else if (
      name === 'gumppic' ||
      name === 'tilepicasgumppic' ||
      name === 'gumppichued' ||
      name === 'gumppicphued'
    ) {
      if (name.endsWith('hued') && words.length < 3) continue;
      const id = number(words[3], `${name} art`, u16);
      let hue = 0;
      if (words.length > 4) {
        const word = words[4];
        hue = (number(word.slice(word.indexOf('=') + 1), `${name} hue`, u16) + 1) & 0xffff;
        if (hue <= 2) hue = 0;
      }
      const art = gump(id);
      // The partly hued ones are put on every page, as the client adds them.
      add(
        {
          ...base,
          x: at(1),
          y: at(2),
          width: art ? art.width : 0,
          height: art ? art.height : 0,
          disposed: !art,
          atlas: true,
          art: id,
          hue,
        },
        name.endsWith('hued') ? 0 : page,
      );
    } else if (name === 'gumppictiled') {
      const id = number(words[5], 'gumppictiled art', u16);
      const art = id === 0xffff ? undefined : gump(id);
      add({
        ...base,
        x: at(1),
        y: at(2),
        width: at(3),
        height: at(4),
        disposed: !art,
        atlas: true,
        art: id,
      });
    } else if (
      name === 'htmlgump' ||
      name === 'xmfhtmlgump' ||
      name === 'xmfhtmlgumpcolor' ||
      name === 'xmfhtmltok'
    ) {
      let text;
      let back;
      let scroll;
      let flag;
      let color = 0;
      let built = true;
      if (name === 'htmlgump') {
        const index = int(words[5]);
        back = words[6] === '1';
        scroll = words[7] !== '0';
        flag = scroll && words[7] === '2';
        built = Number.isInteger(index) && index >= 0 && index < lines.length;
        text = built ? String(lines[index]) : '';
      } else if (name === 'xmfhtmltok') {
        back = at(5) === 1;
        scroll = at(6) !== 0;
        flag = words[5] !== '0' && words[6] === '2';
        color = at(7);
        if (color === 0x7fff) color = 0x00ffffff;
        const cliloc = number((words[8] ?? '').replace(/#/g, ''), 'xmfhtmltok cliloc');
        if (words.length >= 9) {
          let args = '';
          for (let i = 9; i < words.length; i++) args += '\t' + words[i];
          text = translate(assets, cliloc, args.replace(/^@+|@+$/g, '').replace(/@/g, '\t'));
        } else text = clilocText(assets, cliloc);
      } else {
        back = at(6) === 1;
        scroll = at(7) !== 0;
        flag = words[6] !== '0' && words[7] === '2';
        if (name === 'xmfhtmlgumpcolor') {
          color = at(8);
          if (color === 0x7fff) color = 0x00ffffff;
        }
        text = clilocText(assets, number((words[5] ?? '').replace(/#/g, ''), `${name} cliloc`));
      }
      add({
        ...base,
        x: at(1),
        y: at(2),
        width: at(3),
        height: at(4),
        atlas: false,
        markup: htmlControl(fonts, hues, at(3), at(4), text, color, back, scroll, flag, built),
      });
    } else if (name === 'page') {
      if (words.length >= 2) page = at(1);
    } else if (name === 'resizepic') {
      add({
        ...base,
        x: at(1),
        y: at(2),
        art: number(words[3], 'resizepic art', u16),
        width: at(4),
        height: at(5),
        atlas: false,
      });
    } else if (name === 'text') {
      if (words.length < 5) continue;
      const text = prepareText(fonts, hues, {
        text: lineOf(words[4]),
        hue: (number(words[3], 'text hue', u16) + 1) & 0xffff,
        font: labelFont,
        style: BLACK_BORDER,
      });
      add({
        ...base,
        x: at(1),
        y: at(2),
        width: text.width,
        height: text.height,
        atlas: false,
        text,
      });
    } else if (name === 'textentry' || name === 'textentrylimited') {
      const width = at(3);
      const hue = (number(words[5], `${name} hue`, u16) + 1) & 0xffff;
      const limit = name === 'textentrylimited' ? at(8) : 255;
      let value = lineOf(words[7]);
      if (limit > 0 && value.length > limit) value = value.slice(0, limit);
      const control = add({
        ...base,
        x: at(1),
        y: at(2),
        width,
        height: at(4),
        atlas: false,
        id: at(6),
        value,
        text: prepareText(fonts, hues, {
          text: value,
          hue,
          font: 1,
          style: BLACK_BORDER,
          maxWidth: width,
        }),
        caret: null,
      });
      if (!focused) {
        focused = true;
        if (options.caret !== false) {
          const [cx, cy] = caretAt(fonts, 1, value, width, LEFT, BLACK_BORDER);
          control.caret = {
            x: cx,
            y: cy,
            text: prepareText(fonts, hues, { text: '_', hue, font: 1, style: BLACK_BORDER }),
          };
        }
      }
    } else if (name === 'tilepic' || name === 'tilepichue') {
      const graphic = number(words[3], `${name} art`, u16);
      // Art the client lacks is drawn as its first item's, as it draws it.
      const art = assets.item(graphic) ?? assets.item(0);
      add({
        ...base,
        x: at(1),
        y: at(2),
        width: art ? art.width : 0,
        height: art ? art.height : 0,
        disposed: !art,
        atlas: true,
        art: graphic,
        hue: words.length > 4 ? number(words[4], `${name} hue`, u16) : 0,
      });
    } else if (name === 'group' || name === 'endgroup') {
      group++;
    } else if (name === 'radio' || name === 'checkbox') {
      const off = number(words[3], `${name} art`);
      const on = number(words[4], `${name} art`);
      const offArt = gump(off);
      const onArt = gump(on);
      const id = at(6);
      const checked =
        options.checked && Object.prototype.hasOwnProperty.call(options.checked, id)
          ? options.checked[id] === true
          : words[5] === '1';
      add({
        ...base,
        x: at(1),
        y: at(2),
        // As the client sizes it: the art's width, and its width again as its height.
        width: offArt ? offArt.width : 0,
        height: offArt ? offArt.width : 0,
        disposed: !offArt || !onArt,
        atlas: true,
        off,
        on,
        id,
        checked,
        group: name === 'radio' ? group : undefined,
      });
    } else if (name === 'picinpic' || name === 'picinpichued' || name === 'picinpicphued') {
      if (words.length <= 7) continue;
      const id = number(words[3], `${name} art`, u16);
      const art = gump(id);
      let hue = 0;
      if (words.length > 8) {
        hue = number(words[8], `${name} hue`, u16);
        if (name === 'picinpicphued') hue |= 0x8000;
      }
      add({
        ...base,
        x: at(1),
        y: at(2),
        width: number(words[6], `${name} width`, u16),
        height: number(words[7], `${name} height`, u16),
        disposed: !art,
        atlas: true,
        art: id,
        src: [number(words[4], `${name} x`, u16), number(words[5], `${name} y`, u16)],
        hue,
      });
    } else if (name === '\0') {
      break;
    } else if (
      ![
        'tooltip',
        'itemproperty',
        'noclose',
        'nodispose',
        'nomove',
        'noresize',
        'mastergump',
        'togglelimitgumpscale',
      ].includes(name)
    ) {
      problems.push(`the client does not know the command "${words[0]}"`);
    }
  }
  return controls.filter((control) => !control.disposed);
}

/** A markup box, as the client's HtmlControl makes it. */
function htmlControl(fonts, hues, width, height, text, hue, back, scroll, flag, built) {
  const markup = { back, scroll, flag, built, text: null, maxValue: 0 };
  if (!built) return markup;
  let maxWidth = width - (scroll ? 16 : 0) - (back ? 8 : 0);
  let htmlColor = 0xffffffff;
  let color = 0;
  if (text) {
    if (hue > 0) {
      if (hue === 0x00ffffff || hue === 0xffff || hue === 0xff) htmlColor = 0xfffffffe;
      else htmlColor = u32((color16To32(hue & 0xffff) << 8) | 0xff);
    } else if (!back) {
      color = 0xffff;
      if (!scroll) htmlColor = 0x010101ff;
    } else {
      maxWidth -= 9;
      htmlColor = 0x010101ff;
    }
  }
  markup.text = prepareText(fonts, hues, {
    text,
    hue: color,
    font: HTML_TEXT_FONT,
    maxWidth,
    html: true,
    htmlColor,
    backgroundColored: !back,
  });
  markup.maxValue = Math.max(0, markup.text.height - height + (back ? 8 : 0));
  return markup;
}

/** Words of the client's table (Cliloc), as it shows one it lacks. */
function clilocText(assets, id) {
  const text = assets.cliloc ? assets.cliloc(id) : undefined;
  return text ?? `MegaCliloc: missing ${id} [~1_val~] [~2_val~]`;
}

/** The client's ClilocLoader.Translate: words of its table with their blanks (`~1_name~`) filled from tab-separated arguments. */
export function translate(assets, id, arg = '') {
  let text = clilocText(assets, id);
  let trueStart = -1;
  let total = 0;
  let i = 0;
  for (; i < arg.length; i++) {
    if (arg[i] !== '\t') {
      if (trueStart === -1) trueStart = i;
    } else if (trueStart >= 0) total++;
  }
  if (trueStart === -1) trueStart = 0;
  total++;
  const locations = Array.from({ length: total }, () => [0, 0]);
  i = trueStart;
  for (let j = 0; i < arg.length; i++)
    if (arg[i] === '\t') {
      locations[j] = [trueStart, i];
      trueStart = i + 1;
      j++;
    }
  const hasArguments = total - 1 > 0;
  locations[total - 1] = [trueStart, i];
  let pos = 0;
  while (pos < text.length) {
    const open = text.indexOf('~', pos);
    if (open === -1) break;
    const close = text.indexOf('~', open + 1);
    if (close === -1) break;
    let underscore = text.slice(open + 1, close).indexOf('_');
    underscore = underscore === -1 ? close : underscore + open + 1;
    let count = 0;
    while (count < underscore - (open + 1) && /\d/.test(text[open + 1 + count])) count++;
    const digits = text.slice(open + 1, open + 1 + count);
    if (!/^\d+$/.test(digits)) return `MegaCliloc: error for ${id}`;
    const index = parseInt(digits, 10) - 1;
    let a = index < 0 || index >= total ? '' : arg.slice(locations[index][0], locations[index][1]);
    if (a.length > 1) {
      if (a[0] === '#') {
        const other = int(a.slice(1));
        if (Number.isInteger(other)) a = clilocText(assets, other) || '';
      } else if (hasArguments && Number.isInteger(int(a))) {
        const other = assets.cliloc ? assets.cliloc(int(a)) : undefined;
        if (other) a = other;
      }
    }
    text = text.slice(0, open) + a + text.slice(close + 1);
    pos = open + (index >= 0 && index < total ? a.length : 0);
  }
  return text;
}

// ---- drawing ------------------------------------------------------------------------------------------

/** A frame of nine pictures from `base` over a box, as the client's ResizePic draws it. */
function drawFrame(surface, assets, base, x, y, width, height, alpha, depth) {
  let most = 0;
  while (most < 9 && assets.gump(base + most)) most++;
  const piece = (index) => {
    if (index < 0 || index > most) return undefined;
    const id = index >= 8 ? 4 : index >= 4 ? index + 1 : index;
    return assets.gump(base + id);
  };
  const p = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(piece);
  const w = (i) => p[i]?.width ?? 0;
  const h = (i) => p[i]?.height ?? 0;
  const offsetTop = Math.max(h(0), h(2)) - h(1);
  const offsetBottom = Math.max(h(5), h(7)) - h(6);
  const offsetLeft = Math.abs(Math.max(w(0), w(5)) - w(2));
  const offsetRight = Math.max(w(2), w(7)) - w(4);
  if (!surface.pushClip(x, y, width, height)) return surface.popClip();
  const draw = (i, dx, dy) =>
    p[i] && surface.picture(p[i], dx, dy, w(i), h(i), null, NO_HUE, alpha, depth);
  const tile = (i, dx, dy, dw, dh) =>
    p[i] && surface.picture(p[i], dx, dy, dw, dh, null, NO_HUE, alpha, depth, true);
  draw(0, x, y);
  tile(1, x + w(0), y, width - w(0) - w(2), h(1));
  draw(2, x + (width - w(2)), y + offsetTop);
  tile(3, x, y + h(0), w(3), height - h(0) - h(5));
  tile(4, x + (width - w(4)), y + h(2), w(4), height - h(2) - h(7));
  draw(5, x, y + (height - h(5)));
  tile(6, x + w(5), y + (height - h(6) - offsetBottom), width - w(5) - w(7), h(6));
  draw(7, x + (width - w(7)), y + (height - h(7)));
  tile(
    8,
    x + w(0),
    y + h(0),
    width - w(0) - w(2) + (offsetLeft + offsetRight),
    height - h(2) - h(7),
  );
  surface.popClip();
}

/** The scroll bar of a markup box, scrolled to the top, as the client's ScrollBar draws it. */
function drawScrollBar(surface, assets, x, y, height, maxValue, depth) {
  if (height <= 0) return;
  const g = (id) => assets.gump(id);
  const dims = (id) => [g(id)?.width ?? 0, g(id)?.height ?? 0];
  const draw = (id, dx, dy) => {
    const pic = g(id);
    if (pic) surface.picture(pic, dx, dy, pic.width, pic.height, null, NO_HUE, 1, depth);
  };
  const [, up] = dims(SCROLL_UP_0);
  const [, down] = dims(SCROLL_DOWN_0);
  const [backWidth, back0] = dims(SCROLL_BACK_0);
  const [, back2] = dims(SCROLL_BACK_2);
  const [sliderWidth] = dims(SCROLL_SLIDER);
  let middle = height - up - down - back0 - back2;
  const track = g(SCROLL_BACK_1);
  if (middle > 0) {
    draw(SCROLL_BACK_0, x, y + up);
    if (track)
      surface.picture(
        track,
        x,
        y + dims(SCROLL_UP_1)[1] + back0,
        backWidth,
        middle,
        null,
        NO_HUE,
        1,
        depth,
        true,
      );
    draw(SCROLL_BACK_2, x, y + height - down - back2);
  } else {
    middle = height - up - down;
    if (track) surface.picture(track, x, y + up, backWidth, middle, null, NO_HUE, 1, depth, true);
  }
  draw(SCROLL_UP_0, x, y);
  draw(SCROLL_DOWN_0, x, y + height - down);
  if (maxValue > 0 && middle > 0) draw(SCROLL_SLIDER, x + ((backWidth - sliderWidth) >> 1), y + up);
}

/**
 * Draws a window from its layout and lines (as the client is sent them)
 * into RGBA pixels, as ClassicUO draws it. `page` is the page shown (1 if
 * not said: what is before any page is on every page).
 */
export function renderGump(layout, lines, assets, options = {}) {
  const problems = [];
  const fonts = fontsOf(assets);
  const hues = assets.hues ? assets.hues() : undefined;
  const commands = parseLayout(layout);
  const controls = buildControls(commands, lines ?? [], assets, fonts, hues, options, problems);
  const page = options.page ?? 1;
  const shown = controls.filter((c) => c.page === 0 || c.page === page);

  // As big as what it shows reaches, from the window's corner.
  let width = 0;
  let height = 0;
  for (const c of shown) {
    width = Math.max(width, c.x + c.width);
    height = Math.max(height, c.y + c.height);
  }
  width = Math.max(1, Math.min(4096, options.width ?? width));
  height = Math.max(1, Math.min(4096, options.height ?? height));
  const surface = new Surface(width, height);

  const glyphs = new Map();
  const ctx = {
    hues,
    glyph(font, code, border, solid, italic, color) {
      const key = `${font},${code},${border ? 1 : 0}${solid ? 1 : 0}${italic ? 1 : 0},${color}`;
      let glyph = glyphs.get(key);
      if (!glyph)
        glyphs.set(key, (glyph = renderGlyph(fonts(font), code, border, solid, italic, color)));
      return glyph;
    },
  };

  // The client's two lists: its pictures, then everything else; each control one deeper than the one before.
  const pictures = [];
  const others = [];
  let depth = 0;
  for (const c of shown) {
    depth += 1;
    const d = depth;
    const list = c.atlas ? pictures : others;
    list.push(() => drawControl(surface, assets, ctx, c, d, options, hues));
  }
  for (const draw of pictures) draw();
  for (const draw of others) draw();

  return {
    width,
    height,
    data: surface.toRGBA(options.background),
    parts: controls.map((c) => partOf(c, page)),
    problems,
  };
}

function drawControl(surface, assets, ctx, c, depth, options, hues) {
  switch (c.kind) {
    case 'resizepic':
      return drawFrame(surface, assets, c.art, c.x, c.y, c.width, c.height, c.alpha, depth);
    case 'gumppic':
    case 'tilepicasgumppic':
    case 'gumppichued':
    case 'gumppicphued': {
      const pic = assets.gump(c.art);
      return surface.picture(
        pic,
        c.x,
        c.y,
        c.width,
        c.height,
        null,
        hueOf(hues, c.hue, false, true),
        c.alpha,
        depth,
      );
    }
    case 'picinpic':
    case 'picinpichued':
    case 'picinpicphued': {
      const pic = assets.gump(c.art);
      return surface.picture(
        pic,
        c.x,
        c.y,
        c.width,
        c.height,
        [c.src[0], c.src[1], c.width, c.height],
        hueOf(hues, c.hue, false, true),
        c.alpha,
        depth,
      );
    }
    case 'gumppictiled':
      return surface.picture(
        assets.gump(c.art),
        c.x,
        c.y,
        c.width,
        c.height,
        null,
        NO_HUE,
        c.alpha,
        depth,
        true,
      );
    case 'button':
    case 'buttontileart': {
      const pressed = options.pressed === c.index ? assets.gump(c.pressed) : undefined;
      const pic = pressed ?? assets.gump(c.normal);
      surface.picture(pic, c.x, c.y, c.width, c.height, null, NO_HUE, c.alpha, depth);
      if (c.kind === 'buttontileart') {
        const art = assets.item(c.tile) ?? assets.item(0);
        if (art)
          surface.picture(
            art,
            c.x + c.tileX,
            c.y + c.tileY,
            art.width,
            art.height,
            null,
            hueOf(hues, c.tileHue, art.partialHue === true, false),
            1,
            depth,
          );
      }
      return;
    }
    case 'checkbox':
    case 'radio': {
      const pic = assets.gump(c.checked ? c.on : c.off);
      if (pic) surface.picture(pic, c.x, c.y, pic.width, pic.height, null, NO_HUE, 1, depth);
      return;
    }
    case 'tilepic':
    case 'tilepichue': {
      const art = assets.item(c.art) ?? assets.item(0);
      return surface.picture(
        art,
        c.x,
        c.y,
        c.width,
        c.height,
        null,
        hueOf(hues, c.hue, art?.partialHue === true, false),
        1,
        depth,
      );
    }
    case 'text':
      return drawText(surface, ctx, c.text, c.x, c.y, depth, c.alpha);
    case 'croppedtext':
      return drawText(surface, ctx, c.text, c.x, c.y, depth, 1);
    case 'checkertrans':
      return surface.fill(c.x, c.y, c.width, c.height, 0xff000000, 0.5, depth);
    case 'textentry':
    case 'textentrylimited':
      if (!surface.pushClip(c.x, c.y, c.width, c.height)) return surface.popClip();
      drawText(surface, ctx, c.text, c.x, c.y, depth, 1);
      if (c.caret) drawText(surface, ctx, c.caret.text, c.x + c.caret.x, c.y + c.caret.y, depth, 1);
      return surface.popClip();
    case 'htmlgump':
    case 'xmfhtmlgump':
    case 'xmfhtmlgumpcolor':
    case 'xmfhtmltok':
      return drawMarkup(surface, assets, ctx, c, depth);
  }
}

/** A markup box: its backing and scroll bar (the client's children of it, one deeper each), then its words. */
function drawMarkup(surface, assets, ctx, c, depth) {
  const m = c.markup;
  if (!m.built) return;
  if (!surface.pushClip(c.x, c.y, c.width, c.height)) return surface.popClip();
  let d = depth;
  const backDepth = m.back ? ++d : 0;
  const scrollDepth = m.scroll ? ++d : 0;
  // The children's own lists: the scroll bar's pictures, then the backing's frame.
  if (m.scroll) {
    if (m.flag) {
      const flag = assets.gump(FLAG);
      if (flag && m.maxValue > 0)
        surface.picture(
          flag,
          c.x + c.width - 14,
          c.y,
          flag.width,
          flag.height,
          null,
          NO_HUE,
          1,
          scrollDepth,
        );
    } else
      drawScrollBar(surface, assets, c.x + c.width - 14, c.y, c.height, m.maxValue, scrollDepth);
  }
  if (m.back)
    drawFrame(
      surface,
      assets,
      CLIENT_ART.htmlBackground,
      c.x,
      c.y,
      c.width - (m.scroll ? 16 : 0),
      c.height,
      1,
      backDepth,
    );
  if (m.text) {
    const offset = m.back ? 4 : 0;
    drawText(surface, ctx, m.text, c.x + offset, c.y + offset, d, 1, 0, 0, c.width, c.height);
  }
  surface.popClip();
}

/** What the panel's inspector is told of a control. */
function partOf(c, page) {
  const part = {
    index: c.index,
    command: c.command,
    kind: c.kind,
    page: c.page,
    shown: c.page === 0 || c.page === page,
    x: c.x,
    y: c.y,
    width: c.width,
    height: c.height,
    faded: c.alpha < 1,
  };
  if (c.kind === 'button' || c.kind === 'buttontileart')
    Object.assign(part, { id: c.id, type: c.type, toPage: c.toPage });
  if (c.kind === 'checkbox' || c.kind === 'radio')
    Object.assign(part, {
      id: c.id,
      on: c.checked,
      ...(c.group !== undefined ? { group: c.group } : {}),
    });
  if (c.kind === 'textentry' || c.kind === 'textentrylimited')
    Object.assign(part, { id: c.id, text: c.value });
  if (c.text && c.kind !== 'textentry' && c.kind !== 'textentrylimited') part.text = c.text.text;
  if (c.markup) part.text = c.markup.text?.text ?? '';
  return part;
}

// ---- what a window needs ------------------------------------------------------------------------------

/**
 * What a window needs of the client's files to be drawn: its pictures,
 * item art, words of the client's table (clilocs), and the letters of its
 * words (before the clilocs' are known).
 */
export function gumpNeeds(layout, lines) {
  const gumps = new Set();
  const items = new Set([0]);
  const clilocs = new Set();
  let text = '';
  const addFrame = (base) => {
    for (let i = 0; i < 9; i++) gumps.add(base + i);
  };
  const line = (word) => {
    const n = int(word);
    if (Number.isInteger(n) && n >= 0 && n < (lines?.length ?? 0)) text += String(lines[n]);
  };
  const add = (set, word, parse = u16) => {
    const n = parse(word);
    if (Number.isInteger(n)) set.add(n);
  };
  for (const words of parseLayout(layout)) {
    const name = (words[0] ?? '').toLowerCase();
    if (name === 'resizepic') {
      const base = u16(words[3]);
      if (Number.isInteger(base)) addFrame(base);
    } else if (name === 'button' || name === 'buttontileart') {
      add(gumps, words[3]);
      add(gumps, words[4]);
      if (name === 'buttontileart') add(items, words[8]);
    } else if (
      name.startsWith('gumppic') ||
      name === 'tilepicasgumppic' ||
      name.startsWith('picinpic')
    ) {
      add(gumps, name === 'gumppictiled' ? words[5] : words[3]);
    } else if (name === 'checkbox' || name === 'radio') {
      add(gumps, words[3], int);
      add(gumps, words[4], int);
    } else if (name === 'tilepic' || name === 'tilepichue') {
      add(items, words[3]);
    } else if (name === 'text') line(words[4]);
    else if (name === 'croppedtext') line(words[6]);
    else if (name === 'textentry' || name === 'textentrylimited') {
      line(words[7]);
      text += '_';
    } else if (name === 'htmlgump' || name.startsWith('xmfhtml')) {
      const back =
        name === 'htmlgump'
          ? words[6] === '1'
          : (name === 'xmfhtmltok' ? words[5] : words[6]) === '1';
      const scroll =
        name === 'htmlgump'
          ? words[7] !== '0'
          : (name === 'xmfhtmltok' ? words[6] : words[7]) !== '0';
      if (back) addFrame(CLIENT_ART.htmlBackground);
      if (scroll)
        for (const id of [...CLIENT_ART.scrollBar, ...CLIENT_ART.scrollFlag]) gumps.add(id);
      if (name === 'htmlgump') line(words[5]);
      else {
        const id = int((words[name === 'xmfhtmltok' ? 8 : 5] ?? '').replace(/#/g, ''));
        if (Number.isInteger(id)) clilocs.add(id);
        if (name === 'xmfhtmltok') {
          text += words.slice(9).join(' ');
          for (const arg of words.slice(9).join('\t').split(/[\t@]/)) {
            const other = int(arg.replace(/^#/, ''));
            if (Number.isInteger(other)) clilocs.add(other);
          }
        }
      }
    }
  }
  return { gumps: [...gumps], items: [...items], clilocs: [...clilocs], text };
}

// ---- the server's art, as it sends it ---------------------------------------------------------------

/**
 * Pictures as the server sends them (`/api/art/gumps`, `/api/art/items`):
 * records of a 32-bit number, a 16-bit width, height and flags (1: hued
 * only where grey), then the 16-bit pixels (0 clear), all little-endian. A
 * picture the client lacks has no size, and is nothing.
 */
export function decodePictures(buffer) {
  const view = new DataView(buffer);
  const found = new Map();
  let at = 0;
  while (at + 10 <= view.byteLength) {
    const id = view.getUint32(at, true);
    const width = view.getUint16(at + 4, true);
    const height = view.getUint16(at + 6, true);
    const flags = view.getUint16(at + 8, true);
    at += 10;
    if (width === 0 || height === 0) {
      found.set(id, undefined);
      continue;
    }
    const pixels = new Uint16Array(width * height);
    for (let i = 0; i < pixels.length && at + 2 <= view.byteLength; i++, at += 2)
      pixels[i] = view.getUint16(at, true);
    found.set(id, { width, height, pixels, partialHue: (flags & 1) !== 0 });
  }
  return found;
}

/** Hues as the server sends them (`/api/art/hues`): a 32-bit count, each hue's 32 colours, then each hue's name in 20 bytes. */
export function decodeHues(buffer) {
  const view = new DataView(buffer);
  const count = view.byteLength >= 4 ? view.getUint32(0, true) : 0;
  const colors = new Uint16Array(count * 32);
  for (let i = 0; i < colors.length; i++) colors[i] = view.getUint16(4 + i * 2, true);
  const names = [];
  const start = 4 + count * 64;
  for (let h = 0; h < count; h++) {
    let name = '';
    for (let i = 0; i < 20; i++) {
      const at = start + h * 20 + i;
      if (at >= view.byteLength) break;
      const b = view.getUint8(at);
      if (b === 0) break;
      name += String.fromCharCode(b);
    }
    names.push(name);
  }
  return { colors, names };
}

/**
 * 256 letters of a unicode font as the server sends them
 * (`/api/art/font?font=&block=`): for each, from `block * 256`, its offset
 * across and down (signed), width and height (bytes); then the bitmaps of
 * those with a size, one after another, each row a whole number of bytes.
 */
export function decodeFontBlock(buffer, block) {
  const bytes = new Uint8Array(buffer);
  const glyphs = new Map();
  let at = 256 * 4;
  for (let i = 0; i < 256; i++) {
    const offsetX = (bytes[i * 4] << 24) >> 24;
    const offsetY = (bytes[i * 4 + 1] << 24) >> 24;
    const width = bytes[i * 4 + 2];
    const height = bytes[i * 4 + 3];
    if (width === 0 || height === 0) continue;
    const size = (((width - 1) >> 3) + 1) * height;
    glyphs.set(block * 256 + i, {
      offsetX,
      offsetY,
      width,
      height,
      bits: bytes.slice(at, at + size),
    });
    at += size;
  }
  return glyphs;
}

/**
 * The client's art as the panel has it: fetched from the server's art
 * endpoints as windows need it (`prepare`), then read as any assets are.
 * `get.binary(path)` fetches bytes (nothing for a 404) and `get.json(path)`
 * JSON, both signed in as the panel is.
 */
export function remoteAssets(get, base = '/api/art') {
  const gumps = new Map();
  const items = new Map();
  const clilocs = new Map();
  /** For each font asked for: its blocks of letters, or null where the server has no such font. */
  const fonts = new Map();
  let hues;
  let index;
  const font = (n) => {
    const blocks = fonts.get(n);
    if (!blocks) return undefined;
    return {
      glyph: (code) => blocks.get(code >> 8)?.get(code),
    };
  };
  const pictures = async (path, ids, into) => {
    const wanted = ids.filter((id) => !into.has(id));
    for (let i = 0; i < wanted.length; i += 100) {
      const chunk = wanted.slice(i, i + 100);
      const buffer = await get.binary(`${base}/${path}?ids=${chunk.join(',')}`);
      const found = buffer ? decodePictures(buffer) : new Map();
      for (const id of chunk) into.set(id, found.get(id));
    }
  };
  return {
    gump: (id) => gumps.get(id),
    item: (id) => items.get(id),
    hues: () => hues,
    font,
    cliloc: (id) => clilocs.get(id),
    /** What the server has of the client's files (`/api/art`), once asked. */
    get index() {
      return index;
    },
    /** Fetches what a window needs, beyond what was fetched before. */
    async prepare(layout, lines) {
      if (!index) index = (await get.json(base)) ?? {};
      const needs = gumpNeeds(layout, lines);
      const wantClilocs = needs.clilocs.filter((id) => !clilocs.has(id));
      let text = needs.text;
      if (wantClilocs.length > 0) {
        for (let i = 0; i < wantClilocs.length; i += 100) {
          const chunk = wantClilocs.slice(i, i + 100);
          const found = (await get.json(`${base}/clilocs?ids=${chunk.join(',')}`)) ?? {};
          for (const id of chunk)
            clilocs.set(id, typeof found[id] === 'string' ? found[id] : undefined);
        }
      }
      for (const id of needs.clilocs) text += clilocs.get(id) ?? '';
      await pictures('gumps', needs.gumps, gumps);
      await pictures('items', needs.items, items);
      if (hues === undefined && index.hues) {
        const buffer = await get.binary(`${base}/hues`);
        hues = buffer ? decodeHues(buffer).colors : undefined;
      }
      const blocks = new Set(['_', '.', ' ', ...text].map((c) => c.charCodeAt(0) >> 8));
      for (const n of [0, 1, 2]) {
        if (Array.isArray(index.fonts) && !index.fonts.includes(n)) continue;
        let have = fonts.get(n);
        if (!have) fonts.set(n, (have = new Map()));
        for (const block of blocks) {
          if (have.has(block)) continue;
          const buffer = await get.binary(`${base}/font?font=${n}&block=${block}`);
          have.set(block, buffer ? decodeFontBlock(buffer, block) : new Map());
        }
      }
    },
  };
}

/**
 * Words laid out as the client lays them out in a window: their size, and
 * their lines with each line's width. `html` for markup (as `htmlgump`);
 * plain words are as `text` draws them (font 1 unless said, unwrapped
 * unless `maxWidth`). The size is the client's: 4 wider and taller than the
 * words. For checking a layout against what the client will draw.
 */
export function measureText(assets, text, options = {}) {
  const fonts = fontsOf(assets);
  const prepared = prepareText(fonts, assets.hues ? assets.hues() : undefined, {
    text,
    font: options.font ?? 1,
    maxWidth: options.maxWidth ?? 0,
    style: options.html ? 0 : BLACK_BORDER,
    html: options.html === true,
  });
  return {
    width: prepared.width,
    height: prepared.height,
    lines: (prepared.lines ?? []).map((line) => ({
      text: String.fromCharCode(...line.data.map((d) => d.ch).filter((ch) => ch !== 0)),
      width: line.width,
    })),
  };
}
