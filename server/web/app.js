// The admin panel's front end. No framework and no build step: it asks the
// server for JSON every couple of seconds and redraws what changed.
//
// Everything that comes from the server is put on the page as text, never as
// HTML, so a player who names a character "<script>" gets a silly name and
// nothing else. Styling is by class only; the page's content policy forbids
// inline styles and scripts.

'use strict';

const MAP_SCALE = 8; // one map pixel is 8x8 tiles, as the server draws it
const REFRESH_MS = 2000;
const SVG = 'http://www.w3.org/2000/svg';

const $ = (id) => document.getElementById(id);

/** The bulk order trades, as the panel names them (from Time of Legends six more, Publish 95). */
const BOD_TRADE_WORDS = {
  Blacksmith: 'Smithing',
  Tailoring: 'Tailoring',
  Alchemy: 'Alchemy',
  Carpentry: 'Carpentry',
  Cooking: 'Cooking',
  Fletching: 'Bowcraft',
  Inscription: 'Inscription',
  Tinkering: 'Tinkering',
};

/**
 * What each element built by el() does when clicked, changed and so on. A handler is called through
 * one listener the element keeps for good, so that when a redraw keeps an element on the page (see
 * morph, below) it can be given the new drawing's handlers, which know the new data.
 */
const handlersOf = new WeakMap();
const boundTypes = new WeakMap();

function listen(node, type) {
  const bound = boundTypes.get(node) ?? new Set();
  if (bound.has(type)) return;
  bound.add(type);
  boundTypes.set(node, bound);
  node.addEventListener(type, (event) => handlersOf.get(node)?.[type]?.call(node, event));
}

/** Builds an element: el('td', { class: 'act' }, 'text', child, ...). */
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (name.startsWith('on')) {
      const handlers = handlersOf.get(node) ?? {};
      handlers[name.slice(2)] = value;
      handlersOf.set(node, handlers);
      listen(node, name.slice(2));
    } else if (value !== false && value != null)
      node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child != null && child !== false)
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs ?? {})) node.setAttribute(name, value);
  if (text != null) node.textContent = text;
  return node;
}

// ---- redrawing in place ---------------------------------------------------------
//
// Every page is drawn by building its parts afresh and putting them where the old ones were. Done
// plainly, that throws the page away every couple of seconds: what you were typing in, a list you had
// opened, how far a box was scrolled and where the pointer was all went with it. So inside the panel,
// putting new contents into a part that has some compares the two and changes only what differs:
// an element that is still there is kept, with its new words, attributes and handlers.

/** What keeps two children apart when a list changes: an id, or a data-key the drawing gives. */
const keyOf = (node) =>
  node.nodeType === Node.ELEMENT_NODE ? node.id || node.getAttribute('data-key') || '' : '';

/** What a kept element is asked for through the element built to replace it (see standIn). */
const FORWARDED = [
  'value',
  'checked',
  'selectedIndex',
  'textContent',
  'hidden',
  'disabled',
  'open',
  'width',
  'height',
  'classList',
  'dataset',
  'style',
  'children',
  'firstChild',
  'lastChild',
  'scrollTop',
  'scrollLeft',
  'focus',
  'blur',
  'select',
  'click',
  'remove',
  'append',
  'prepend',
  'appendChild',
  'insertBefore',
  'replaceChildren',
  'replaceWith',
  'querySelector',
  'querySelectorAll',
  'closest',
  'contains',
  'getContext',
  'setAttribute',
  'removeAttribute',
  'toggleAttribute',
  'getAttribute',
  'getBoundingClientRect',
  'scrollIntoView',
  'scrollTo',
  'scrollHeight',
  'scrollWidth',
  'clientHeight',
  'clientWidth',
  'offsetHeight',
  'offsetWidth',
  'isConnected',
];

/**
 * The drawing that built `fresh` may still hold it, in a part or a handler, and use it later: to read
 * what was typed, fill it in when an answer comes, draw on it. Since `kept` is what is on the page,
 * `fresh` passes those on to it.
 */
function standIn(fresh, kept) {
  for (const name of FORWARDED) {
    Object.defineProperty(fresh, name, {
      configurable: true,
      get() {
        const value = kept[name];
        return typeof value === 'function' ? value.bind(kept) : value;
      },
      set(value) {
        kept[name] = value;
      },
    });
  }
}

/** Makes `old` look and act as `fresh` does, keeping it where it can; returns what is on the page. */
function morph(old, fresh) {
  if (old === fresh) return old;
  if (
    old.nodeType !== fresh.nodeType ||
    old.nodeName !== fresh.nodeName ||
    keyOf(old) !== keyOf(fresh) ||
    // A dialog, and what holds the one map, are left to the code that runs them.
    old.nodeName === 'DIALOG'
  ) {
    old.replaceWith(fresh);
    return fresh;
  }
  if (old.nodeType !== Node.ELEMENT_NODE) {
    if (old.nodeValue !== fresh.nodeValue) old.nodeValue = fresh.nodeValue;
    return old;
  }
  // A button busy with what it does stays so until that is done, whatever a redraw meanwhile says.
  const busy = old.getAttribute('aria-busy') === 'true';
  for (const { name } of [...old.attributes]) {
    // A part someone opened stays open until the drawing says otherwise.
    if (name === 'open') continue;
    if (busy && (name === 'aria-busy' || name === 'disabled')) continue;
    if (!fresh.hasAttribute(name)) old.removeAttribute(name);
  }
  for (const { name, value } of [...fresh.attributes])
    if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  // What the drawing set on the element itself, and the handlers that know the new data. A form's
  // fields and a list's choices show as numbered properties of it: those are the browser's, not ours.
  for (const key of Object.keys(fresh)) {
    if (/^\d+$/.test(key)) continue;
    try {
      old[key] = fresh[key];
    } catch {
      // One the browser keeps for itself.
    }
  }
  const handlers = handlersOf.get(fresh);
  if (handlers) {
    handlersOf.set(old, handlers);
    for (const type of Object.keys(handlers)) listen(old, type);
  } else handlersOf.delete(old);
  if (old.nodeName === 'CANVAS') {
    // A picture already drawn on the new canvas is copied onto the one on the page.
    if (old.width !== fresh.width) old.width = fresh.width;
    if (old.height !== fresh.height) old.height = fresh.height;
    const context = old.getContext('2d');
    context?.clearRect(0, 0, old.width, old.height);
    if (fresh.width && fresh.height) context?.drawImage(fresh, 0, 0);
  } else if (old.nodeName === 'SELECT' || old.nodeName === 'INPUT' || old.nodeName === 'TEXTAREA') {
    morphChildren(old, [...fresh.childNodes]);
    // A choice the drawing makes by property, where nobody is at it.
    if (document.activeElement !== old && old.nodeName === 'SELECT' && fresh.value !== old.value)
      old.value = fresh.value;
  } else morphChildren(old, [...fresh.childNodes]);
  standIn(fresh, old);
  return old;
}

/** Makes `parent`'s children those given, keeping each old child that matches one by key or place. */
function morphChildren(parent, freshChildren) {
  const olds = [...parent.childNodes];
  const byKey = new Map();
  for (const old of olds) if (keyOf(old)) byKey.set(keyOf(old), old);
  const used = new Set();
  let next = 0;
  freshChildren.forEach((fresh, index) => {
    let kept;
    // A node already on the page elsewhere is moved, as replaceChildren would.
    if (fresh.isConnected) kept = fresh;
    else {
      const key = keyOf(fresh);
      let old = key ? byKey.get(key) : undefined;
      if (!key) {
        while (next < olds.length && (used.has(olds[next]) || keyOf(olds[next]))) next++;
        old = olds[next];
      }
      if (old && !used.has(old)) {
        used.add(old);
        kept = morph(old, fresh);
      } else kept = fresh;
    }
    used.add(kept);
    if (parent.childNodes[index] !== kept)
      parent.insertBefore(kept, parent.childNodes[index] ?? null);
  });
  for (const old of olds) if (!used.has(old) && old.parentNode === parent) old.remove();
}

const replaceAll = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...children) {
  // Outside the panel, on a part not on the page yet, or emptying one, it is done as ever.
  if (!this.isConnected || !this.firstChild || children.length === 0 || !this.closest('#panel'))
    return replaceAll.apply(this, children);
  morphChildren(
    this,
    children
      .filter((child) => child != null)
      .map((child) => (child instanceof Node ? child : document.createTextNode(String(child)))),
  );
};

class SignedOut extends Error {}

const otherwise =
  (fallback, ...statuses) =>
  (problem) => {
    if (!statuses.includes(problem.status)) throw problem;
    return fallback;
  };

/** On the login service's panel, which shard a request is for. */
const shardHeaders = () => (state.shard ? { 'X-Shard': encodeURIComponent(state.shard) } : {});

async function api(path, body, { headers = shardHeaders(), signal } = {}) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...headers,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    signal,
  });
  if (response.status === 401 && path !== '/api/login' && path !== '/api/setup')
    throw new SignedOut();
  const data = await response.json().catch(() => ({}));
  if (signal?.aborted) throw signal.reason;
  if (!response.ok) {
    const problem = new Error(data.error ?? `The server answered ${response.status}.`);
    problem.needsPassword = data.needsPassword === true;
    problem.status = response.status;
    throw problem;
  }
  return data;
}

// ---- state ----------------------------------------------------------------

const state = {
  me: '',
  /**
   * On the login service's panel, which covers every shard: whether this account is one of its admins, and the
   * shards it may work on with its role on each. Null on a shard's own panel.
   */
  service: null,
  /** The shard chosen on the login service's panel, whose pages these are; null for the service's own alone. */
  shard: null,
  /** 'admin' or 'gm', and for a game master the areas their role reaches (null means all). */
  role: 'admin',
  areas: null,
  /** The UOJS staff tool, when the panel is open inside it: the way to the game's own pictures. */
  tool: window.uojsTool ?? null,
  toolInfo: null,
  status: null,
  section: 'overview',
  shownText: '',
  players: [],
  world: { spawners: [], houses: [], ships: [], creatures: [] },
  /** The map the live map shows: Felucca (0) unless another open one is picked. */
  mapId: 0,
  character: 0,
  cameFrom: 'accounts',
  search: '',
  // Filters and tabs: what is shown of what was fetched. None of these is sent to the server.
  playerFilter: 'all',
  playerSearch: '',
  accountFilter: 'all',
  accountSearch: '',
  itemTab: 'pack',
  worldTool: 'spawner',
  worldList: 'spawners',
  worldSearch: '',
  // Which spawners World lists (those in the map's view, on its map or everywhere) and how many rows.
  spawnerScope: 'view',
  spawnerShown: 50,
  contentTab: 'creatures',
  // The script manager: which kind is listed, what was typed to find one, and which is open.
  scriptKind: 'all',
  scriptSearch: '',
  scriptPick: null,
  /** What the open section last fetched, so a filter can redraw without asking again. */
  lastData: null,
  logView: 'server',
  logLevel: 'all',
  logText: '',
  logData: null,
  /** The spot last clicked on the map, offered to the World tools. */
  pick: null,
  mapImage: null,
  // The view: how many times closer than the whole map, and the point at the centre of the canvas, in pixels of the overview picture.
  view: { zoom: 1, cx: 448, cy: 256 },
  timer: null,
};

// ---- light or dark -----------------------------------------------------------
//
// The stylesheet has every colour twice. With nothing chosen it follows the
// system; a choice is kept in this browser and put on the root element, which
// the stylesheet reads. Inside the staff tool the choice is passed on, so the
// window's own parts and its connect screen match.

const THEME_KEY = 'uojs.theme';
function applyTheme(choice, keep = true) {
  if (choice !== 'light' && choice !== 'dark') choice = 'system';
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  if (keep) localStorage.setItem(THEME_KEY, choice);
  for (const select of document.querySelectorAll('select.theme')) select.value = choice;
  state.tool?.setTheme?.(choice)?.catch(() => undefined);
  // What is drawn on a canvas took its colours when it was drawn.
  if (state.lastData !== null) sections[state.section].draw(state.lastData);
}
for (const select of document.querySelectorAll('select.theme'))
  select.addEventListener('change', () => applyTheme(select.value));
applyTheme(localStorage.getItem(THEME_KEY) ?? 'system', false);
matchMedia('(prefers-color-scheme: dark)').addEventListener(
  'change',
  () => state.lastData !== null && sections[state.section].draw(state.lastData),
);

// ---- sign-in ---------------------------------------------------------------

let worldGeneration = 0;
let panelGeneration = 0;
const LOGIN_CHANGE = 'uojs.adminLoginChange';

// Other tabs share the session cookie. Check the marker even before a storage event arrives.
const worldSession = () => worldGeneration + ':' + (localStorage.getItem(LOGIN_CHANGE) ?? '');
function announceLoginChange() {
  localStorage.setItem(LOGIN_CHANGE, crypto.getRandomValues(new Uint32Array(4)).join('.'));
}
window.addEventListener('storage', (event) => {
  if (event.key === LOGIN_CHANGE) resetWorldSession();
});

function resetWorldSession() {
  worldGeneration++;
  deco.thing = 0;
  deco.undo = null;
  game.undo = null;
  spawnerStates.asking = false;
}

function worldUndo(session, text, path, body) {
  return { text, run: () => session === worldSession() && act(path, body) };
}

async function showSignIn() {
  const generation = ++panelGeneration;
  resetWorldSession();
  clearInterval(state.timer);
  clearInterval(state.shardTimer);
  activeRefresh?.controller.abort();
  if ($('ask').open) $('ask').close('cancel');
  $('signout-error').hidden = true;
  $('panel').hidden = true;
  $('signin').hidden = false;
  // A shard with no admin yet offers to make the first, in place of signing in.
  const setup = await api('/api/setup').catch(() => ({ needed: false }));
  if (generation !== panelGeneration) return;
  $('signin-form').hidden = setup.needed;
  $('setup-form').hidden = !setup.needed;
  // On the login service, the first admin is the service's, and so an admin on every shard.
  $('setup-shared').hidden = !setup.sharesAccounts || setup.kind === 'service';
  // The login service's panel is signed in to by its admins and every shard's staff.
  if (setup.kind === 'service') {
    $('signin-title').textContent = document.title = 'Login service admin';
    $('signin-lede').textContent =
      'Sign in with a game account that is an admin of the login service, or staff on one of its shards.';
  }
  if (setup.kind === 'service')
    $('setup-lede').textContent = setup.hosted
      ? 'The login service has no admin yet. Your host has a code for making the first: enter it, with the account that is to be its admin, and so an admin on every shard. The account is the one players use on every shard: a name that has none yet is made one, and an existing one needs its password.'
      : 'The login service has no admin yet. It wrote a code in its log as it started: enter it, with the account that is to be its admin, and so an admin on every shard. The account is the one players use on every shard: a name that has none yet is made one, and an existing one needs its password.';
  // A hosted service's customer reads no log of the server's: the code is the one their host shows them.
  if (setup.hosted)
    document.querySelector('label[for="setup-code"]').textContent = 'Code from your host';
  $(setup.needed ? 'setup-code' : 'account').focus();
}

$('setup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('setup-error');
  error.hidden = true;
  if ($('setup-password').value !== $('setup-again').value) {
    error.textContent = 'The two passwords are not the same.';
    error.hidden = false;
    return;
  }
  try {
    await api('/api/setup', {
      code: $('setup-code').value,
      account: $('setup-account').value,
      password: $('setup-password').value,
    });
    announceLoginChange();
    for (const id of ['setup-code', 'setup-password', 'setup-again']) $(id).value = '';
    await start();
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  }
});

$('signin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('signin-error');
  error.hidden = true;
  try {
    await api('/api/login', { account: $('account').value, password: $('password').value });
    announceLoginChange();
    $('password').value = '';
    await start();
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
  }
});

$('signout').addEventListener('click', async () => {
  const control = $('signout');
  const warning = $('signout-error');
  const generation = panelGeneration;
  control.disabled = true;
  $('account-menu').open = false;
  try {
    const result = await api('/api/logout', {});
    if (result.ok !== true) throw new Error('Sign-out was not confirmed.');
    warning.hidden = true;
    announceLoginChange();
    if (generation === panelGeneration) void showSignIn();
  } catch {
    if (generation === panelGeneration) warning.hidden = false;
  } finally {
    control.disabled = false;
  }
});

// The account menu shuts on a click anywhere else, or Escape, as a menu does.
document.addEventListener('click', (event) => {
  const menu = $('account-menu');
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', (event) => {
  const menu = $('account-menu');
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});

// ---- asking, notices and actions ---------------------------------------------

/**
 * Asks a question in a dialog: a confirmation, or a short form. Resolves with
 * the fields' values, or null when it was cancelled.
 */
function ask({ title, text = '', fields = [], ok = 'OK', danger = false, error = '' }) {
  const dialog = $('ask');
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-text').hidden = !text;
  $('ask-error').textContent = error;
  $('ask-error').hidden = !error;
  $('ask-ok').textContent = ok;
  $('ask-ok').classList.toggle('destroy', danger);
  // A field with `options` is a choice among them ({ value, label }); `value` fills a field in to start with.
  // `multiline` makes a box of several lines (a profile, a comment); `optional` lets it be left empty.
  const inputs = fields.map((f) =>
    f.options
      ? el(
          'select',
          { name: f.name, required: true },
          ...f.options.map((option) =>
            el(
              'option',
              { value: option.value, ...(option.value === f.value ? { selected: true } : {}) },
              option.label,
            ),
          ),
        )
      : f.multiline
        ? el(
            'textarea',
            { name: f.name, rows: 6, maxlength: f.maxlength ?? 1000, required: !f.optional },
            f.value === undefined ? '' : String(f.value),
          )
        : el('input', {
            name: f.name,
            type: f.type ?? 'text',
            autocomplete: f.autocomplete ?? 'off',
            maxlength: f.maxlength ?? 200,
            required: !f.optional,
            // A list of suggestions (a datalist's id), and a number's least and most.
            ...(f.list === undefined ? {} : { list: f.list }),
            ...(f.min === undefined ? {} : { min: f.min }),
            ...(f.max === undefined ? {} : { max: f.max }),
            ...(f.value === undefined ? {} : { value: String(f.value) }),
          }),
  );
  $('ask-fields').replaceChildren(
    ...fields.map((f, i) => el('label', { class: 'field' }, el('span', null, f.label), inputs[i])),
  );

  return new Promise((resolve) => {
    const form = $('ask-form');
    const submit = (event) => {
      event.preventDefault();
      dialog.close('ok');
    };
    const cancel = () => dialog.close('cancel');
    const closed = () => {
      form.removeEventListener('submit', submit);
      $('ask-cancel').removeEventListener('click', cancel);
      const values = Object.fromEntries(inputs.map((input) => [input.name, input.value]));
      $('ask-fields').replaceChildren();
      resolve(dialog.returnValue === 'ok' ? values : null);
    };
    form.addEventListener('submit', submit);
    $('ask-cancel').addEventListener('click', cancel);
    dialog.addEventListener('close', closed, { once: true });
    dialog.returnValue = 'cancel';
    dialog.showModal();
    (inputs[0] ?? $('ask-ok')).focus();
  });
}

let noticeTimer;
/** Says something at the top of the page. It goes after ten seconds unless it is `sticky`, which stays until replaced. */
function notice(text, failed = false, sticky = false) {
  const box = $('notice');
  box.textContent = text;
  box.classList.toggle('failed', failed);
  box.hidden = false;
  clearTimeout(noticeTimer);
  if (!sticky) noticeTimer = setTimeout(() => (box.hidden = true), 10000);
}

/**
 * Runs an action on the server, says what happened, and refreshes. With
 * `confirm` it asks first; when the server wants the admin's password again
 * it asks for that and tries once more. Resolves with the server's answer when
 * the action ran, and false when it did not.
 */
async function act(path, body, confirm) {
  const session = worldSession();
  if (confirm && !(await ask({ danger: true, ...confirm }))) return false;
  for (;;) {
    if (session !== worldSession()) return false;
    try {
      const result = await api(path, body);
      if (session !== worldSession()) return false;
      notice(result.message ?? 'Done.');
      // The settings form is drawn afresh only when settings were what changed: anything else done from that page (saving the world,
      // a backup) leaves what has been typed into it alone.
      await refresh(state.section !== 'settings' || path === '/api/settings/update');
      // The answer itself, for the few actions that hand something back.
      return session === worldSession() && result;
    } catch (problem) {
      if (session !== worldSession()) return false;
      if (problem instanceof SignedOut) {
        void showSignIn();
        return false;
      }
      if (!problem.needsPassword) {
        notice(problem.message, true);
        await redrawUnlessEditing();
        return false;
      }
      const answer = await ask({
        title: 'Confirm it is you',
        text: 'This changes who can reach or control the server, so it asks for your password again. It is not asked again for a quarter of an hour.',
        fields: [
          {
            name: 'confirmPassword',
            label: 'Your password',
            type: 'password',
            autocomplete: 'current-password',
          },
        ],
        ok: 'Confirm',
        error: body.confirmPassword ? problem.message : '',
      });
      if (!answer) {
        await redrawUnlessEditing();
        return false;
      }
      body = { ...body, confirmPassword: answer.confirmPassword };
    }
  }
}

/** After something was refused: puts controls back as the server has them, but leaves a settings form being edited alone. */
const redrawUnlessEditing = () => (state.section === 'settings' ? undefined : refresh(true));

$('save').addEventListener('click', () => act('/api/save', {}));
$('backup').addEventListener('click', () => act('/api/backup', {}));
$('broadcast-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('broadcast').value.trim();
  if (!text) return;
  act('/api/broadcast', { text }).then((sent) => sent && ($('broadcast').value = ''));
});

/** The Overview's card of the shards on the login service, for a shard that shares its accounts through one. */
function drawShards(service) {
  $('ov-shards').hidden = !service;
  if (!service) return;
  const status = service.connected
    ? el('p', { class: 'card-foot' }, `Connected to ${service.url}.`)
    : el(
        'p',
        { class: 'notice warn' },
        `The login service at ${service.url} cannot be reached${service.problem ? ` (${service.problem})` : ''}. Players already in the game play on; new logins wait for it, and accounts cannot be changed.`,
      );
  // A list rather than a table: the card sits in the narrow column.
  const rows = service.shards.map((shard) =>
    el(
      'div',
      { class: 'shard-row', title: `Players reach it at ${shard.address}:${shard.port}` },
      el(
        'div',
        { class: 'shard-name' },
        el('strong', null, shard.name),
        shard.here && tag('this shard', 'info'),
      ),
      el(
        'span',
        { class: 'muted' },
        `${shard.eraName}, ${plural(shard.players, 'player', 'players')} online`,
      ),
    ),
  );
  $('ov-shards-list').replaceChildren(
    ...(rows.length > 0
      ? rows
      : [
          el(
            'p',
            { class: 'empty' },
            service.connected
              ? 'No shard is on the login service.'
              : 'Not known while it cannot be reached.',
          ),
        ]),
    status,
  );
}

// ---- small builders ---------------------------------------------------------------

function table(headings, rows, emptyText) {
  if (rows.length === 0) return el('p', { class: 'empty' }, emptyText);
  return el(
    'div',
    { class: 'scroll' },
    el(
      'table',
      null,
      el('thead', null, el('tr', null, ...headings.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', null, ...rows),
    ),
  );
}

/**
 * A button. While what it does is still going (its handler's promise has not settled), it shows as
 * busy and cannot be pressed again, so a slow action is seen to be under way and is not sent twice.
 */
const button = (label, onclick, kind = 'quiet') =>
  el(
    'button',
    {
      type: 'button',
      class: kind,
      onclick: (event) => {
        const node = event.currentTarget;
        const going = onclick?.(event);
        if (going && typeof going.then === 'function') {
          node.setAttribute('aria-busy', 'true');
          node.disabled = true;
          void Promise.resolve(going)
            .catch(() => undefined)
            .finally(() => {
              node.removeAttribute('aria-busy');
              node.disabled = false;
            });
        }
        return going;
      },
    },
    label,
  );
/** A small label. `kind` is true or 'bad' for trouble, or 'good', 'info' or 'warn'. */
const tag = (text, kind = '') =>
  el('span', { class: `tag ${kind === true ? 'bad' : kind || ''}`.trim() }, text);
const when = (iso) => new Date(iso).toLocaleString();

/**
 * A trade's bulk order points on a character (the bulk-orders script, from Time of Legends): banked, and the reward
 * owed with the share it would bank while it is owed (a large order's fifth, kept over restarts). Either is left out
 * when it is none.
 */
const bulkOrderTradeWords = (trade, one) =>
  `${trade} ${(one.banked ?? 0).toFixed(2)} banked${one.owed > 0 ? `, ${one.owed} owed${typeof one.share === 'number' ? ` (${one.share.toFixed(2)} if banked)` : ''}` : ''}`;

/** Why a pirate's or merchant's ship sinks, and when (the npc-ships script): its captain killed, taken by a bounty hunter, or lost. */
const SINKING_WORDS = {
  killed: 'its captain killed',
  taken: 'its captain taken by a bounty hunter',
  lost: 'its captain gone from it',
};
const shipSinkingWords = (n) =>
  `sinks at ${new Date(n.sinksAt).toLocaleTimeString()}${SINKING_WORDS[n.sinking] ? `, ${SINKING_WORDS[n.sinking]}` : ''}`;

/**
 * How the Sea Market stands (the sea-market script, from High Seas): its people, the docking limit, the dockmaster's
 * shipping crates (one left at a warehouse spot runs out; one put in the bank is kept, with no end) and the ships
 * moored there.
 */
const seaMarketWords = (sm) =>
  `${sm.placed > 0 ? `Its people placed (${sm.placed} spawners)` : 'Its people not placed'}; ${sm.dockLimit ? 'a time limit on docking' : 'no time limit on docking'}. ${
    sm.crates.length === 0
      ? 'No shipping crates.'
      : `Shipping crates: ${sm.crates
          .map(
            (one) =>
              `${one.owner}'s, ${one.items} item${one.items === 1 ? '' : 's'}, ${one.expires ? `left out until ${new Date(one.expires).toLocaleString()}` : 'put away (kept)'}`,
          )
          .join('; ')}.`
  } ${sm.docked.length === 0 ? 'No ship moored.' : `${sm.docked.length} ship${sm.docked.length === 1 ? '' : 's'} moored.`}`;

/**
 * To whom a guild member is loyal, where it is neither themselves nor the guildmaster (whom fealty is to unless said):
 * the vote they give in the guild's elections (`votesFor`, kept with the guild, so it counts whether they are in the
 * game or not).
 */
const fealtyWords = (g, m) => {
  if (typeof m.votesFor !== 'number' || m.votesFor === m.serial || m.votesFor === g.leader?.serial)
    return '';
  const to = g.members.find((one) => one.serial === m.votesFor);
  return `, loyal to ${to ? to.name : `#${m.votesFor}`}`;
};

/** A release from jail given while they were out of the game, owed until they next log in (game/law/jail.ts). */
const releaseOwedWords = (owed) =>
  `Released from jail${owed.by ? ` by ${owed.by}` : ''}${owed.since ? ` on ${when(owed.since)}` : ''} while out of the game: let out where they were taken from as they next log in.`;

/**
 * One of a character's New Magincia messages: its title and body as the client shows them where the server has the
 * client's words, else by number with what fills the blanks; and when it goes.
 */
const maginciaMessageWords = (m) => {
  const said = (text, raw, args = []) =>
    text ??
    (typeof raw === 'number'
      ? `cliloc ${raw}${args.length ? ` (${args.join(', ')})` : ''}`
      : String(raw));
  const title = m.title === null ? null : said(m.text?.title, m.title);
  const body = said(m.text?.body, m.body, m.args ?? []);
  return `${title ? `${title}: ` : ''}${body}${m.expires ? ` (until ${when(m.expires)})` : ''}`;
};

/** A thief's victims, who may attack them freely until the thief dies (game/law/crime.ts). */
const permaFlaggedWords = (victims) =>
  `Stole, or tried to steal, from ${victims.map((v) => v.name ?? `#${v.serial}`).join(', ')}: each may attack them freely, without blame, until they die.`;

/**
 * A small form: a heading, a line of help, some fields and one button.
 * `submit` is given the values, numbers already as numbers, and returns
 * whether it worked; the form is cleared of what it should forget when it did.
 */
/**
 * Lets a graphic be found by what the item is called. Typing a name into the
 * field offers the items the server knows by that name; choosing one puts its
 * number in. A number typed directly is left alone.
 */
function nameLookup(input) {
  const list = el('datalist', { id: `names-${Math.random().toString(36).slice(2)}` });
  input.setAttribute('list', list.id);
  let typing;
  input.addEventListener('input', () => {
    const typed = input.value.trim();
    // Chosen from the list, or typed as a number: that is already what is wanted.
    if (/^(0x[0-9a-f]+|\d+)$/i.test(typed) || typed.length < 2) return;
    clearTimeout(typing);
    typing = setTimeout(async () => {
      try {
        const { items } = await api(`/api/items/search?q=${encodeURIComponent(typed)}`);
        list.replaceChildren(
          ...items
            .slice(0, 40)
            .map((item) =>
              el(
                'option',
                { value: `0x${item.itemId.toString(16)}` },
                `${item.name}${item.kind ? `, ${item.kind}` : ''}`,
              ),
            ),
        );
      } catch {
        // No suggestions is no harm: the number can still be typed.
      }
    }, 250);
  });
  return list;
}

function tool(title, help, fields, submitLabel, submit) {
  const inputs = fields.map((f) => {
    if (f.options)
      return el(
        'select',
        { name: f.name },
        ...f.options.map(([value, label]) => el('option', { value }, label)),
      );
    return el('input', {
      name: f.name,
      type: f.type ?? 'text',
      value: f.value ?? '',
      min: f.min,
      max: f.max,
      step: f.step,
      placeholder: f.placeholder,
      autocomplete: f.autocomplete ?? 'off',
      maxlength: f.maxlength,
      required: f.optional !== true,
      list: f.list,
    });
  });
  const form = el(
    'form',
    {
      class: 'tool',
      onsubmit: async (event) => {
        event.preventDefault();
        const values = Object.fromEntries(
          fields.map((f, i) => [
            f.name,
            f.type === 'number' ? Number(inputs[i].value) : inputs[i].value.trim(),
          ]),
        );
        // A spot is on the map the live map shows, where it was picked.
        if (fields.some((f) => f.spot)) values.map = state.mapId;
        if (await submit(values)) fields.forEach((f, i) => f.forget && (inputs[i].value = ''));
      },
    },
    el('h3', null, title),
    help && el('p', { class: 'muted' }, help),
    el(
      'div',
      { class: 'fields' },
      ...fields.map((f, i) =>
        el(
          'label',
          { class: f.wide ? 'field wide' : 'field' },
          el('span', null, f.label),
          inputs[i],
          f.lookup && nameLookup(inputs[i]),
        ),
      ),
      el('button', { type: 'submit' }, submitLabel),
    ),
  );
  form.inputs = Object.fromEntries(fields.map((f, i) => [f.name, inputs[i]]));
  return form;
}

// ---- a script's own controls (a system's `api`) ------------------------------------------------

/** A form field for one of a script's parameters. Optional numbers are typed as words, so that nothing typed stays nothing. */
function scriptField(param) {
  const base = { name: param.name, label: param.label, optional: param.optional === true };
  if (param.type === 'choice')
    return {
      ...base,
      options: [
        ...(param.optional ? [['', '(none)']] : []),
        ...param.options.map((one) => [one, one]),
      ],
    };
  if (param.type === 'boolean')
    return {
      ...base,
      options: [...(param.optional ? [['', '(none)']] : []), ['true', 'Yes'], ['false', 'No']],
    };
  if ((param.type === 'number' || param.type === 'serial') && !param.optional)
    return {
      ...base,
      type: 'number',
      min: param.type === 'serial' ? 1 : param.min,
      max: param.max,
      step: param.step ?? 1,
      value: param.min !== undefined && param.min > 0 ? param.min : '',
      lookup: param.type === 'serial',
    };
  return { ...base, maxlength: param.maxLength ?? 200 };
}

/** What a form of a script's gave, as the script's parameters want it: numbers and true or false, nothing left out where nothing was given. */
function scriptValues(params, values) {
  const out = {};
  for (const param of params) {
    const value = values[param.name];
    if (value === undefined || value === '') continue;
    if (param.type === 'boolean') out[param.name] = value === 'true';
    else if (param.type === 'number' || param.type === 'serial') out[param.name] = Number(value);
    else out[param.name] = value;
  }
  return out;
}

/** What a script's read gave, shown as it is: words, numbers, lists and records within records. */
function scriptValue(value) {
  if (value === null || value === undefined) return el('span', { class: 'muted' }, 'nothing');
  if (typeof value !== 'object') return el('span', null, String(value));
  if (Array.isArray(value)) {
    if (value.length === 0) return el('span', { class: 'muted' }, 'none');
    if (value.every((one) => one === null || typeof one !== 'object'))
      return el('span', null, value.map(String).join(', '));
    return el(
      'ol',
      { class: 'script-value' },
      ...value.map((one) => el('li', null, scriptValue(one))),
    );
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return el('span', { class: 'muted' }, 'nothing');
  // A script's names for things as words: "bestCombo" is "best combo".
  const words = (key) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return el(
    'dl',
    { class: 'script-facts script-value' },
    ...entries.flatMap(([key, one]) => [
      el('dt', { title: key }, words(key)),
      el('dd', null, scriptValue(one)),
    ]),
  );
}

/** An action of a script's own, as a form: `fixed` is what is given already (a character's serial). */
function scriptActionForm(system, action, fixed = {}) {
  const params = action.params.filter((param) => !(param.name in fixed));
  return tool(action.label, action.summary, params.map(scriptField), action.label, (values) =>
    act(
      '/api/scripts/act',
      { system, action: action.name, ...fixed, ...scriptValues(params, values) },
      action.confirm
        ? { title: `${action.label}?`, text: action.confirm, ok: action.label }
        : undefined,
    ),
  );
}

/** A read of a script's own: its parameters, if it has any, and what it gives, asked when wanted. */
function scriptReadView(system, read, fixed = {}) {
  const params = read.params.filter((param) => !(param.name in fixed));
  const shown = el('div', { class: 'script-read' });
  const ask = async (values) => {
    const query = new URLSearchParams({ system, read: read.name });
    for (const [key, value] of Object.entries({ ...fixed, ...scriptValues(params, values) }))
      query.set(key, String(value));
    try {
      shown.replaceChildren(scriptValue(await api(`/api/scripts/read?${query}`)));
      return true;
    } catch (error) {
      shown.replaceChildren(el('p', { class: 'muted' }, error.message ?? String(error)));
      return false;
    }
  };
  const form = tool(read.name, read.summary, params.map(scriptField), 'Read', ask);
  return el('div', null, form, shown);
}

/**
 * One of a script's own actions done to someone: straight away if it asks nothing more (after
 * its confirmation), or after asking what it wants.
 */
async function scriptActOn(system, action, serial) {
  const params = action.params.filter((param) => param.name !== 'serial');
  if (params.length === 0)
    return act(
      '/api/scripts/act',
      { system, action: action.name, serial },
      action.confirm
        ? { title: `${action.label}?`, text: action.confirm, ok: action.label }
        : undefined,
    );
  const answer = await ask({
    title: action.label,
    text: action.confirm ?? action.summary,
    fields: params.map((param) => {
      const field = scriptField(param);
      return field.options
        ? { ...field, options: field.options.map(([value, label]) => ({ value, label })) }
        : field;
    }),
    ok: action.label,
  });
  if (answer)
    await act('/api/scripts/act', {
      system,
      action: action.name,
      serial,
      ...scriptValues(params, answer),
    });
}

/** What a system's reads of a character last gave, so a redraw shows them while they are asked again. */
const scriptReadsSeen = new Map();

/**
 * A script's system on a character's page: what its reads marked `character` give of them (asked when
 * it is shown), and its actions on them.
 */
function scriptCharacterRow(c, offered) {
  const reads = offered.reads.filter((read) => read.character);
  const actions = offered.actions.filter(
    (action) => action.character && (action.access !== 'admin' || state.role === 'admin'),
  );
  if (reads.length === 0 && actions.length === 0) return null;
  const seenKey = `${offered.system}\u0000${c.serial}`;
  const draw = (values) => {
    const some = values.filter((value) => value !== null && value !== undefined);
    return some.length === 0
      ? [el('span', { class: 'muted' }, 'nothing')]
      : some.map((value) => scriptValue(value));
  };
  const shown = el(
    'div',
    null,
    ...(reads.length === 0
      ? []
      : scriptReadsSeen.has(seenKey)
        ? draw(scriptReadsSeen.get(seenKey))
        : [el('span', { class: 'muted' }, '…')]),
  );
  if (reads.length > 0)
    Promise.all(
      reads.map((read) =>
        api(
          `/api/scripts/read?${new URLSearchParams({ system: offered.system, read: read.name, serial: String(c.serial) })}`,
        ).catch(() => null),
      ),
    ).then((values) => {
      scriptReadsSeen.set(seenKey, values);
      shown.replaceChildren(...draw(values));
    });
  return [
    'What it keeps of them',
    el(
      'div',
      null,
      shown,
      actions.length > 0 &&
        el(
          'div',
          { class: 'row' },
          ...actions.map((action) =>
            button(
              action.label,
              () => scriptActOn(offered.system, action, c.serial),
              'quiet small',
            ),
          ),
        ),
    ),
  ];
}

// ---- a character's standing with the shard's systems ------------------------------------
//
// One line each, under groups; only those they have something in until staff ask for every one.
// The game's own systems are described here; a script's system describes itself (api's
// `character`), and what it made of the currencies system (currencies, unlocks, shops) is its.

// ---- World, in parts ---------------------------------------------------------------------
//
// The map with what is done at a spot; the world's systems, a directory of one line each; and the
// lists that are areas of their own. Each part has its address: /world, /world/systems (and
// /world/systems/champions for one opened), /world/guilds and so on.

/** World's parts, in order: each one's key in the address and its name. */
const WORLD_PAGES = [
  ['map', 'Map'],
  ['systems', 'Systems'],
  ['guilds', 'Guilds'],
  ['instances', 'Instances and encounters'],
  ['schedule', 'Schedule'],
  ['currencies', 'Currencies'],
];

/** What each part of World is for, said under its title. */
const WORLD_LEDES = {
  map: 'Click the map to pick a spot; what is done at a spot starts from there.',
  systems:
    "The world's systems, one line each with how it stands. Open one to see it and act on it.",
  guilds: 'Every guild, its members and ranks, its alliance and its wars.',
  instances: 'Private copies of places in use, and the boss fights under way.',
  schedule: 'What is done by the clock, the seasons, and announcements.',
  currencies: 'The currencies, unlocks and shops the game modes keep.',
};

/** What is done at a spot picked on the map. */
const SPOT_TOOLS = ['spawner', 'spawn', 'item', 'clear'];
const SPOT_TOOL_WORDS = {
  spawner: 'Add a spawner',
  spawn: 'Spawn now',
  item: 'Place an item',
  clear: 'Clear an area',
};

/** The groups the world's systems are listed under, in order. */
const WORLD_SYSTEM_GROUPS = [
  'Setting up the world',
  'Dungeons and lairs',
  'Events and seasons',
  'Treasures and rewards',
  'Towns and factions',
  'The sea',
  'Trade and housing',
  'Games',
];

/** Each of the world's systems (a World tool, by its key) and its group. */
const SYSTEM_TOOL_GROUPS = {
  worldSpawns: 'Setting up the world',
  decoration: 'Setting up the world',
  quests: 'Setting up the world',
  dishBestServedCold: 'Setting up the world',
  champions: 'Dungeons and lairs',
  doom: 'Dungeons and lairs',
  dungeons: 'Dungeons and lairs',
  laterDungeons: 'Dungeons and lairs',
  mlDungeons: 'Dungeons and lairs',
  terMur: 'Dungeons and lairs',
  peerless: 'Dungeons and lairs',
  saPeerless: 'Dungeons and lairs',
  shadowguard: 'Dungeons and lairs',
  eodon: 'Dungeons and lairs',
  valleyOfOne: 'Dungeons and lairs',
  myrmidexThreat: 'Dungeons and lairs',
  seasonalEvents: 'Events and seasons',
  krampusEncounter: 'Events and seasons',
  forsakenFoes: 'Events and seasons',
  artisanFestival: 'Events and seasons',
  jollyRoger: 'Events and seasons',
  risingTide: 'Events and seasons',
  huntmaster: 'Events and seasons',
  astronomy: 'Events and seasons',
  holidayGifts: 'Events and seasons',
  anniversaryGifts: 'Events and seasons',
  townCryer: 'Events and seasons',
  news: 'Events and seasons',
  treasure: 'Treasures and rewards',
  tokuno: 'Treasures and rewards',
  doomTreasures: 'Treasures and rewards',
  kotlCity: 'Treasures and rewards',
  sorcerersDungeon: 'Treasures and rewards',
  treasuresOfKhaldun: 'Treasures and rewards',
  stealables: 'Treasures and rewards',
  collections: 'Treasures and rewards',
  rewardAddons: 'Treasures and rewards',
  heritageItems: 'Treasures and rewards',
  characterStatues: 'Treasures and rewards',
  booksOfLore: 'Treasures and rewards',
  honesty: 'Treasures and rewards',
  ritual: 'Treasures and rewards',
  factions: 'Towns and factions',
  vvv: 'Towns and factions',
  cityLoyalty: 'Towns and factions',
  magincia: 'Towns and factions',
  cleanup: 'Towns and factions',
  britainCommons: 'Towns and factions',
  seaMarket: 'The sea',
  npcShips: 'The sea',
  seaFishing: 'The sea',
  aquariums: 'The sea',
  vendors: 'Trade and housing',
  vendorSearch: 'Trade and housing',
  bulkOrders: 'Trade and housing',
  auctionSafes: 'Trade and housing',
  accountVaults: 'Trade and housing',
  contestHouses: 'Trade and housing',
  mannequins: 'Trade and housing',
  arenas: 'Games',
  fireCasino: 'Games',
};

/** Shows one of World's parts, at its address. */
function openWorldPage(key) {
  state.worldPage = key;
  state.worldSystem = null;
  return go('world');
}

/** A world system's name in an address: worldSpawns is world-spawns. */
const worldSystemSlug = (key) => systemKey(key.replace(/([a-z])([A-Z])/g, '$1-$2'));

/** A system's line in the directory: how it stands (its tool's status), or what it is, in a sentence. */
function systemToolLine(form) {
  const said =
    form.querySelector('p.status')?.textContent.trim() ||
    form.querySelector('p.muted')?.textContent.trim() ||
    '';
  const first = said.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? said;
  return first.length > 150 ? `${first.slice(0, 147)}…` : first;
}

/** The directory of the world's systems: grouped, searched, one line each, one opened at a time. */
function worldSystemsCard(forms) {
  const typed = (state.worldSystemSearch ?? '').trim().toLowerCase();
  const all = Object.keys(SYSTEM_TOOL_GROUPS)
    .filter((key) => forms?.[key])
    .map((key) => ({
      key,
      group: SYSTEM_TOOL_GROUPS[key],
      title: forms[key].querySelector('h3')?.textContent ?? key,
      line: systemToolLine(forms[key]),
    }));
  const group = state.worldSystemGroup ?? 'all';
  const shown = all.filter(
    (one) =>
      (group === 'all' || one.group === group) &&
      (typed === '' || `${one.title} ${one.line}`.toLowerCase().includes(typed)),
  );
  const row = (one) => {
    const open = state.worldSystem === worldSystemSlug(one.key);
    const form = forms[one.key];
    if (open) form.hidden = false;
    return el(
      'div',
      {
        class: 'system-row',
        'data-key': `world-system-${one.key}`,
        'data-open': String(open),
        'data-empty': 'false',
      },
      el(
        'button',
        {
          type: 'button',
          class: 'system-head',
          'aria-expanded': String(open),
          onclick: () => {
            state.worldSystem = open ? null : worldSystemSlug(one.key);
            showAddress();
            redraw();
          },
        },
        el('span', { class: 'system-chevron', 'aria-hidden': 'true' }, '›'),
        el('span', { class: 'system-name' }, one.title),
        el('span', { class: 'system-group' }, one.group),
        el('span', { class: 'system-summary' }, one.line),
      ),
      open && el('div', { class: 'system-body world-system-body' }, form),
    );
  };
  const listed = WORLD_SYSTEM_GROUPS.flatMap((name) => {
    const inGroup = shown.filter((one) => one.group === name);
    if (inGroup.length === 0) return [];
    return [
      el(
        'div',
        { class: 'system-group-head', 'data-key': `world-group-${systemKey(name)}` },
        el('strong', null, name),
        el('span', { class: 'muted' }, `${all.filter((one) => one.group === name).length}`),
      ),
      ...inGroup.map(row),
    ];
  });
  return [
    el('div', { class: 'card-head' }, el('h2', null, "The world's systems")),
    el(
      'div',
      { class: 'system-filters' },
      el('input', {
        type: 'search',
        class: 'search',
        placeholder: 'Find a system: doom, krampus, sea market…',
        'aria-label': 'Find a system',
        value: state.worldSystemSearch ?? '',
        oninput: (event) => {
          state.worldSystemSearch = event.target.value;
          redraw();
        },
      }),
      chips(
        'Group',
        [
          ['all', `All ${all.length}`],
          ...WORLD_SYSTEM_GROUPS.map((name) => [
            name,
            `${name} ${all.filter((one) => one.group === name).length}`,
          ]),
        ],
        group,
        (chosen) => {
          state.worldSystemGroup = chosen;
          redraw();
        },
      ),
    ),
    shown.length === 0
      ? el('p', { class: 'empty' }, `No system is called something with "${typed}".`)
      : el('div', { class: 'system-list' }, ...listed),
  ];
}

const SYSTEM_GROUPS = [
  'Character',
  'Skills and arts',
  'Quests',
  'Points and rewards',
  'Factions and cities',
  'Crafting and trade',
  'Items',
  'Game modes',
];

const none = (list) => !list || list.length === 0;
const allZero = (record) => Object.values(record ?? {}).every((value) => !value);

/** The game's own systems on a character's page: each one's group, and whether they have nothing in it. */
const BUILT_IN_SYSTEMS = {
  'ML quests': {
    group: 'Quests',
    empty: (c) =>
      none(c.mlQuests?.held) &&
      none(c.mlQuests?.chains) &&
      none(c.mlQuests?.waits) &&
      (c.mlQuests?.tiers ?? []).every((one) => !one.done),
  },
  'Sacred Quest': { group: 'Quests', empty: (c) => !c.sacredQuest },
  'Going Gumshoe': {
    group: 'Quests',
    empty: (c) =>
      !c.goingGumshoe?.clues && !c.goingGumshoe?.headstones && !c.goingGumshoe?.cipherFound,
  },
  Titles: {
    group: 'Character',
    empty: (c) =>
      allZero(c.titles?.champion?.points) &&
      !c.titles?.champion?.harrower &&
      none(c.titles?.champion?.titles) &&
      allZero(c.titles?.chosen),
  },
  "Veterans' rewards": {
    group: 'Character',
    empty: (c) => !c.veteranRewards?.level && !c.veteranRewards?.chosen,
  },
  'Holiday gifts': { group: 'Character', empty: (c) => none(c.holidayGifts) },
  'Anniversary gifts': { group: 'Character', empty: (c) => none(c.anniversaryGifts) },
  'Reward titles': { group: 'Character', empty: (c) => none(c.collections?.titles) },
  Spellweaving: { group: 'Skills and arts', empty: (c) => !c.spellweaving?.learned },
  Mysticism: { group: 'Skills and arts', empty: (c) => !c.mysticism?.power },
  Mastery: {
    group: 'Skills and arts',
    empty: (c) => !c.masteries?.current && allZero(c.masteries?.learned),
  },
  Specializations: { group: 'Skills and arts', empty: (c) => allZero(c.specializations) },
  Recipes: { group: 'Skills and arts', empty: (c) => !(c.recipes ?? []).some((r) => r.learned) },
  Ethic: { group: 'Factions and cities', empty: (c) => !c.ethic },
  Virtues: {
    group: 'Factions and cities',
    empty: (c) => (c.virtues?.virtues ?? []).every((one) => !one.points),
  },
  "Queen's loyalty": { group: 'Factions and cities', empty: (c) => !c.queensLoyalty?.points },
  'Vice vs Virtue': { group: 'Factions and cities', empty: (c) => !c.vvv },
  'City loyalty': {
    group: 'Factions and cities',
    empty: (c) =>
      !c.cityLoyalty?.citizen &&
      none(c.cityLoyalty?.titles) &&
      (c.cityLoyalty?.cities ?? []).every((one) => !one.love && !one.hate && !one.neutrality),
  },
  'Clean Up Britannia': { group: 'Points and rewards', empty: (c) => !c.cleanupPoints },
  Arenas: {
    group: 'Points and rewards',
    empty: (c) =>
      allZero(c.arenas?.survival) &&
      allZero(c.arenas?.team) &&
      !c.arenas?.kills &&
      !c.arenas?.deaths,
  },
  'Fire Casino': { group: 'Points and rewards', empty: (c) => !c.casinoChips },
  'Treasures of Doom': {
    group: 'Points and rewards',
    empty: (c) => !c.treasuresOfDoom?.points && !c.treasuresOfDoom?.count,
  },
  'Treasures of Kotl City': {
    group: 'Points and rewards',
    empty: (c) => !c.kotlCity?.points && !c.kotlCity?.count,
  },
  'Treasures of Khaldun': {
    group: 'Points and rewards',
    empty: (c) => !c.treasuresOfKhaldun?.points && !c.treasuresOfKhaldun?.count,
  },
  "Treasures of the Sorcerer's Dungeon": {
    group: 'Points and rewards',
    empty: (c) => !c.sorcerersDungeon?.points && !c.sorcerersDungeon?.count,
  },
  'Rising Tide doubloons': { group: 'Points and rewards', empty: (c) => !c.risingTide?.doubloons },
  'Dungeon points': { group: 'Points and rewards', empty: (c) => allZero(c.dungeonPoints) },
  'Later revamps': {
    group: 'Points and rewards',
    empty: (c) =>
      !c.despise?.crystals &&
      !c.blackthorn?.points &&
      !c.exploringTheDeep?.stepNumber &&
      !c.exodus?.valiantCommendation,
  },
  Collections: {
    group: 'Points and rewards',
    empty: (c) => (c.collections?.points ?? []).every((one) => !one.points),
  },
  'Virtue artifacts': {
    group: 'Points and rewards',
    empty: (c) =>
      !c.virtueArtifacts?.points &&
      !c.virtueArtifacts?.pendant &&
      !c.virtueArtifacts?.sculptureLuck,
  },
  Fishmongers: {
    group: 'Crafting and trade',
    empty: (c) => !c.fishing?.reputation && none(c.fishing?.orders) && none(c.fishing?.pies),
  },
  'Bulk orders kept': {
    group: 'Crafting and trade',
    // Every trade's vendors keep their whole number until one is taken.
    empty: (c) => Object.values(c.bulkOrderCache ?? {}).every((one) => one.nextAt === null),
  },
  'Bulk order points': {
    group: 'Crafting and trade',
    empty: (c) =>
      Object.values(c.bulkOrderPoints?.trades ?? {}).every((one) => !one.banked && !one.owed),
  },
  'Account gold': { group: 'Crafting and trade', empty: (c) => allZero(c.accountGold) },
  'Account vaults': {
    group: 'Crafting and trade',
    empty: (c) => none(c.accountVaults?.vaults) && !c.accountVaults?.tokens,
  },
  Talisman: { group: 'Items', empty: (c) => !c.mlArtifacts?.talisman },
  'Item sets': { group: 'Items', empty: (c) => none(c.itemSets) },
};

/** A key for a system in an address: its name in small words. */
const systemKey = (name) =>
  String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** A line of what a fact says: its words, without its buttons or what folds away. */
function summaryText(value) {
  if (value === null || value === undefined || value === false) return '';
  if (!(value instanceof Node)) return String(value);
  // One that says its own line (a table, say) is taken at its word.
  if (value instanceof Element && value.dataset.summary) return value.dataset.summary;
  const copy = value.cloneNode(true);
  for (const gone of copy.querySelectorAll('button, .fold-list ul')) gone.remove();
  const text = copy.textContent
    .replace(/\s+/g, ' ')
    .replace(/(\s*·\s*)+$/, '')
    .replace(/\s+([,.·])/g, '$1')
    .trim();
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

/** One of the game's own systems, from its row on the character's page. */
function builtInSystem(c, name, value) {
  const known = BUILT_IN_SYSTEMS[name];
  return {
    key: systemKey(name),
    title: name,
    group: known?.group ?? 'Points and rewards',
    // One not described here is listed as having something, rather than hidden.
    empty: known ? known.empty(c) : false,
    summary: summaryText(value),
    page: false,
    details: () => [[null, value]],
  };
}

/** The scripts' systems on a character's page, each with what it made of the currencies system. */
function scriptSystems(c) {
  const apis = c.scriptApis ?? [];
  const standing = new Map((c.scriptStanding ?? []).map((one) => [one.system, one]));
  // What the currencies system shows of them, each row given to the system whose script made it.
  // A currency says its script as the address it was loaded from (file:///…/scripts/x/index.ts?v=1),
  // a system as its path in the scripts folder (x/index.ts): the one ends with the other.
  const ownerOf = (file) => {
    if (!file) return undefined;
    const path = decodeURIComponent(String(file).split('?')[0]).replace(/\\/g, '/');
    return apis.find((one) => one.file && (path === one.file || path.endsWith(`/${one.file}`)))
      ?.system;
  };
  const owned = new Map();
  const unowned = [];
  for (const [name, value, about] of currencyRows(c)) {
    const owners = new Set((about?.files ?? []).map(ownerOf));
    const owner = owners.size === 1 ? [...owners][0] : undefined;
    const row = { name, value, has: about?.has ?? false };
    if (owner) owned.set(owner, [...(owned.get(owner) ?? []), row]);
    else unowned.push(row);
  }
  const systems = apis.flatMap((offered) => {
    const said = standing.get(offered.system);
    // Its reads are asked only when it is shown, opened or on its page.
    const hasOwn =
      offered.reads.some((read) => read.character) ||
      offered.actions.some((action) => action.character);
    const reads = () => scriptCharacterRow(c, offered);
    const currencies = owned.get(offered.system) ?? [];
    if (!offered.character && !hasOwn && currencies.length === 0) return [];
    const key = systemKey(offered.system);
    return [
      {
        key,
        title: offered.character?.title ?? offered.system,
        group: offered.character?.group ?? 'Game modes',
        // A system that says nothing of where they stand is listed, as having something.
        empty: offered.character ? !said?.summary : !currencies.some((row) => row.has),
        summary:
          said?.summary ??
          (said?.failed
            ? 'Its script went wrong saying where they stand.'
            : currencies.map((row) => summaryText(row.value)).join(' · ')),
        page: offered.character?.page === true,
        // How its page lays them out, where it says (asked when its page is shown).
        offered,
        serial: c.serial,
        view: c.scriptView?.system === offered.system ? c.scriptView.view : null,
        currencies,
        reads: hasOwn ? reads : null,
        details: () => {
          const own = hasOwn ? reads() : null;
          return [...currencies.map((row) => [row.name, row.value]), ...(own ? [own] : [])];
        },
      },
    ];
  });
  if (unowned.length > 0)
    systems.push({
      key: 'currencies-and-shops',
      title: 'Currencies and shops',
      group: 'Game modes',
      empty: !unowned.some((row) => row.has),
      summary: unowned.map((row) => summaryText(row.value)).join(' · '),
      page: false,
      details: () => unowned.map((row) => [row.name, row.value]),
    });
  return systems;
}

/** Shows a system on a character's own page of it, or (null) their page again. */
function openSystem(key) {
  state.characterSystem = key;
  showAddress();
  // Asked afresh: a system's page has a layout of its own to fetch.
  void refresh(true);
  window.scrollTo(0, 0);
}

/** What a system shows when opened: each of its rows, named where it has more than one. */
function systemDetails(system) {
  const rows = system.details();
  return el(
    'dl',
    { class: 'system-details' },
    ...rows.map(([name, value]) =>
      el('div', { class: 'system-detail' }, name && el('dt', null, name), el('dd', null, value)),
    ),
  );
}

/** The card of the shard's systems on a character's page. */
function systemsCard(systems) {
  const typed = (state.systemSearch ?? '').trim().toLowerCase();
  const all = state.systemView === 'all' || typed !== '';
  const had = systems.filter((one) => !one.empty);
  const matching = (all ? systems : had).filter(
    (one) =>
      (state.systemGroup === 'all' || !state.systemGroup || one.group === state.systemGroup) &&
      (typed === '' || `${one.title} ${one.summary}`.toLowerCase().includes(typed)),
  );
  const counted = all ? systems : had;
  const groups = SYSTEM_GROUPS.filter((group) => counted.some((one) => one.group === group));
  const opened = state.systemsOpen ?? new Set();
  const row = (one) =>
    el(
      'div',
      {
        class: 'system-row',
        'data-key': `system-${one.key}`,
        'data-open': String(opened.has(one.key)),
        'data-empty': String(one.empty),
      },
      el(
        'button',
        {
          type: 'button',
          class: 'system-head',
          'aria-expanded': String(opened.has(one.key)),
          onclick: () => {
            const now = new Set(opened);
            if (now.has(one.key)) now.delete(one.key);
            else now.add(one.key);
            state.systemsOpen = now;
            redraw();
          },
        },
        el('span', { class: 'system-chevron', 'aria-hidden': 'true' }, '›'),
        el('span', { class: 'system-name' }, one.title),
        el('span', { class: 'system-group' }, one.group),
        el('span', { class: 'system-summary' }, one.summary || 'Nothing yet'),
      ),
      opened.has(one.key) &&
        el(
          'div',
          { class: 'system-body' },
          one.page
            ? el(
                'div',
                { class: 'row' },
                button('Open its page', () => openSystem(one.key), 'small'),
                el(
                  'span',
                  { class: 'muted' },
                  'Everything it keeps of them, and what can be done.',
                ),
              )
            : systemDetails(one),
        ),
    );
  const byGroup = all
    ? groups.flatMap((group) => {
        const inGroup = matching.filter((one) => one.group === group);
        if (inGroup.length === 0) return [];
        const of = systems.filter((one) => one.group === group).length;
        return [
          el(
            'div',
            { class: 'system-group-head', 'data-key': `group-${systemKey(group)}` },
            el('strong', null, group),
            el('span', { class: 'muted' }, `${inGroup.length} of ${of}`),
          ),
          ...inGroup.map(row),
        ];
      })
    : SYSTEM_GROUPS.flatMap((group) => matching.filter((one) => one.group === group)).map(row);
  const nothing = systems.filter((one) => one.empty);
  return [
    el(
      'div',
      { class: 'card-head' },
      el('h2', null, "With the shard's systems"),
      tabs(
        'Which systems',
        [
          ['have', `What they have ${had.length}`],
          ['all', `Everything ${systems.length}`],
        ],
        state.systemView === 'all' ? 'all' : 'have',
        (view) => {
          state.systemView = view;
          redraw();
        },
        'seg',
      ),
    ),
    el(
      'div',
      { class: 'system-filters' },
      el('input', {
        type: 'search',
        class: 'search',
        placeholder: 'Find a system: doom, bulk orders, survivors…',
        'aria-label': 'Find a system',
        value: state.systemSearch ?? '',
        oninput: (event) => {
          state.systemSearch = event.target.value;
          redraw();
        },
      }),
      chips(
        'Group',
        [
          ['all', `All ${counted.length}`],
          ...groups.map((group) => [
            group,
            `${group} ${counted.filter((one) => one.group === group).length}`,
          ]),
        ],
        state.systemGroup ?? 'all',
        (group) => {
          state.systemGroup = group;
          redraw();
        },
      ),
    ),
    matching.length === 0
      ? el(
          'p',
          { class: 'empty' },
          typed !== ''
            ? `No system is called something with "${state.systemSearch.trim()}".`
            : 'They have nothing in any system of this group yet.',
        )
      : el('div', { class: 'system-list' }, ...byGroup),
    !all &&
      nothing.length > 0 &&
      el(
        'div',
        { class: 'card-foot row' },
        el(
          'span',
          { class: 'muted grow' },
          `${plural(nothing.length, 'more system', 'more systems')} with nothing yet: ${SYSTEM_GROUPS.map(
            (group) => [group, nothing.filter((one) => one.group === group).length],
          )
            .filter(([, n]) => n > 0)
            .map(([group, n]) => `${group} ${n}`)
            .join(', ')}.`,
        ),
        button(
          'Show them',
          () => {
            state.systemView = 'all';
            redraw();
          },
          'link',
        ),
      ),
  ];
}

/** One system's own page of a character: its line, then everything it keeps of them. */
function systemPage(system) {
  const head = [
    el(
      'div',
      { class: 'card-head' },
      el('h2', null, system.title),
      el('span', { class: 'muted' }, system.group),
    ),
    el('p', { class: 'system-page-line' }, system.summary || 'Nothing yet.'),
  ];
  const view = system.view;
  if (!view) return [...head, systemDetails(system)];
  // Laid out as the system says: its figures, its sections, then what it made of the currencies
  // system, each with its own controls, and what its reads give a fold away.
  const actionOf = (name) => system.offered.actions.find((one) => one.name === name);
  const own = system.reads?.();
  return [
    ...head,
    view.stats.length > 0 &&
      el(
        'dl',
        { class: 'stats system-stats' },
        ...stats(view.stats.map((one) => [one.label, one.value, one.note])),
      ),
    el(
      'div',
      { class: 'system-sections' },
      ...view.sections.map((section) =>
        el(
          'section',
          { class: 'system-section', 'data-key': `section-${systemKey(section.title)}` },
          el('h3', null, section.title),
          section.text && el('p', { class: 'muted' }, section.text),
          section.facts.length > 0 &&
            el(
              'dl',
              { class: 'system-facts' },
              ...section.facts.map((fact) =>
                el('div', null, el('dt', null, fact.label), el('dd', null, fact.value)),
              ),
            ),
          section.table &&
            table(
              section.table.columns,
              section.table.rows.map((row) =>
                el('tr', null, ...row.map((cell) => el('td', null, cell))),
              ),
              'Nothing yet.',
            ),
          section.actions.length > 0 &&
            el(
              'div',
              { class: 'row' },
              ...section.actions.flatMap((name) => {
                const action = actionOf(name);
                if (!action || (action.access === 'admin' && state.role !== 'admin')) return [];
                return [
                  button(
                    action.label,
                    () => scriptActOn(system.offered.system, action, system.serial),
                    'quiet small',
                  ),
                ];
              }),
            ),
        ),
      ),
      ...system.currencies.map((row) =>
        el(
          'section',
          { class: 'system-section', 'data-key': `currency-${systemKey(row.name)}` },
          el('h3', null, row.name),
          row.value,
        ),
      ),
    ),
    own &&
      el(
        'details',
        { class: 'system-raw' },
        el('summary', null, 'Everything it keeps of them, as it keeps it'),
        own[1],
      ),
  ];
}

/** Everything a system offers of its own, for its page under Scripts. */
function scriptControls(offered) {
  const reads = offered.reads.filter((read) => !read.character);
  const actions = offered.actions.filter((action) => !action.character && !action.person);
  const elsewhere = [
    offered.reads.some((read) => read.character) || offered.actions.some((a) => a.character)
      ? "on a character's page"
      : null,
    offered.actions.some((a) => a.person) ? 'on the In game page' : null,
  ].filter(Boolean);
  return el(
    'div',
    { class: 'script-controls' },
    el('h3', null, 'Its own controls'),
    ...reads.map((read) => scriptReadView(offered.system, read)),
    ...actions.map((action) =>
      action.access === 'admin' && state.role !== 'admin'
        ? el('p', { class: 'muted' }, `${action.label}: for admins.`)
        : scriptActionForm(offered.system, action),
    ),
    elsewhere.length > 0 &&
      el('p', { class: 'muted' }, `It offers more ${elsewhere.join(' and ')}.`),
    Object.keys(offered.events).length > 0 &&
      el(
        'dl',
        { class: 'script-facts' },
        el('dt', null, 'Events'),
        el(
          'dd',
          null,
          ...Object.keys(offered.events).map((type) =>
            el('span', { class: 'fact mono', title: offered.events[type] }, type),
          ),
        ),
      ),
  );
}

const spotFields = () => [
  { name: 'x', label: 'X', type: 'number', min: 0, value: state.pick?.x ?? '', spot: true },
  { name: 'y', label: 'Y', type: 'number', min: 0, value: state.pick?.y ?? '' },
];

function duration(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return m > 0 ? `${m} min` : `${seconds} s`;
}

function bytes(n) {
  if (n >= 2 ** 30) return `${(n / 2 ** 30).toFixed(1)} GB`;
  if (n >= 2 ** 20) return `${(n / 2 ** 20).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

// ---- the map -----------------------------------------------------------------

const canvas = $('map');
const paint = canvas.getContext('2d');
const MAX_ZOOM = 64; // eight screen pixels a tile on a canvas as wide as the overview picture
const MAP_CHUNK = 256; // the detailed picture comes in squares of this many tiles
/** Squares of the detailed picture by "cx,cy": a canvas once loaded, 'loading' or 'failed' until then. */
const mapChunks = new Map();

/** The map shown: of those the world has open, the one picked, or Felucca's. */
const shownMap = () =>
  state.status?.maps?.find((one) => one.id === state.mapId) ?? state.status?.map;

/** The size of the whole map in pixels of the overview picture. */
function mapSize() {
  const map = shownMap();
  return map
    ? { w: Math.floor(map.width / MAP_SCALE), h: Math.floor(map.height / MAP_SCALE) }
    : { w: 896, h: 512 };
}

/** Canvas pixels per pixel of the overview picture: at zoom 1 the whole map just fits across. */
const mapScale = () => (canvas.width / mapSize().w) * state.view.zoom;

/** Gives the canvas as many pixels as it takes up on the screen, so the map is sharp at any size. */
function fitCanvas() {
  const box = canvas.getBoundingClientRect();
  if (box.width === 0) return;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(box.width * ratio);
  const height = Math.round(box.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

async function loadMap() {
  fillFacets();
  const id = state.mapId;
  const session = worldSession();
  const { w: width, h: height } = mapSize();
  state.view = { zoom: 1, cx: width / 2, cy: height / 2 };
  if (!shownMap()?.drawable) {
    state.mapImage = null;
    $('map-empty').hidden = false;
    drawMap();
    return;
  }
  $('map-empty').hidden = true;
  const response = await fetch(`/api/map?map=${id}`, {
    credentials: 'same-origin',
    headers: shardHeaders(),
  });
  // Another map may have been picked while this one came.
  if (!response.ok || id !== state.mapId || session !== worldSession()) return;
  const { w, h } = mapSize();
  const pixels = new Uint8ClampedArray(await response.arrayBuffer());
  if (id !== state.mapId || session !== worldSession()) return;
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  image.getContext('2d').putImageData(new ImageData(pixels, w, h), 0, 0);
  state.mapImage = image;
  state.view = { zoom: 1, cx: w / 2, cy: h / 2 };
  canvas.style.aspectRatio = `${w} / ${h}`;
  drawMap();
}

/** Fetches one square of the detailed picture, once, and redraws when it arrives. */
async function loadChunk(cx, cy) {
  const session = worldSession();
  const key = `${state.mapId}:${cx},${cy}`;
  if (mapChunks.has(key)) return;
  mapChunks.set(key, 'loading');
  try {
    const response = await fetch(`/api/map/detail?map=${state.mapId}&cx=${cx}&cy=${cy}`, {
      credentials: 'same-origin',
      headers: shardHeaders(),
    });
    if (!response.ok) throw new Error(String(response.status));
    const image = document.createElement('canvas');
    image.width = MAP_CHUNK;
    image.height = MAP_CHUNK;
    image
      .getContext('2d')
      .putImageData(
        new ImageData(new Uint8ClampedArray(await response.arrayBuffer()), MAP_CHUNK, MAP_CHUNK),
        0,
        0,
      );
    if (session !== worldSession() || mapChunks.get(key) !== 'loading') return;
    mapChunks.set(key, image);
    // Only so much is kept: the squares fetched longest ago go first.
    if (mapChunks.size > 400) mapChunks.delete(mapChunks.keys().next().value);
    drawMap();
  } catch {
    if (session !== worldSession() || mapChunks.get(key) !== 'loading') return;
    // Left as failed for a while, so a square that cannot be had is not asked for on every frame.
    mapChunks.set(key, 'failed');
    setTimeout(() => mapChunks.get(key) === 'failed' && mapChunks.delete(key), 10_000);
  }
}

/** Where a tile lands on the canvas, in canvas pixels. */
function toCanvas(x, y) {
  const { cx, cy } = state.view;
  const scale = mapScale();
  return [
    (x / MAP_SCALE - cx) * scale + canvas.width / 2,
    (y / MAP_SCALE - cy) * scale + canvas.height / 2,
  ];
}

/** A point of the canvas element, from a pointer event, in canvas pixels. */
function toPixel(event) {
  const box = canvas.getBoundingClientRect();
  return [
    ((event.clientX - box.left) / box.width) * canvas.width,
    ((event.clientY - box.top) / box.height) * canvas.height,
  ];
}

/** The tile under a point of the canvas, given in canvas pixels. */
function tileAt(px, py) {
  const { cx, cy } = state.view;
  const scale = mapScale();
  return [
    Math.floor(((px - canvas.width / 2) / scale + cx) * MAP_SCALE),
    Math.floor(((py - canvas.height / 2) / scale + cy) * MAP_SCALE),
  ];
}

const toTile = (event) => tileAt(...toPixel(event));

/** Words on the map: light with a dark edge, so they read over land and sea alike. */
function label(text, x, y, u, size = 12) {
  paint.font = `600 ${size * u}px 'Segoe UI', system-ui, sans-serif`;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.lineJoin = 'round';
  paint.lineWidth = 3 * u;
  paint.strokeStyle = '#18202b';
  paint.strokeText(text, x, y);
  paint.fillStyle = '#ffffff';
  paint.fillText(text, x, y);
}

function drawMap() {
  listFollowsView();
  spawnersFollowView();
  fitCanvas();
  const { cx, cy } = state.view;
  const scale = mapScale();
  /** Screen pixels a tile. */
  const tile = scale / MAP_SCALE;
  paint.imageSmoothingEnabled = false;
  paint.fillStyle = '#1b2b3c';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  if (state.mapImage) {
    // Shrunk, the picture is smoothed; enlarged, its pixels are kept square.
    paint.imageSmoothingEnabled = scale < 1;
    paint.drawImage(
      state.mapImage,
      canvas.width / 2 - cx * scale,
      canvas.height / 2 - cy * scale,
      state.mapImage.width * scale,
      state.mapImage.height * scale,
    );
    paint.imageSmoothingEnabled = false;
    // Close enough that the overview's one pixel for 64 tiles shows as blocks: the real thing is laid over it, square by square.
    if (tile >= 0.75 && shownMap()) {
      const [left, top] = tileAt(0, 0);
      const [right, bottom] = tileAt(canvas.width, canvas.height);
      const lastX = Math.ceil(shownMap().width / MAP_CHUNK) - 1;
      const lastY = Math.ceil(shownMap().height / MAP_CHUNK) - 1;
      for (
        let chunkY = Math.max(0, Math.floor(top / MAP_CHUNK));
        chunkY <= Math.min(lastY, Math.floor(bottom / MAP_CHUNK));
        chunkY++
      ) {
        for (
          let chunkX = Math.max(0, Math.floor(left / MAP_CHUNK));
          chunkX <= Math.min(lastX, Math.floor(right / MAP_CHUNK));
          chunkX++
        ) {
          const chunk = mapChunks.get(`${state.mapId}:${chunkX},${chunkY}`);
          if (chunk === undefined) loadChunk(chunkX, chunkY);
          else if (typeof chunk !== 'string') {
            const [x, y] = toCanvas(chunkX * MAP_CHUNK, chunkY * MAP_CHUNK);
            // Whole pixels, and a hair over, so no seam shows between squares.
            paint.drawImage(
              chunk,
              Math.floor(x),
              Math.floor(y),
              Math.ceil(MAP_CHUNK * tile) + 1,
              Math.ceil(MAP_CHUNK * tile) + 1,
            );
          }
        }
      }
    }
  }

  // Marks are sized in screen pixels, whatever size the canvas is shown at.
  const u = canvas.width / (canvas.getBoundingClientRect().width || canvas.width);
  const onScreen = (x, y, margin = 20 * u) =>
    x > -margin && y > -margin && x < canvas.width + margin && y < canvas.height + margin;

  // Creatures first and smallest, so the things that matter sit on top.
  paint.fillStyle = '#e2685a';
  const creatures = state.world.creatures;
  const dot = Math.max(3 * u, Math.min(tile, 8 * u));
  for (let i = 0; i + 1 < creatures.length; i += 2) {
    const [x, y] = toCanvas(creatures[i] + 0.5, creatures[i + 1] + 0.5);
    if (onScreen(x, y)) paint.fillRect(x - dot / 2, y - dot / 2, dot, dot);
  }

  paint.lineWidth = 2 * u;
  // Spawners are coloured by how they stand, asked for now and then (see wantSpawnerStates).
  wantSpawnerStates();
  for (const spawner of allSpawners().filter(onShownMap)) {
    const [x, y] = toCanvas(spawner.x + 0.5, spawner.y + 0.5);
    // The rectangles it places in, drawn wherever they are in sight, its spot or not.
    const rects = spawner.spec?.rects;
    if (rects?.length && tile >= 0.5) drawSpawnerRects(rects, spawnerColour(spawner.id), tile, u);
    if (!onScreen(x, y)) continue;
    paint.strokeStyle = spawnerColour(spawner.id);
    paint.beginPath();
    paint.moveTo(x, y - 6 * u);
    paint.lineTo(x + 6 * u, y);
    paint.lineTo(x, y + 6 * u);
    paint.lineTo(x - 6 * u, y);
    paint.closePath();
    paint.stroke();
    // Up close, how far its creatures roam, and what they are.
    if (tile >= 2) {
      if (!rects?.length) {
        paint.setLineDash([4 * u, 4 * u]);
        paint.strokeRect(
          x - (spawner.range + 0.5) * tile,
          y - (spawner.range + 0.5) * tile,
          (spawner.range * 2 + 1) * tile,
          (spawner.range * 2 + 1) * tile,
        );
        paint.setLineDash([]);
      }
      label(spawner.spec?.name ?? `${spawner.count} ${spawner.kind}`, x, y - 14 * u, u, 11);
    }
  }

  for (const house of state.world.houses.filter(onShownMap)) {
    const [x, y] = toCanvas(house.x + 0.5, house.y + 0.5);
    if (!onScreen(x, y)) continue;
    paint.fillStyle = '#18202b';
    paint.fillRect(x - 6 * u, y - 6 * u, 12 * u, 12 * u);
    paint.fillStyle = '#ffffff';
    paint.fillRect(x - 4 * u, y - 4 * u, 8 * u, 8 * u);
    if (tile >= 2) label(house.name, x, y - 14 * u, u, 11);
  }

  // Ships: a hull pointing the way the ship faces, red while it is scuttled; a pirate's orange and a merchant's green (High Seas).
  const facingAngle = { north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 };
  for (const ship of (state.world.ships ?? []).filter(onShownMap)) {
    const [x, y] = toCanvas(ship.x + 0.5, ship.y + 0.5);
    if (!onScreen(x, y)) continue;
    paint.save();
    paint.translate(x, y);
    paint.rotate(facingAngle[ship.facing] ?? 0);
    paint.beginPath();
    paint.moveTo(0, -8 * u);
    paint.lineTo(5 * u, 6 * u);
    paint.lineTo(-5 * u, 6 * u);
    paint.closePath();
    paint.fillStyle = '#18202b';
    paint.fill();
    paint.beginPath();
    paint.moveTo(0, -5.5 * u);
    paint.lineTo(3 * u, 4.5 * u);
    paint.lineTo(-3 * u, 4.5 * u);
    paint.closePath();
    paint.fillStyle = ship.scuttled
      ? '#d64545'
      : ship.npc === 'pirate'
        ? '#e8912d'
        : ship.npc === 'merchant'
          ? '#4fbf6a'
          : '#4aa3df';
    paint.fill();
    paint.restore();
    if (tile >= 2)
      label(
        ship.npc ? `${ship.kind} (${ship.npc})` : ship.name ? `the ${ship.name}` : ship.kind,
        x,
        y - 14 * u,
        u,
        11,
      );
  }

  // Town names, once the map is close enough for them not to crowd one another.
  if (state.view.zoom >= 3) {
    for (const town of state.world.towns ?? []) {
      const [rx, ry, rw, rh] = town.rects[0] ?? [];
      if (rx === undefined) continue;
      const [x, y] = toCanvas(rx + rw / 2, ry + rh / 2);
      if (onScreen(x, y, 60 * u)) label(town.name, x, y, u, 14);
    }
  }

  for (const player of state.players.filter(onShownMap)) {
    const [x, y] = toCanvas(player.x + 0.5, player.y + 0.5);
    if (!onScreen(x, y)) continue;
    paint.beginPath();
    paint.arc(x, y, 7 * u, 0, Math.PI * 2);
    paint.fillStyle = '#18202b';
    paint.fill();
    paint.beginPath();
    paint.arc(x, y, 5 * u, 0, Math.PI * 2);
    paint.fillStyle = player.dead ? '#c3c9d2' : '#f5a524';
    paint.fill();
    if (state.view.zoom >= 3) label(player.name, x, y - 15 * u, u);
  }

  // What the World tool being filled in would reach: a dashed square, before anything is done.
  const preview = worldPreview();
  if (preview && (preview.range * 2 + 1) * tile >= 6 * u) {
    const [x, y] = toCanvas(preview.x + 0.5, preview.y + 0.5);
    const side = (preview.range * 2 + 1) * tile;
    paint.setLineDash([6 * u, 5 * u]);
    for (const [width, colour] of [
      [4 * u, '#18202b'],
      [2 * u, '#ffffff'],
    ]) {
      paint.lineWidth = width;
      paint.strokeStyle = colour;
      paint.strokeRect(x - side / 2, y - side / 2, side, side);
    }
    paint.setLineDash([]);
  }

  // The picked spot: a cross, so it reads as a mark made on the chart and not as a thing in the world.
  if (state.pick) {
    const [x, y] = toCanvas(state.pick.x + 0.5, state.pick.y + 0.5);
    for (const [width, colour] of [
      [4 * u, '#18202b'],
      [2 * u, '#ffffff'],
    ]) {
      paint.lineWidth = width;
      paint.strokeStyle = colour;
      paint.beginPath();
      paint.moveTo(x - 8 * u, y);
      paint.lineTo(x + 8 * u, y);
      paint.moveTo(x, y - 8 * u);
      paint.lineTo(x, y + 8 * u);
      paint.stroke();
    }
  }
  $('zoom-out').disabled = state.view.zoom <= 1;
  $('zoom-reset').disabled = state.view.zoom <= 1;
  $('zoom-in').disabled = state.view.zoom >= MAX_ZOOM;
}

/** Whether something (a player, house or spawner, which say their map) is on the map shown. */
const onShownMap = (thing) => (thing.map ?? 0) === state.mapId;

/** The tiles the map shows now: left, top, right and bottom. */
const shownArea = () => [...tileAt(0, 0), ...tileAt(canvas.width, canvas.height)];

/** Whether something is in the map's view. */
const inShownArea = (thing, [left, top, right, bottom] = shownArea()) =>
  onShownMap(thing) && thing.x >= left && thing.x <= right && thing.y >= top && thing.y <= bottom;

let viewSettling = 0;
let listedArea = '';
/** When the map stops moving, World's list of the spawners in view follows it. */
function listFollowsView() {
  clearTimeout(viewSettling);
  viewSettling = setTimeout(() => {
    if (state.section !== 'world' || state.worldList !== 'spawners') return;
    if (state.spawnerScope !== 'view') return;
    const area = shownArea().join(',');
    if (area === listedArea) return;
    listedArea = area;
    redraw();
  }, 250);
}

/** The spawners World lists: how many are in view, on the map and everywhere, how many of the chosen ones match, and the rows shown. */
function spawnersListed(spawners, has) {
  const area = shownArea();
  const onMap = spawners.filter(onShownMap);
  const inView = onMap.filter((one) => inShownArea(one, area));
  const scoped = { view: inView, map: onMap, all: spawners }[state.spawnerScope] ?? inView;
  const found = scoped.filter((one) => has(one.id, one.kind));
  return {
    counts: [inView.length, onMap.length, spawners.length],
    found: found.length,
    rows: found.slice(0, state.spawnerShown),
  };
}

/** Changes a creature spawner where it is, keeping its number: in the spawner editor, with every part of it (see openSpawnerEditor). */
const editSpawner = (spawner) => openSpawnerEditor(spawner);

/** Every spawner: the creatures' own, and what the world's spawns keep that is not a creature (the dungeons' treasure chests, the fields' crops), seen alike. */
const allSpawners = () => [...state.world.spawners, ...(state.world.itemSpawners ?? [])];

/** What is at, or very near, a tile: the nearest player, house or spawner. */
function nearby(x, y) {
  // Twelve screen pixels, in tiles.
  const u = canvas.width / (canvas.getBoundingClientRect().width || canvas.width);
  const reach = Math.max(1, (12 * u * MAP_SCALE) / mapScale());
  const close = (thing) => Math.abs(thing.x - x) <= reach && Math.abs(thing.y - y) <= reach;
  const player = state.players.filter(onShownMap).find(close);
  if (player) return `${player.name} (${player.account})`;
  const house = state.world.houses.filter(onShownMap).find(close);
  if (house) return `${house.name}, owned by ${house.owner}`;
  const ship = (state.world.ships ?? []).filter(onShownMap).find(close);
  if (ship)
    return `${ship.name ? `The ${ship.name}` : `A ${ship.kind}`}, owned by ${ship.ownerName ?? 'nobody'}${ship.damage ? `, ${ship.damage.toLowerCase()}` : ''}`;
  const spawner = allSpawners().filter(onShownMap).find(close);
  if (spawner) {
    const standing = spawnerStates.byId.get(spawner.id);
    return `Spawner ${spawner.id}: ${spawner.spec?.name ?? `${spawner.count} ${spawner.kind}`}${standing ? `, ${spawnerStateOf(standing)[1].toLowerCase()}` : ''}`;
  }
  const town = (state.world.towns ?? []).find((t) =>
    t.rects.some(([rx, ry, rw, rh]) => x >= rx && y >= ry && x < rx + rw && y < ry + rh),
  );
  return town ? `${town.name}${town.guarded ? '' : ', no guards'}` : '';
}

/** Keeps the view on the map: no farther out than the whole of it, and never past its edge. */
function clampView() {
  const view = state.view;
  const { w, h } = mapSize();
  view.zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom));
  const scale = mapScale();
  const halfW = canvas.width / 2 / scale;
  const halfH = canvas.height / 2 / scale;
  view.cx = halfW * 2 >= w ? w / 2 : Math.min(w - halfW, Math.max(halfW, view.cx));
  view.cy = halfH * 2 >= h ? h / 2 : Math.min(h - halfH, Math.max(halfH, view.cy));
}

/** Zooms by a factor, keeping whatever is under a point of the canvas (in canvas pixels) under it. */
function zoomAt(factor, px, py) {
  const view = state.view;
  const before = mapScale();
  const mapX = (px - canvas.width / 2) / before + view.cx;
  const mapY = (py - canvas.height / 2) / before + view.cy;
  view.zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom * factor));
  const after = mapScale();
  view.cx = mapX - (px - canvas.width / 2) / after;
  view.cy = mapY - (py - canvas.height / 2) / after;
  clampView();
  drawMap();
}

/** Zooms about the middle of what is shown, for the buttons and the keyboard. */
const zoomBy = (factor) => zoomAt(factor, canvas.width / 2, canvas.height / 2);

/** Opens World, where the map is largest, with it centred on a tile (of a map, if said) and zoomed in. */
async function showOnMap(x, y, map) {
  await go('world');
  if (map !== undefined && map !== state.mapId && state.status?.maps?.some((one) => one.id === map))
    await pickFacet(map);
  fitCanvas();
  state.view = {
    zoom: Math.max(state.view.zoom, 16),
    cx: (x + 0.5) / MAP_SCALE,
    cy: (y + 0.5) / MAP_SCALE,
  };
  clampView();
  drawMap();
  canvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

const mapLink = (x, y, map) =>
  button(
    map !== undefined && map !== 0 ? `${x}, ${y} (${facetName(map)})` : `${x}, ${y}`,
    () => showOnMap(x, y, map),
    'link mono',
  );

/** A map's name, from those the world has open. */
const facetName = (id) => state.status?.maps?.find((one) => one.id === id)?.name ?? `map ${id}`;

/** Fills the live map's picker with the maps the world has open: hidden while there is only one. */
function fillFacets() {
  const picker = $('map-facet');
  const maps = state.status?.maps ?? [];
  // A map no longer open (the era went back by a restore) is not shown.
  if (!maps.some((one) => one.id === state.mapId)) state.mapId = 0;
  picker.replaceChildren(
    ...maps.map((one) =>
      el('option', { value: String(one.id), selected: one.id === state.mapId }, one.name),
    ),
  );
  picker.value = String(state.mapId);
  picker.hidden = maps.length <= 1;
}

/** Shows another map: its picture, and what is on it. */
async function pickFacet(id) {
  if (id === state.mapId) return;
  state.mapId = id;
  state.pick = null;
  $('picked').hidden = true;
  mapChunks.clear();
  await loadMap();
  await refresh(true);
}

$('map-facet').addEventListener('change', (event) => pickFacet(Number(event.target.value)));

/** Says what is under the pointer. */
function readOut(event) {
  const [x, y] = toTile(event);
  const map = shownMap();
  if (map && (x < 0 || y < 0 || x >= map.width || y >= map.height)) return;
  const what = nearby(x, y);
  $('readout').textContent = what ? `${x}, ${y}: ${what}` : `${x}, ${y}`;
}

$('zoom-in').addEventListener('click', () => zoomBy(2));
$('zoom-out').addEventListener('click', () => zoomBy(0.5));
$('zoom-reset').addEventListener('click', () => {
  const { w, h } = mapSize();
  state.view = { zoom: 1, cx: w / 2, cy: h / 2 };
  drawMap();
});
canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    // A mouse wheel turns in notches of about a hundred; a trackpad in a stream of small numbers. Either way the
    // zoom follows how far it was turned, about a fifth closer for a notch.
    const turned = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 300 : 1);
    zoomAt(Math.exp(-Math.max(-300, Math.min(300, turned)) * 0.002), ...toPixel(event));
    readOut(event);
  },
  { passive: false },
);
canvas.addEventListener('dblclick', (event) => {
  event.preventDefault();
  zoomAt(2, ...toPixel(event));
});
canvas.addEventListener('keydown', (event) => {
  // A tenth of what is shown, for each press of an arrow.
  const step = canvas.width / mapScale() / 10;
  const moves = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  if (event.key === '+' || event.key === '=') zoomBy(2);
  else if (event.key === '-') zoomBy(0.5);
  else if (event.key === '0' || event.key === 'Home') $('zoom-reset').click();
  else if (moves[event.key]) {
    state.view.cx += moves[event.key][0];
    state.view.cy += moves[event.key][1];
    clampView();
    drawMap();
  } else return;
  event.preventDefault();
});

// One finger or the mouse drags; two fingers pinch.
const touching = new Map();
let drag = null;
let pinch = null;
const apart = () => {
  const [a, b] = [...touching.values()];
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    middle: { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 },
  };
};
canvas.addEventListener('pointerdown', (event) => {
  touching.set(event.pointerId, event);
  canvas.setPointerCapture(event.pointerId);
  if (touching.size === 2) {
    pinch = apart().distance;
    // Two fingers are never a click.
    if (drag) drag.moved = true;
    return;
  }
  drag = { x: event.clientX, y: event.clientY, cx: state.view.cx, cy: state.view.cy, moved: false };
});
const lifted = (event) => {
  const wasPinch = touching.size >= 2;
  touching.delete(event.pointerId);
  if (wasPinch) {
    pinch = null;
    // The finger that stays carries on as a drag from where it is, and not as a click.
    const [rest] = [...touching.values()];
    drag = rest
      ? { x: rest.clientX, y: rest.clientY, cx: state.view.cx, cy: state.view.cy, moved: true }
      : null;
    return;
  }
  // A press that did not turn into a drag picks the spot under it.
  if (drag && !drag.moved && event.type === 'pointerup') {
    const [x, y] = toTile(event);
    const map = shownMap();
    if (map && x >= 0 && y >= 0 && x < map.width && y < map.height) {
      state.pick = { x, y };
      showPick();
    }
  }
  drag = null;
  canvas.style.cursor = '';
};
canvas.addEventListener('pointerup', lifted);
canvas.addEventListener('pointercancel', lifted);
canvas.addEventListener('pointermove', (event) => {
  if (touching.has(event.pointerId)) touching.set(event.pointerId, event);
  if (pinch !== null && touching.size === 2) {
    const { distance, middle } = apart();
    if (distance > 0 && pinch > 0) zoomAt(distance / pinch, ...toPixel(middle));
    pinch = distance;
    return;
  }
  if (drag) {
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 4) drag.moved = true;
    if (!drag.moved) return;
    canvas.style.cursor = 'grabbing';
    const box = canvas.getBoundingClientRect();
    const perPixel = canvas.width / box.width / mapScale();
    state.view.cx = drag.cx - (event.clientX - drag.x) * perPixel;
    state.view.cy = drag.cy - (event.clientY - drag.y) * perPixel;
    clampView();
    drawMap();
    return;
  }
  readOut(event);
});
// The canvas follows the size of the page.
new ResizeObserver(() => {
  if (canvas.getBoundingClientRect().width === 0) return;
  fitCanvas();
  clampView();
  drawMap();
}).observe(canvas);

// ---- the last hour, as three small charts -----------------------------------------

// One measure per chart, each on its own scale: they share a time axis, not a value axis.
const TRENDS = [
  { key: 'players', title: 'Players online', show: (v) => String(v) },
  { key: 'tickMs', title: 'Longest game tick', show: (v) => `${v.toFixed(v < 10 ? 2 : 0)} ms` },
  { key: 'memoryMb', title: 'Memory', show: (v) => `${v} MB` },
];
const PLOT = { left: 40, right: 312, top: 10, bottom: 92, width: 320, height: 114 };
const HOUR_MS = 3_600_000;

/** The smallest round number at or above a value, for the top of an axis. */
function roundUp(value) {
  if (value <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((m) => m * power).find((v) => v >= value);
}

function buildTrends() {
  $('trends').replaceChildren(
    ...TRENDS.map((trend) => {
      trend.value = el('p', { class: 'trend-value' });
      trend.plot = svg('svg', {
        viewBox: `0 0 ${PLOT.width} ${PLOT.height}`,
        role: 'img',
        'aria-label': `${trend.title} over the last hour`,
      });
      trend.hover = null;
      const pointAt = (event) => {
        const box = trend.plot.getBoundingClientRect();
        const x = ((event.clientX - box.left) / box.width) * PLOT.width;
        let best = null;
        for (const point of trend.points ?? [])
          if (best === null || Math.abs(point.x - x) < Math.abs(best.x - x)) best = point;
        trend.hover = best;
        drawTrend(trend);
      };
      trend.plot.addEventListener('pointermove', pointAt);
      trend.plot.addEventListener('pointerleave', () => {
        trend.hover = null;
        drawTrend(trend);
      });
      return el('div', { class: 'trend' }, el('h3', null, trend.title), trend.value, trend.plot);
    }),
  );
}

function drawTrend(trend) {
  const samples = trend.samples ?? [];
  const last = samples[samples.length - 1];
  if (!last) return;
  const end = last.t;
  const top = roundUp(Math.max(...samples.map((s) => s[trend.key])));
  const px = (t) => PLOT.left + ((t - (end - HOUR_MS)) / HOUR_MS) * (PLOT.right - PLOT.left);
  const py = (v) => PLOT.bottom - (v / top) * (PLOT.bottom - PLOT.top);
  trend.points = samples.map((s) => ({ x: px(s.t), y: py(s[trend.key]), t: s.t, v: s[trend.key] }));

  const parts = [];
  for (const v of [0, top / 2, top]) {
    parts.push(
      svg('line', {
        class: v === 0 ? 'axis' : 'grid',
        x1: PLOT.left,
        x2: PLOT.right,
        y1: py(v),
        y2: py(v),
      }),
    );
    parts.push(
      svg(
        'text',
        { class: 'tick', x: PLOT.left - 6, y: py(v) + 3.5, 'text-anchor': 'end' },
        Number.isInteger(v) ? v : v.toFixed(1),
      ),
    );
  }
  parts.push(svg('text', { class: 'tick', x: PLOT.left, y: PLOT.height - 4 }, 'an hour ago'));
  parts.push(
    svg('text', { class: 'tick', x: PLOT.right, y: PLOT.height - 4, 'text-anchor': 'end' }, 'now'),
  );
  parts.push(
    svg('polyline', {
      class: 'series',
      points: trend.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    }),
  );

  const shown = trend.hover ?? trend.points[trend.points.length - 1];
  if (trend.hover)
    parts.push(
      svg('line', { class: 'cross', x1: shown.x, x2: shown.x, y1: PLOT.top, y2: PLOT.bottom }),
    );
  parts.push(svg('circle', { class: 'dot', cx: shown.x, cy: shown.y, r: 4 }));
  trend.plot.replaceChildren(...parts);
  trend.value.textContent = trend.hover
    ? `${trend.show(shown.v)} at ${new Date(shown.t).toLocaleTimeString()}`
    : `${trend.show(shown.v)} now`;
}

// ---- pieces the sections share -------------------------------------------------------

// Each section builds its fixed parts once in `enter` (forms keep what is typed
// in them), and `draw` fills the parts that follow the server. `draw` runs only
// when what `fetch` returned has changed, so a button is never replaced under
// the pointer.
let parts = {};

/** A white box. */
const card = (attrs, ...children) =>
  el('section', { ...attrs, class: `card ${attrs?.class ?? ''}`.trim() }, ...children);

/** True when this is not what was last drawn under that name: lists are rebuilt only when they changed. */
function changed(name, data) {
  const text = JSON.stringify(data);
  if (parts[`${name}Text`] === text) return false;
  parts[`${name}Text`] = text;
  return true;
}

/** Draws the open section again from what it last fetched: for filters and tabs, which ask the server nothing. */
const redraw = () => state.lastData !== null && sections[state.section].draw(state.lastData);

/** A row of filters, one pressed. `options` is [[value, label], ...]. */
function chips(label, options, chosen, choose) {
  return el(
    'div',
    { class: 'chips', role: 'group', 'aria-label': label },
    ...options.map(([value, text]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'chip',
          'aria-pressed': String(value === chosen),
          onclick: () => choose(value),
        },
        text,
      ),
    ),
  );
}

/** Tabs, one selected. `kind` is 'tabs' for a row with an underline, or 'seg' for a few choices side by side. */
function tabs(label, options, chosen, choose, kind = 'tabs') {
  return el(
    'div',
    { class: kind, role: 'tablist', 'aria-label': label },
    ...options.map(([value, text]) =>
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(value === chosen),
          onclick: () => choose(value),
        },
        text,
      ),
    ),
  );
}

/** A box to type a filter into; `onText` is given what was typed, trimmed and in lower case. */
function searchBox(label, value, onText) {
  const input = el('input', {
    type: 'search',
    class: 'search',
    placeholder: label,
    'aria-label': label,
    value,
    oninput: () => onText(input.value.trim().toLowerCase()),
  });
  return input;
}

/** A thin bar, filled as far as `value` is of `max`. */
function bar(value, max, kind = '') {
  const fill = el('span', { class: `bar-fill ${kind}`.trim() });
  fill.style.width = `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%`;
  return el('span', { class: 'bar', 'aria-hidden': 'true' }, fill);
}

function wideBar(value, max, kind) {
  const meter = bar(value, max, kind);
  meter.classList.add('wide');
  return meter;
}

/** Numbers for a strip: [[name, value, note], ...] becomes what goes inside a dl. */
const stats = (rows) =>
  rows.map(([name, value, note]) =>
    el(
      'div',
      { class: 'stat' },
      el('dt', null, name),
      el(
        'dd',
        { class: typeof value === 'string' && value.length > 14 ? 'small' : false },
        value,
        note && el('small', null, note),
      ),
    ),
  );

/** What an event or an admin action carried, as "name: value" pairs. */
const spell = (data) =>
  Object.entries(data ?? {})
    .map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? JSON.stringify(v) : v}`)
    .join(', ');

/** A measured time as people read it: 580.87 is 581 ms, 9.012 is 9.01 ms. */
const msWords = (n) => {
  const value = Number(n);
  if (!Number.isFinite(value)) return '';
  const places = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(places)} ms`;
};

/**
 * What an event says, in words: the ones seen most told plainly, the rest as their fields without
 * the clutter (the time, already beside it; empty lists; long fractions). The whole of what it
 * carried is the line's tooltip.
 */
function eventWords(e) {
  const d = e.data ?? {};
  const known = {
    'server.stall': () =>
      `The server was held ${msWords(d.ms)}${
        d.label && d.label !== 'unknown' ? ` by ${d.label}` : ', with nothing measured running'
      }${d.repeats ? `, and ${plural(d.repeats, 'time', 'times')} more this minute` : ''}`,
    'server.slow-tick': () => {
      const most = Array.isArray(d.within)
        ? d.within
            .slice(0, 2)
            .map((w) => `${w.label} ${msWords(w.ms)}`)
            .join(', ')
        : '';
      return `A tick took ${msWords(d.ms)}${most ? `; most of it ${most}` : ''}`;
    },
    'server.slow-call': () => `${d.label ?? 'A call'} took ${msWords(d.ms)} of its own`,
    log: () =>
      `${d.level === 'warn' ? 'Warning: ' : d.level === 'error' ? 'Error: ' : ''}${d.message ?? ''}`,
    'server.started': () => `Started${d.name ? ` as ${d.name}` : ''}`,
    'login-service.connected': () => `Joined the login service at ${d.url}`,
    'scripts.loaded': () =>
      `Scripts read: ${[
        plural(d.systems ?? 0, 'system', 'systems'),
        plural(d.creatures ?? 0, 'creature', 'creatures'),
        plural(d.items ?? 0, 'item', 'items'),
        plural(d.spells ?? 0, 'spell', 'spells'),
        plural(d.skills ?? 0, 'skill', 'skills'),
      ].join(', ')}${d.failed ? `; ${d.failed} failed` : ''}`,
  };
  if (known[e.type]) return known[e.type]();
  return Object.entries(d)
    .filter(
      ([k, v]) => k !== 'time' && k !== 'shard' && v != null && !(Array.isArray(v) && !v.length),
    )
    .map(([k, v]) => {
      if (Array.isArray(v)) return `${k}: ${v.length}`;
      if (typeof v === 'object') return `${k}: …`;
      if (typeof v === 'number' && !Number.isInteger(v))
        return `${k}: ${Math.round(v * 100) / 100}`;
      return `${k}: ${v}`;
    })
    .join(', ');
}

const eventRows = (events) =>
  events.map((e) =>
    el(
      'div',
      { class: 'event', title: spell(e.data) },
      el('time', null, new Date(e.time).toLocaleTimeString()),
      el('strong', null, e.type),
      el(
        'span',
        null,
        e.data?.shard && state.service ? el('span', { class: 'tag' }, e.data.shard) : null,
        eventWords(e),
      ),
    ),
  );

const ago = (iso) =>
  `${duration(Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)))} ago`;
const hex = (n) => `0x${n.toString(16)}`;
/** A weapon special move as people say it: "ParalyzingBlow" is Paralyzing Blow. */
const moveName = (move) => move.replace(/([a-z])([A-Z])/g, '$1 $2');
const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Puts the one map into a section's slot and shows it. */
function placeMap(slot) {
  slot.append($('map-card'));
  $('map-card').hidden = false;
}

/** What the World tool being filled in would reach, for the map to outline; null when there is nothing to show. */
function worldPreview() {
  if (state.section !== 'world') return null;
  const inputs = parts.toolForms?.[state.worldTool]?.inputs;
  if (!inputs?.range || inputs.x.value === '' || inputs.y.value === '' || inputs.range.value === '')
    return null;
  const [x, y, range] = [inputs.x, inputs.y, inputs.range].map((input) => Number(input.value));
  return Number.isFinite(x + y + range) && range >= 0 ? { x, y, range } : null;
}

/** A spot was picked on the map: says so, and starts the World tools from it. */
function showPick() {
  const { x, y } = state.pick;
  $('picked').textContent = `Picked ${x}, ${y}`;
  $('picked').hidden = false;
  for (const form of Object.values(parts.toolForms ?? {})) {
    // The world's systems' forms ask for no spot.
    if (!form.inputs?.x || !form.inputs?.y) continue;
    form.inputs.x.value = x;
    form.inputs.y.value = y;
  }
  spawnerPickLine();
  drawMap();
}

// ---- players, as the Overview and the Players section both list them -----------------

const PLAYER_FILTERS = [
  ['all', 'All', () => true],
  ['staff', 'Staff', (p) => Boolean(p.staff)],
  ['dead', 'Dead', (p) => p.dead],
  ['hurt', 'Hurt', (p) => !p.dead && p.hits < p.hitsMax],
];

function shownPlayers(players) {
  const wanted = PLAYER_FILTERS.find(([key]) => key === state.playerFilter)[2];
  const text = state.playerSearch;
  return players.filter(
    (p) =>
      wanted(p) && (!text || `${p.name} ${p.account} ${p.address}`.toLowerCase().includes(text)),
  );
}

const playerChips = (players) =>
  chips(
    'Filter players',
    PLAYER_FILTERS.map(([key, label, test]) => [key, `${label} ${players.filter(test).length}`]),
    state.playerFilter,
    (key) => {
      state.playerFilter = key;
      redraw();
    },
  );

function playersTable(players, emptyText) {
  const message = async (p) => {
    const answer = await ask({
      title: `Message ${p.name}`,
      text: 'Only this player sees it, as a system message.',
      fields: [{ name: 'text', label: 'Message' }],
      ok: 'Send',
    });
    if (answer) act('/api/players/message', { serial: p.serial, text: answer.text });
  };
  return table(
    ['Character', 'Account', 'Position', 'Health', 'Address', ''],
    players.map((p) =>
      el(
        'tr',
        null,
        el(
          'td',
          null,
          button(p.name, () => openCharacter(p.serial), 'link'),
          p.staff && tag('staff', 'info'),
          p.dead && tag('dead', true),
          p.lingering && tag('lingering'),
        ),
        el('td', null, p.account),
        el('td', null, mapLink(p.x, p.y, p.map)),
        el(
          'td',
          null,
          el(
            'span',
            { class: 'health' },
            bar(p.hits, p.hitsMax, p.hits * 2 < p.hitsMax ? 'low' : ''),
            `${p.hits} of ${p.hitsMax}`,
          ),
        ),
        el(
          'td',
          { class: 'mono' },
          p.lingering ? 'connection closed' : p.address,
          // Encryption keeps the password from being read on the way; without it, it is sent as it is.
          !p.lingering && p.encryption && ' ',
          !p.lingering &&
            p.encryption &&
            (p.encryption === 'none' ? tag('not encrypted', 'warn') : tag('encrypted', 'good')),
        ),
        el(
          'td',
          { class: 'act' },
          // One whose connection has closed lingers in the world a while unless somewhere safe: staff may take them out of it at once.
          p.lingering
            ? button(
                'Remove from world',
                () =>
                  act(
                    '/api/players/kick',
                    { serial: p.serial },
                    {
                      title: `Take ${p.name} out of the world?`,
                      text: 'Their connection has closed and they are lingering in the world. They leave it now, saved where they stand.',
                      ok: 'Remove',
                    },
                  ),
                'danger',
              )
            : [
                button('Message', () => message(p)),
                button(
                  'Disconnect',
                  () =>
                    act(
                      '/api/players/kick',
                      { serial: p.serial },
                      {
                        title: `Disconnect ${p.name}?`,
                        text: 'They can log straight back in, and their character lingers in the world a while unless they are somewhere safe. To keep someone out, ban their account.',
                        ok: 'Disconnect',
                      },
                    ),
                  'danger',
                ),
              ],
        ),
      ),
    ),
    emptyText,
  );
}

const noPlayers = (players) =>
  players.length === 0 ? 'Nobody is online.' : 'Nobody online matches that.';

// ---- decorating: the game's pictures, and clicks in the game ---------------------------
//
// This part of the panel only exists inside the UOJS staff tool, which reads
// the game's own data files and hands them to the page as `window.uojsTool`.
// A browser has no way to those files, so there the section is not offered.
// Everything that changes the world is still asked of the server, as always.

const TILE = { w: 72, h: 86 };
const HUE_CELL = 12;
const HUE_COLUMNS = 60;
// tiledata flags worth a word to someone decorating.
const FLAG_WORDS = [
  [0x40, 'blocks the way'],
  [0x200, 'can be walked on'],
  [0x10, 'wall'],
  [0x10000000, 'roof'],
  [0x20000000, 'door'],
  [0x1000, 'window'],
  [0x200000, 'container'],
  [0x800000, 'gives light'],
  [0x80, 'water'],
  [0x800, 'stacks'],
];

const kept = (key, otherwise) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? otherwise;
  } catch {
    return otherwise;
  }
};

/** What is chosen on the Decorate section. It outlives leaving the section, so coming back finds it as it was. */
const deco = {
  /** The game's graphics and hues, from the tool; null when it could not read them. */
  art: null,
  lower: [],
  graphic: 0,
  hue: 0,
  /** Which chip: 0 all, 1 favourites, 2 recent, then the kinds. */
  chip: 0,
  group: true,
  odd: false,
  search: '',
  /** A group of look-alikes opened out, and what it is called. */
  run: null,
  runName: '',
  /** What is on show: graphic numbers, how many each stands for, and the members of each group by its first. */
  ids: [],
  counts: null,
  runs: new Map(),
  showing: 'graphics',
  fixed: true,
  keep: false,
  raise: 0,
  step: 1,
  /** The item in the world being worked on, and how to take back the last thing placed. */
  thing: 0,
  undo: null,
  favourites: kept('uojs.favourites', []),
  recent: kept('uojs.recent', []),
  pictures: new Map(),
  wanted: new Set(),
};

const shadeColour = (c) =>
  `rgb(${Math.round((((c >> 10) & 31) * 255) / 31)}, ${Math.round((((c >> 5) & 31) * 255) / 31)}, ${Math.round(((c & 31) * 255) / 31)})`;
const hueCount = () => (deco.art ? deco.art.hueNames.length : 3000);
const called = (id) => (deco.art?.names[id] || 'unnamed').replaceAll('_', ' ');
const exists = (id) => !deco.art || deco.lengths.has(id);

/** Asks the tool, once, for what it knows of the game's graphics and hues. */
async function loadArt() {
  if (!state.tool) return;
  try {
    const art = await state.tool.artIndex();
    if (!art) return;
    deco.art = art;
    deco.lower = art.names.map((name) => name.toLowerCase());
    deco.lengths = new Set(art.drawable);
  } catch {
    // Without the pictures the section still works, by number.
  }
}

/** Draws a picture in the middle of a canvas: at its own size if it fits, made smaller if not, never larger. */
function drawFit(canvas, picture) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!picture) return;
  const scale = Math.min(1, canvas.width / picture.width, canvas.height / picture.height);
  const w = Math.max(1, Math.round(picture.width * scale));
  const h = Math.max(1, Math.round(picture.height * scale));
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(
    picture,
    Math.round((canvas.width - w) / 2),
    Math.round((canvas.height - h) / 2),
    w,
    h,
  );
}

/**
 * The picture of a graphic in a hue if it is already here; if not, it is
 * asked for with whatever else is wanted at the moment, and `then` runs when
 * they have come.
 */
function pictureOf(id, hue, then) {
  const key = `${id}:${hue}`;
  if (deco.pictures.has(key)) return deco.pictures.get(key);
  if (!state.tool || !deco.art) return null;
  if (deco.wanted.size === 0) {
    queueMicrotask(async () => {
      const asked = [...deco.wanted].map((k) => k.split(':').map(Number));
      deco.wanted.clear();
      // Only so many are kept; when there are too many they are let go and fetched again as they are wanted.
      if (deco.pictures.size > 4000) deco.pictures.clear();
      for (const wantedHue of new Set(asked.map(([, h]) => h))) {
        const ids = asked.filter(([, h]) => h === wantedHue).map(([i]) => i);
        const got = await state.tool.artItems(ids, wantedHue).catch(() => []);
        await Promise.all(
          ids.map(async (wantedId, i) => {
            const p = got[i];
            deco.pictures.set(
              `${wantedId}:${wantedHue}`,
              p
                ? await createImageBitmap(
                    new ImageData(new Uint8ClampedArray(p.pixels), p.width, p.height),
                  )
                : null,
            );
          }),
        );
      }
      then();
    });
  }
  deco.wanted.add(key);
  return undefined;
}

/** A small picture of a graphic, where the tool has the game's pictures; nothing in a browser. Drawn when the picture has come. */
function thumbnail(id) {
  if (!state.tool || !deco.art) return false;
  const canvas = el('canvas', { class: 'thumb', width: 44, height: 44, 'aria-hidden': 'true' });
  const picture = pictureOf(id, 0, () => drawFit(canvas, deco.pictures.get(`${id}:0`)));
  if (picture) drawFit(canvas, picture);
  return canvas;
}

/**
 * Works out which pictures are on show: the kind chosen (or the favourites,
 * or what was last placed), without what nobody decorates with, narrowed by
 * the words typed; then, unless a group is opened out, neighbours with the
 * same name are shown as one.
 */
function rebuildArt() {
  const art = deco.art;
  if (!art) return;
  const typed = deco.search.trim().toLowerCase();
  const words = /^(0x[0-9a-f]+|\d+)$/.test(typed) ? [] : typed.split(/\s+/).filter(Boolean);
  // Your own lists are shown as they are: in your order, and each graphic by itself.
  const mine = !deco.run && (deco.chip === 1 || deco.chip === 2);
  let all;
  if (deco.run) all = deco.run;
  else if (deco.chip === 1) all = deco.favourites.filter(exists);
  else if (deco.chip === 2) all = deco.recent.filter(exists);
  else {
    all = Array.from(art.drawable);
    if (deco.chip >= 3) all = all.filter((id) => art.kindOf[id] === deco.chip - 3);
    if (!deco.odd) all = all.filter((id) => !art.odd[id]);
  }
  if (words.length > 0)
    all = all.filter((id) => words.every((word) => deco.lower[id].includes(word)));

  deco.runs.clear();
  deco.ids = all;
  deco.counts = null;
  if (deco.group && !deco.run && !mine) {
    const firsts = [];
    const sizes = [];
    for (let i = 0; i < all.length;) {
      const name = deco.lower[all[i]];
      let end = i + 1;
      // The same name, and next to each other in the game's numbering: turns and halves of one thing.
      while (
        name !== '' &&
        end < all.length &&
        all[end] - all[end - 1] <= 2 &&
        deco.lower[all[end]] === name
      )
        end++;
      firsts.push(all[i]);
      sizes.push(end - i);
      if (end - i > 1) deco.runs.set(all[i], all.slice(i, end));
      i = end;
    }
    deco.ids = firsts;
    deco.counts = sizes;
  }
  const n = all.length;
  deco.countText =
    n === 0
      ? deco.chip === 1
        ? 'Nothing starred yet'
        : deco.chip === 2
          ? 'Nothing placed yet'
          : 'Nothing matches'
      : `${n.toLocaleString()} ${n === 1 ? 'graphic' : 'graphics'}${deco.counts && deco.ids.length !== n ? `, shown as ${deco.ids.length.toLocaleString()}` : ''}`;
}

/** Chooses a graphic and brings its picture into view, wherever it is: under All, inside its group, among the unnamed. */
function revealGraphic(id) {
  deco.graphic = id;
  if (deco.art && exists(id)) {
    deco.run = null;
    deco.chip = 0;
    if (deco.art.odd[id]) deco.odd = true;
    rebuildArt();
    if (!deco.ids.includes(id)) {
      const run = [...deco.runs.values()].find((members) => members.includes(id));
      if (run) {
        deco.run = run;
        deco.runName = called(run[0]);
        rebuildArt();
      }
    }
  }
  drawDecorate(true);
}

function remember(key, list, id, most) {
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  list.unshift(id);
  list.length = Math.min(list.length, most);
  localStorage.setItem(key, JSON.stringify(list));
}

/**
 * Hands your character a targeting cursor in the game and waits for what you
 * click: someone, something, or a spot. Null when nothing was picked, with the
 * reason already said.
 */
async function pickInGame(prompt) {
  const session = worldSession();
  notice(`${prompt} Escape in the game cancels.`, false, true);
  try {
    const { picked } = await api('/api/staff/target', {});
    if (session !== worldSession()) return null;
    $('notice').hidden = true;
    return picked;
  } catch (problem) {
    if (session !== worldSession()) return null;
    if (problem instanceof SignedOut) void showSignIn();
    else
      notice(
        problem.status === 499 ? 'Nothing was picked.' : problem.message,
        problem.status !== 499,
      );
    return null;
  }
}

const haveGraphic = () => deco.graphic > 0 || (notice('Choose a graphic first.', true), false);
const levelled = (z) => Math.max(-128, Math.min(127, z + deco.raise));

async function placeAt({ x, y, z, map }) {
  if (!Number.isInteger(map)) return notice('Could not tell which facet to place on.', true);
  const session = worldSession();
  const graphic = deco.graphic;
  const made = await act('/api/items/create', {
    itemId: graphic,
    hue: deco.hue,
    x,
    y,
    map,
    fixed: deco.fixed,
    ...(z === undefined ? {} : { z: levelled(z) }),
  });
  if (!made || session !== worldSession()) return false;
  remember('uojs.recent', deco.recent, graphic, 48);
  const serial = made.serials?.[0];
  if (serial) {
    // What was just placed is the thing now worked on, so it can be nudged into place straight away.
    deco.thing = serial;
    deco.undo = worldUndo(session, `Undo placing ${called(graphic)}`, '/api/items/delete', {
      serial,
    });
  }
  await refresh(true);
  return true;
}

async function placeByClick() {
  const session = worldSession();
  if (!haveGraphic()) return;
  do {
    const picked = await pickInGame('Now click where to put it, in the game.');
    if (!picked || session !== worldSession()) return;
    if (picked.x === undefined)
      return notice(
        'That is not somewhere in the world. Click the ground, or something on it.',
        true,
      );
    if (!(await placeAt(picked))) return;
    // Kept placing, the game is asked for the next spot as soon as this one is done; Escape ends it.
  } while (session === worldSession() && deco.keep && state.section === 'decorate');
}

async function placeAtFeet() {
  const session = worldSession();
  if (!haveGraphic()) return;
  const you = await api('/api/staff/you').catch(() => ({ online: false }));
  if (session !== worldSession()) return;
  if (!you.online)
    return notice(
      'Log a character of this account in to the game first: it goes where they stand.',
      true,
    );
  await placeAt(you);
}

async function fillByClicks() {
  const session = worldSession();
  if (!haveGraphic()) return;
  const first = await pickInGame('Now click one corner of the area, in the game.');
  if (!first || session !== worldSession()) return;
  const second =
    first.x === undefined ? null : await pickInGame('Now click the opposite corner, in the game.');
  if (!second || session !== worldSession()) return;
  if (second.x === undefined)
    return notice('That is not somewhere in the world. Click the ground.', true);
  if (!Number.isInteger(first.map) || first.map !== second.map)
    return notice('Choose both corners on the same facet.', true);
  const graphic = deco.graphic;
  // Laid level, at the height of the first corner: a floor does not follow the hills.
  const made = await act('/api/items/fill', {
    itemId: graphic,
    hue: deco.hue,
    x: first.x,
    y: first.y,
    x2: second.x,
    y2: second.y,
    map: first.map,
    fixed: deco.fixed,
    ...(first.z === undefined ? {} : { z: levelled(first.z) }),
  });
  if (!made || session !== worldSession()) return;
  remember('uojs.recent', deco.recent, graphic, 48);
  deco.undo = worldUndo(
    session,
    `Undo laying ${made.serials.length} of ${called(graphic)}`,
    '/api/items/delete',
    { serials: made.serials },
  );
  await refresh(true);
}

async function pickThing() {
  const session = worldSession();
  const picked = await pickInGame('Now click the thing to work on, in the game.');
  if (!picked || session !== worldSession()) return;
  if (picked.kind !== 'item')
    return notice('That is not an item. Click something lying in the world.', true);
  deco.thing = picked.serial;
  await refresh(true);
}

/** Fills in the parts of the Decorate section that follow what is chosen. `scroll` brings the chosen picture into view. */
function drawDecorate(scroll = false) {
  if (state.section !== 'decorate' || !parts.grid) return;
  const art = deco.art;
  const id = deco.graphic;
  parts.count.textContent = deco.showing === 'graphics' ? (deco.countText ?? '') : '';
  parts.back.hidden = !deco.run || deco.showing !== 'graphics';
  parts.back.textContent = deco.run ? `Back from ${deco.runName} (${deco.run.length})` : '';
  for (const node of parts.onlyGraphics) node.hidden = deco.showing !== 'graphics';
  parts.hues.hidden = deco.showing !== 'hues';
  for (const [i, chip] of [...parts.chips.children].entries())
    chip.setAttribute('aria-pressed', String(i === deco.chip));

  // What is chosen, as it will look.
  parts.name.textContent =
    id > 0 ? `${called(id)}   0x${id.toString(16)} (${id})` : 'Nothing chosen yet';
  const words =
    art && id > 0
      ? [
          ...FLAG_WORDS.filter(([flag]) => (art.flags[id] & flag) !== 0).map(([, word]) => word),
          ...(art.heights[id] > 0 ? [`${art.heights[id]} high`] : []),
        ].join(', ')
      : '';
  parts.words.textContent =
    id <= 0
      ? art
        ? 'Click a picture, or type part of its name.'
        : 'Type a graphic number.'
      : art && !exists(id)
        ? 'The game has no picture for this number.'
        : words
          ? `${words[0].toUpperCase()}${words.slice(1)}.`
          : 'Nothing special about it.';
  if (document.activeElement !== parts.hueNumber) parts.hueNumber.value = deco.hue;
  parts.hueName.textContent =
    deco.hue === 0 ? 'Its own colours' : (art?.hueNames[deco.hue - 1] ?? '');
  parts.star.disabled = id <= 0;
  parts.star.textContent = deco.favourites.includes(id)
    ? 'Remove from favourites'
    : 'Add to favourites';
  drawFit(parts.preview, id > 0 ? pictureOf(id, deco.hue, () => drawDecorate()) : null);
  const strip = parts.shades.getContext('2d');
  for (let i = 0; i < 32; i++) {
    strip.fillStyle =
      art && deco.hue > 0
        ? shadeColour(art.hueShades[(deco.hue - 1) * 32 + i])
        : `rgb(${i * 8}, ${i * 8}, ${i * 8})`;
    strip.fillRect(i * 8, 0, 8, 12);
  }
  parts.undo.hidden = !deco.undo;
  parts.undo.textContent = deco.undo?.text ?? '';
  drawGrid(scroll);
  drawHues();
}

/** The pictures, of which only those on show are ever made: there are tens of thousands. */
function drawGrid(scroll = false) {
  const grid = parts.grid;
  if (!grid || grid.hidden) return;
  if (!deco.art) {
    parts.sizer.replaceChildren(
      el(
        'p',
        { class: 'empty' },
        state.toolInfo?.artError ||
          'The game’s pictures are not available, so graphics are chosen by number here.',
        ' ',
        button('Choose the game folder', () => state.tool.leave(), 'link'),
      ),
    );
    return;
  }
  const columns = Math.max(1, Math.floor(grid.clientWidth / TILE.w));
  const rows = Math.ceil(deco.ids.length / columns);
  parts.sizer.style.height = `${Math.max(rows * TILE.h, 48)}px`;
  if (scroll) {
    const at = deco.ids.indexOf(deco.graphic);
    if (at >= 0) {
      const top = Math.floor(at / columns) * TILE.h;
      if (top < grid.scrollTop || top + TILE.h > grid.scrollTop + grid.clientHeight)
        grid.scrollTop = Math.max(0, top - TILE.h);
    }
  }
  const first = Math.floor(grid.scrollTop / TILE.h) * columns;
  const last = Math.min(
    deco.ids.length,
    (Math.ceil((grid.scrollTop + grid.clientHeight) / TILE.h) + 1) * columns,
  );
  const tiles = [];
  for (let i = first; i < last; i++) {
    const id = deco.ids[i];
    const count = deco.counts?.[i] ?? 1;
    const canvas = el('canvas', { width: 62, height: 54 });
    drawFit(
      canvas,
      pictureOf(id, deco.hue, () => drawGrid()),
    );
    const tile = el(
      'button',
      {
        type: 'button',
        class: 'art-tile',
        'aria-pressed': String(id === deco.graphic),
        title: `${called(id)} 0x${id.toString(16)}${count > 1 ? `: ${count} alike, click to open` : ''}`,
        onclick: () => {
          const members = count > 1 ? deco.runs.get(id) : undefined;
          // A tile that stands for several opens out into them; one that is itself is chosen.
          if (members) {
            deco.run = members;
            deco.runName = called(id);
            deco.graphic = members[0];
            rebuildArt();
            parts.grid.scrollTop = 0;
          } else deco.graphic = id;
          drawDecorate();
        },
      },
      canvas,
      el('span', null, `0x${id.toString(16)}`),
      count > 1 && el('b', null, `×${count}`),
    );
    tile.style.transform = `translate(${(i % columns) * TILE.w}px, ${Math.floor(i / columns) * TILE.h}px)`;
    tiles.push(tile);
  }
  parts.sizer.replaceChildren(
    ...(deco.ids.length === 0 ? [el('p', { class: 'empty' }, deco.countText)] : tiles),
  );
}

/** Every hue as a square of its colour; the first square is "no hue". */
function drawHues() {
  const canvas = parts.hueCanvas;
  if (!canvas || parts.hues.hidden) return;
  const count = hueCount() + 1;
  canvas.width = HUE_COLUMNS * HUE_CELL;
  canvas.height = Math.ceil(count / HUE_COLUMNS) * HUE_CELL;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < count; i++) {
    const x = (i % HUE_COLUMNS) * HUE_CELL;
    const y = Math.floor(i / HUE_COLUMNS) * HUE_CELL;
    ctx.clearRect(x, y, HUE_CELL, HUE_CELL);
    ctx.fillStyle =
      i === 0
        ? '#ffffff'
        : deco.art
          ? shadeColour(deco.art.hueShades[(i - 1) * 32 + 22])
          : '#c9ced6';
    ctx.fillRect(x + 1, y + 1, HUE_CELL - 2, HUE_CELL - 2);
    if (i === 0) {
      ctx.strokeStyle = '#b42318';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + HUE_CELL - 2);
      ctx.lineTo(x + HUE_CELL - 2, y + 2);
      ctx.stroke();
    }
    if (i === deco.hue) {
      // The ring round the chosen one is the page's ink, so it shows on either ground.
      ctx.strokeStyle =
        getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#18202b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, HUE_CELL - 2, HUE_CELL - 2);
      ctx.lineWidth = 1;
    }
  }
}

// ---- the sections -------------------------------------------------------------------

// ---- in the game: things done where your own character is, or to whoever you click ----
//
// These need a character of the signed-in account to be in the world. The
// server hands that character a targeting cursor for a click, and knows where
// they stand; this page only asks.

/** What is filled in on the In game section. It outlives leaving the section. */
const game = {
  places: kept('uojs.places', []),
  creature: '',
  count: 1,
  keep: false,
  range: 5,
  respawn: 5,
  itemQuery: '',
  item: null,
  amount: 1,
  clear: 5,
  undo: null,
};

/** Where your character stands, or null (with the reason said) when none is in the game. */
async function whereIAm() {
  const you = await api('/api/staff/you').catch(() => ({ online: false }));
  if (you.online) return you;
  notice(
    'Log a character of this account in to the game first: this is done where they stand.',
    true,
  );
  return null;
}

/** A click on a player's character in the game, for something that is done to a person. */
async function pickPerson(doing) {
  const picked = await pickInGame(`Now click the person to ${doing}, in the game.`);
  if (!picked) return null;
  if (picked.kind !== 'mobile')
    return (notice('That is not a person. Click a player’s character.', true), null);
  if (!picked.character)
    return (
      notice(`${picked.name || 'That'} is a creature, not a player’s character.`, true),
      null
    );
  return picked;
}

/** A click on a spot in the game: the ground, or wherever the thing clicked is. */
async function pickSpot(doing) {
  const picked = await pickInGame(`Now click where to ${doing}, in the game.`);
  if (!picked) return null;
  if (picked.x === undefined)
    return (notice('That is not somewhere in the world. Click the ground.', true), null);
  return picked;
}

/** A button that stays lit while what it started is still waiting on a click in the game. */
function clicker(label, title, run, kind = 'quiet') {
  const made = el(
    'button',
    {
      type: 'button',
      class: kind,
      title,
      onclick: async () => {
        made.setAttribute('aria-pressed', 'true');
        try {
          await run();
        } finally {
          made.removeAttribute('aria-pressed');
        }
      },
    },
    label,
  );
  return made;
}

/** Takes you to a spot: on a map, if said, else Felucca. */
const goToSpot = async (x, y, map) => {
  const you = await whereIAm();
  return you ? act('/api/characters/move', { serial: you.serial, map, x, y }) : false;
};
/** The new guild system's ranks, from Samurai Empire on (guilds-se.ts), by number. */
const GUILD_RANKS = ['Ronin', 'Member', 'Emissary', 'Warlord', 'Guild Leader'];

const bringHere = async (serial) => {
  const you = await whereIAm();
  return you ? act('/api/characters/move', { serial, map: you.map, x: you.x, y: you.y }) : false;
};

// ---- the help menu's page queue and the chat window, on the Players page ----------------

const PAGE_KINDS = {
  bug: 'Bug',
  stuck: 'Stuck',
  account: 'Account',
  question: 'Question',
  suggestion: 'Suggestion',
  other: 'Other',
  verbal: 'Verbal harassment',
  physical: 'Physical harassment',
};

/** Answers a page's sender: in your own words, or with a predefined response. */
async function answerPage(page) {
  const predefined = state.predefined ?? [];
  const answer = await ask({
    title: `Answer ${page.senderName}`,
    text: page.online
      ? 'They see it in the game, in a Message window.'
      : 'They are not in the game: it waits for them, seven days at most.',
    fields: [
      ...(predefined.length > 0
        ? [
            {
              name: 'predefined',
              label: 'Or a predefined response',
              options: [
                { value: '', label: 'My own words' },
                ...predefined.map((p, i) => ({ value: String(i), label: p.title })),
              ],
              value: '',
            },
          ]
        : []),
      { name: 'text', label: 'Your answer', multiline: true, optional: predefined.length > 0 },
    ],
    ok: 'Send',
  });
  if (!answer) return;
  if (answer.predefined)
    await act('/api/pages/answer', { id: page.id, predefined: Number(answer.predefined) });
  else await act('/api/pages/answer', { id: page.id, text: answer.text });
}

/** Takes your character to a page's sender, or to where it was sent from. */
async function goToPage(page, to) {
  const you = await whereIAm();
  if (you) await act('/api/pages/goto', { id: page.id, serial: you.serial, to });
}

function showSpeechLog(page) {
  const lines = page.speechLog ?? [];
  ask({
    title: `What ${page.senderName} heard`,
    text:
      lines.length === 0
        ? 'Nothing was heard.'
        : lines.map((l) => `${l.at.slice(11, 19)} ${l.name}: ${l.text}`).join('\n'),
    ok: 'Close',
  });
}

/** The predefined responses staff answer pages with: one to a line, the title, a bar, then the message. */
async function editPredefined() {
  const now = (state.predefined ?? []).map((p) => `${p.title} | ${p.message}`).join('\n');
  const answer = await ask({
    title: 'Predefined responses',
    text: 'One to a line: its title, a bar ( | ), then what the player is told. They are offered in the game and here.',
    fields: [
      {
        name: 'list',
        label: 'Responses',
        multiline: true,
        optional: true,
        maxlength: 20000,
        value: now,
      },
    ],
    ok: 'Save',
  });
  if (!answer) return;
  const responses = answer.list
    .split('\n')
    .map((line) => line.split('|'))
    .filter((parts) => parts.length >= 2 && parts[0].trim())
    .map(([title, ...rest]) => ({ title: title.trim(), message: rest.join('|').trim() }));
  await act('/api/pages/predefined', { responses });
}

function drawPages(data) {
  if (!parts.pages) return;
  if (data === null)
    return parts.pages.replaceChildren(
      el('p', { class: 'empty' }, 'No script on this server offers the help menu.'),
    );
  const me = state.me.toLowerCase();
  parts.pages.replaceChildren(
    table(
      ['Sent', 'From', 'Kind', 'Message', 'Handled by', ''],
      data.pages.map((page) => {
        const mine =
          page.handler &&
          page.handler.serial === undefined &&
          page.handler.name.toLowerCase() === me;
        return el(
          'tr',
          null,
          el('td', null, new Date(page.sent).toLocaleTimeString()),
          el(
            'td',
            null,
            button(page.senderName, () => openCharacter(page.sender), 'link'),
            page.online ? tag('online', 'good') : tag('gone'),
          ),
          el('td', null, PAGE_KINDS[page.type] ?? page.type),
          el(
            'td',
            null,
            el('div', { class: 'prewrap' }, page.message),
            ...page.responses.map((r) => el('div', { class: 'muted small' }, `${r.by}: ${r.text}`)),
          ),
          el(
            'td',
            null,
            page.handler ? page.handler.name : el('span', { class: 'muted' }, 'Nobody'),
          ),
          el(
            'td',
            { class: 'act' },
            !page.handler && button('Handle', () => act('/api/pages/handle', { id: page.id })),
            mine && button('Handled', () => act('/api/pages/handled', { id: page.id })),
            mine && button('Abandon', () => act('/api/pages/abandon', { id: page.id })),
            button('Answer', () => answerPage(page)),
            page.online && button('Go to sender', () => goToPage(page, 'sender')),
            button('Go to where sent', () => goToPage(page, 'location')),
            page.speechLog && button('Speech log', () => showSpeechLog(page)),
            !page.handler &&
              button(
                'Delete',
                () =>
                  act(
                    '/api/pages/delete',
                    { id: page.id },
                    {
                      title: `Delete ${page.senderName}'s page?`,
                      text: 'It is taken from the queue unanswered.',
                      ok: 'Delete page',
                    },
                  ),
                'danger',
              ),
          ),
        );
      }),
      'Nobody is waiting for help.',
    ),
  );
}

function drawChat(data) {
  if (!parts.chat) return;
  if (data === null)
    return parts.chat.replaceChildren(
      el('p', { class: 'empty' }, 'No script on this server offers the chat window.'),
    );
  const fixed = ['Help', 'General', 'Trade', 'Looking For Group'];
  parts.chat.replaceChildren(
    ...[
      table(
        ['Channel', 'Who is in it', ''],
        data.channels.map((channel) =>
          el(
            'tr',
            null,
            el(
              'td',
              null,
              el('strong', null, channel.name),
              channel.always && !fixed.includes(channel.name) && tag('stays'),
            ),
            el(
              'td',
              null,
              channel.users.length === 0
                ? el('span', { class: 'muted' }, 'Nobody')
                : channel.users.map((u) =>
                    el(
                      'span',
                      null,
                      button(u.name, () => openCharacter(u.serial), 'link'),
                      ' ',
                      button(
                        'Put out',
                        () => act('/api/chat/kick', { serial: u.serial }),
                        'link small',
                      ),
                      ' ',
                    ),
                  ),
            ),
            el(
              'td',
              { class: 'act' },
              !fixed.includes(channel.name) &&
                button(
                  'Remove',
                  () =>
                    act(
                      '/api/chat/remove',
                      { name: channel.name },
                      {
                        title: `Remove ${channel.name}?`,
                        text: 'Whoever is in it is put out of it first.',
                        ok: 'Remove channel',
                      },
                    ),
                  'danger',
                ),
            ),
          ),
        ),
        'There are no channels.',
      ),
      data.idle.length > 0 &&
        el(
          'p',
          { class: 'card-foot' },
          `In the chat in no channel: ${data.idle.map((u) => u.name).join(', ')}`,
        ),
    ].filter(Boolean),
  );
}

// ---- account security, on the Accounts page ----------------------------------------------

/** A sum of gold as platinum and gold: a platinum is a billion (Time of Legends' account gold). */
function goldWords(amount) {
  const platinum = Math.floor(amount / 1_000_000_000);
  const gold = amount % 1_000_000_000;
  const n = (v) => v.toLocaleString('en-US');
  if (platinum > 0 && gold > 0) return `${n(platinum)} platinum and ${n(gold)} gold`;
  return platinum > 0 ? `${n(platinum)} platinum` : `${n(gold)} gold`;
}

/** From Time of Legends: an account's gold on this shard, set or changed by staff. */
async function accountGold(a) {
  const answer = await ask({
    title: `Gold of ${a.username}`,
    text: `Its currency account on this shard holds ${goldWords(a.gold ?? 0)}, shared by all its characters here. A platinum is a billion gold.`,
    fields: [
      {
        name: 'how',
        label: 'Do',
        options: [
          { value: 'add', label: 'Add gold (a negative number takes it away)' },
          { value: 'set', label: 'Set the gold it holds' },
        ],
        value: 'add',
      },
      { name: 'amount', label: 'Gold', value: '' },
    ],
    ok: 'Change',
  });
  if (!answer) return;
  const amount = Math.round(Number(String(answer.amount).replaceAll(',', '')));
  if (!Number.isFinite(amount)) return;
  return act(
    '/api/accounts/gold',
    answer.how === 'set'
      ? { account: a.username, gold: amount }
      : { account: a.username, add: amount },
  );
}

/** An account's kind on this shard: full, or Endless Journey's free account, whose limits only a world of Endless Journey or later heeds. */
async function accountKind(a) {
  const answer = await ask({
    title: `Kind of ${a.username}`,
    text: `A full account has everything. An Endless Journey account is Publish 99's free account: two characters made on the shard (it keeps any it has), a bank box of twenty things, no house, vendor, auction safe or guild of its own, public houses only, plain ore and wood, no Justice, nothing from champion spawns, no elections, a bulk order a day and no bribes, and from the later publishes no trade orders, no house barrels, no vendor search by name and the Help chat only. Only a world of Endless Journey or later heeds the limits; staff are never held to them. The kind is this shard's own.${a.lastSeen ? ` Last in the game here ${new Date(a.lastSeen).toLocaleString()}.` : ''}`,
    fields: [
      {
        name: 'kind',
        label: 'Kind',
        options: [
          { value: 'full', label: 'Full account' },
          { value: 'endless', label: 'Endless Journey account' },
        ],
        value: a.kind ?? 'full',
      },
    ],
    ok: 'Set',
  });
  if (!answer) return;
  return act('/api/accounts/kind', { account: a.username, kind: answer.kind });
}

/** An account's comments, tags, addresses and restrictions, and ways to add to them. */
async function accountNotes(a) {
  const lines = [
    ...(a.comments ?? []).map(
      (c, i) => `${i + 1}. ${c.by}, ${new Date(c.time).toLocaleDateString()}: ${c.text}`,
    ),
    a.comments?.length ? '' : 'No comments yet.',
    `Tags: ${(a.tags ?? []).map((t) => `${t.name} = ${t.value}`).join(', ') || 'none'}`,
    `Logged in from: ${(a.addresses ?? []).join(', ') || 'only this computer, or never'}${a.address ? ` (now ${a.address})` : ''}`,
    `Kept to: ${(a.restrictions ?? []).join(', ') || 'anywhere'}`,
  ];
  const answer = await ask({
    title: `Notes on ${a.username}`,
    text: lines.join('\n'),
    fields: [
      {
        name: 'what',
        label: 'Do',
        options: [
          { value: 'comment', label: 'Add a comment' },
          { value: 'uncomment', label: 'Remove a comment (by its number)' },
          { value: 'tag', label: 'Set a tag (name = value; no value removes it)' },
          {
            value: 'restrict',
            label: 'Keep to addresses (separated by commas; empty for anywhere)',
          },
          { value: 'block', label: 'Put an address it logged in from in the firewall' },
        ],
        value: 'comment',
      },
      { name: 'text', label: 'What', multiline: true, optional: true },
    ],
    ok: 'Do it',
  });
  if (!answer) return;
  const text = answer.text.trim();
  if (answer.what === 'comment') return act('/api/accounts/comment', { account: a.username, text });
  if (answer.what === 'uncomment')
    return act('/api/accounts/comment', {
      account: a.username,
      index: Math.round(Number(text)) - 1,
      text: '',
    });
  if (answer.what === 'tag') {
    const [name, ...value] = text.split('=');
    return act('/api/accounts/tag', {
      account: a.username,
      name: (name ?? '').trim(),
      value: value.join('=').trim(),
    });
  }
  if (answer.what === 'restrict')
    return act('/api/accounts/restrict', {
      account: a.username,
      addresses: text
        ? text
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    });
  return act('/api/firewall/add', {
    entry: text || (a.address ?? a.addresses?.at(-1) ?? ''),
    note: `account ${a.username}`,
  });
}

function drawSecurity(data) {
  if (!parts.security) return;
  if (data === null)
    return parts.security.replaceChildren(
      el('h2', null, 'Who may connect'),
      el('p', { class: 'muted' }, 'This server says nothing of its firewall.'),
    );
  const limits = data.limits;
  parts.security.replaceChildren(
    ...[
      el('h2', null, 'Who may connect'),
      el(
        'p',
        { class: 'muted' },
        `${limits.accountsPerAddress ? `${limits.accountsPerAddress} new ${limits.accountsPerAddress === 1 ? 'account' : 'accounts'}` : 'Any number of accounts'} and ${limits.connectionsPerAddress || 'any number of'} connections to an address; failed logins ${limits.throttleFailedLogins ? 'are' : 'are not'} slowed down. Changed in Settings, under Security.`,
      ),
      el('h3', null, 'Firewall'),
      data.firewall.length === 0
        ? el('p', { class: 'muted' }, 'Nobody is turned away.')
        : el(
            'ul',
            { class: 'plain' },
            ...data.firewall.map((f) =>
              el(
                'li',
                null,
                el('span', { class: 'mono' }, f.entry),
                ` by ${f.by}${f.note ? `: ${f.note}` : ''} `,
                button('Remove', () => act('/api/firewall/remove', { entry: f.entry }), 'link'),
              ),
            ),
          ),
      button(
        'Block an address',
        async () => {
          const answer = await ask({
            title: 'Block an address',
            text: 'An address, a block such as 10.0.0.0/8, or a pattern such as 192.168.* or 10.0.1-5.*. It is turned away as it connects, and whoever is in the game from it is put out.',
            fields: [
              { name: 'entry', label: 'Address', maxlength: 64 },
              { name: 'note', label: 'Why (optional)', optional: true },
            ],
            ok: 'Block',
          });
          if (answer) await act('/api/firewall/add', answer);
        },
        'quiet small',
      ),
      data.throttled.length > 0 && el('h3', null, 'Slowed down for failed logins'),
      data.throttled.length > 0 &&
        el(
          'ul',
          { class: 'plain' },
          ...data.throttled.map((t) =>
            el(
              'li',
              null,
              el('span', { class: 'mono' }, t.address),
              ` ${t.failures} failed${t.waitMs > 0 ? `, waits ${Math.ceil(t.waitMs / 1000)} s` : ''} `,
              button('Forgive', () => act('/api/security/forgive', { address: t.address }), 'link'),
            ),
          ),
        ),
      data.addresses.length > 0 && el('h3', null, 'Addresses accounts use'),
      data.addresses.length > 0 &&
        el(
          'ul',
          { class: 'plain' },
          ...data.addresses
            .slice(0, 30)
            .map((ad) =>
              el(
                'li',
                null,
                el('span', { class: 'mono' }, ad.address),
                ` made ${ad.made.join(', ') || 'none'}${ad.used.length ? `; used by ${ad.used.join(', ')}` : ''}`,
                ad.blocked && tag('blocked', true),
              ),
            ),
        ),
    ].filter(Boolean),
  );
}

/** The world's line on Mondain's Legacy's quests: how many are described, and who holds them. */
const mlQuestsSaid = (ml) =>
  ml
    ? ` Mondain's Legacy's quests: ${plural(ml.quests, 'quest', 'quests')} in ${plural(ml.chains, 'chain', 'chains')}, ${plural(ml.givers, 'giver', 'givers')}${ml.inWorld === undefined ? '' : ` (${ml.inWorld} standing in the world${ml.escorts ? `, ${plural(ml.escorts, 'escort', 'escorts')} among them, ${ml.escortsLed ?? 0} being led` : ''})`} and ${plural(ml.starters, 'starting item', 'starting items')}; ${ml.players.length === 0 ? 'nobody in the game holds one.' : `held now by ${ml.players.map((p) => `${p.name} (${p.quests.join(', ')})`).join(', ')}.`}`
    : '';

/** The world's line on New Haven: its skill trainers standing, and who is an apprentice, learning faster in their area or not. */
const newHavenSaid = (n) =>
  n && n.era
    ? ` New Haven: ${n.map === 'new haven' ? '' : "Trammel's map has the Haven of before, so none of it stands; "}${n.standing} of its ${n.trainers} skill trainers stand in the world; ${n.apprentices.length === 0 ? 'nobody in the game is an apprentice.' : `apprentices: ${n.apprentices.map((a) => `${a.name} (${a.quests.map((q) => `${q.skill}${q.inArea ? ', learning faster' : ''}`).join('; ')})`).join(', ')}.`}`
    : '';

/** The world's line on heritage: whether Darius and Nedrick stand in the world, and whose race window is open. */
const heritageSaid = (h) =>
  h
    ? ` Heritage: ${h.givers.length === 0 ? 'neither Darius nor Nedrick stands in the world' : `${h.givers.map((g) => `${g.kind} at ${g.x}, ${g.y}`).join('; ')}`}${h.pending.length > 0 ? `; ${plural(h.pending.length, 'player is', 'players are')} choosing their looks` : ''}.`
    : '';

/**
 * A character's Mondain's Legacy quests: a row for each quest held, its
 * objectives with their progress (which staff may set), and ways to finish,
 * resign or begin one; the chains they have begun; and the quests remembered
 * as done, each to be forgotten.
 */
function mlQuestsView(c) {
  const ml = c.mlQuests;
  const progressOf = (o) =>
    o.failed
      ? 'failed'
      : `${o.progress} of ${o.max}${o.seconds !== null ? ` (${duration(o.seconds)} left)` : ''}`;
  const setProgress = async (q, index, o) => {
    const answer = await ask({
      title: `${q.key}: objective ${index + 1}`,
      text: `${/^[aeiou]/.test(o.kind) ? 'An' : 'A'} ${o.kind} objective${o.kind === 'apprentice' ? ' (a skill raised to 50: 1 when it is)' : ''}. How far along it is, from 0 to ${o.max}; -1 fails it.`,
      fields: [{ name: 'progress', label: 'Progress', type: 'number', value: o.progress }],
      ok: 'Set',
    });
    if (answer)
      await act('/api/characters/ml-quest', {
        serial: c.serial,
        quest: q.key,
        action: 'set',
        objective: index,
        progress: Number(answer.progress),
      });
  };
  const start = async () => {
    const answer = await ask({
      title: `Give ${c.name} a quest`,
      text: 'They hold it at once, as if they had accepted it.',
      fields: [
        {
          name: 'quest',
          label: 'Quest',
          options: ml.quests.map((key) => ({ value: key, label: key })),
        },
      ],
      ok: 'Give it',
    });
    if (answer)
      await act('/api/characters/ml-quest', {
        serial: c.serial,
        quest: answer.quest,
        action: 'start',
      });
  };
  const held = table(
    ['Quest', 'Giver', 'Objectives', ''],
    ml.held.map((q) =>
      el(
        'tr',
        null,
        el(
          'td',
          null,
          q.key,
          q.title !== q.key && el('span', { class: 'muted' }, ` ${q.title}`),
          q.completed && ' ',
          q.completed && tag('done', 'good'),
          q.failed && ' ',
          q.failed && tag('failed', 'bad'),
        ),
        el('td', null, q.giver ?? el('span', { class: 'muted' }, 'none')),
        el(
          'td',
          null,
          ...q.objectives.flatMap((o, i) => [
            i > 0 && el('br'),
            `${o.kind}: `,
            button(progressOf(o), () => setProgress(q, i, o), 'link'),
          ]),
        ),
        el(
          'td',
          null,
          !q.completed &&
            button(
              'Complete',
              () =>
                act('/api/characters/ml-quest', {
                  serial: c.serial,
                  quest: q.key,
                  action: 'complete',
                }),
              'link',
            ),
          ' ',
          button(
            'Resign',
            () =>
              act(
                '/api/characters/ml-quest',
                { serial: c.serial, quest: q.key, action: 'resign' },
                {
                  title: `Resign ${c.name}'s "${q.key}"?`,
                  text: 'It goes as if they had resigned it: what was to be delivered goes, what they obtained is unmarked.',
                  ok: 'Resign it',
                },
              ),
            'link',
          ),
        ),
      ),
    ),
    'They hold no quest.',
  );
  const chains =
    ml.chains.length > 0 &&
    el(
      'p',
      null,
      'Chains begun: ',
      ...ml.chains.flatMap((one, i) => [
        i > 0 && ' · ',
        `${one.chain} (at ${one.quest}${one.giver ? `, from ${one.giver}` : ''}) `,
        button(
          'Forget',
          () =>
            act(
              '/api/characters/ml-chain',
              { serial: c.serial, chain: one.chain, remove: true },
              {
                title: `Forget ${c.name}'s "${one.chain}"?`,
                text: 'They may begin the chain afresh.',
                ok: 'Forget it',
              },
            ),
          'link',
        ),
      ]),
    );
  const waits =
    ml.waits.length > 0 &&
    el(
      'p',
      null,
      'Remembered as done: ',
      ...ml.waits.flatMap((one, i) => [
        i > 0 && ' · ',
        `${one.quest} (${one.once ? 'never again' : one.forever ? 'for good' : `until ${when(one.until)}`}) `,
        button(
          'Forget',
          () => act('/api/characters/ml-quest-wait', { serial: c.serial, quest: one.quest }),
          'link',
        ),
      ]),
      ' ',
      button(
        'Forget them all',
        () => act('/api/characters/ml-quest-wait', { serial: c.serial }),
        'link',
      ),
    );
  // Stygian Abyss's tiered quests: how many of each they have done, which opens the givers' later tiers.
  const setTier = async (quest, done) => {
    const answer = await ask({
      title: `${c.name}'s "${quest}"`,
      text: "How many times they have done it. Five of a giver's first tier open its second, ten of the second its third; 0 forgets it.",
      fields: [{ name: 'done', label: 'Times done', type: 'number', value: done }],
      ok: 'Set',
    });
    if (answer)
      await act('/api/characters/ml-quest-tier', {
        serial: c.serial,
        quest,
        done: Number(answer.done),
      });
  };
  const tierDone = new Map((ml.tiers ?? []).map((one) => [one.quest, one.done]));
  // A list that folds away, one quest a line: there are dozens of them, most never done.
  const tiered = ml.tieredQuests ?? [];
  const begun = tiered.filter((quest) => (tierDone.get(quest) ?? 0) > 0).length;
  const tiers =
    tiered.length > 0 &&
    el(
      'details',
      { class: 'fold-list' },
      el('summary', null, `Tiered quests: ${begun} of ${tiered.length} done at least once`),
      el(
        'ul',
        null,
        ...tiered.map((quest) =>
          el(
            'li',
            null,
            el('span', null, quest),
            el('span', { class: 'num' }, String(tierDone.get(quest) ?? 0)),
            button('Set', () => setTier(quest, tierDone.get(quest) ?? 0), 'link'),
          ),
        ),
      ),
    );
  return el(
    'div',
    null,
    held,
    chains,
    waits,
    tiers,
    ml.quests.length > 0 && button('Give a quest', start, 'link'),
  );
}

/** Rewrites what a character's paperdoll profile says (empty clears it). */
async function editProfile(c) {
  const answer = await ask({
    title: `${c.name}'s profile`,
    text: 'What their paperdoll scroll says, up to 511 characters. Leave it empty to clear it.',
    fields: [
      {
        name: 'text',
        label: 'Profile',
        multiline: true,
        optional: true,
        maxlength: 511,
        value: c.profile?.text ?? '',
      },
    ],
    ok: 'Save',
  });
  if (answer) await act('/api/characters/profile', { serial: c.serial, text: answer.text });
}

/** Gives a character an ethic, or changes its life force and history. */
async function editEthic(c) {
  const answer = await ask({
    title: `${c.name}'s ethic`,
    text: 'A Hero must be of the True Britannians or the Council of Mages, and no murderer; the Evil of Minax or the Shadowlords.',
    fields: [
      {
        name: 'ethic',
        label: 'Ethic',
        options: [
          { value: 'hero', label: 'Hero' },
          { value: 'evil', label: 'Evil' },
        ],
        value: c.ethic?.ethic ?? 'hero',
      },
      { name: 'power', label: 'Life force, 0 to 100', type: 'number', value: c.ethic?.power ?? 5 },
      { name: 'history', label: 'History', type: 'number', value: c.ethic?.history ?? 5 },
    ],
    ok: 'Save',
  });
  if (answer)
    await act('/api/characters/ethic', {
      serial: c.serial,
      ethic: answer.ethic,
      power: Math.round(Number(answer.power)),
      history: Math.round(Number(answer.history)),
    });
}

/** What a talisman does, in a few words: what it summons or lifts, its charges and recharging, its killer, protection, slayer and craft. */
function talismanSummary(t) {
  return (
    [
      t.summons && `summons ${t.summons}`,
      t.removes && `removes ${t.removes === 'damage' ? 'lasting damage' : `${t.removes}s`}`,
      t.charges !== null && `${t.charges} of ${t.maxCharges} charges`,
      t.rechargeSeconds > 0 &&
        (t.chargeTimeLeft > 0 ? `recharging, ${t.chargeTimeLeft} s left` : 'charged'),
      t.killer && `${t.killer.kind} killer +${t.killer.amount}%`,
      t.protection && `${t.protection.kind} protection ${t.protection.amount}%`,
      t.slayer && `${t.slayer} slayer`,
      t.success > 0 && `${t.craft} +${t.success}%`,
      t.exceptional > 0 && `${t.craft} exceptional +${t.exceptional}%`,
      t.bound && `bound to ${t.owner ?? 'its first wearer'}`,
    ]
      .filter(Boolean)
      .join(' · ') || 'a talisman'
  );
}

/**
 * A character's Community Collections: their points with each collection
 * (any set from here), and their reward titles, the one shown first, each to
 * be shown or taken away, and one to give.
 */
function collectionRows(c) {
  const col = c.collections;
  const held = col.points.filter((one) => one.points > 0);
  const setPoints = async () => {
    const answer = await ask({
      title: `Collection points for ${c.name}`,
      text: 'Their own points with a collection, which they spend on its rewards.',
      fields: [
        {
          name: 'collection',
          label: 'Collection',
          options: col.points.map((one) => ({ value: one.key, label: one.title })),
          value: col.points[0]?.key,
        },
        { name: 'points', label: 'Points', type: 'number', value: '0' },
      ],
      ok: 'Set',
    });
    if (answer)
      await act('/api/characters/collection-points', {
        serial: c.serial,
        collection: answer.collection,
        points: Number(answer.points),
      });
  };
  const giveTitle = async () => {
    const answer = await ask({
      title: `A reward title for ${c.name}`,
      text: "One of the collections' titles, by the client's number for it.",
      fields: [
        {
          name: 'title',
          label: 'Title',
          options: col.all
            .filter((one) => !col.titles.some((t) => t.title === one.title))
            .map((one) => ({
              value: String(one.title),
              label: `${one.title} (${one.collection})`,
            })),
        },
      ],
      ok: 'Give',
    });
    if (answer)
      await act('/api/characters/collection-title', {
        serial: c.serial,
        title: Number(answer.title),
      });
  };
  return [
    [
      'Collections',
      el(
        'span',
        null,
        held.length === 0
          ? el('span', { class: 'muted' }, 'No points ')
          : `${held.map((one) => `${one.title} ${one.points.toLocaleString()}`).join(' · ')} `,
        button('Set points', setPoints, 'link'),
      ),
    ],
    [
      'Reward titles',
      el(
        'span',
        null,
        col.titles.length === 0 ? el('span', { class: 'muted' }, 'None ') : '',
        ...col.titles.flatMap((one) => [
          `${one.title}${col.shown === one.title ? ' (shown)' : ''} `,
          col.shown !== one.title &&
            button(
              'Show',
              () =>
                act('/api/characters/collection-title', {
                  serial: c.serial,
                  title: one.title,
                  show: true,
                }),
              'link',
            ),
          ' ',
          button(
            'Take away',
            () =>
              act('/api/characters/collection-title', {
                serial: c.serial,
                title: one.title,
                remove: true,
              }),
            'link',
          ),
          ' · ',
        ]),
        col.shown !== null &&
          button(
            'Show none',
            () =>
              act('/api/characters/collection-title', {
                serial: c.serial,
                title: null,
                show: true,
              }),
            'link',
          ),
        ' ',
        button('Give a title', giveTitle, 'link'),
      ),
    ],
  ];
}

/** Gives a character one of Mondain's Legacy's minor artifacts, chosen or at random. */
async function giveMlArtifact(c) {
  let artifacts = [];
  try {
    artifacts = (await api('/api/world')).mlArtifacts?.artifacts ?? [];
  } catch (problem) {
    return void notice(problem.message, true);
  }
  const answer = await ask({
    title: `A minor artifact for ${c.name}`,
    text: 'It goes in their pack, or their bank box if that is full, or at their feet.',
    fields: [
      {
        name: 'artifact',
        label: 'Artifact',
        options: [
          { value: 'random', label: 'One at random' },
          ...artifacts.map((one) => ({
            value: one.key,
            label: `${one.key}${one.elfOnly ? ' (elves only)' : ''}`,
          })),
        ],
        value: 'random',
      },
    ],
    ok: 'Give',
  });
  if (answer)
    await act('/api/characters/ml-artifact', {
      serial: c.serial,
      ...(answer.artifact !== 'random' ? { artifact: answer.artifact } : {}),
    });
}

/** Gives a character one of the virtue artifacts, chosen or at random. */
async function giveVirtueArtifact(c) {
  let artifacts = [];
  try {
    artifacts = (await api('/api/world')).virtueArtifacts?.artifacts ?? [];
  } catch (problem) {
    return void notice(problem.message, true);
  }
  const answer = await ask({
    title: `A virtue artifact for ${c.name}`,
    text: 'It goes in their pack, or their bank box if that is full, or at their feet.',
    fields: [
      {
        name: 'artifact',
        label: 'Artifact',
        options: [
          { value: 'random', label: 'One at random' },
          ...artifacts.map((one) => ({ value: one.key, label: one.key })),
        ],
        value: 'random',
      },
    ],
    ok: 'Give',
  });
  if (answer)
    await act('/api/characters/virtue-artifact', {
      serial: c.serial,
      ...(answer.artifact !== 'random' ? { artifact: answer.artifact } : {}),
    });
}

/** Gives a character one of Mondain's Legacy's item sets whole, or one piece of it. */
async function giveSetPiece(c) {
  let sets = [];
  try {
    sets = (await api('/api/world')).itemSets?.sets ?? [];
  } catch (problem) {
    return void notice(problem.message, true);
  }
  const answer = await ask({
    title: `An item set for ${c.name}`,
    text: 'It goes in their pack, or at their feet. A set is whole once every piece of it is worn.',
    fields: [
      {
        name: 'piece',
        label: 'Set or piece',
        options: sets.flatMap((set) => [
          {
            value: `${set.key}|`,
            label: `The whole ${set.name} set (${set.pieces.length} pieces)`,
          },
          ...set.pieces.map((piece) => ({
            value: `${set.key}|${piece.kind}`,
            label: `  ${piece.kind}${piece.elfOnly ? ' (elves only)' : ''}`,
          })),
        ]),
        value: sets[0] ? `${sets[0].key}|` : '',
      },
    ],
    ok: 'Give',
  });
  if (!answer) return;
  const [set, piece] = answer.piece.split('|');
  await act('/api/characters/item-set', { serial: c.serial, set, ...(piece ? { piece } : {}) });
}

/** Puts creatures at a spot: once, or as a spawner that keeps them coming back, which can be taken back straight after. */
/** Spawns the creature chosen at a spot: on a map, if said, else Felucca. */
async function spawnAt(x, y, map) {
  const session = worldSession();
  const kind = game.creature.trim().toLowerCase();
  if (!kind) return notice('Say which creature first.', true);
  if (!game.keep) return act('/api/creatures/spawn', { kind, map, x, y, count: game.count });
  const made = await act('/api/spawners/create', {
    kind,
    map,
    x,
    y,
    count: game.count,
    range: game.range,
    respawnSeconds: game.respawn * 60,
  });
  if (made && made.id !== undefined && session === worldSession()) {
    game.undo = worldUndo(session, `Undo spawner ${made.id}`, '/api/spawners/delete', {
      id: made.id,
    });
    redraw();
  }
  return made;
}

/** Makes the item chosen, wherever `where` says: a character's pack, or a spot. */
function makeItem(where) {
  if (!game.item) return (notice('Find an item by name and choose it first.', true), false);
  // Things that do not stack arrive one by one, and the server makes at most twenty at a time.
  if (!game.item.stackable && game.amount > 20)
    return (
      notice(`${game.item.name} does not stack, so at most 20 can be made at once.`, true),
      false
    );
  return act('/api/items/create', { itemId: game.item.itemId, amount: game.amount, ...where });
}

/** The areas a section draws on; a role that lacks one is not offered the section. */
const SECTION_AREAS = {
  service: [],
  serviceSetup: [],
  onboarding: ['settings'],
  overview: ['server', 'events'],
  ingame: ['players', 'characters'],
  players: ['players'],
  accounts: ['accounts'],
  world: ['world'],
  spawners: ['world'],
  games: ['content'],
  props: ['world'],
  decorate: ['items'],
  content: ['content'],
  windows: ['content'],
  settings: ['settings'],
  api: ['server', 'events'],
  logs: ['logs'],
  performance: ['server'],
  backups: ['backups'],
};
const may = (area) => state.areas === null || state.areas.includes(area);
const offered = (section) => {
  // On the login service's panel, its own page and the API's keys are its admins'; the rest is the chosen shard's.
  if (state.service) {
    if (section === 'service' || section === 'serviceSetup' || section === 'api')
      return state.service.admin;
    if (!state.shard) return false;
  } else if (section === 'service' || section === 'serviceSetup') return false;
  return (
    (SECTION_AREAS[section] ?? []).every(may) &&
    (section !== 'decorate' || state.tool !== null) &&
    // The windows are drawn from the client's art, which is the panel's admins' own.
    (section !== 'windows' || state.role === 'admin')
  );
};

/** A host runs this login service for a customer: what only a machine's owner can do is left out, or said of the host. */
const hostedService = () => state.service?.hosted === true;

const BACK = {
  accounts: 'Accounts',
  players: 'Players',
  overview: 'Overview',
  ingame: 'In game',
  props: 'Properties',
  games: 'Games',
};

// ---- the first setup's pages ----------------------------------------------------------

/** Goes on to a page of the setup, or back to one. */
function onboardingGo(step) {
  state.onboardStep = step;
  state.onboardDrawn = null;
  return refresh(true);
}

/** Records a page as done, and goes on to the next. */
async function onboardingDone(key, next) {
  await api('/api/onboarding/step', { step: key }).catch(() => undefined);
  return onboardingGo(next);
}

/** A labelled row of the setup: what it is, a line about it, and its control. */
function onboardingRow(label, help, control, id, wide = false) {
  return el(
    'div',
    { class: wide ? 'setting wide' : 'setting' },
    el(
      'div',
      { class: 'setting-text' },
      el('div', { class: 'setting-name' }, el('label', id ? { for: id } : null, label)),
      help && el('p', { class: 'muted' }, help),
    ),
    el('div', { class: 'setting-control' }, control),
  );
}

/** The buttons at the foot of a page: back, skip, and the page's own. */
function onboardingFoot(step, primary, primaryLabel) {
  return el(
    'div',
    { class: 'wizard-foot' },
    step > 0 ? button('Back', () => onboardingGo(step - 1)) : el('span'),
    el(
      'div',
      { class: 'row' },
      button('Skip this page', () => onboardingGo(step + 1)),
      el('button', { type: 'button', onclick: primary }, primaryLabel),
    ),
  );
}

/** Saves the settings that differ from what the server has. True when there was nothing to save, or it saved. */
async function onboardingSave(changes, current) {
  const changed = Object.fromEntries(
    Object.entries(changes).filter(([key, value]) => value !== current[key]),
  );
  if (Object.keys(changed).length === 0) return true;
  return (await act('/api/settings/update', { changes: changed })) !== false;
}

/** Restarts the server from the panel, and comes back when it has. */
async function onboardingRestart(saying = 'Restarting… the panel comes back when the server has.') {
  if ((await act('/api/server/restart', {})) === false) return;
  state.restarting = true;
  notice(saying, false, true);
  for (let tries = 0; tries < 90; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    // A shard of a login service: the service's panel stays up, so the shard is back once it answers again
    // with nothing left waiting for a restart. A shard of its own: its sign-in page answering says it is up.
    const back = state.service
      ? await api('/api/onboarding').then(
          (answer) => answer.pendingRestart.length === 0,
          () => false,
        )
      : await fetch('/api/setup').then(
          (r) => r.ok,
          () => false,
        );
    if (back) return location.reload();
  }
  state.restarting = false;
  notice('The server has not come back. Look at its log.', true, true);
}

const ONBOARDING_PAGES = {
  shard: ['The shard', (data) => onboardingShard(data)],
  connect: ['Who can connect', (data) => onboardingConnect(data)],
  world: ['Fill the world', (data) => onboardingWorld(data)],
  staff: ['Staff and safety', (data) => onboardingStaff(data)],
};

/** The page at a place in the setup: the server says which pages there are (a hosted shard has none for who can connect). */
function onboardingPage(step, data) {
  const page = ONBOARDING_PAGES[data.steps[step]];
  return page ? page[1](data) : onboardingFinish(data);
}

/** The shard: its name, its era, and the folders it reads. */
function onboardingShard(data) {
  const { shard, hosted } = data;
  const at = data.steps.indexOf('shard');
  const name = el('input', { id: 'ob-name', value: shard.serverName, maxlength: 31 });
  const era = el(
    'select',
    { id: 'ob-era' },
    ...shard.eras
      .filter((one) => one.state !== 'planned' || one.key === shard.era)
      .map((one) =>
        el(
          'option',
          {
            value: one.key,
            selected: one.key === shard.era,
            disabled: one.key !== shard.era && !one.canMove,
          },
          `${one.name} (${one.year})${one.state === 'in development' ? ', in development' : ''}`,
        ),
      ),
  );
  const eraNote = el('p', { class: 'muted' });
  const sayEra = () => {
    const chosen = shard.eras.find((one) => one.key === era.value);
    eraNote.textContent =
      era.value === shard.era
        ? `The world is in ${shard.eraName}.`
        : `The world moves to ${chosen.name} when this page is saved; a backup of it as it was is kept first, and is the way back.`;
  };
  era.addEventListener('change', () => {
    sayEra();
    // What a folder must have depends on the era: looked at again for the one chosen.
    if (!hosted && folder.value.trim()) void check();
  });
  sayEra();

  const folder = el('input', {
    id: 'ob-client',
    value: shard.uoDataDir ?? '',
    placeholder: 'The folder of the UO client, with tiledata.mul in it',
  });
  const checked = el('p', { class: 'muted', role: 'status' });
  // What does not fit the era, under the row at the page's whole width: each is a paragraph of its own.
  const misfits = el('div', { class: 'pad stack tight', hidden: true });
  const check = async () => {
    misfits.hidden = true;
    if (!folder.value.trim()) return (checked.textContent = 'Give the folder first.');
    try {
      const answer = await api('/api/onboarding/client', {
        folder: folder.value.trim(),
        era: era.value,
      });
      const { check: found, fits } = answer;
      const maps = found.maps
        .filter((map) => map.present)
        .map((map) => map.name)
        .join(', ');
      const has = `${maps ? `Maps found: ${maps}.` : ''}${found.patched ? ' Its Trammel is patched, as before client 6.0.0.0: the Haven of before.' : ''}${found.eodon ? ' Its Ter Mur has the Valley of Eodon.' : ''}${found.britainCommons ? ' Its Trammel has Britain Commons.' : ''}${found.contestHouses ? ' Its multis have the contest castles and keeps.' : ''}`;
      if (found.problems.length === 0) {
        checked.textContent = `${answer.message} ${has}`;
        checked.className = 'muted';
        return;
      }
      const chosen = shard.eras.find((one) => one.key === era.value)?.name ?? 'this era';
      checked.textContent = `These files do not all fit ${chosen}: see below. ${has}`;
      checked.className = 'error';
      // The eras the files do fit, of those the world may be put in.
      const open = shard.eras.filter(
        (one) => fits.includes(one.key) && (one.canMove || one.key === shard.era),
      );
      const last = open.at(-1);
      misfits.replaceChildren(
        ...[
          ...found.problems.map((problem) => el('p', { class: 'callout warn' }, problem)),
          open.length > 0 &&
            el(
              'div',
              { class: 'row' },
              el(
                'p',
                null,
                open.length === 1
                  ? `These files fit ${open[0].name}.`
                  : `These files fit ${open[0].name} to ${last.name}. For ${chosen}, use a client of its own years, or go on with these and the differences above.`,
              ),
              button(`Use ${last.name}`, () => {
                era.value = last.key;
                era.dispatchEvent(new Event('change'));
              }),
            ),
        ].filter(Boolean),
      );
      misfits.hidden = false;
      // The same said of the maps the shard has read now: once is enough.
      if (problems) problems.hidden = true;
    } catch (problem) {
      checked.textContent = problem.message;
      checked.className = 'error';
    }
  };
  const found = shard.candidates.length
    ? el(
        'div',
        { class: 'found' },
        el('p', { class: 'muted' }, 'Client folders found on this machine:'),
        ...shard.candidates.map((one) =>
          button(
            `${one.folder}${one.problems.length ? ' (does not fit this era)' : ''}`,
            () => {
              folder.value = one.folder;
              void check();
            },
            'quiet small',
          ),
        ),
      )
    : el(
        'p',
        { class: 'muted' },
        'No UO client was found in the usual places: give its folder by hand.',
      );

  // Empty means none is set: the field never shows a folder that is not.
  const content = el('input', {
    id: 'ob-content',
    value: shard.contentDir ?? '',
    placeholder: 'None set',
  });
  const suggested =
    shard.content.suggested && shard.contentDir !== shard.content.suggested
      ? button(
          `Use ${shard.content.suggested}`,
          () => {
            content.value = shard.content.suggested;
          },
          'quiet small',
        )
      : null;
  const without =
    'Without it the shard has no decoration, spawns, towns or quests, and only a small built-in set of creatures.';
  const contentNote = shard.content.found
    ? `Found: ${plural(shard.content.creatures, 'creature', 'creatures')} loaded from it.`
    : shard.content.suggested
      ? `None is set. ${without} Game data is available in ${shard.content.suggested}.`
      : `None is set. ${without} Put the game data in content or specify a folder containing creatures.json.`;

  const save = async () => {
    const values = (await api('/api/settings')).values;
    // A hosted shard's folders are its host's: only its name is saved here.
    const changes = hosted
      ? { serverName: name.value.trim() }
      : {
          serverName: name.value.trim(),
          uoDataDir: folder.value.trim() || null,
          contentDir: content.value.trim() || null,
        };
    if (!(await onboardingSave(changes, values))) return;
    if (era.value !== shard.era && (await act('/api/era/change', { era: era.value })) === false)
      return;
    // A new client folder is read as the shard starts: it is restarted now, so the next pages have its maps.
    const after = await api('/api/onboarding').catch(() => null);
    const folders = (after?.pendingRestart ?? []).filter(
      (key) => key === 'uoDataDir' || key === 'eraDataDirs',
    );
    if (folders.length > 0 && after.canRestart) {
      await api('/api/onboarding/step', { step: 'shard' }).catch(() => undefined);
      return onboardingRestart(
        'Restarting the shard to read the client files, so the world is filled on their maps. The setup goes on when it is back, in a minute or so.',
      );
    }
    await onboardingDone('shard', at + 1);
  };
  const mapProblems = [
    shard.havenProblem && el('p', { class: 'callout warn' }, shard.havenProblem),
    shard.maginciaProblem && el('p', { class: 'callout warn' }, shard.maginciaProblem),
  ];

  // Under the row, the page's whole width: they are too long for the column the controls have.
  const problems = mapProblems.some(Boolean)
    ? el('div', { class: 'pad stack tight' }, ...mapProblems)
    : null;
  // They are about the era the world is in now: with another chosen to move to, they say nothing of it.
  if (problems)
    era.addEventListener('change', () => {
      problems.hidden = era.value !== shard.era;
    });

  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'The shard')),
    onboardingRow('Its name', 'Shown in the shard list and the welcome message.', name, 'ob-name'),
    onboardingRow(
      'Its era',
      'The expansion the world is as of: its maps, skills, spells, items and rules. A world moves only forward once people have played in it.',
      el('div', null, era, eraNote),
      'ob-era',
    ),
    hosted
      ? onboardingRow(
          'The UO client files',
          'The server reads the maps from them: without them, movement is not checked against the land. Players need the same files.',
          el(
            'div',
            { class: 'stack tight' },
            el(
              'p',
              { class: shard.clientLoaded ? 'muted' : 'callout warn' },
              shard.clientLoaded
                ? "This shard reads your service's client files: there is nothing to set here."
                : "This shard found no client files where your service's are kept. Your host says how they are put there; restart the shard once they are.",
            ),
          ),
        )
      : onboardingRow(
          'The UO client folder',
          'The server reads the maps from it: without it, movement is not checked against the land. Players need the same files.',
          el(
            'div',
            { class: 'stack tight' },
            el('div', { class: 'row' }, folder, button('Check', check)),
            checked,
            found,
          ),
          'ob-client',
        ),
    problems,
    misfits,
    hosted
      ? onboardingRow(
          'The content',
          "Creatures, crafting, towns, decoration and the world's spawns. Weapons and armour are the game's item scripts.",
          el(
            'p',
            { class: shard.content.found ? 'muted' : 'callout warn' },
            shard.content.found
              ? `Your host provides it: ${plural(shard.content.creatures, 'creature', 'creatures')} loaded from it.`
              : `Your host has given this shard none. ${without} Ask your host for it.`,
          ),
        )
      : onboardingRow(
          'The content folder',
          "Creatures, crafting, towns, decoration and the world's spawns, as extracted from ServUO and RunUO. Weapons and armour are the game's item scripts.",
          el(
            'div',
            { class: 'stack tight' },
            el('div', { class: 'row' }, content, suggested),
            el('p', { class: 'muted' }, contentNote),
          ),
          'ob-content',
        ),
    !hosted &&
      el(
        'p',
        { class: 'card-foot' },
        data.canRestart
          ? 'The client folders are read when the shard starts: saving a new one restarts it, so the world is filled on their maps. The content folder is read as soon as it is saved.'
          : 'The client folders are read when the server starts: a change to them takes effect once it is restarted, which the last page offers. The content folder is read as soon as it is saved.',
      ),
    onboardingFoot(at, save, 'Save and go on'),
  );
}

/** Who can connect: this computer, the network, or the internet. */
function onboardingConnect(data) {
  const { connect } = data;
  const at = data.steps.indexOf('connect');
  const reach =
    connect.host === '127.0.0.1'
      ? 'here'
      : connect.addresses.includes(connect.publicAddress)
        ? 'network'
        : 'internet';
  const choice = (value, title, text) =>
    el(
      'label',
      { class: 'choice' },
      el('input', { type: 'radio', name: 'ob-reach', value, checked: reach === value }),
      el('span', null, el('strong', null, title), el('small', null, text)),
    );
  const lan = el(
    'select',
    { 'aria-label': "This machine's address on the network" },
    ...connect.addresses.map((address) =>
      el('option', { value: address, selected: address === connect.publicAddress }, address),
    ),
  );
  const outside = el('input', {
    placeholder: 'Your public address, such as 203.0.113.7',
    'aria-label': 'Public address',
    value: reach === 'internet' ? connect.publicAddress : '',
  });
  const autoCreate = el('input', {
    id: 'ob-auto',
    type: 'checkbox',
    checked: connect.autoCreateAccounts === true,
  });
  const exposed =
    connect.adminHost !== '127.0.0.1'
      ? el(
          'p',
          { class: 'callout warn' },
          'The admin panel listens on more than this computer, over plain HTTP: put it behind something that adds TLS before reaching it from elsewhere, or set its address back to 127.0.0.1 in Settings.',
        )
      : null;

  const save = async () => {
    const picked = document.querySelector('input[name="ob-reach"]:checked')?.value ?? reach;
    const publicAddress =
      picked === 'here' ? '127.0.0.1' : picked === 'network' ? lan.value : outside.value.trim();
    if (picked === 'internet' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(publicAddress))
      return notice(
        'Give the public address players reach this machine at, such as 203.0.113.7.',
        true,
      );
    const values = (await api('/api/settings')).values;
    const changes = { host: picked === 'here' ? '127.0.0.1' : '0.0.0.0', publicAddress };
    if (!data.sharesAccounts) changes.autoCreateAccounts = autoCreate.checked;
    if (!(await onboardingSave(changes, values))) return;
    await onboardingDone('connect', at + 1);
  };

  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Who can connect')),
    el(
      'div',
      { class: 'choices' },
      choice(
        'here',
        'This computer only',
        'For trying it out: only a client on this machine can log in.',
      ),
      choice(
        'network',
        'The local network',
        'Players on the same network log in, sent to this machine at the address chosen.',
      ),
      connect.addresses.length > 0 && el('div', { class: 'choice-more' }, lan),
      choice(
        'internet',
        'The internet',
        `Players anywhere log in. Forward port ${connect.port} on your router to this machine, and give the address the internet sees it at.`,
      ),
      el('div', { class: 'choice-more' }, outside),
    ),
    data.sharesAccounts
      ? el(
          'p',
          { class: 'card-foot' },
          "This shard's accounts are the login service's, which says whether unknown names make one: on its Login service page.",
        )
      : onboardingRow(
          'Make an account on first login',
          'An unknown name logging in makes a new account. Handy at first; turn it off before strangers can reach the shard, and make accounts on the Accounts page.',
          autoCreate,
          'ob-auto',
        ),
    exposed,
    el(
      'p',
      { class: 'card-foot' },
      'Where the server listens is read when it starts: a change takes effect once it is restarted.',
    ),
    onboardingFoot(at, save, 'Save and go on'),
  );
}

/** Fill the world: what the era has, raised one after another. */
function onboardingWorld(data) {
  const at = data.steps.indexOf('world');
  const boxes = new Map();
  const results = new Map();
  const titles = new Map();
  const rows = data.world.pieces.map((piece) => {
    const box = el('input', {
      type: 'checkbox',
      checked: piece.offered && !piece.raised,
      disabled: !piece.offered,
      'aria-label': piece.label,
    });
    boxes.set(piece.key, box);
    const result = el('p', { class: 'muted', role: 'status' });
    results.set(piece.key, result);
    const title = el('strong', null, piece.label, ' ', piece.raised && tag('raised', 'good'));
    titles.set(piece.key, title);
    const row = el(
      'label',
      { class: `piece${piece.offered ? '' : ' off'}` },
      box,
      el('span', null, title, el('small', null, piece.offered ? piece.about : piece.why), result),
    );
    return { piece, row };
  });
  // What the world cannot have yet is folded away, so what it can is not lost among it.
  const offered = rows.filter(({ piece }) => piece.offered).map(({ row }) => row);
  const later = rows.filter(({ piece }) => !piece.offered).map(({ row }) => row);
  // Raising is shown as it goes; once done, the page stays to show what each did, and offers to go on.
  let raising = false;
  const raise = async () => {
    if (raising) return;
    const chosen = data.world.pieces.filter((piece) => boxes.get(piece.key).checked);
    if (chosen.length === 0) return onboardingDone('world', at + 1);
    raising = true;
    primary.disabled = true;
    primary.textContent = 'Raising…';
    for (const piece of chosen) {
      const result = results.get(piece.key);
      result.textContent = 'Raising…';
      try {
        const answer = await api(piece.path, piece.body);
        result.textContent = answer.message;
        result.className = 'muted';
        // Raised only where something now stands: a piece that placed nothing is left to raise again.
        const { made } = answer;
        if (made === undefined || made > 0 || answer.already) {
          boxes.get(piece.key).checked = false;
          await api('/api/onboarding/step', { raised: piece.key });
          const title = titles.get(piece.key);
          if (!piece.raised && !title.querySelector('.tag')) title.append(tag('raised', 'good'));
        } else result.className = 'error';
      } catch (problem) {
        result.textContent = problem.message;
        result.className = 'error';
      }
    }
    raising = false;
    primary.disabled = false;
    primary.textContent = 'Go on';
    primary.onclick = () => onboardingDone('world', at + 1);
  };
  const foot = onboardingFoot(at, () => raise(), 'Raise the ticked');
  const primary = foot.querySelector('.row > button:last-child');
  // The world is filled from what the client folders hold: those waiting for a restart come first.
  // The content folder is read again as soon as it is changed, so it never waits.
  const folders = ['uoDataDir', 'eraDataDirs'].filter((key) => data.pendingRestart.includes(key));
  const first =
    folders.length > 0 &&
    el(
      'div',
      { class: 'callout warn' },
      el(
        'p',
        null,
        'The client folders chosen are read when the server starts: restart it first, so the world is filled from the maps it will have.',
      ),
      data.canRestart &&
        el(
          'div',
          { class: 'row' },
          button('Restart now', () => onboardingRestart()),
        ),
    );
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Fill the world')),
    first,
    el(
      'p',
      { class: 'pad muted' },
      `What ${data.shard.eraName} has, ticked where it has not been raised yet. Each is raised in turn, and can be taken away again from the World page or with its staff command.`,
    ),
    el('div', { class: 'pieces' }, ...offered),
    later.length > 0 &&
      el(
        'details',
        { class: 'pad howto' },
        el(
          'summary',
          null,
          `${plural(later.length, 'more', 'more')} not for this world: of later eras, or of other maps`,
        ),
        el('div', { class: 'pieces' }, ...later),
      ),
    foot,
  );
}

/** Staff and safety: roles, backups, and the API. */
function onboardingStaff(data) {
  const { staff } = data;
  const at = data.steps.indexOf('staff');
  const who = el('input', { placeholder: 'Account name', 'aria-label': 'Account' });
  const role = el(
    'select',
    { 'aria-label': 'Role' },
    el('option', { value: 'gm' }, 'Game master'),
    el('option', { value: 'admin' }, 'Admin'),
  );
  const give = async () => {
    const account = who.value.trim();
    if (!account) return;
    if ((await act('/api/accounts/role', { account, role: role.value })) !== false) {
      who.value = '';
      state.onboardDrawn = null;
    }
  };
  const every = el('input', {
    id: 'ob-every',
    type: 'number',
    min: 0,
    value: staff.backupIntervalMinutes,
  });
  const keepCount = el('input', {
    id: 'ob-keep',
    type: 'number',
    min: 1,
    value: staff.backupsToKeep,
  });
  const api_ = el('input', { id: 'ob-api', type: 'checkbox', checked: staff.apiPort !== null });
  const save = async () => {
    const values = (await api('/api/settings')).values;
    const changes = {
      backupIntervalMinutes: Number(every.value),
      backupsToKeep: Number(keepCount.value),
    };
    if (!data.sharesAccounts) changes.apiPort = api_.checked ? (values.apiPort ?? 2595) : null;
    if (!(await onboardingSave(changes, values))) return;
    await onboardingDone('staff', at + 1);
  };
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Staff and safety')),
    onboardingRow(
      'Staff',
      'Game masters have the everyday staff commands and the In game, Players, World and Scripts pages; admins have everything. The account must have logged in once, or been made on the Accounts page.',
      el(
        'div',
        { class: 'stack tight' },
        table(
          ['Account', 'Role'],
          [
            // The login service's admins are admins on every shard, the first admin among them.
            ...(state.service?.admins ?? [])
              .filter(
                (account) =>
                  !staff.roles.some((one) => one.account.toLowerCase() === account.toLowerCase()),
              )
              .map((account) =>
                el(
                  'tr',
                  null,
                  el('td', null, account),
                  el(
                    'td',
                    null,
                    'admin',
                    el('small', { class: 'muted' }, ', of the login service: every shard'),
                  ),
                ),
              ),
            ...staff.roles.map((one) =>
              el('tr', null, el('td', null, one.account), el('td', null, one.role)),
            ),
          ],
          'No staff yet but you.',
        ),
        el('div', { class: 'row' }, who, role, button('Give the role', give)),
      ),
      undefined,
      true,
    ),
    onboardingRow(
      'Back up every (minutes)',
      'A copy of the world is made this often while the server runs. 0 turns backups off.',
      every,
      'ob-every',
    ),
    onboardingRow('Backups to keep', 'The oldest go as new ones are made.', keepCount, 'ob-keep'),
    data.sharesAccounts
      ? el(
          'p',
          { class: 'card-foot' },
          "The API for this shard is the login service's, which covers every shard.",
        )
      : onboardingRow(
          'The API for outside applications',
          'For a web site showing who is online, a Discord bot or a launcher, on port 2595 unless set otherwise. Keys are made on the API page. Takes effect after a restart.',
          api_,
          'ob-api',
        ),
    onboardingFoot(at, save, 'Save and go on'),
  );
}

/** Finish: what waits for a restart, and done. */
function onboardingFinish(data) {
  const finish = async () => {
    if ((await act('/api/onboarding/step', { done: true })) === false) return;
    await go('overview');
  };
  const waiting = data.pendingRestart;
  // Where players go next: on a login service's shard, where the service says they log in.
  const reach = el('p', { class: 'pad', hidden: true });
  if (state.service?.admin)
    void api('/api/service/onboarding')
      .then(({ connect, hosted }) => {
        const address =
          hosted || connect.host !== '127.0.0.1' ? connect.publicAddress : '127.0.0.1';
        reach.textContent = `Players log in at ${address}, port ${connect.port}, and pick ${data.shard.serverName} from the shard list.${!hosted && connect.host === '127.0.0.1' ? ' Only a client on this computer can, as Who logs in on the login service says.' : ''}`;
        reach.hidden = false;
      })
      .catch(() => undefined);
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Finish')),
    reach,
    el(
      'ul',
      { class: 'pad done-list' },
      ...data.steps.map((key) =>
        el(
          'li',
          null,
          ONBOARDING_PAGES[key][0],
          ' ',
          data.state.steps[key] ? tag('done', 'good') : tag('skipped'),
        ),
      ),
    ),
    waiting.length > 0 &&
      el(
        'p',
        { class: 'callout warn' },
        `${plural(waiting.length, 'setting waits', 'settings wait')} for the server to be restarted: ${waiting.join(', ')}.${data.canRestart ? '' : data.hosted ? ' Restart the shard from the Login service page.' : ' Restart it from wherever it was started.'}`,
      ),
    el(
      'div',
      { class: 'wizard-foot' },
      button('Back', () => onboardingGo(data.steps.length - 1)),
      el(
        'div',
        { class: 'row' },
        waiting.length > 0 && data.canRestart && button('Restart now', () => onboardingRestart()),
        el('button', { type: 'button', onclick: finish }, 'Finish the setup'),
      ),
    ),
  );
}

// ---- the login service's first setup ---------------------------------------------------

/** Records a page of the service's setup as done, and goes on to the next. */
async function serviceSetupDone(key, next) {
  await api('/api/service/onboarding/step', { step: key }).catch(() => undefined);
  return onboardingGo(next);
}

/** Restarts the login service from its panel, and comes back when it has. */
async function serviceRestart() {
  if ((await act('/api/service/restart', {})) === false) return;
  notice('Restarting… the panel comes back when the login service has.', false, true);
  for (let tries = 0; tries < 60; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    if (
      await fetch('/api/setup').then(
        (r) => r.ok,
        () => false,
      )
    )
      return location.reload();
  }
  notice('The login service has not come back. Look at its log.', true, true);
}

function serviceSetupPage(step, data) {
  if (step === 0) return serviceSetupConnect(data);
  if (step === 1) return serviceSetupShards(data);
  if (step === 2) return serviceSetupAdmins(data);
  return serviceSetupFinish(data);
}

/**
 * Who logs in: where the login service listens for players, the address they are sent to for the
 * shards it runs, and who may make an account. Asked once here for every shard the service runs.
 */
function serviceSetupConnect(data) {
  const { connect } = data;
  // Where a hosted service listens is its host's to say: the page says where players log in, and asks the rest.
  const hosted = data.hosted === true;
  const addresses = connect.addresses ?? [];
  const reach = hosted
    ? null
    : connect.host === '127.0.0.1'
      ? 'here'
      : addresses.includes(connect.publicAddress)
        ? 'network'
        : 'internet';
  const choice = (value, title, text) =>
    el(
      'label',
      { class: 'choice' },
      el('input', { type: 'radio', name: 'sv-reach', value, checked: reach === value }),
      el('span', null, el('strong', null, title), el('small', null, text)),
    );
  const lan = el(
    'select',
    { 'aria-label': "This machine's address on the network" },
    ...addresses.map((address) =>
      el('option', { value: address, selected: address === connect.publicAddress }, address),
    ),
  );
  const outside = el('input', {
    placeholder: 'Your public address, such as 203.0.113.7',
    'aria-label': 'Public address',
    value: reach === 'internet' ? connect.publicAddress : '',
  });
  const autoCreate = el('input', {
    id: 'sv-auto',
    type: 'checkbox',
    checked: connect.autoCreateAccounts === true,
  });
  const perAddress = el('input', {
    id: 'sv-per',
    type: 'number',
    min: 0,
    value: connect.accountsPerAddress,
  });
  const save = async () => {
    const changes = {};
    if (!hosted) {
      const picked = document.querySelector('input[name="sv-reach"]:checked')?.value ?? reach;
      const publicAddress =
        picked === 'here' ? '127.0.0.1' : picked === 'network' ? lan.value : outside.value.trim();
      if (picked === 'network' && !publicAddress)
        return notice('This machine has no address on a network: choose another.', true);
      if (picked === 'internet' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(publicAddress))
        return notice(
          'Give the public address players reach this machine at, such as 203.0.113.7.',
          true,
        );
      const host = picked === 'here' ? '127.0.0.1' : '0.0.0.0';
      if (host !== connect.host) changes.host = host;
      if (publicAddress !== connect.publicAddress) changes.publicAddress = publicAddress;
    }
    if (autoCreate.checked !== connect.autoCreateAccounts)
      changes.autoCreateAccounts = autoCreate.checked;
    if (Number(perAddress.value) !== connect.accountsPerAddress)
      changes.accountsPerAddress = Number(perAddress.value);
    if (
      Object.keys(changes).length > 0 &&
      (await act('/api/service/settings', { changes })) === false
    )
      return;
    await serviceSetupDone('connect', 1);
  };
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Who logs in')),
    el(
      'p',
      { class: 'pad muted' },
      hosted
        ? `Players log in at ${connect.publicAddress}, port ${connect.port}: that is the address and port to give them for their client. They are sent on to the shard they pick. Your host decides both.`
        : `Players log in to the login service on port ${connect.port}, and are sent on to the shard they pick. What is chosen here holds for every shard the service makes and runs: they are not asked again.`,
    ),
    !hosted &&
      el(
        'div',
        { class: 'choices' },
        choice(
          'here',
          'This computer only',
          'For trying it out: only a client on this machine can log in.',
        ),
        choice(
          'network',
          'The local network',
          addresses.length > 0
            ? 'Players on the same network log in, sent to this machine at the address chosen.'
            : 'This machine has no address on a network just now.',
        ),
        addresses.length > 0 && el('div', { class: 'choice-more' }, lan),
        choice(
          'internet',
          'The internet',
          `Players anywhere log in. Forward port ${connect.port} on your router to this machine, and each shard's port too, and give the address the internet sees it at.`,
        ),
        el('div', { class: 'choice-more' }, outside),
      ),
    onboardingRow(
      'Make an account on first login',
      'An unknown name logging in makes a new account, for every shard. Turn it off before strangers can reach the service.',
      autoCreate,
      'sv-auto',
    ),
    onboardingRow(
      'New accounts per address',
      'How many accounts one address may make. 0 for no limit.',
      perAddress,
      'sv-per',
    ),
    !hosted &&
      el(
        'p',
        { class: 'card-foot' },
        'Where the service listens is read when it starts: a change takes effect once it is restarted, which the last page offers. The shards it runs are restarted with it, to be reached at the new address.',
      ),
    onboardingFoot(0, save, 'Save and go on'),
  );
}

/** Add shards: the config a shard needs to join, with the secret, and the shards joined so far. */
function serviceSetupShards(data) {
  // A hosted service's shards are all made here: nobody but its host can run one by hand.
  if (data.hosted)
    return card(
      null,
      el('div', { class: 'card-head' }, el('h2', null, 'Add shards')),
      shardMaker(data.managed),
      el('div', { class: 'pad' }, el('h3', null, 'Shards'), (parts.setupShards = el('div'))),
      onboardingFoot(1, () => serviceSetupDone('shards', 2), 'Go on'),
    );
  const snippet = el('pre', { class: 'snippet' });
  // A port no shard and nothing of the service's has.
  let port = data.connect.port + 1;
  while (data.taken.includes(port)) port++;
  const show = (secret) => {
    snippet.textContent = `{
  "serverName": "My shard",
  "port": ${port},
  "dataDir": "data-myshard",
  "loginService": "http://${data.service.host}:${data.service.port}",
  "loginServiceSecret": "${secret}"
}`;
  };
  show('<shown when you ask for it>');
  const reveal = async () => {
    const answer = await act('/api/service/secret', {});
    if (answer && answer.secret) show(answer.secret);
  };
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Add shards')),
    el('h3', { class: 'pad' }, 'Make one here'),
    shardMaker(data.managed),
    // Running one by hand is for those who want to: folded away, so a first setup reads as one step.
    el(
      'details',
      { class: 'pad howto' },
      el('summary', null, 'Or run one yourself, from a config file'),
      el(
        'ol',
        null,
        el(
          'li',
          null,
          'In the server folder, make a config file for the shard, such as myshard.config.json, from this. Give each shard its own name, port and data folder.',
        ),
        el('li', null, 'Start it with: npm start -w @uojs/server -- --config myshard.config.json'),
        el(
          'li',
          null,
          'It joins the login service and shows below. Choose it in the switcher at the top: its own setup (its era, client folder and world) opens there.',
        ),
      ),
      snippet,
      el('div', { class: 'row' }, button("Show the shards' secret", reveal)),
    ),
    el('div', { class: 'pad' }, el('h3', null, 'Shards'), (parts.setupShards = el('div'))),
    onboardingFoot(1, () => serviceSetupDone('shards', 2), 'Go on'),
  );
}

/** The service's admins. */
function serviceSetupAdmins(data) {
  const who = el('input', { placeholder: 'Account name', 'aria-label': 'Account' });
  const add = async () => {
    const account = who.value.trim();
    if (!account) return;
    if ((await act('/api/service/admins', { account, admin: true })) !== false) {
      who.value = '';
      state.onboardDrawn = null;
      await refresh(true);
    }
  };
  // At first the only account is the first admin's own: there is nobody else to make an admin yet.
  const onlyAdmins = (data.accounts ?? 0) <= data.admins.length;
  const me = (account) => account.toLowerCase() === (state.me ?? '').toLowerCase();
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Admins')),
    onboardingRow(
      'Admins of the login service',
      "They manage what every shard shares (accounts, bans, the firewall, the API's keys) and are admins on every shard. A shard's own game masters and admins are given their roles on that shard's Accounts page.",
      el(
        'div',
        { class: 'stack tight' },
        table(
          ['Account'],
          data.admins.map((account) =>
            el(
              'tr',
              null,
              el('td', null, account, me(account) && el('small', { class: 'muted' }, ' (you)')),
            ),
          ),
          'No admins.',
        ),
        onlyAdmins
          ? el(
              'p',
              { class: 'callout' },
              'You are the only account so far, so there is nobody else to make an admin yet. Someone has an account once they log in with a game client (while Make an account on first login is on), or once you make them one on the Accounts page. Make them an admin then, on the Login service page. Go on for now.',
            )
          : el('div', { class: 'row' }, who, button('Make an admin', add)),
      ),
      undefined,
      true,
    ),
    onboardingFoot(2, () => serviceSetupDone('admins', 3), 'Go on'),
  );
}

function serviceSetupFinish(data) {
  const names = { connect: 'Who logs in', shards: 'Add shards', admins: 'Admins' };
  const finish = async () => {
    if ((await act('/api/service/onboarding/step', { done: true })) === false) return;
    // Out of the setup: to the first page there is, which start() otherwise keeps the page being looked at.
    state.section = null;
    await start();
  };
  const waiting = data.pendingRestart;
  const made = data.managed.available ? data.managed.shards.length : 0;
  return card(
    null,
    el('div', { class: 'card-head' }, el('h2', null, 'Finish')),
    el(
      'ul',
      { class: 'pad done-list' },
      ...data.steps.map((key) =>
        el(
          'li',
          null,
          names[key],
          ' ',
          data.state.steps[key] ? tag('done', 'good') : tag('skipped'),
        ),
      ),
    ),
    el(
      'p',
      { class: 'pad muted' },
      made > 0 || data.shards.length > 0
        ? 'Next, each shard has a short setup of its own: its era, its client folder and its world. It opens when this one is finished.'
        : 'No shard is made yet: make one on Add shards, or later on the Login service page. Each has a short setup of its own.',
    ),
    waiting.length > 0 &&
      el(
        'p',
        { class: 'callout warn' },
        `Where players log in is saved and waits for the login service to be restarted.${data.canRestart ? '' : ' Restart it from wherever it was started.'}`,
      ),
    el(
      'div',
      { class: 'wizard-foot' },
      button('Back', () => onboardingGo(2)),
      el(
        'div',
        { class: 'row' },
        waiting.length > 0 && data.canRestart && button('Restart now', serviceRestart),
        el('button', { type: 'button', onclick: finish }, 'Finish the setup'),
      ),
    ),
  );
}

// ---- the shards the login service runs ----------------------------------------------

/** The form that makes a new shard, which the login service then runs. */
function shardMaker(managed) {
  if (!managed.available)
    return el(
      'p',
      { class: 'pad muted' },
      'The login service was started without the means to run shards: start it with npm run login to make them here.',
    );
  // A service a host runs for a customer has so many shards, on the ports the host lets players reach.
  const hosted = managed.hosted;
  if (hosted && managed.shards.length >= hosted.maxShards)
    return el(
      'p',
      { class: 'pad muted' },
      hosted.maxShards === 1
        ? 'This service may have one shard, and has it. Take it away to make another, or ask your host for more.'
        : `This service may have ${hosted.maxShards} shards, and has them. Take one away to make another, or ask your host for more.`,
    );
  if (hosted && hosted.freePorts.length === 0)
    return el(
      'p',
      { class: 'pad muted' },
      'Every port this service has for its shards is taken by one of them. Take a shard away to make another, or ask your host for more.',
    );
  const name = el('input', {
    placeholder: 'Its name, such as Felucca',
    'aria-label': 'Name of the new shard',
    maxlength: 31,
  });
  const port = hosted
    ? el(
        'select',
        { 'aria-label': 'Its port', class: 'port' },
        hosted.freePorts.map((free) => el('option', { value: free }, String(free))),
      )
    : el('input', {
        type: 'number',
        min: 1,
        max: 65535,
        value: managed.port,
        'aria-label': 'Its port',
        class: 'port',
      });
  const make = async (event) => {
    event.preventDefault();
    if (!name.value.trim()) return notice('Name the shard.', true);
    const done = await act('/api/service/shards/create', {
      name: name.value.trim(),
      port: Number(port.value),
    });
    if (done) {
      name.value = '';
      if (!hosted) port.value = String(Number(port.value) + 1);
      // A hosted service's form is drawn again, with the ports and the count it has left.
      else state.shardMakerStale = true;
      // The setup's page, with its suggested port and the shards joined, is drawn again.
      state.onboardDrawn = null;
      await refresh(true);
    }
  };
  return el(
    'form',
    { class: 'stack tight pad', onsubmit: make },
    el(
      'p',
      { class: 'muted' },
      hosted
        ? "A new shard has its own world, made when it first starts. The service runs it: it starts with the service, and is started again if it stops unasked. Its era and what its world is filled with are its own first setup's, which opens when it is chosen in the switcher."
        : `A new shard has its own world, made when it first starts, in its own folder under ${managed.folder}. The service runs it: it starts with the service, and is started again if it stops unasked. It is reached where Who logs in says; its era, client folder and world are its own first setup's, which opens when it is chosen in the switcher.`,
    ),
    hosted &&
      el(
        'p',
        { class: 'muted' },
        `Your host allows this service ${hosted.maxShards === 1 ? 'one shard' : `${hosted.maxShards} shards`} (${managed.shards.length} made), on ${hosted.ports.length === 1 ? 'port' : 'ports'} ${hosted.ports.join(', ')}. Players are sent to ${hosted.publicAddress}.`,
      ),
    el('div', { class: 'row' }, name, port, el('button', { type: 'submit' }, 'Make the shard')),
  );
}

const SHARD_STATES = {
  running: ['running', 'good'],
  starting: ['starting', 'info'],
  stopping: ['stopping', 'info'],
  stopped: ['stopped', ''],
  crashed: ['stopped by a fault', 'bad'],
};

/** The shards the service runs: how each stands, and what can be done with it. */
function managedShards(managed) {
  if (!managed.available || managed.shards.length === 0)
    return el('p', { class: 'pad muted' }, 'The login service runs no shard of its own yet.');
  return el(
    'div',
    { class: 'stack tight' },
    table(
      ['Shard', 'Port', 'State', ''],
      managed.shards.map((shard) => {
        const [said, kind] = SHARD_STATES[shard.state] ?? [shard.state, ''];
        const up = shard.state === 'running' || shard.state === 'starting';
        const on = el('input', {
          type: 'checkbox',
          checked: shard.enabled,
          'aria-label': `${shard.name} starts with the service`,
          onchange: (event) =>
            act('/api/service/shards/enabled', {
              folder: shard.folder,
              enabled: event.target.checked,
            }),
        });
        return el(
          'tr',
          null,
          el(
            'td',
            null,
            el('strong', null, shard.name),
            el('br'),
            el('small', { class: 'muted' }, `shards/${shard.folder}`),
          ),
          el('td', null, String(shard.port)),
          el(
            'td',
            null,
            tag(said, kind),
            ' ',
            shard.connected && tag('joined', 'good'),
            shard.state === 'crashed' &&
              shard.output.length > 0 &&
              el(
                'details',
                null,
                el('summary', null, 'What it said last'),
                el('pre', { class: 'snippet' }, shard.output.slice(-12).join('\n')),
              ),
          ),
          el(
            'td',
            null,
            el(
              'div',
              { class: 'row' },
              up
                ? button('Restart', () =>
                    act(
                      '/api/service/shards/restart',
                      { folder: shard.folder },
                      {
                        title: `Restart ${shard.name}?`,
                        text: 'It saves and stops, and starts again: its players are put out of the game for a moment.',
                        ok: 'Restart',
                      },
                    ),
                  )
                : button('Start', () => act('/api/service/shards/start', { folder: shard.folder })),
              up &&
                button('Stop', () =>
                  act(
                    '/api/service/shards/stop',
                    { folder: shard.folder },
                    {
                      title: `Stop ${shard.name}?`,
                      text: 'It saves and stops; its players are put out of the game until it is started again.',
                      ok: 'Stop',
                    },
                  ),
                ),
              el('label', { class: 'inline' }, on, ' Starts with the service'),
              button('Take away', () =>
                act(
                  '/api/service/shards/delete',
                  { folder: shard.folder },
                  {
                    title: `Take ${shard.name} away?`,
                    text: managed.hosted
                      ? 'It is stopped, and its world, backups and logs are put aside: your host can put it back. Its players keep their accounts.'
                      : 'It is stopped, and its folder (its world, backups and logs) is moved to the deleted folder beside it, from where it can be put back. Its players keep their accounts.',
                    ok: 'Take it away',
                  },
                ),
              ),
            ),
          ),
        );
      }),
      '',
    ),
  );
}

// ---- windows: the previews scripts declare, drawn as the client draws them ----
//
// The server lays a preview out as the client is sent it; the page draws it
// with the renderer the server's own tests draw with (/gump-render.js), from
// the client's art the server reads (/api/art/...), so it works in a browser
// and in the staff tool alike. What the page works out besides drawing (what
// is under the pointer, what a press does, what the inspector says, which art
// matches a search) is windows-data.js's, which the server's tests run.

const W = globalThis.UojsWindows;
const WINDOW_VIEWS = [
  ['windows', 'Windows'],
  ['themes', 'Themes'],
  ['gumps', 'Pictures for windows'],
  ['items', 'Item art'],
  ['hues', 'Hues'],
  ['effects', 'Effects'],
];
const ART_TILE = { w: 72, h: 86 };

/** What is chosen on the Windows section. It outlives leaving the section, so coming back finds it as it was. */
const win = {
  view: 'windows',
  search: '',
  window: null,
  preview: null,
  /** The theme asked for; '' for the preview's own. */
  theme: '',
  zoom: 2,
  showBoxes: false,
  /** The preview as the server laid it out, or why it could not be. */
  data: null,
  problem: '',
  /** The window as drawn: renderGump's answer, and the layout's commands. */
  drawn: null,
  commands: [],
  /** The page shown, the ticks changed and the button held down; and which preview that is of. */
  look: null,
  lookOf: '',
  hover: undefined,
  picked: undefined,
  /** What the server last said of the windows: the catalogue, and what was pressed in the game. */
  catalogue: null,
  /** The renderer, and the art fetched for it (for the shard the panel is on). */
  lib: null,
  assets: null,
  assetsFor: undefined,
  loading: 0,
  /** The art browsers: what the client has, and what is chosen. */
  index: null,
  gumpSearch: '',
  gumpFrames: false,
  gump: -1,
  gumpHue: 0,
  itemSearch: '',
  item: -1,
  itemHue: 0,
  hueSearch: '',
  hue: 1,
  hues: null,
  /** Each theme's sample, drawn, by theme. */
  samples: new Map(),
};

/** The renderer and the art it draws with, fetched once for the shard the panel is on. */
async function windowTools() {
  win.lib ??= await import('/gump-render.js');
  const shard = state.shard ?? '';
  if (!win.assets || win.assetsFor !== shard) {
    const get = async (path) => {
      const response = await fetch(path, { headers: shardHeaders(), credentials: 'same-origin' });
      if (response.status === 401) throw new SignedOut();
      return response.ok ? response : undefined;
    };
    win.assets = win.lib.remoteAssets({
      binary: async (path) => (await get(path))?.arrayBuffer(),
      json: async (path) => (await get(path))?.json(),
    });
    win.assetsFor = shard;
    win.index = null;
    win.hues = null;
    win.samples.clear();
  }
  return win.lib;
}

/** Draws a layout into a canvas at its own size; false where it draws nothing. */
function paintLayout(canvas, layout, lines = [], options = {}) {
  const drawn = win.lib.renderGump(layout, lines, win.assets, options);
  if (drawn.width <= 0 || drawn.height <= 0) {
    canvas.width = 1;
    canvas.height = 1;
    canvas.getContext('2d').clearRect(0, 0, 1, 1);
    return drawn;
  }
  canvas.width = drawn.width;
  canvas.height = drawn.height;
  canvas.getContext('2d').putImageData(new ImageData(drawn.data, drawn.width, drawn.height), 0, 0);
  return drawn;
}

/** Puts words on the clipboard; where the browser will not, they are selected to copy by hand. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = el('textarea', { class: 'copy-fallback', readonly: true }, text);
    document.body.append(box);
    box.select();
    const done = document.execCommand('copy');
    box.remove();
    if (!done) return notice(`Copy this by hand: ${text}`, false, true);
  }
  notice(`Copied ${text}`);
}

/** Rows of what can be copied, each with its button. */
const copyRows = (copies) =>
  el(
    'dl',
    { class: 'script-facts copies' },
    ...copies.flatMap(([label, text]) => [
      el('dt', null, label),
      el(
        'dd',
        null,
        el('code', { class: 'mono' }, text),
        button('Copy', () => copyText(text), 'quiet small'),
      ),
    ]),
  );

/** Facts as a list: [[label, words], ...]. */
const factRows = (rows) =>
  el(
    'dl',
    { class: 'script-facts' },
    ...rows.flatMap(([label, words]) => [el('dt', null, label), el('dd', null, words)]),
  );

const cssVar = (name, otherwise) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || otherwise;

// ---- the windows and their previews ----

/** Chooses a preview to look at, and reads it: `led` when a button in the one shown led to it. */
function choosePreview(window, preview, led = false) {
  win.trail = W.followTrail(win.trail ?? [], { window, preview }, led);
  win.window = window;
  win.preview = preview;
  win.picked = undefined;
  win.hover = undefined;
  win.flagged = undefined;
  drawWindowList();
  return loadPreview();
}

/** Reads the preview chosen, laid out by the server, and fetches the art it is drawn with. */
async function loadPreview() {
  const ticket = ++win.loading;
  if (!win.window || !win.preview) {
    win.data = null;
    return paintWindow();
  }
  try {
    await windowTools();
    // The checker's findings come with the preview; a window it cannot check still draws.
    const checking = api(W.checksPath(win.window, win.preview, win.theme)).catch((problem) =>
      problem instanceof SignedOut ? Promise.reject(problem) : { failed: problem.message },
    );
    const data = await api(W.previewPath(win.window, win.preview, win.theme));
    await win.assets.prepare(data.layout, data.lines);
    const check = await checking;
    if (ticket !== win.loading) return;
    win.data = data;
    win.check = check;
    win.flagged = undefined;
    win.problem = '';
    win.commands = win.lib.parseLayout(data.layout);
  } catch (problem) {
    if (problem instanceof SignedOut) return showSignIn();
    if (ticket !== win.loading) return;
    win.data = null;
    win.check = null;
    win.problem = problem.message;
  }
  paintWindow();
}

/** Draws the preview read, as the look says, with its outlines, and what goes with it. */
function paintWindow() {
  if (state.section !== 'windows' || win.view !== 'windows' || !parts.gump) return;
  const data = win.data;
  parts.stage.hidden = !data;
  parts.windowEmpty.hidden = Boolean(data);
  parts.windowEmpty.textContent = win.problem
    ? win.problem
    : win.catalogue && win.catalogue.windows.length === 0
      ? 'No script declares any windows with previews yet.'
      : 'Choose a preview from the list.';
  parts.windowEmpty.classList.toggle('failed', Boolean(win.problem));
  parts.windowTitle.textContent = win.window
    ? `${win.window}: ${win.preview}`
    : 'No preview chosen';
  drawTrail();
  for (const control of parts.windowControls) control.disabled = !data;
  if (!data || !win.lib) {
    win.drawn = null;
    parts.windowAbout.textContent = '';
    parts.pages.replaceChildren();
    parts.problems.hidden = true;
    drawChecks();
    drawInspector();
    return;
  }
  // The same preview drawn again (its script changed) keeps the page and ticks; another starts afresh.
  if (!win.look || win.lookOf !== `${win.window}\u0000${win.preview}`) {
    const first = win.lib.renderGump(data.layout, data.lines, win.assets);
    win.look = W.freshView(first.parts);
    win.lookOf = `${win.window}\u0000${win.preview}`;
    win.picked = undefined;
  }
  const look = win.look;
  win.drawn = paintLayout(parts.gump, data.layout, data.lines, {
    page: look.page,
    checked: look.checked,
    ...(look.pressed !== undefined ? { pressed: look.pressed } : {}),
  });
  const width = Math.max(1, win.drawn.width);
  const height = Math.max(1, win.drawn.height);
  for (const canvas of [parts.gump, parts.outline]) {
    canvas.style.width = `${width * win.zoom}px`;
    canvas.style.height = `${height * win.zoom}px`;
  }
  parts.outline.width = width * win.zoom;
  parts.outline.height = height * win.zoom;
  parts.windowAbout.textContent = [
    data.description,
    data.theme ? `In the ${data.theme} theme` : 'Placed by hand, in no theme',
    `${data.width} × ${data.height}`,
    `opens at ${data.at[0]}, ${data.at[1]}`,
    data.closable ? null : 'closed only by its buttons',
    data.file
      ? `declared in ${data.file.replace(/^.*\/scripts\//, 'scripts/').replace(/\?.*$/, '')}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const pages = W.pagesOf(win.drawn.parts);
  parts.pages.replaceChildren(
    pages.length > 1
      ? tabs(
          'Page shown',
          pages.map((page) => [page, `Page ${page}`]),
          look.page,
          (page) => {
            win.look = { ...win.look, page, pressed: undefined };
            win.picked = undefined;
            paintWindow();
          },
          'seg',
        )
      : el('span', { class: 'muted' }, 'One page'),
  );
  parts.problems.hidden = win.drawn.problems.length === 0;
  parts.problems.replaceChildren(
    el('strong', null, 'The client would pass over some of this window:'),
    el('ul', null, ...win.drawn.problems.map((problem) => el('li', null, problem))),
  );
  parts.layoutText.textContent = data.layout.replaceAll('}{', '}\n{');
  parts.linesText.textContent = data.lines.map((line, i) => `${i}: ${line}`).join('\n') || '(none)';
  paintOutlines();
  drawChecks();
  drawInspector();
}

/** The previews followed to the one shown, each a step back to it: only when a button led somewhere. */
function drawTrail() {
  if (!parts.trail) return;
  const trail = win.trail ?? [];
  parts.trail.hidden = trail.length < 2;
  if (trail.length < 2) return parts.trail.replaceChildren();
  parts.trail.replaceChildren(
    el('span', { class: 'muted' }, 'Followed:'),
    ...trail.flatMap((step, i) => {
      const words =
        step.window === trail[0].window ? step.preview : `${step.window}: ${step.preview}`;
      const last = i === trail.length - 1;
      return [
        ...(i > 0 ? [el('span', { class: 'muted', 'aria-hidden': 'true' }, '›')] : []),
        last
          ? el('strong', { 'aria-current': 'step' }, words)
          : el(
              'button',
              {
                type: 'button',
                class: 'quiet small',
                onclick: () => choosePreview(step.window, step.preview, true),
              },
              words,
            ),
      ];
    }),
  );
}

/** What the layout checker found in the preview shown, each finding able to outline where it is. */
function drawChecks() {
  if (!parts.checks) return;
  const focused = document.activeElement?.dataset?.focus;
  drawCheckList();
  if (focused?.startsWith('finding')) document.querySelector(`[data-focus="${focused}"]`)?.focus();
}

function drawCheckList() {
  const check = win.data ? win.check : null;
  parts.checksCard.hidden = !check;
  if (!check) return parts.checks.replaceChildren();
  if (check.failed) {
    parts.checksSummary.textContent = '';
    return parts.checks.replaceChildren(el('p', { class: 'failed' }, check.failed));
  }
  parts.checksSummary.textContent = W.checkSummary(check);
  const page = win.look?.page ?? 1;
  const findings = W.sortFindings(check.findings, page);
  parts.checks.replaceChildren(
    findings.length === 0
      ? el('p', { class: 'muted' }, 'The checker found nothing to fix in this preview.')
      : el(
          'ul',
          { class: 'findings' },
          ...findings.map((finding, i) =>
            el(
              'li',
              { class: win.flagged === finding ? 'flagged' : '' },
              el(
                'span',
                { class: `tag ${finding.severity === 'error' ? 'bad' : 'warn'}` },
                finding.severity === 'error' ? 'Error' : 'Warning',
              ),
              el(
                'div',
                null,
                el('p', null, finding.message),
                finding.hint && el('p', { class: 'muted' }, finding.hint),
                el(
                  'p',
                  { class: 'muted rule' },
                  [
                    finding.rule,
                    // The game's own window's component that drew it, where one did.
                    finding.components?.length ? `${finding.components.at(-1)}()` : null,
                    finding.page ? `page ${finding.page}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                ),
              ),
              finding.at &&
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'quiet small',
                    'data-focus': `finding ${i}`,
                    'aria-pressed': String(win.flagged === finding),
                    onclick: () => showFinding(finding),
                  },
                  win.flagged === finding ? 'Hide it' : 'Show where',
                ),
            ),
          ),
        ),
  );
}

/** Outlines where a finding is, turning to its page first; a second press takes the outline away. */
function showFinding(finding) {
  if (win.flagged === finding) {
    win.flagged = undefined;
    paintOutlines();
    return drawChecks();
  }
  win.flagged = finding;
  if (finding.page && win.look && finding.page !== win.look.page) {
    win.look = { ...win.look, page: finding.page, pressed: undefined };
    win.picked = undefined;
    return paintWindow();
  }
  paintOutlines();
  drawChecks();
}

/** The outlines over the window: the part pointed at, the one picked, and with "Laid-out boxes" every box. */
function paintOutlines() {
  const canvas = parts.outline;
  if (!canvas || !win.drawn) return;
  const ctx = canvas.getContext('2d');
  const z = win.zoom;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const box = (x, y, w, h, colour, width, dash = []) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.strokeRect(x * z + width / 2, y * z + width / 2, w * z - width, h * z - width);
  };
  if (win.showBoxes)
    for (const laid of win.data?.boxes ?? [])
      box(laid.x, laid.y, laid.width, laid.height, 'rgba(255, 0, 255, 0.55)', 1, [4, 3]);
  const at = win.flagged?.at;
  if (at) {
    const bad = win.flagged.severity === 'error' ? '#e0312f' : '#e0a12f';
    box(at.x, at.y, Math.max(1, at.width), Math.max(1, at.height), '#ffffff', 4, [6, 4]);
    box(at.x, at.y, Math.max(1, at.width), Math.max(1, at.height), bad, 2, [6, 4]);
  }
  const accent = cssVar('--accent', '#2f5fe0');
  const hovered = win.drawn.parts[win.hover];
  if (hovered && hovered.index !== win.picked)
    box(hovered.x, hovered.y, hovered.width, hovered.height, accent, 1);
  const picked = win.drawn.parts[win.picked];
  if (picked) {
    box(picked.x, picked.y, picked.width, picked.height, '#ffffff', 4);
    box(picked.x, picked.y, picked.width, picked.height, accent, 2);
  }
}

/** The part of the window under the pointer, in the window's own pixels. */
function partUnder(event) {
  if (!win.drawn) return undefined;
  const rect = parts.outline.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * win.drawn.width;
  const y = ((event.clientY - rect.top) / rect.height) * win.drawn.height;
  return W.partAt(win.drawn.parts, x, y);
}

/** Presses a part as the client would: turns a page, ticks, chooses, or says what the button answers with. */
function pressPart(part) {
  const { view, answer } = W.press(win.look, part, win.drawn.parts);
  win.look = view;
  win.picked = part.index;
  if (answer !== undefined) {
    const value = W.buttonValue(win.data, answer);
    const lead = W.buttonLead(win.data, answer);
    const answers = `answers with button ${answer}${value !== undefined ? `, which stands for ${value}` : ''}`;
    if (lead && !lead.missing) {
      notice(`It ${answers}, which leads to ${W.leadWords(lead, win.window)}.`);
      return choosePreview(lead.window, lead.preview, true);
    }
    notice(
      lead
        ? `It ${answers}. It leads to ${W.leadWords(lead, win.window)}, which is not declared.`
        : `In the game this closes the window and ${answers}.`,
      Boolean(lead),
    );
  }
  paintWindow();
}

/** The windows with previews, as found by what was typed. */
function drawWindowList() {
  if (!parts.windowList) return;
  const all = win.catalogue?.windows ?? [];
  const found = W.findWindows(all, win.search);
  parts.windowList.replaceChildren(
    ...(found.length === 0
      ? [
          el(
            'p',
            { class: 'empty' },
            all.length === 0 ? 'No script declares any windows with previews.' : 'Nothing matches.',
          ),
        ]
      : found.flatMap((set) => [
          el(
            'p',
            { class: 'window-head', title: set.description ?? '' },
            el('span', null, set.window),
            el('span', { class: 'muted' }, String(set.previews.length)),
          ),
          ...set.previews.map((one) =>
            el(
              'button',
              {
                type: 'button',
                class: 'script-row',
                role: 'option',
                'aria-selected': String(set.window === win.window && one.name === win.preview),
                onclick: () => choosePreview(set.window, one.name),
              },
              el('span', { class: 'script-name' }, one.name),
              (one.description || one.theme || one.leads?.length) &&
                el(
                  'span',
                  { class: 'script-about' },
                  [
                    one.theme && `in ${one.theme}`,
                    one.description,
                    one.leads?.length ? `leads to ${one.leads.join(', ')}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                ),
            ),
          ),
        ])),
  );
  const count = all.reduce((sum, set) => sum + set.previews.length, 0);
  parts.windowsFoot.textContent = `${plural(all.length, 'window', 'windows')}, ${plural(count, 'preview', 'previews')}`;
}

/** The inspector: every part on the page shown, and what the one picked is. */
function drawInspector() {
  if (!parts.partList) return;
  // What had the keyboard's focus is given it again once drawn afresh: a part of the list, or the press.
  const focused = document.activeElement?.dataset?.focus;
  drawInspectorParts();
  if (focused) document.querySelector(`[data-focus="${focused}"]`)?.focus();
}

function drawInspectorParts() {
  const shown = (win.drawn?.parts ?? []).filter((part) => part.shown);
  parts.partList.replaceChildren(
    ...(shown.length === 0
      ? [el('p', { class: 'empty' }, 'Nothing drawn.')]
      : shown.map((part) =>
          el(
            'button',
            {
              type: 'button',
              class: 'part-row',
              role: 'option',
              'data-focus': `part ${part.index}`,
              'aria-selected': String(part.index === win.picked),
              onclick: () => ((win.picked = part.index), paintOutlines(), drawInspector()),
              onmouseenter: () => ((win.hover = part.index), paintOutlines()),
              onfocus: () => ((win.hover = part.index), paintOutlines()),
              onmouseleave: () => ((win.hover = undefined), paintOutlines()),
            },
            W.partLine(part),
          ),
        )),
  );
  const part = win.drawn?.parts[win.picked];
  if (!part) {
    parts.partFacts.replaceChildren(
      el(
        'p',
        { class: 'muted' },
        win.drawn
          ? 'Point at a part of the window to outline it; click it, or choose it from the list, to see what it is. Clicking a button, a tick or a round button presses it as the client would.'
          : '',
      ),
    );
    return;
  }
  const pressable = ['button', 'buttontileart', 'checkbox', 'radio'].includes(part.kind);
  parts.partFacts.replaceChildren(
    factRows(W.describePart(part, win.data, win.commands, win.look)),
    ...(pressable
      ? [
          el(
            'div',
            { class: 'row' },
            el(
              'button',
              { type: 'button', 'data-focus': 'press', onclick: () => pressPart(part) },
              part.type === 'page'
                ? 'Turn the page'
                : part.kind.startsWith('button')
                  ? 'Press it'
                  : 'Change it',
            ),
          ),
        ]
      : []),
  );
}

/** What was last pressed in a preview shown in the game. */
function drawAnswer() {
  if (!parts.answer) return;
  const answer = win.catalogue?.answer;
  parts.answer.hidden = !answer;
  if (!answer) return;
  const typed = Object.entries(answer.text).filter(([, text]) => text !== '');
  parts.answer.textContent = `In the game, “${answer.window}: ${answer.preview}” was ${
    answer.closed
      ? 'closed without an answer'
      : `answered with button ${answer.button}${answer.stands !== undefined ? ` (${answer.stands})` : answer.value !== undefined ? ` (“${answer.value}”)` : ''}`
  }${answer.leads ? `, which led to ${W.leadWords(answer.leads, answer.window)}${answer.leads.missing ? ' (not declared, so nothing was shown)' : ', shown next'}` : ''}${typed.length > 0 ? `, with ${typed.map(([key, text]) => `${key} “${text}”`).join(', ')} typed` : ''}${
    answer.checked.length > 0 ? `, ${answer.checked.join(', ')} on` : ''
  }, at ${new Date(answer.at).toLocaleTimeString()}. Nothing was done with it.`;
}

/** Shows the preview to the signed-in admin's character, in the game. */
async function showInGame() {
  if (!win.window || !win.preview) return;
  await act('/api/windows/show', {
    window: win.window,
    preview: win.preview,
    ...(win.theme ? { theme: win.theme } : {}),
  });
}

function enterWindows(root) {
  const search = searchBox('Find a window or a preview', win.search, (text) => {
    win.search = text;
    drawWindowList();
  });
  parts.themePick = el(
    'select',
    {
      'aria-label': 'Theme',
      onchange: () => {
        win.theme = parts.themePick.value;
        loadPreview();
      },
    },
    el('option', { value: '' }, 'Its own theme'),
  );
  const zoom = el(
    'select',
    {
      'aria-label': 'Size',
      onchange: () => {
        win.zoom = Number(zoom.value);
        paintWindow();
      },
    },
    ...[1, 2, 3].map((z) => el('option', { value: z, selected: z === win.zoom }, `${z}×`)),
  );
  const boxes = el('input', {
    type: 'checkbox',
    checked: win.showBoxes,
    onchange: () => ((win.showBoxes = boxes.checked), paintOutlines()),
  });
  const again = button('Start over', () => {
    win.look = null;
    paintWindow();
  });
  const show = button('Show me in the game', showInGame, '');
  show.title =
    'Opens this preview for your own character in the game, as a window of its own; what is pressed in it is told here, and never acted on.';
  parts.windowControls = [zoom, boxes, again, show];
  parts.gump = el('canvas', { class: 'gump', width: 1, height: 1, 'aria-hidden': 'true' });
  parts.outline = el('canvas', {
    class: 'gump-outline',
    width: 1,
    height: 1,
    role: 'img',
    'aria-label':
      'The window as the client draws it. The list of its parts beside it does the same as pointing and clicking.',
    onpointermove: (event) => {
      const part = partUnder(event);
      win.hover = part?.index;
      parts.outline.classList.toggle(
        'pressable',
        Boolean(part && ['button', 'buttontileart', 'checkbox', 'radio'].includes(part.kind)),
      );
      paintOutlines();
    },
    onpointerleave: () => {
      win.hover = undefined;
      if (win.look?.pressed !== undefined) win.look = { ...win.look, pressed: undefined };
      paintWindow();
    },
    onpointerdown: (event) => {
      const part = partUnder(event);
      if (part && (part.kind === 'button' || part.kind === 'buttontileart')) {
        // Drawn pressed while it is held, as the client draws it.
        win.look = { ...win.look, pressed: part.index };
        paintWindow();
      }
    },
    onpointerup: (event) => {
      const part = partUnder(event);
      win.look = { ...win.look, pressed: undefined };
      if (!part) {
        win.picked = undefined;
        return paintWindow();
      }
      if (['button', 'buttontileart', 'checkbox', 'radio'].includes(part.kind)) pressPart(part);
      else {
        win.picked = part.index;
        paintWindow();
      }
    },
  });
  parts.stage = el('div', { class: 'gump-stage' }, parts.gump, parts.outline);
  root.append(
    (parts.answer = el('p', { class: 'callout', role: 'status', hidden: true })),
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'windows-side' },
        el('div', { class: 'script-filters' }, search),
        (parts.windowList = el('div', {
          class: 'script-list',
          role: 'listbox',
          'aria-label': 'Windows and their previews',
        })),
        (parts.windowsFoot = el('p', { class: 'card-foot' })),
      ),
      el(
        'div',
        { class: 'stack grow3' },
        card(
          null,
          el(
            'div',
            { class: 'card-head window-tools' },
            (parts.windowTitle = el('h2')),
            parts.themePick,
            zoom,
            el('label', { class: 'check' }, boxes, 'Laid-out boxes'),
            again,
            show,
          ),
          el(
            'div',
            { class: 'window-pad' },
            (parts.trail = el('nav', {
              class: 'preview-trail',
              'aria-label': 'Previews followed',
              hidden: true,
            })),
            (parts.pages = el('div')),
            (parts.windowAbout = el('p', { class: 'muted' })),
            (parts.windowEmpty = el('p', { class: 'notice' })),
            parts.stage,
            (parts.problems = el('div', { class: 'callout warn', hidden: true })),
          ),
        ),
        el(
          'div',
          { class: 'split' },
          card(
            { class: 'grow1' },
            el('div', { class: 'card-head' }, el('h2', null, 'Parts on this page')),
            (parts.partList = el('div', {
              class: 'script-list part-list',
              role: 'listbox',
              'aria-label': 'Parts of the window on the page shown',
            })),
          ),
          card(
            { class: 'grow2 pad' },
            el('h2', null, 'The part picked'),
            (parts.partFacts = el('div', { class: 'part-facts' })),
          ),
        ),
        (parts.checksCard = card(
          { class: 'pad', hidden: true },
          el(
            'div',
            { class: 'card-head' },
            el('h2', null, 'What the checker found'),
            (parts.checksSummary = el('span', { class: 'muted' })),
          ),
          (parts.checks = el('div', { class: 'checks', 'aria-live': 'polite' })),
        )),
        card(
          { class: 'pad' },
          el(
            'details',
            null,
            el('summary', null, 'What the client is sent'),
            el(
              'div',
              { class: 'row' },
              button('Copy the layout', () => win.data && copyText(win.data.layout), 'quiet small'),
              button(
                'Copy the lines',
                () => win.data && copyText(JSON.stringify(win.data.lines)),
                'quiet small',
              ),
            ),
            el('h3', null, 'Layout'),
            (parts.layoutText = el('pre', { class: 'layout-text' })),
            el('h3', null, 'Lines'),
            (parts.linesText = el('pre', { class: 'layout-text' })),
          ),
        ),
      ),
    ),
  );
  drawWindowList();
  paintWindow();
}

// ---- the themes ----

function enterThemes(root) {
  parts.themeCards = el('div', { class: 'theme-cards' });
  root.append(
    el(
      'p',
      { class: 'callout' },
      'Every theme over the same sample window: its title, words in each tone, each look of button, ticks, round buttons, a box to type in, a bar, a line and a table. Open one in Windows to inspect it.',
    ),
    parts.themeCards,
  );
}

/** The themes, each with its sample drawn (where a script declares the sample) and its tones. */
async function drawThemes() {
  if (!parts.themeCards) return;
  const themes = win.catalogue?.themes ?? [];
  if (!changed('themes', [themes, win.catalogue?.version])) return;
  const sample = win.catalogue?.windows.find((set) => set.window === 'theme sample');
  const cards = themes.map((theme) => {
    const canvas = el('canvas', { class: 'gump', width: 1, height: 1, 'aria-hidden': 'true' });
    const has = sample?.previews.some((one) => one.name === theme.name);
    const tones = Object.entries(theme.tones ?? {});
    return {
      theme,
      canvas,
      node: card(
        { class: 'pad theme-card' },
        el(
          'div',
          { class: 'script-top' },
          el(
            'div',
            null,
            el('h2', null, theme.name),
            el('p', { class: 'muted' }, theme.description),
          ),
          has &&
            button('Open in Windows', () => {
              win.view = 'windows';
              win.theme = '';
              win.window = 'theme sample';
              win.preview = theme.name;
              win.data = null;
              win.problem = '';
              win.look = null;
              go('windows');
            }),
        ),
        has
          ? el('div', { class: 'gump-stage small' }, canvas)
          : el('p', { class: 'muted' }, 'No sample window is declared for it.'),
        el(
          'ul',
          { class: 'tones', 'aria-label': `The tones of ${theme.name}` },
          ...tones.map(([name, tone]) => {
            const swatch = el('span', { class: 'swatch', 'aria-hidden': 'true' });
            swatch.style.background = tone.rgb;
            return el(
              'li',
              { title: `hue ${tone.hue} (0x${tone.hue.toString(16)}), ${tone.rgb}` },
              swatch,
              name,
            );
          }),
        ),
      ),
      has,
    };
  });
  parts.themeCards.replaceChildren(...cards.map((one) => one.node));
  try {
    await windowTools();
    for (const one of cards) {
      if (!one.has) continue;
      let drawn = win.samples.get(`${one.theme.name}:${win.catalogue.version}`);
      if (!drawn) {
        drawn = await api(W.previewPath('theme sample', one.theme.name, ''));
        await win.assets.prepare(drawn.layout, drawn.lines);
        win.samples.set(`${one.theme.name}:${win.catalogue.version}`, drawn);
      }
      if (state.section !== 'windows' || win.view !== 'themes') return;
      paintLayout(one.canvas, drawn.layout, drawn.lines);
    }
  } catch (problem) {
    if (problem instanceof SignedOut) return showSignIn();
    notice(problem.message, true);
  }
}

// ---- the client's art and hues ----

/**
 * What the client's folder has: the numbers of its pictures (with their sizes, and which begin frames) and item
 * art, and the items' names. Fetched once, and again while the server is still reading the pictures' sizes.
 */
async function loadArtIndex() {
  await windowTools();
  if (win.index && !win.index.sizing) return win.index;
  // Asked of the server each time the page needs it (the server keeps it): a browser's copy may be of other art.
  const response = await fetch('/api/art/index', {
    headers: shardHeaders(),
    credentials: 'same-origin',
    cache: 'no-cache',
  });
  if (response.status === 401) throw new SignedOut();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `The server answered ${response.status}.`);
  const gumps = W.expandRuns(data.gumps);
  const items = W.expandRuns(data.items);
  const names = data.names ?? [];
  win.index = {
    gumps,
    has: new Set(gumps),
    sizing: !data.sizes,
    frames: new Set(W.frameSets(gumps, data.sizes)),
    items,
    names,
    nameOf: new Map(items.map((id, i) => [id, names[i] ?? ''])),
  };
  return win.index;
}

/** hues.mul: every hue's colours and names, fetched once. */
async function loadHues() {
  await windowTools();
  if (win.hues) return win.hues;
  const response = await fetch('/api/art/hues', {
    headers: shardHeaders(),
    credentials: 'same-origin',
  });
  if (response.status === 401) throw new SignedOut();
  if (!response.ok) throw new Error('The client folder has no hues.');
  win.hues = win.lib.decodeHues(await response.arrayBuffer());
  return win.hues;
}

/** The art browser's state for pictures for windows ('gumps') or item art ('items'). */
const artOf = (kind) =>
  kind === 'gumps'
    ? {
        search: 'gumpSearch',
        chosen: 'gump',
        hue: 'gumpHue',
        layout: (id, hue) => `{ gumppic 0 0 ${id}${hue > 0 ? ` hue=${hue - 1}` : ''} }`,
        word: 'picture',
      }
    : {
        search: 'itemSearch',
        chosen: 'item',
        hue: 'itemHue',
        layout: (id, hue) => `{ tilepichue 0 0 ${id} ${hue} }`,
        word: 'item art',
      };

/** What was typed in an art browser's search. */
const asked = (kind) => W.parseSearch(kind === 'gumps' ? win.gumpSearch : win.itemSearch);

/** The numbers on show in an art browser, for what was typed. */
function artShown(kind) {
  const index = win.index;
  if (!index) return [];
  if (kind === 'gumps') {
    const ids = win.gumpFrames ? index.gumps.filter((id) => index.frames.has(id)) : index.gumps;
    return W.artMatching(ids, win.gumpSearch);
  }
  return W.artMatching(index.items, win.itemSearch, index.names);
}

function enterArt(root, kind) {
  const art = artOf(kind);
  let typing;
  const search = el('input', {
    type: 'search',
    class: 'search wide',
    value: win[art.search],
    placeholder:
      kind === 'gumps'
        ? 'A number, 0x number, or a range: 9000-9100'
        : 'A name, a number, or a range: lantern, 0xa25, 0xf00-0xfff',
    'aria-label': kind === 'gumps' ? 'Find a picture by number' : 'Find item art by name or number',
    oninput: () => {
      clearTimeout(typing);
      typing = setTimeout(() => {
        win[art.search] = search.value;
        parts.grid.scrollTop = 0;
        const asked = W.parseSearch(search.value);
        if (asked.kind === 'number') win[art.chosen] = asked.id;
        drawArt(kind);
      }, 250);
    },
  });
  const frames =
    kind === 'gumps' &&
    chips(
      'Which pictures',
      [
        [false, 'All'],
        [true, 'Frames'],
      ],
      win.gumpFrames,
      (only) => {
        win.gumpFrames = only;
        [...frames.children].forEach((chip, i) =>
          chip.setAttribute('aria-pressed', String(i === (only ? 1 : 0))),
        );
        parts.grid.scrollTop = 0;
        drawArt(kind);
      },
    );
  parts.sizer = el('div', { class: 'art-sizer' });
  parts.grid = el(
    'div',
    {
      class: 'art-grid',
      tabindex: 0,
      'aria-label': kind === 'gumps' ? 'Pictures for windows' : 'Item art',
      onscroll: () => drawArtGrid(kind),
    },
    parts.sizer,
  );
  parts.artPicture = el('canvas', { class: 'preview art-big', width: 1, height: 1 });
  parts.artFrame = el('canvas', { class: 'preview', width: 1, height: 1, hidden: true });
  parts.artHue = el('input', {
    type: 'number',
    min: 0,
    max: 3000,
    value: win[art.hue],
    'aria-label': 'Hue',
    oninput: () => {
      win[art.hue] = Math.max(0, Math.min(3000, Math.round(Number(parts.artHue.value) || 0)));
      drawArtChosen(kind);
    },
  });
  root.append(
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'grow3' },
        el(
          'div',
          { class: 'card-head' },
          el('h2', null, kind === 'gumps' ? 'Pictures for windows' : 'Item art'),
          (parts.artCount = el('span', { class: 'muted' })),
        ),
        el('div', { class: 'deco-pad' }, search, frames),
        parts.grid,
      ),
      el(
        'div',
        { class: 'stack grow2' },
        card(
          { class: 'pad' },
          (parts.artName = el('h2')),
          (parts.artWords = el('p', { class: 'muted' })),
          el('div', { class: 'art-view' }, parts.artPicture),
          el(
            'div',
            { class: 'row deco-line' },
            el('label', { class: 'inline' }, 'In hue', parts.artHue),
            (parts.artHueName = el('span', { class: 'muted' })),
          ),
          parts.artFrame,
          (parts.artCopies = el('div')),
        ),
      ),
    ),
  );
}

/** Fills an art browser: the grid for what was typed, and the one chosen. */
async function drawArt(kind) {
  if (!parts.grid) return;
  try {
    await loadArtIndex();
    await loadHues();
  } catch (problem) {
    if (problem instanceof SignedOut) return showSignIn();
    parts.artCount.textContent = '';
    parts.sizer.replaceChildren(el('p', { class: 'empty' }, problem.message));
    return;
  }
  if (state.section !== 'windows' || win.view !== kind) return;
  win.artIds = artShown(kind);
  const art = artOf(kind);
  // The first on show is chosen where none is, or the one chosen is not among them (frames alone, say).
  if (
    win.artIds.length > 0 &&
    !win.artIds.includes(win[art.chosen]) &&
    asked(kind).kind !== 'number'
  )
    win[art.chosen] = win.artIds[0];
  const total = kind === 'gumps' ? win.index.gumps.length : win.index.items.length;
  parts.artCount.textContent =
    kind === 'gumps' && win.gumpFrames && win.index.sizing
      ? 'Finding the frames: the server is reading the pictures’ sizes'
      : win.artIds.length === total
        ? `${total.toLocaleString()} in the client`
        : `${win.artIds.length.toLocaleString()} of ${total.toLocaleString()}`;
  parts.sizer.style.height = '0px';
  drawArtGrid(kind, true);
  drawArtChosen(kind);
  // The frames are known once the server has read every picture's size: asked again until it has.
  if (kind === 'gumps' && win.index.sizing && !win.sizingTimer)
    win.sizingTimer = setTimeout(() => {
      win.sizingTimer = undefined;
      if (state.section === 'windows' && win.view === 'gumps') void drawArt('gumps');
    }, 3000);
}

/** Item art's name, as tiledata.mul gives it. */
const itemName = (id) => {
  const name = win.index?.nameOf.get(id);
  return name === undefined ? '' : name || 'unnamed';
};

/** The tiles of an art browser that are in view, of which only those are ever made. */
async function drawArtGrid(kind, scroll = false) {
  const grid = parts.grid;
  const ids = win.artIds ?? [];
  if (!grid || !win.index) return;
  const art = artOf(kind);
  const columns = Math.max(1, Math.floor(grid.clientWidth / ART_TILE.w));
  parts.sizer.style.height = `${Math.max(Math.ceil(ids.length / columns) * ART_TILE.h, 48)}px`;
  if (scroll) {
    const at = ids.indexOf(win[art.chosen]);
    if (at >= 0) {
      const top = Math.floor(at / columns) * ART_TILE.h;
      if (top < grid.scrollTop || top + ART_TILE.h > grid.scrollTop + grid.clientHeight)
        grid.scrollTop = Math.max(0, top - ART_TILE.h);
    }
  }
  const first = Math.floor(grid.scrollTop / ART_TILE.h) * columns;
  const last = Math.min(
    ids.length,
    (Math.ceil((grid.scrollTop + grid.clientHeight) / ART_TILE.h) + 1) * columns,
  );
  const shown = ids.slice(first, last);
  const tiles = shown.map((id, i) => {
    const at = first + i;
    const canvas = el('canvas', { width: 62, height: 54 });
    const name = kind === 'items' ? itemName(id) : win.index.frames.has(id) ? 'a frame' : '';
    const tile = el(
      'button',
      {
        type: 'button',
        class: 'art-tile',
        'aria-pressed': String(id === win[art.chosen]),
        title: `${name ? `${name} ` : ''}0x${id.toString(16)} (${id})`,
        onclick: () => {
          win[art.chosen] = id;
          for (const other of parts.sizer.children)
            other.setAttribute('aria-pressed', String(other === tile));
          drawArtChosen(kind);
        },
      },
      canvas,
      el('span', null, `0x${id.toString(16)}`),
    );
    tile.style.transform = `translate(${(at % columns) * ART_TILE.w}px, ${Math.floor(at / columns) * ART_TILE.h}px)`;
    return { id, canvas, tile };
  });
  parts.sizer.replaceChildren(
    ...(ids.length === 0
      ? [el('p', { class: 'empty' }, 'Nothing matches.')]
      : tiles.map((t) => t.tile)),
  );
  // The pictures in view are fetched together, then each drawn small.
  // A frame is drawn as a frame, its nine pictures stretched round the tile.
  const thumb = (id) =>
    kind === 'gumps' && win.index.frames.has(id)
      ? `{ resizepic 0 0 ${id} 62 54 }`
      : art.layout(id, 0);
  const layout = shown.map(thumb).join('');
  try {
    await win.assets.prepare(layout, []);
  } catch (problem) {
    if (problem instanceof SignedOut) return showSignIn();
    return;
  }
  const scratch = document.createElement('canvas');
  for (const { id, canvas } of tiles) {
    if (!canvas.isConnected) continue;
    paintLayout(scratch, thumb(id));
    drawFit(canvas, scratch.width > 1 ? scratch : null);
  }
}

/** The one chosen in an art browser: drawn at its size in its hue, what it is, and what can be copied. */
async function drawArtChosen(kind) {
  if (!parts.artPicture || !win.index) return;
  const art = artOf(kind);
  const id = win[art.chosen];
  const hue = win[art.hue];
  if (document.activeElement !== parts.artHue) parts.artHue.value = hue;
  parts.artHueName.textContent =
    hue === 0 ? 'Its own colours' : (win.hues?.names[hue - 1] ?? '') || `hue ${hue}`;
  if (id < 0) {
    parts.artName.textContent = 'Nothing chosen';
    parts.artWords.textContent = '';
    parts.artCopies.replaceChildren();
    return;
  }
  const frame = kind === 'gumps' && win.index.frames.has(id);
  const layout = art.layout(id, hue);
  const frameLayout = `{ resizepic 0 0 ${id} 220 120 }`;
  await win.assets.prepare(layout + (frame ? frameLayout : ''), []).catch(() => undefined);
  if (win[art.chosen] !== id || !parts.artPicture.isConnected) return;
  const drawn = paintLayout(parts.artPicture, layout);
  // Small art is shown twice its size, its pixels kept square.
  parts.artPicture.style.width = `${drawn.width * (drawn.width <= 160 && drawn.height <= 160 ? 2 : 1)}px`;
  const has = drawn.width > 0;
  const size = has ? `${drawn.width} × ${drawn.height}` : '';
  parts.artName.textContent = `${kind === 'items' ? `${itemName(id) || 'Item art'} ` : ''}0x${id.toString(16)} (${id})`;
  parts.artWords.textContent = !has
    ? `The client has no ${art.word} by this number.`
    : [
        size,
        frame &&
          'the first of nine pictures in a row: a frame, as resizepic stretches it (below, 220 × 120)',
      ]
        .filter(Boolean)
        .join(', ');
  parts.artFrame.hidden = !frame;
  if (frame) paintLayout(parts.artFrame, frameLayout);
  // A button's pair: the next picture, of the same size.
  const next = kind === 'gumps' && has ? win.assets.gump(id + 1) : undefined;
  if (kind === 'gumps' && has && next === undefined && win.index.has.has(id + 1))
    await win.assets.prepare(`{ gumppic 0 0 ${id + 1} }`, []).catch(() => undefined);
  const pair = (() => {
    const other = kind === 'gumps' ? win.assets.gump(id + 1) : undefined;
    return Boolean(other && other.width === drawn.width && other.height === drawn.height);
  })();
  parts.artCopies.replaceChildren(
    has
      ? copyRows(kind === 'gumps' ? W.gumpCopies(id, { frame, pair }) : W.itemCopies(id, hue))
      : '',
  );
}

// ---- the hues ----

const HUE_SIZE = 12;
const HUE_ACROSS = 60;

function enterHues(root) {
  let typing;
  const search = el('input', {
    type: 'search',
    class: 'search wide',
    value: win.hueSearch,
    placeholder: 'A name, a number, or a range: red, 0x21, 1100-1200',
    'aria-label': 'Find a hue by name or number',
    oninput: () => {
      clearTimeout(typing);
      typing = setTimeout(() => {
        win.hueSearch = search.value;
        const asked = W.parseSearch(search.value);
        if (asked.kind === 'number') win.hue = Math.max(1, asked.id);
        drawHueBrowser();
      }, 250);
    },
  });
  const pick = (hue) => {
    const count = win.hues ? win.hues.colors.length / 32 : 0;
    if (hue >= 1 && hue <= count) {
      win.hue = hue;
      drawHueBrowser();
    }
  };
  parts.hueMap = el('canvas', {
    tabindex: 0,
    role: 'slider',
    'aria-label': 'Hues: click one, or use the arrow keys, to choose it',
    'aria-valuemin': 1,
    onclick: (event) => {
      const box = parts.hueMap.getBoundingClientRect();
      const cell = box.width / HUE_ACROSS;
      pick(
        Math.floor((event.clientY - box.top) / cell) * HUE_ACROSS +
          Math.floor((event.clientX - box.left) / cell) +
          1,
      );
    },
    onkeydown: (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -HUE_ACROSS, ArrowDown: HUE_ACROSS }[
        event.key
      ];
      if (step !== undefined) {
        event.preventDefault();
        pick(win.hue + step);
      } else if (event.key === 'Home') pick(1);
      else if (event.key === 'End') pick(win.hues ? win.hues.colors.length / 32 : 1);
    },
  });
  parts.hueRamp = el('canvas', {
    class: 'hue-ramp',
    width: 256,
    height: 20,
    'aria-hidden': 'true',
  });
  parts.huePreview = el('canvas', { class: 'preview', width: 1, height: 1 });
  root.append(
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'grow3' },
        el(
          'div',
          { class: 'card-head' },
          el('h2', null, 'Hues'),
          (parts.hueCount = el('span', { class: 'muted' })),
        ),
        el('div', { class: 'deco-pad' }, search),
        el('div', { class: 'hue-grid' }, parts.hueMap),
      ),
      card(
        { class: 'grow2 pad' },
        (parts.hueTitle = el('h2')),
        (parts.hueWords = el('p', { class: 'muted' })),
        parts.hueRamp,
        (parts.hueShade = el('p', { class: 'muted' }, 'Point at a shade to see its colour.')),
        el('div', { class: 'art-view' }, parts.huePreview),
        (parts.hueCopies = el('div')),
      ),
    ),
  );
  parts.hueRamp.addEventListener('pointermove', (event) => {
    const info = W.hueInfo(win.hues?.colors, win.hues?.names, win.hue);
    if (!info) return;
    const box = parts.hueRamp.getBoundingClientRect();
    const i = Math.max(0, Math.min(31, Math.floor(((event.clientX - box.left) / box.width) * 32)));
    const shade = info.shades[i];
    parts.hueShade.textContent = `Shade ${i + 1} of 32: ${shade.rgb}, 15-bit 0x${shade.color.toString(16).padStart(4, '0')}`;
  });
}

/** The hue browser: every hue as a square, those matching what was typed bright; the one chosen, its shades and how it looks. */
async function drawHueBrowser() {
  if (!parts.hueMap) return;
  try {
    await loadHues();
  } catch (problem) {
    if (problem instanceof SignedOut) return showSignIn();
    parts.hueTitle.textContent = problem.message;
    return;
  }
  if (state.section !== 'windows' || win.view !== 'hues') return;
  const { colors, names } = win.hues;
  const count = colors.length / 32;
  const matching = new Set(W.huesMatching(count, names, win.hueSearch));
  parts.hueCount.textContent =
    matching.size === count
      ? `${count.toLocaleString()} in hues.mul`
      : `${matching.size.toLocaleString()} of ${count.toLocaleString()}`;
  win.hue = Math.max(1, Math.min(count, win.hue));
  const canvas = parts.hueMap;
  canvas.width = HUE_ACROSS * HUE_SIZE;
  canvas.height = Math.ceil(count / HUE_ACROSS) * HUE_SIZE;
  canvas.setAttribute('aria-valuemax', count);
  canvas.setAttribute('aria-valuenow', win.hue);
  canvas.setAttribute('aria-valuetext', `Hue ${win.hue}, ${names[win.hue - 1] || 'unnamed'}`);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let hue = 1; hue <= count; hue++) {
    const x = ((hue - 1) % HUE_ACROSS) * HUE_SIZE;
    const y = Math.floor((hue - 1) / HUE_ACROSS) * HUE_SIZE;
    ctx.globalAlpha = matching.has(hue) ? 1 : 0.12;
    ctx.fillStyle = W.hueInfo(colors, names, hue).rgb;
    ctx.fillRect(x + 1, y + 1, HUE_SIZE - 2, HUE_SIZE - 2);
  }
  ctx.globalAlpha = 1;
  const x = ((win.hue - 1) % HUE_ACROSS) * HUE_SIZE;
  const y = Math.floor((win.hue - 1) / HUE_ACROSS) * HUE_SIZE;
  ctx.strokeStyle = cssVar('--ink', '#18202b');
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, HUE_SIZE - 2, HUE_SIZE - 2);

  const info = W.hueInfo(colors, names, win.hue);
  parts.hueTitle.textContent = `Hue ${info.hue} (0x${info.hue.toString(16)})`;
  parts.hueWords.textContent = `${info.name || 'Unnamed'}. Shown by ${info.rgb}, 15-bit 0x${info.color.toString(16).padStart(4, '0')}.`;
  const ramp = parts.hueRamp.getContext('2d');
  info.shades.forEach((shade, i) => {
    ramp.fillStyle = shade.rgb;
    ramp.fillRect(i * 8, 0, 8, 20);
  });
  parts.hueCopies.replaceChildren(copyRows(W.hueCopies(info)));
  // Words in it as `text` draws them, an item and a picture in it, on the standard frame.
  const layout = `{ resizepic 0 0 5054 260 96 }{ text 14 12 ${info.hue - 1} 0 }{ text 14 32 ${info.hue - 1} 1 }{ tilepichue 150 20 3989 ${info.hue} }{ tilepichue 196 14 7939 ${info.hue} }`;
  const lines = ['The quick brown fox', `Hue ${info.hue}`];
  await win.assets.prepare(layout, lines).catch(() => undefined);
  if (parts.huePreview.isConnected) paintLayout(parts.huePreview, layout, lines);
}

// ---- effects: the effects scripts name, planned by the server and drawn here as the client plays them ----
//
// The server plans an effect (/api/effects/plan: every effect the client would
// be sent, when and where); the page draws it over a patch of ground from the
// client's own art, each picture through its frames as animdata.mul has them,
// in its hue and blending, so that an effect can be made and tried without a
// character in the game. "Play in the game" plays it where your character
// stands.

/** What is chosen on the Effects view. */
const fx = {
  catalogue: null,
  search: '',
  effect: '',
  /** The numbers asked for, by key, for the effect chosen. */
  numbers: {},
  facing: 2,
  target: { dx: 6, dy: 2 },
  seed: 1,
  plan: null,
  problem: '',
  /** Seconds into the plan drawn, whether it plays on, and when it was last drawn. */
  at: 0,
  playing: true,
  last: 0,
  raf: 0,
  /** How each picture is animated, by graphic (null where it is not), and each picture drawn in a hue, by `graphic:hue`. */
  anims: new Map(),
  pictures: new Map(),
  /** Seconds after the end before it plays again. */
  rest: 1.2,
  /** Browsing the effects, or making one (`make`): its name, words, numbers and definition as typed. */
  mode: 'browse',
  draft: { name: '', description: '', group: '', numbers: '{}', definition: '', editing: '' },
};

/** Effects to start one from, as definitions. */
const FX_EXAMPLES = {
  'A burst of fire': {
    numbers: { range: { label: 'Range', least: 1, most: 10, default: 3 } },
    definition: {
      pattern: { burst: '$range' },
      looks: [
        { graphic: 14089, blend: 'half transparent', duration: 20 },
        { graphic: 13401, duration: 20, delay: 0.2 },
      ],
      every: 0.1,
      sound: 520,
    },
  },
  'A warning, then a blast': {
    numbers: { range: { label: 'Range', least: 1, most: 8, default: 3 } },
    definition: {
      telegraph: { disc: '$range' },
      seconds: 1.5,
      strike: { preset: 'fire explosion', numbers: { range: '$range' } },
    },
  },
  'Words in sparkles': {
    numbers: { hue: { label: 'Hue', least: 0, most: 3000, default: 1153 } },
    definition: {
      pattern: { words: 'HELLO' },
      looks: [{ graphic: 14186, hue: '$hue', blend: 'lighten more', duration: 40 }],
      every: 0.3,
      sound: 503,
    },
  },
  'A spinning star': {
    numbers: { range: { label: 'Range', least: 2, most: 8, default: 5 } },
    definition: {
      pattern: { star: '$range', points: 6, skip: 2, spin: 15 },
      looks: [{ graphic: 14186, hue: { byStep: [1153, 1281, 1289, 33] }, blend: 'lighten more' }],
      every: 0.12,
    },
  },
  'Rain, at random': {
    numbers: { range: { label: 'Range', least: 2, most: 10, default: 5 } },
    definition: {
      each: { scatter: 20, radius: '$range', steps: 10 },
      play: {
        choose: [
          { effect: { lightning: true, sound: 41 }, weight: 1 },
          { effect: { pattern: { point: true }, looks: [{ graphic: 14120 }] }, weight: 3 },
        ],
      },
      every: 0.2,
    },
  },
};

const FACINGS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
];

/** The client's milliseconds a fixed effect lasts for each unit of its duration, and the frame time for each of its speed (ClassicUO). */
const DURATION_MS = 50;

/** How each graphic is animated (/api/art/animations), fetched for those not yet known. */
async function fetchAnimations(graphics) {
  const wanted = [...new Set(graphics)].filter((g) => !fx.anims.has(g));
  for (let i = 0; i < wanted.length; i += 100) {
    const chunk = wanted.slice(i, i + 100);
    const response = await fetch(`/api/art/animations?ids=${chunk.join(',')}`, {
      headers: shardHeaders(),
      credentials: 'same-origin',
    });
    if (response.status === 401) throw new SignedOut();
    const found = response.ok ? await response.json().catch(() => ({})) : {};
    for (const g of chunk) fx.anims.set(g, found[String(g)] ?? null);
  }
}

/** A picture of item art in a hue, drawn once and kept: a canvas, or null where the client has none. */
function fxPicture(graphic, hue) {
  const key = `${graphic}:${hue}`;
  if (fx.pictures.has(key)) return fx.pictures.get(key);
  const canvas = document.createElement('canvas');
  const drawn = paintLayout(
    canvas,
    hue > 0 ? `{ tilepichue 0 0 ${graphic} ${hue} }` : `{ tilepic 0 0 ${graphic} }`,
  );
  const picture = drawn.width > 1 ? canvas : null;
  fx.pictures.set(key, picture);
  return picture;
}

/** Every graphic a plan can show: each shot's, and every frame of its animation. */
const fxGraphics = (plan) => {
  const all = new Set();
  for (const shot of plan.shots) {
    if (shot.kind === 'lightning') continue;
    all.add(shot.graphic);
    for (const frame of fx.anims.get(shot.graphic)?.frames ?? []) all.add(frame);
  }
  return [...all];
};

/** Fetches the plan for what is chosen, and the art it needs. */
/** The draft's numbers as typed, each at what it is if not said; or what is wrong with them. */
function draftNumbers() {
  const typed = JSON.parse(fx.draft.numbers || '{}');
  const values = {};
  for (const [key, spec] of Object.entries(typed)) values[key] = Number(spec?.default ?? 0);
  return { typed, values };
}

/** The plan of the effect being made, from its definition as typed. */
async function loadDraftPlan() {
  let definition;
  let numbers;
  try {
    definition = JSON.parse(fx.draft.definition);
    numbers = draftNumbers().values;
  } catch (problem) {
    fx.plan = null;
    fx.problem = `Not JSON yet: ${problem.message}`;
    drawEffectInfo();
    return;
  }
  const query = new URLSearchParams({
    definition: JSON.stringify(definition),
    numbers: JSON.stringify(numbers),
    seed: String(fx.seed),
    facing: String(fx.facing),
    tx: String(fx.target.dx),
    ty: String(fx.target.dy),
  });
  await showPlan(query.toString());
}

async function loadEffectPlan() {
  if (fx.mode === 'make') return loadDraftPlan();
  const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
  if (!effect) return;
  const query = new URLSearchParams({ effect: effect.name, seed: String(fx.seed) });
  for (const n of effect.numbers)
    if (fx.numbers[n.key] !== undefined) query.set(n.key, String(fx.numbers[n.key]));
  if (effect.aims === 'facing') query.set('facing', String(fx.facing));
  if (effect.aims === 'target') {
    query.set('tx', String(fx.target.dx));
    query.set('ty', String(fx.target.dy));
  }
  await showPlan(query.toString());
}

/** Fetches a plan, and the art it needs, and draws it. */
async function showPlan(asked) {
  fx.asked = asked;
  try {
    const plan = await api(`/api/effects/plan?${asked}`);
    if (fx.asked !== asked) return;
    await windowTools();
    await fetchAnimations(plan.shots.filter((s) => s.kind !== 'lightning').map((s) => s.graphic));
    const graphics = fxGraphics(plan);
    await win.assets.prepare(graphics.map((g) => `{ tilepic 0 0 ${g} }`).join(''), []);
    if (fx.asked !== asked) return;
    fx.plan = plan;
    fx.problem = '';
    fx.at = 0;
  } catch (problem) {
    if (problem instanceof SignedOut) return void showSignIn();
    fx.plan = null;
    fx.problem = problem.message;
  }
  drawEffectInfo();
  startEffectClock();
}

/** The time drawn moves on with the clock while it plays, round again after a rest. */
function startEffectClock() {
  cancelAnimationFrame(fx.raf);
  fx.last = performance.now();
  const tick = (now) => {
    if (!parts.fxCanvas?.isConnected) return;
    const dt = (now - fx.last) / 1000;
    fx.last = now;
    if (fx.playing && fx.plan) {
      fx.at += dt;
      const end = fxEnd(fx.plan);
      if (fx.at > end + fx.rest) fx.at = 0;
      if (parts.fxTime && document.activeElement !== parts.fxTime)
        parts.fxTime.value = String(Math.min(fx.at, end));
    }
    paintEffect();
    fx.raf = requestAnimationFrame(tick);
  };
  fx.raf = requestAnimationFrame(tick);
}

/** When the last of it is gone from the screen. */
const fxEnd = (plan) =>
  Math.max(
    0,
    ...plan.shots.map((s) =>
      s.kind === 'moving'
        ? (s.lands ?? s.t)
        : s.t + (s.kind === 'lightning' ? 0.4 : (s.duration * DURATION_MS) / 1000),
    ),
  );

/** Where a tile is drawn: its diamond's middle, from the plan's middle. */
const fxScreen = (o) => ({ x: (o.dx - o.dy) * 22, y: (o.dx + o.dy) * 22 - (o.dz ?? 0) * 4 });

const BLEND_DRAW = {
  normal: ['source-over', 1],
  darken: ['multiply', 1],
  lighten: ['screen', 1],
  'lighten more': ['lighter', 1],
  'lighten less': ['screen', 0.65],
  'half transparent': ['source-over', 0.5],
  shadow: ['multiply', 0.75],
};

/** Draws the plan as it is at the time chosen. */
function paintEffect() {
  const canvas = parts.fxCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const plan = fx.plan;
  const { width, height } = canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1b1f17';
  ctx.fillRect(0, 0, width, height);
  if (!plan) return;
  // The ground it covers, as far as its farthest tile, and a little more.
  const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
  const targetAt = effect?.aims === 'target' ? { dx: fx.target.dx, dy: fx.target.dy, dz: 0 } : null;
  let reach = 2;
  for (const s of plan.shots) {
    reach = Math.max(reach, Math.abs(s.at.dx), Math.abs(s.at.dy));
    if (s.to && s.to !== 'target') reach = Math.max(reach, Math.abs(s.to.dx), Math.abs(s.to.dy));
  }
  if (targetAt) reach = Math.max(reach, Math.abs(targetAt.dx), Math.abs(targetAt.dy));
  reach += 1;
  const scale = Math.min(
    1.5,
    (width - 20) / (reach * 2 * 44 + 44),
    (height - 40) / (reach * 2 * 44 + 120),
  );
  ctx.save();
  ctx.translate(width / 2, height / 2 + 30 * scale);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;
  // The tiles, as the client's diamonds.
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1 / scale;
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const { x, y } = fxScreen({ dx, dy });
      ctx.beginPath();
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x + 22, y);
      ctx.lineTo(x, y + 22);
      ctx.lineTo(x - 22, y);
      ctx.closePath();
      ctx.stroke();
    }
  // Where it is played, and its target.
  const mark = (o, colour) => {
    const { x, y } = fxScreen(o);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, y - 22);
    ctx.lineTo(x + 22, y);
    ctx.lineTo(x, y + 22);
    ctx.lineTo(x - 22, y);
    ctx.closePath();
    ctx.fill();
  };
  mark({ dx: 0, dy: 0 }, 'rgba(120,170,255,0.25)');
  if (targetAt) mark(targetAt, 'rgba(255,120,120,0.25)');
  // What shows now, the farthest back first.
  const t = fx.at;
  const shown = [];
  for (const s of plan.shots) {
    if (t < s.t) continue;
    if (s.kind === 'lightning') {
      if (t <= s.t + 0.4) shown.push({ s, where: s.at, depth: s.at.dx + s.at.dy });
      continue;
    }
    if (s.kind === 'moving') {
      const lands = s.lands ?? s.t;
      if (t > lands) continue;
      const to = s.to === 'target' ? (targetAt ?? s.at) : s.to;
      const along = lands > s.t ? (t - s.t) / (lands - s.t) : 1;
      const where = {
        dx: s.at.dx + (to.dx - s.at.dx) * along,
        dy: s.at.dy + (to.dy - s.at.dy) * along,
        dz: s.at.dz + ((to.dz ?? 0) - s.at.dz) * along,
      };
      shown.push({ s, where, depth: where.dx + where.dy + 0.5 });
      continue;
    }
    if (t > s.t + (s.duration * DURATION_MS) / 1000) continue;
    shown.push({ s, where: s.at, depth: s.at.dx + s.at.dy + s.at.dz / 100 });
  }
  shown.sort((a, b) => a.depth - b.depth);
  for (const { s, where } of shown) {
    const { x, y } = fxScreen(where);
    if (s.kind === 'lightning') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff6a8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      let [lx, ly] = [x + 30, y - 260];
      ctx.moveTo(lx, ly);
      for (let i = 1; i <= 8; i++) {
        lx = x + (i === 8 ? 0 : Math.sin(s.t * 97 + i * 13) * 18);
        ly = y - 260 + (i * 260) / 8;
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
      continue;
    }
    // The frame showing now: each held its interval × speed × 10 ms, as the client turns them.
    const anim = fx.anims.get(s.graphic);
    let graphic = s.graphic;
    if (anim?.frames.length) {
      const each = Math.max(1, anim.interval) * Math.max(1, s.speed) * 10;
      graphic = anim.frames[Math.floor(((t - s.t) * 1000) / each) % anim.frames.length];
    }
    const picture = fxPicture(graphic, s.hue);
    if (!picture) continue;
    const [operation, alpha] = BLEND_DRAW[s.blend] ?? BLEND_DRAW.normal;
    ctx.globalCompositeOperation = operation;
    ctx.globalAlpha = alpha;
    ctx.drawImage(picture, Math.round(x - picture.width / 2), Math.round(y + 22 - picture.height));
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#c9d1c0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`${t.toFixed(2)}s`, 8, height - 8);
}

/** What the chosen effect is, its numbers, and what its plan comes to. */
function drawEffectInfo() {
  const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
  if (!parts.fxTitle) return;
  // Placing and editing are for an effect chosen, not one being made; editing only for one made on the panel.
  if (parts.fxBrowseOnly) parts.fxBrowseOnly.hidden = fx.mode === 'make';
  if (parts.fxEdit) parts.fxEdit.hidden = !effect?.definition;
  if (fx.mode === 'make') {
    parts.fxTitle.textContent = fx.draft.editing ? `Editing ${fx.draft.editing}` : 'A new effect';
    parts.fxWords.textContent =
      'Write it as JSON: parts (pattern, missile, sequence, together, repeat, wait, at, each, lightning, choose, telegraph, preset) made of shapes and looks. Its numbers are used as "$key". docs/effects.md has them all.';
  } else parts.fxTitle.textContent = effect ? effect.name : 'No effect chosen';
  if (fx.mode !== 'make')
    parts.fxWords.textContent = effect
      ? `${effect.description}${effect.definition ? ' Made on the panel: Edit changes it.' : effect.file ? ` Declared in ${effect.file.replace(/^.*\/scripts\//, 'scripts/').replace(/\?.*$/, '')}.` : ''}`
      : '';
  const plan = fx.plan;
  parts.fxStats.textContent = fx.problem
    ? fx.problem
    : plan
      ? [
          `${plan.shots.length.toLocaleString()} effects sent`,
          `over ${plan.lasts.toFixed(2)}s`,
          `${new Set(plan.touches.map((t) => `${t.at.dx},${t.at.dy}`)).size} tiles reached`,
          plan.landings.length ? `${plan.landings.length} landing` : '',
          plan.sounds.length ? `${plan.sounds.length} sounds` : '',
          plan.trimmed ? `${plan.trimmed} left out to keep within the most` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Planning…';
  if (parts.fxTime && plan) {
    parts.fxTime.max = String(fxEnd(plan).toFixed(2));
    parts.fxTime.step = '0.01';
  }
}

/** The controls for the chosen effect's numbers, and its aim. */
function drawEffectControls() {
  const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
  if (!parts.fxControls) return;
  if (fx.mode === 'make') return drawEffectEditor();
  if (!effect) return void parts.fxControls.replaceChildren();
  let typing;
  const again = () => {
    clearTimeout(typing);
    typing = setTimeout(() => void loadEffectPlan(), 200);
  };
  const number = (label, value, least, most, set) =>
    el(
      'label',
      { class: 'field' },
      el('span', null, label),
      el('input', {
        type: 'number',
        min: least,
        max: most,
        value,
        oninput: (event) => {
          const n = Number(event.target.value);
          if (Number.isFinite(n)) {
            set(Math.max(least, Math.min(most, Math.round(n))));
            again();
          }
        },
      }),
    );
  parts.fxControls.replaceChildren(
    ...[
      ...effect.numbers.map((n) =>
        number(
          n.label,
          fx.numbers[n.key] ?? n.default,
          n.least,
          n.most,
          (v) => (fx.numbers[n.key] = v),
        ),
      ),
      effect.aims === 'facing' &&
        el(
          'label',
          { class: 'field' },
          el('span', null, 'Facing'),
          el(
            'select',
            {
              onchange: (event) => {
                fx.facing = Number(event.target.value);
                again();
              },
            },
            ...FACINGS.map((name, i) =>
              el('option', { value: i, selected: i === fx.facing }, name),
            ),
          ),
        ),
      effect.aims === 'target' && [
        number('Target across', fx.target.dx, -12, 12, (v) => (fx.target.dx = v)),
        number('Target down', fx.target.dy, -12, 12, (v) => (fx.target.dy = v)),
      ],
    ]
      .flat()
      .filter(Boolean),
  );
}

function drawEffectList() {
  if (!parts.fxList) return;
  const words = fx.search.trim().toLowerCase();
  const effects = (fx.catalogue?.effects ?? []).filter(
    (one) => !words || `${one.name} ${one.group} ${one.description}`.toLowerCase().includes(words),
  );
  const groups = new Map();
  for (const one of effects) groups.set(one.group, [...(groups.get(one.group) ?? []), one]);
  parts.fxList.replaceChildren(
    ...(effects.length === 0
      ? [
          el(
            'p',
            { class: 'empty' },
            fx.catalogue?.available === false
              ? 'No script has named any effects.'
              : 'Nothing matches.',
          ),
        ]
      : [...groups].flatMap(([group, list]) => [
          el(
            'p',
            { class: 'window-head' },
            el('span', null, group),
            el('span', { class: 'muted' }, String(list.length)),
          ),
          ...list.map((one) =>
            el(
              'button',
              {
                type: 'button',
                class: 'script-row',
                role: 'option',
                'aria-selected': String(one.name === fx.effect),
                onclick: () => chooseEffect(one.name),
              },
              el('span', { class: 'script-name' }, one.name),
              el('span', { class: 'script-about' }, one.description),
            ),
          ),
        ])),
  );
}

function chooseEffect(name) {
  fx.mode = 'browse';
  fx.effect = name;
  fx.numbers = {};
  fx.plan = null;
  drawEffectList();
  drawEffectControls();
  drawEffectInfo();
  void loadEffectPlan();
}

/** The editor for an effect being made: its name, words, numbers and definition, checked as typed. */
function drawEffectEditor() {
  let typing;
  const again = () => {
    clearTimeout(typing);
    typing = setTimeout(() => void loadDraftPlan(), 350);
  };
  const field = (label, key, attrs = {}) =>
    el(
      'label',
      { class: 'field wide' },
      el('span', null, label),
      el(attrs.rows ? 'textarea' : 'input', {
        ...attrs,
        class: attrs.rows ? 'fx-code' : '',
        spellcheck: 'false',
        value: fx.draft[key],
        oninput: (event) => {
          fx.draft[key] = event.target.value;
          if (key === 'numbers' || key === 'definition') again();
        },
      }),
    );
  const definition = field('Definition (JSON)', 'definition', { rows: 14 });
  const numbers = field('Numbers (JSON: each key, with label, least, most, default)', 'numbers', {
    rows: 4,
  });
  // A textarea's value is set as text, not as an attribute.
  definition.querySelector('textarea').value = fx.draft.definition;
  numbers.querySelector('textarea').value = fx.draft.numbers;
  const example = el(
    'select',
    {
      'aria-label': 'Start from an example',
      onchange: (event) => {
        const chosen = FX_EXAMPLES[event.target.value];
        if (!chosen) return;
        fx.draft.numbers = JSON.stringify(chosen.numbers, null, 2);
        fx.draft.definition = JSON.stringify(chosen.definition, null, 2);
        drawEffectEditor();
        void loadDraftPlan();
      },
    },
    el('option', { value: '' }, 'Start from an example…'),
    ...Object.keys(FX_EXAMPLES).map((name) => el('option', { value: name }, name)),
  );
  parts.fxControls.replaceChildren(
    el(
      'div',
      { class: 'fx-editor' },
      el(
        'div',
        { class: 'row deco-line' },
        field('Name', 'name', { placeholder: 'green fire' }),
        field('Group', 'group', { placeholder: 'made on the panel' }),
        example,
      ),
      field('What it looks like', 'description', { placeholder: 'Fire, but green.' }),
      numbers,
      definition,
      el(
        'div',
        { class: 'actions' },
        button(fx.draft.editing ? 'Save' : 'Make it', () => saveEffectDraft(), ''),
        fx.draft.editing &&
          button(
            'Delete',
            async () => {
              const done = await act(
                '/api/effects/delete',
                { name: fx.draft.editing },
                {
                  title: `Delete ${fx.draft.editing}?`,
                  text: 'Placed effects of it play no more.',
                  ok: 'Delete',
                },
              );
              if (!done) return;
              fx.catalogue = await api('/api/effects');
              fx.mode = 'browse';
              fx.effect = fx.catalogue.effects[0]?.name ?? '';
              drawEffectsAll();
            },
            'danger',
          ),
        button('Cancel', () => {
          fx.mode = 'browse';
          drawEffectsAll();
        }),
      ),
    ),
  );
}

/**
 * Saves the effect being made, as a definition of the kind `effect`. One being edited says the name it had, so a
 * rename onto the name of another effect is refused (that one is not put in its place) and the old name goes in the
 * same save. Whether it was saved.
 */
async function saveEffectDraft() {
  let definition;
  let numbers;
  try {
    definition = JSON.parse(fx.draft.definition);
    numbers = draftNumbers().typed;
  } catch (problem) {
    notice(`Not JSON: ${problem.message}`, true);
    return false;
  }
  const editing = fx.draft.editing;
  const done = await act('/api/definitions/save', {
    kind: 'effect',
    name: fx.draft.name,
    description: fx.draft.description,
    group: fx.draft.group,
    numbers,
    definition,
    ...(editing ? { renamedFrom: editing } : {}),
  });
  if (!done) return false;
  const name = done.name ?? fx.draft.name.trim();
  notice(`${done.new ? 'Made' : 'Saved'} ${name}: play it with [fx ${name}.`);
  fx.catalogue = await api('/api/effects');
  fx.mode = 'browse';
  fx.effect = name;
  fx.numbers = {};
  drawEffectsAll();
  return true;
}

/** Starts making an effect: a new one, or one made before. */
function startMaking(made) {
  fx.mode = 'make';
  fx.draft = made
    ? {
        name: made.name,
        description: made.description,
        group: made.group === 'made on the panel' ? '' : made.group,
        numbers: JSON.stringify(
          Object.fromEntries(made.numbers.map(({ key, ...spec }) => [key, spec])),
          null,
          2,
        ),
        definition: JSON.stringify(made.definition, null, 2),
        editing: made.name,
      }
    : {
        name: '',
        description: '',
        group: '',
        numbers: JSON.stringify(FX_EXAMPLES['A burst of fire'].numbers, null, 2),
        definition: JSON.stringify(FX_EXAMPLES['A burst of fire'].definition, null, 2),
        editing: '',
      };
  drawEffectsAll();
}

/** Everything of the view drawn afresh: the list, the controls, the words, and the plan. */
function drawEffectsAll() {
  if (parts.fxCount) parts.fxCount.textContent = `${fx.catalogue?.effects.length ?? 0}`;
  drawEffectList();
  drawEffectControls();
  drawEffectInfo();
  drawPlacedAndPlaying();
  void loadEffectPlan();
}

/** The effects placed in the world, and what is playing now, with how many effects players are sent. */
async function drawPlacedAndPlaying() {
  if (!parts.fxPlaced) return;
  let playing;
  try {
    [fx.catalogue, playing] = await Promise.all([
      api('/api/effects'),
      api('/api/effects/playing').then((data) => data.playing),
    ]);
  } catch (problem) {
    if (problem instanceof SignedOut) return void showSignIn();
    return;
  }
  if (!parts.fxPlaced?.isConnected) return;
  const placed = fx.catalogue.placed ?? [];
  parts.fxPlaced.replaceChildren(
    ...(placed.length === 0
      ? [
          el(
            'p',
            { class: 'empty' },
            'Nothing is placed. Choose an effect and press "Place here", or [fx place in the game.',
          ),
        ]
      : placed.map((one) =>
          el(
            'div',
            { class: 'row fx-row' },
            el('span', { class: 'grow' }, `${one.id}. ${one.effect}`),
            el(
              'span',
              { class: 'muted' },
              `${one.x}, ${one.y}${one.map ? ` (map ${one.map})` : ''} · every ${one.every}s · ${one.by}`,
            ),
            button(
              'Take away',
              async () => {
                if (await act('/api/effects/unplace', { id: one.id })) void drawPlacedAndPlaying();
              },
              'quiet small',
            ),
          ),
        )),
  );
  const counts = fx.catalogue.counts;
  parts.fxCounts.textContent = counts
    ? `${counts.sent.toLocaleString()} effects sent to players since the server started, ${counts.dropped.toLocaleString()} left out of their share of ${counts.perSecond} a second.`
    : '';
  parts.fxPlaying.replaceChildren(
    ...(playing.length === 0
      ? [el('p', { class: 'empty' }, 'Nothing is playing.')]
      : playing.map((one) =>
          el(
            'div',
            { class: 'row fx-row' },
            el('span', { class: 'grow' }, `${one.label}${one.kind === 'aura' ? ' (aura)' : ''}`),
            el(
              'span',
              { class: 'muted' },
              `${one.x}, ${one.y}${one.lasts === null ? ' · until stopped' : ` · ${one.lasts.toFixed(1)}s`}`,
            ),
            button(
              'Stop',
              async () => {
                if (await act('/api/effects/stop', { id: one.id })) void drawPlacedAndPlaying();
              },
              'quiet small',
            ),
          ),
        )),
  );
}

function enterEffects(root) {
  let typing;
  const search = el('input', {
    type: 'search',
    class: 'search wide',
    value: fx.search,
    placeholder: 'Find an effect: fire, wave, missile…',
    'aria-label': 'Find an effect',
    oninput: () => {
      clearTimeout(typing);
      typing = setTimeout(() => {
        fx.search = search.value;
        drawEffectList();
      }, 150);
    },
  });
  parts.fxCanvas = el('canvas', {
    class: 'fx-stage',
    width: 720,
    height: 520,
    role: 'img',
    'aria-label': 'The effect, drawn as the client plays it',
  });
  parts.fxTime = el('input', {
    type: 'range',
    min: 0,
    max: 1,
    step: 0.01,
    value: 0,
    'aria-label': 'Time into the effect',
    oninput: () => {
      fx.playing = false;
      fx.at = Number(parts.fxTime.value);
      parts.fxPlay.textContent = 'Play';
    },
  });
  parts.fxPlay = button(fx.playing ? 'Pause' : 'Play', () => {
    fx.playing = !fx.playing;
    parts.fxPlay.textContent = fx.playing ? 'Pause' : 'Play';
  });
  root.append(
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'windows-side' },
        el(
          'div',
          { class: 'card-head' },
          el('h2', null, 'Effects'),
          (parts.fxCount = el('span', { class: 'muted' })),
          button('Make a new one', () => startMaking(null), 'quiet small'),
        ),
        el('div', { class: 'script-filters' }, search),
        (parts.fxList = el('div', {
          class: 'script-list',
          role: 'listbox',
          'aria-label': 'Effects',
        })),
      ),
      card(
        { class: 'grow3 pad' },
        el(
          'div',
          { class: 'fx-head' },
          (parts.fxTitle = el('h2')),
          el(
            'div',
            { class: 'actions' },
            parts.fxPlay,
            button('From the start', () => {
              fx.at = 0;
              fx.playing = true;
              parts.fxPlay.textContent = 'Pause';
            }),
            button('Another throw', () => {
              fx.seed = Math.floor(Math.random() * 1e9);
              void loadEffectPlan();
            }),
            button(
              'Play in the game',
              async () => {
                const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
                if (!effect) return;
                const numbers = {};
                for (const n of effect.numbers)
                  if (fx.numbers[n.key] !== undefined) numbers[n.key] = fx.numbers[n.key];
                await act('/api/effects/play', {
                  effect: effect.name,
                  numbers,
                  ...(effect.aims === 'facing' ? { facing: fx.facing } : {}),
                });
              },
              '',
            ),
            (parts.fxBrowseOnly = el(
              'span',
              { class: 'actions' },
              button('Place here…', async () => {
                const effect = fx.catalogue?.effects.find((one) => one.name === fx.effect);
                if (!effect) return;
                const answer = await ask({
                  title: `Place ${effect.name} where you stand`,
                  text: 'It plays there over and over while a player is near, kept with the shard.',
                  fields: [
                    { name: 'every', label: 'Every so many seconds', value: '10', type: 'number' },
                  ],
                  ok: 'Place it',
                });
                if (!answer) return;
                const numbers = {};
                for (const n of effect.numbers)
                  if (fx.numbers[n.key] !== undefined) numbers[n.key] = fx.numbers[n.key];
                if (
                  await act('/api/effects/place', {
                    effect: effect.name,
                    numbers,
                    every: Number(answer.every) || 10,
                    facing: fx.facing,
                  })
                )
                  void drawPlacedAndPlaying();
              }),
              (parts.fxEdit = button('Edit', () => {
                const made = fx.catalogue?.effects.find((one) => one.name === fx.effect);
                if (made?.definition) startMaking(made);
              })),
            )),
          ),
        ),
        (parts.fxWords = el('p', { class: 'muted' })),
        (parts.fxControls = el('div', { class: 'fx-controls' })),
        el('div', { class: 'art-view' }, parts.fxCanvas),
        parts.fxTime,
        (parts.fxStats = el('p', { class: 'muted' })),
        el(
          'p',
          { class: 'muted small' },
          'Drawn here from the client’s art, through each picture’s frames; the blending is near what the client does. "Play in the game" plays it where your character stands, facing the way chosen. Staff play any of these in the game with [fx.',
        ),
      ),
    ),
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'grow1 pad' },
        el('h2', null, 'Placed in the world'),
        el(
          'p',
          { class: 'muted' },
          'Each plays where it was put, over and over, while a player is near.',
        ),
        (parts.fxPlaced = el('div', { class: 'stack' })),
      ),
      card(
        { class: 'grow1 pad' },
        el(
          'div',
          { class: 'fx-head' },
          el('h2', null, 'Playing now'),
          button(
            'Stop all',
            async () => {
              if (await act('/api/effects/stop', { all: true })) void drawPlacedAndPlaying();
            },
            'danger small',
          ),
        ),
        (parts.fxCounts = el('p', { class: 'muted' })),
        (parts.fxPlaying = el('div', { class: 'stack' })),
      ),
    ),
  );
  // What is playing, kept up while the view is open.
  const keepUp = setInterval(() => {
    if (!parts.fxPlaying?.isConnected) return clearInterval(keepUp);
    void drawPlacedAndPlaying();
  }, 3000);
  void (async () => {
    try {
      fx.catalogue = await api('/api/effects');
    } catch (problem) {
      if (problem instanceof SignedOut) return void showSignIn();
      fx.catalogue = { available: false, effects: [] };
    }
    if (!fx.catalogue.effects.some((one) => one.name === fx.effect))
      fx.effect = fx.catalogue.effects[0]?.name ?? '';
    drawEffectsAll();
  })();
  startEffectClock();
}

/** Builds the Windows section's view chosen. */
function enterWindowsSection(root) {
  root.append(
    el(
      'div',
      { class: 'row script-bar' },
      tabs(
        'What to look at',
        WINDOW_VIEWS,
        win.view,
        (view) => {
          win.view = view;
          go('windows');
        },
        'seg',
      ),
    ),
  );
  const view = el('div', { class: 'stack' });
  root.append(view);
  if (win.view === 'windows') enterWindows(view);
  else if (win.view === 'themes') enterThemes(view);
  else if (win.view === 'hues') enterHues(view);
  else if (win.view === 'effects') enterEffects(view);
  else enterArt(view, win.view);
  if (win.view === 'gumps' || win.view === 'items') void drawArt(win.view);
  if (win.view === 'hues') void drawHueBrowser();
}

/** The Windows section's draw: what the server says of the windows has come. */
function drawWindowsSection(data) {
  const before = win.catalogue?.version;
  win.catalogue = data;
  if (win.view === 'themes') return void drawThemes();
  if (win.view !== 'windows') return;
  if (
    parts.themePick &&
    changed(
      'themeNames',
      data.themes.map((t) => t.name),
    )
  ) {
    parts.themePick.replaceChildren(
      el('option', { value: '' }, 'Its own theme'),
      ...data.themes.map((theme) =>
        el('option', { value: theme.name, selected: theme.name === win.theme }, theme.name),
      ),
    );
  }
  if (changed('windowList', [data.windows, win.search, win.window, win.preview])) drawWindowList();
  drawAnswer();
  // The first preview, when none is chosen; the one chosen read again when a script declared it anew.
  const exists = data.windows.some(
    (set) => set.window === win.window && set.previews.some((one) => one.name === win.preview),
  );
  if (!exists && data.windows.length > 0) {
    const first = data.windows[0];
    void choosePreview(first.window, first.previews[0]?.name ?? '');
  } else if (exists && (before !== data.version || (!win.data && !win.problem))) void loadPreview();
  else if (!win.data && data.windows.length === 0) paintWindow();
}

// ---- instances and encounters, on the World page ----

/** The instances open, each with who is in it; End and Put out. */
function instancesList(data, has) {
  if (!data.available)
    return [el('p', { class: 'empty' }, 'The instances system is switched off.'), ''];
  const kinds = data.kinds
    .map(
      (k) => `${k.title}: ${k.free} free${k.lasts ? `, ${Math.round(k.lasts / 60)} minutes` : ''}`,
    )
    .join('; ');
  return [
    table(
      ['Instance', 'Room', 'Who is in it', 'Open', ''],
      data.open
        .filter((one) => has(one.title, one.kind, ...one.members.map((m) => m.name)))
        .map((one) =>
          el(
            'tr',
            null,
            el('td', null, el('strong', null, one.title), ` ${one.id}`),
            el(
              'td',
              null,
              mapLink(
                one.x + Math.floor(one.width / 2),
                one.y + Math.floor(one.height / 2),
                one.map,
              ),
              ` (${one.room + 1})`,
            ),
            el(
              'td',
              null,
              ...one.members.flatMap((m, i) => [
                i > 0 ? ', ' : '',
                button(
                  m.name,
                  () =>
                    act(
                      '/api/instances/leave',
                      { serial: m.serial },
                      {
                        title: `Put ${m.name} out?`,
                        text: 'They are sent back where they went in.',
                        ok: 'Put out',
                      },
                    ),
                  'link',
                ),
                m.away ? tag('away') : '',
              ]),
            ),
            el(
              'td',
              null,
              `${Math.floor(one.seconds / 60)}m${one.timeLeft !== null ? `, ${Math.ceil(one.timeLeft / 60)}m left` : ''}`,
            ),
            el(
              'td',
              { class: 'act' },
              button(
                'End',
                () =>
                  act(
                    '/api/instances/end',
                    { id: one.id },
                    {
                      title: `End ${one.title} ${one.id}?`,
                      text: 'Everyone in it is sent back where they went in.',
                      ok: 'End it',
                    },
                  ),
                'danger',
              ),
            ),
          ),
        ),
      data.open.length === 0 ? 'No instance is open.' : 'None matches that.',
    ),
    `Private copies of a place, one for each party. ${kinds || 'No script names any kind.'} Click a name to put them out.`,
  ];
}

// ---- currencies, unlocks and shops: on the World page, and a character's ----

/** A balance as it is read: in the currency's steps. */
const currencyAmount = (value, step = 1) =>
  Number(value).toLocaleString(undefined, {
    maximumFractionDigits: step >= 1 ? 0 : Math.ceil(-Math.log10(step) - 1e-9),
  });

/** Whose, from what staff typed: a character's serial (as a number or 0x...), or an account's name. */
function currencyWho(typed) {
  const said = String(typed ?? '').trim();
  if (/^0x[0-9a-f]+$/i.test(said)) return { serial: Number.parseInt(said.slice(2), 16) };
  if (/^\d+$/.test(said)) return { serial: Number(said) };
  return { account: said };
}

/** Asks how much to add to (or set) a balance, and does it: for a holder said, or one typed. */
async function currencyChange(mode, currencies, preset = {}) {
  if (currencies.length === 0) return notice('No script names a currency.', true);
  const answer = await ask({
    title: mode === 'add' ? 'Add to a balance' : 'Set a balance',
    text:
      mode === 'add'
        ? 'Less than nothing takes away. It is written in its history, with why and by you.'
        : 'What they are to hold. It is written in its history, with why and by you.',
    fields: [
      ...(preset.currency
        ? []
        : [
            {
              name: 'currency',
              label: 'Currency',
              options: currencies.map((one) => ({ value: one.name, label: one.title })),
            },
          ]),
      ...(preset.serial || preset.account
        ? []
        : [{ name: 'who', label: 'Character serial, or account name' }]),
      {
        name: 'amount',
        label: mode === 'add' ? 'Amount' : 'Value',
        type: 'number',
        value: preset.value ?? '',
      },
      { name: 'why', label: 'Why', optional: true },
    ],
    ok: mode === 'add' ? 'Add' : 'Set',
  });
  if (!answer) return;
  const who = preset.serial
    ? { serial: preset.serial }
    : preset.account
      ? { account: preset.account }
      : currencyWho(answer.who);
  await act(`/api/currencies/${mode}`, {
    currency: preset.currency ?? answer.currency,
    ...who,
    [mode === 'add' ? 'amount' : 'value']: Number(answer.amount),
    ...(answer.why ? { why: answer.why } : {}),
  });
}

/** A balance's last changes, fetched as it is opened. */
function currencyHistory(currency, who) {
  const list = el('div', { class: 'muted' }, '…');
  return el(
    'details',
    {
      class: 'currency-history',
      ontoggle: (event) => {
        if (!event.target.open) return;
        api(`/api/currencies/history?${new URLSearchParams({ currency: currency.name, ...who })}`)
          .then(({ changes }) =>
            list.replaceChildren(
              changes.length === 0
                ? el('span', null, 'No change is kept.')
                : el(
                    'ol',
                    { class: 'currency-changes' },
                    ...changes
                      .slice()
                      .reverse()
                      .map((one) =>
                        el(
                          'li',
                          null,
                          el(
                            'span',
                            { class: one.change < 0 ? 'bad' : 'good' },
                            `${one.change >= 0 ? '+' : ''}${currencyAmount(one.change, currency.step)}`,
                          ),
                          ` to ${currencyAmount(one.now, currency.step)}: ${one.why}`,
                          one.by ? ` (${one.by})` : '',
                          el(
                            'span',
                            { class: 'muted' },
                            ` ${new Date(one.at * 1000).toLocaleString()}`,
                          ),
                        ),
                      ),
                  ),
            ),
          )
          .catch((problem) => list.replaceChildren(problem.message));
      },
    },
    el('summary', null, 'History'),
    list,
  );
}

/** Each currency with who holds most (Add, Set, History); the unlocks; the shops with their wares. */
function currenciesList(data, has) {
  if (!data.available)
    return [el('p', { class: 'empty' }, 'The currencies system is switched off.'), ''];
  const named = data.currencies.length + data.unlocks.length + data.shops.length;
  if (named === 0)
    return [
      el('p', { class: 'empty' }, 'No script names a currency, a set of unlocks or a shop.'),
      'What game modes pay their players in, hold back until it is earned, and sell.',
    ];
  const currencies = data.currencies.filter((one) =>
    has(one.name, one.title, ...one.top.map((t) => t.name)),
  );
  const holderOf = (one) =>
    one.serial !== null ? { serial: String(one.serial) } : { account: one.account };
  return [
    el(
      'div',
      { class: 'stack currencies' },
      ...currencies.map((currency) =>
        el(
          'section',
          { class: 'currency' },
          el(
            'h3',
            null,
            currency.title,
            ' ',
            tag(`by ${currency.scope.replaceAll('-', ' ')}`, 'info'),
            currency.most !== null ? tag(`at most ${currencyAmount(currency.most)}`) : '',
          ),
          el(
            'p',
            { class: 'muted' },
            `${currency.holders} ${currency.holders === 1 ? 'holds' : 'hold'} some, ${currencyAmount(currency.total, currency.step)} in all.`,
          ),
          table(
            ['Holder', 'Holds', ''],
            currency.top.map((one) =>
              el(
                'tr',
                null,
                el(
                  'td',
                  null,
                  one.serial !== null
                    ? button(one.name, () => openCharacter(one.serial), 'link')
                    : [one.name, ' ', tag('account')],
                ),
                el('td', null, currencyAmount(one.value, currency.step)),
                el(
                  'td',
                  { class: 'act' },
                  button(
                    'Add…',
                    () =>
                      currencyChange('add', data.currencies, {
                        currency: currency.name,
                        ...holderOf(one),
                      }),
                    'quiet small',
                  ),
                  button(
                    'Set…',
                    () =>
                      currencyChange('set', data.currencies, {
                        currency: currency.name,
                        ...holderOf(one),
                        value: one.value,
                      }),
                    'quiet small',
                  ),
                  currencyHistory(currency, holderOf(one)),
                ),
              ),
            ),
            'Nobody holds any.',
          ),
        ),
      ),
      data.currencies.length > 0 &&
        el(
          'div',
          { class: 'row deco-line' },
          button('Add to a balance…', () => currencyChange('add', data.currencies)),
          button('Set a balance…', () => currencyChange('set', data.currencies)),
        ),
      data.unlocks.length > 0 &&
        el(
          'section',
          null,
          el('h3', null, 'Unlocks'),
          table(
            ['Set', 'Unlock', 'Needs', 'Requires', 'Price'],
            data.unlocks.flatMap((set) =>
              set.entries
                .filter((entry) => has(set.name, set.title, entry.key, entry.name))
                .map((entry) =>
                  el(
                    'tr',
                    null,
                    el('td', null, set.title, ' ', tag(`by ${set.scope.replaceAll('-', ' ')}`)),
                    el(
                      'td',
                      null,
                      el('strong', null, entry.name),
                      ' ',
                      el('span', { class: 'mono muted' }, entry.key),
                      entry.group ? ` · ${entry.group}` : '',
                    ),
                    el('td', null, entry.needs ?? '—'),
                    el('td', null, entry.requires.join(', ') || '—'),
                    el(
                      'td',
                      null,
                      entry.price ? `${entry.price.amount} ${entry.price.currency}` : '—',
                    ),
                  ),
                ),
            ),
            'None matches that.',
          ),
        ),
      data.shops.length > 0 &&
        el(
          'section',
          null,
          el('h3', null, 'Shops'),
          table(
            ['Shop', 'Ware', 'Gives', 'Price', 'Requires'],
            data.shops.flatMap((shop) =>
              shop.wares
                .filter((ware) => has(shop.name, shop.title, ware.key, ware.name, ware.group))
                .map((ware) =>
                  el(
                    'tr',
                    null,
                    el('td', null, shop.title, shop.refunds ? tag('refunds', 'info') : ''),
                    el(
                      'td',
                      null,
                      el('strong', null, ware.name),
                      ` · ${ware.group}`,
                      ware.describe ? el('div', { class: 'muted' }, ware.describe) : '',
                    ),
                    el(
                      'td',
                      null,
                      ware.gives === 'rank'
                        ? `a rank (of ${ware.most})`
                        : ({ item: 'an item', unlock: 'an unlock', run: 'a deed of its own' }[
                            ware.gives
                          ] ?? ware.gives),
                      ware.once ? tag('once') : '',
                    ),
                    el(
                      'td',
                      null,
                      `${ware.price} ${shop.currency}${ware.gives === 'rank' ? ', rising' : ''}`,
                    ),
                    el('td', null, ware.requires.join(', ') || '—'),
                  ),
                ),
            ),
            'None matches that.',
          ),
        ),
    ),
    'What game modes pay their players in, hold back until it is earned, and sell. Click a name for their character; in the game, [currency.',
  ];
}

/** A character's page's rows: their balances (Add, Set, History), unlocks (Grant, Revoke) and ranks (Refund). */
function currencyRows(c) {
  const of = c.currencies;
  if (!of?.available) return [];
  const who = { serial: String(c.serial) };
  const listed = of.balances.map((one) => ({
    name: one.currency,
    title: one.title,
    step: one.step,
  }));
  const rows = [];
  if (of.balances.length > 0)
    rows.push([
      'Currencies',
      el(
        'div',
        { class: 'stack tight' },
        ...of.balances.map((one) =>
          el(
            'div',
            null,
            el('strong', null, one.title),
            ' ',
            one.value === null
              ? el('span', { class: 'muted' }, one.error)
              : [
                  currencyAmount(one.value, one.step),
                  one.most !== null ? ` of ${currencyAmount(one.most, one.step)}` : '',
                  one.whose === 'account' ? tag(`account ${one.owner}`, 'info') : '',
                  ' ',
                  button(
                    'Add…',
                    () => currencyChange('add', listed, { currency: one.currency, ...who }),
                    'link',
                  ),
                  ' ',
                  button(
                    'Set…',
                    () =>
                      currencyChange('set', listed, {
                        currency: one.currency,
                        ...who,
                        value: one.value,
                      }),
                    'link',
                  ),
                  currencyHistory({ name: one.currency, step: one.step }, who),
                ],
          ),
        ),
      ),
      // Whose these are (the scripts that made them), and whether they hold any.
      {
        files: of.balances.map((one) => one.file),
        has: of.balances.some((one) => one.value > 0),
      },
    ]);
  for (const set of of.unlocks) {
    const open = set.entries.filter((entry) => entry.open);
    const choose = async (verb) => {
      const entries =
        verb === 'grant'
          ? set.entries.filter((entry) => entry.how !== 'granted')
          : set.entries.filter((entry) => entry.how === 'granted');
      if (entries.length === 0)
        return notice(
          verb === 'grant' ? 'Every one is given already.' : 'None was bought or given.',
          true,
        );
      const answer = await ask({
        title: `${verb === 'grant' ? 'Grant' : 'Revoke'}: ${set.title}`,
        text:
          verb === 'grant'
            ? 'Open to them whatever it needs or costs, until it is taken back.'
            : 'Taken back: what is earned stays open while what earns it holds.',
        fields: [
          {
            name: 'key',
            label: 'Unlock',
            options: entries.map((entry) => ({ value: entry.key, label: entry.name })),
          },
        ],
        ok: verb === 'grant' ? 'Grant' : 'Revoke',
      });
      if (answer) await act(`/api/currencies/${verb}`, { set: set.set, key: answer.key, ...who });
    };
    rows.push([
      set.title,
      el(
        'span',
        null,
        set.error
          ? el('span', { class: 'muted' }, set.error)
          : [
              open.length === 0
                ? el('span', { class: 'muted' }, 'none open')
                : open
                    .map(
                      (entry) =>
                        `${entry.name}${entry.how === 'granted' ? ' (given)' : entry.how === 'all' ? ' (all open)' : ''}`,
                    )
                    .join(', '),
              ` · ${open.length} of ${set.entries.length}`,
              ' ',
              button('Grant…', () => choose('grant'), 'link'),
              ' ',
              button('Revoke…', () => choose('revoke'), 'link'),
            ],
      ),
      { files: [set.file], has: open.length > 0 },
    ]);
  }
  /** Sets a rank by hand, nothing taken or given: what was paid for it may be said too. */
  const setRank = async (one) => {
    const answer = await ask({
      title: `${one.name}: ${c.name}'s rank`,
      text: `From none to ${one.most}. Nothing is taken or given; leave what was paid empty to keep what was paid for the ranks kept.`,
      fields: [
        { name: 'rank', label: 'Rank', type: 'number', value: one.rank },
        { name: 'spent', label: 'Paid for it in all', type: 'number', optional: true },
      ],
      ok: 'Set',
    });
    if (answer)
      await act('/api/currencies/rank', {
        shop: one.shop,
        ware: one.ware,
        ...who,
        rank: Number(answer.rank),
        ...(answer.spent !== '' ? { spent: Number(answer.spent) } : {}),
      });
  };
  /** Gives a ware of a shop for nothing, as if bought. */
  const giveWare = async () => {
    const { shops = [] } = await api('/api/currencies').catch(() => ({}));
    const wares = shops.flatMap((shop) =>
      shop.wares.map((ware) => ({
        value: `${shop.name}\u0000${ware.key}`,
        label: `${shop.title}: ${ware.name}`,
      })),
    );
    if (wares.length === 0) return notice('No shop has anything to give.', true);
    const answer = await ask({
      title: `Give ${c.name} a ware`,
      text: 'For nothing, as if bought: a rank up one, an unlock opened, a thing into the pack (only to one in the game).',
      fields: [{ name: 'ware', label: 'Ware', options: wares }],
      ok: 'Give',
    });
    if (!answer) return;
    const [shop, ware] = answer.ware.split('\u0000');
    await act('/api/currencies/give', { shop, ware, ...who });
  };
  // Shops are bought from in a currency: with none named, there is none.
  if (of.balances.length > 0) {
    // Those bought first, then the rest, each a row with its rank, what was paid and its controls.
    const ranks = [...of.ranks].sort((a, b) => Number(b.rank > 0) - Number(a.rank > 0));
    const bought = ranks.filter((one) => one.rank > 0);
    rows.push([
      'Shops',
      el(
        'div',
        {
          class: 'shop-ranks',
          // What the line on the character's page says of it.
          'data-summary':
            bought.length === 0
              ? 'Nothing bought'
              : bought.map((one) => `${one.name} ${one.rank} of ${one.most}`).join(', '),
        },
        ranks.length === 0
          ? el('p', { class: 'muted' }, 'No shop sells ranks.')
          : table(
              ['Ware', 'Rank', 'Paid', 'Shop', ''],
              ranks.map((one) =>
                el(
                  'tr',
                  one.rank > 0 ? null : { class: 'muted-row' },
                  el('td', null, el('strong', null, one.name)),
                  el('td', { class: 'nowrap' }, `${one.rank} of ${one.most}`),
                  el('td', { class: 'nowrap' }, one.spent > 0 ? currencyAmount(one.spent) : '—'),
                  el('td', { class: 'muted' }, one.shopTitle),
                  el(
                    'td',
                    { class: 'row-action' },
                    button('Set…', () => setRank(one), 'quiet small'),
                    one.refunds &&
                      one.spent > 0 &&
                      button(
                        'Refund',
                        () =>
                          act(
                            '/api/currencies/refund',
                            { shop: one.shop, ware: one.ware, ...who },
                            {
                              title: `Refund ${one.name}?`,
                              text: `What ${c.name} paid for its ranks is given back, and the ranks are gone.`,
                              ok: 'Refund',
                            },
                          ),
                        'quiet small',
                      ),
                  ),
                ),
              ),
              '',
            ),
        el('div', { class: 'row' }, button('Give a ware…', giveWare, 'quiet small')),
      ),
      { files: of.ranks.map((one) => one.file), has: bought.length > 0 },
    ]);
  }
  return rows;
}

/** Each boss given an encounter: its phase, health and who has done most; Reset, Next phase, Use, Take away. */
function encountersList(data, has) {
  if (!data.available)
    return [el('p', { class: 'empty' }, 'The encounters system is switched off.'), ''];
  const byName = new Map(data.encounters.map((one) => [one.name, one]));
  return [
    el(
      'div',
      { class: 'stack' },
      table(
        ['Boss', 'Encounter', 'Phase', 'Health', 'Fight', 'Most harm', ''],
        data.fights
          .filter((f) => has(f.name, f.encounter, f.phase))
          .map((f) => {
            const encounter = byName.get(f.encounter);
            return el(
              'tr',
              null,
              el('td', null, el('strong', null, f.name), ' ', mapLink(f.x, f.y, f.map)),
              el('td', null, f.encounter, encounter?.made ? tag('made') : ''),
              el(
                'td',
                null,
                `${f.phase} (${f.phaseNumber + 1}/${f.phases})`,
                f.enraged ? tag('enraged', true) : '',
              ),
              el('td', null, `${Math.round(f.health * 100)}%`),
              el(
                'td',
                null,
                f.seconds === null ? 'waiting' : `${f.seconds}s, ${f.foes} foes, ${f.adds} adds`,
              ),
              el(
                'td',
                null,
                f.credit
                  .slice(0, 3)
                  .map((c) => `${c.name} ${Math.round(c.share * 100)}%`)
                  .join(', ') || '—',
              ),
              el(
                'td',
                { class: 'act' },
                button(
                  'Reset',
                  () => act('/api/encounters/reset', { serial: f.serial }),
                  'quiet small',
                ),
                f.phaseNumber + 1 < f.phases &&
                  button(
                    'Next phase',
                    () => act('/api/encounters/phase', { serial: f.serial }),
                    'quiet small',
                  ),
                encounter?.abilities.length > 0 &&
                  button(
                    'Use…',
                    async () => {
                      const answer = await ask({
                        title: `Have ${f.name} use an ability`,
                        text: 'Now, whatever its time: to try it out.',
                        fields: [
                          {
                            name: 'ability',
                            label: 'Ability',
                            options: encounter.abilities.map((a) => ({
                              value: a.name,
                              label: a.name,
                            })),
                          },
                        ],
                        ok: 'Use it',
                      });
                      if (answer)
                        await act('/api/encounters/use', {
                          serial: f.serial,
                          ability: answer.ability,
                        });
                    },
                    'quiet small',
                  ),
                button(
                  'Take away',
                  () => act('/api/encounters/detach', { serial: f.serial }),
                  'quiet small',
                ),
              ),
            );
          }),
        data.fights.length === 0
          ? 'No creature has an encounter. Give one on the In game page, or stage a boss below.'
          : 'None matches that.',
      ),
      el(
        'div',
        { class: 'row deco-line' },
        button('Stage a boss beside me…', async () => {
          if (data.encounters.length === 0) return notice('No encounter is named yet.', true);
          const answer = await ask({
            title: 'Stage a boss',
            text: 'A creature is made beside your character in the game, given the encounter.',
            fields: [
              { name: 'kind', label: 'Creature', value: 'lich' },
              {
                name: 'encounter',
                label: 'Encounter',
                options: data.encounters.map((one) => ({ value: one.name, label: one.name })),
              },
            ],
            ok: 'Make it',
          });
          if (answer)
            await act('/api/encounters/spawn', { kind: answer.kind, encounter: answer.encounter });
        }),
        button(
          'Make an encounter…',
          () => {
            state.contentView = 'made';
            made.kind = 'encounter';
            go('content');
          },
          'quiet',
        ),
      ),
    ),
    `Bosses fought in phases: ${data.encounters.map((one) => one.name).join(', ') || 'none named'}. Made ones are edited under Scripts, Made on the panel.`,
  ];
}

/** A rule made from the panel's announcement form: once on a date, each day, each week on a day. */
function announcementRule(answer) {
  const at = answer.time || '00:00';
  if (answer.repeat === 'day') return { every: 'day', at };
  if (answer.repeat === 'week') return { every: 'week', on: answer.weekday, at };
  return { once: `${answer.date}T${at}` };
}

/** The jobs done by the clock, the seasons and staff's announcements: Do it now, Announce, Take away. */
function scheduleList(data, has) {
  if (!data.available)
    return [el('p', { class: 'empty' }, 'The schedule system is switched off.'), ''];
  const shown = (m) => (m ? m.shown : '—');
  const jobs = data.jobs.filter((job) => has(job.name, job.title ?? '', job.says));
  const seasons = data.seasons.filter((season) => has(season.name, season.title ?? ''));
  return [
    el(
      'div',
      { class: 'stack' },
      table(
        ['Job', 'When', 'Last done', 'Next', ''],
        jobs.map((job) =>
          el(
            'tr',
            null,
            el(
              'td',
              null,
              el('strong', null, job.announcement ? `“${job.title}”` : job.name),
              job.announcement ? tag('announcement') : job.title ? ` ${job.title}` : '',
              job.enabled ? '' : tag('not now'),
            ),
            el(
              'td',
              null,
              job.says,
              job.announcement || job.catchUp === 'once'
                ? ''
                : job.catchUp === 'each'
                  ? ' (each time missed while down is done)'
                  : ' (times missed while down are let pass)',
            ),
            el('td', null, shown(job.last)),
            el('td', null, shown(job.next)),
            el(
              'td',
              { class: 'act' },
              button(
                job.announcement ? 'Say now' : 'Do it now',
                () =>
                  act(
                    '/api/schedule/run',
                    { name: job.name },
                    {
                      title: `${job.announcement ? 'Say' : 'Do'} ${job.announcement ? 'it' : job.name} now?`,
                      text: job.announcement
                        ? 'Everyone in the game sees it now; its own time is not changed.'
                        : 'It is done now, as at its time; its own time is not changed.',
                      ok: job.announcement ? 'Say it' : 'Do it',
                    },
                  ),
                'quiet',
              ),
              job.announcement
                ? button(
                    'Take away',
                    () =>
                      act(
                        '/api/schedule/unannounce',
                        { id: Number(job.name.split(' ')[1]) },
                        { title: 'Take this announcement away?', ok: 'Take it away' },
                      ),
                    'danger',
                  )
                : '',
            ),
          ),
        ),
        data.jobs.length === 0 ? 'No job is done by the clock.' : 'None matches that.',
      ),
      table(
        ['Season', 'Part of the year', 'Now', ''],
        seasons.map((season) =>
          el(
            'tr',
            null,
            el('td', null, el('strong', null, season.name), season.title ? ` ${season.title}` : ''),
            el(
              'td',
              null,
              season.span
                ? `from ${season.span.from}${season.span.to ? ` to ${season.span.to}` : ` for ${season.span.days ?? 1} days`}`
                : 'not now',
              season.mode !== 'season' ? tag(`switched ${season.mode}`) : '',
            ),
            el(
              'td',
              null,
              season.on ? tag('on', true) : 'off',
              season.from
                ? ` ${season.on ? 'since' : 'from'} ${shown(season.from)} ${season.to ? `to ${shown(season.to)}` : 'until switched off'}`
                : '',
            ),
            el('td', null, ''),
          ),
        ),
        data.seasons.length === 0 ? 'No season is named.' : 'None matches that.',
      ),
      el(
        'div',
        { class: 'row deco-line' },
        button('Announce at a time…', async () => {
          const today = data.now.shown.slice(0, 10);
          const answer = await ask({
            title: 'Announce at a time',
            text: `Words everyone in the game sees, at a time by the shard's clock (${data.timeZone}), with warnings before if you like. A time missed while the server is down is not said late.`,
            fields: [
              { name: 'words', label: 'What is said', maxlength: 200 },
              {
                name: 'repeat',
                label: 'When',
                value: 'once',
                options: [
                  { value: 'once', label: 'Once, on the date below' },
                  { value: 'day', label: 'Every day' },
                  { value: 'week', label: 'Every week, on the day below' },
                ],
              },
              {
                name: 'date',
                label: 'Date (for once)',
                type: 'date',
                value: today,
                optional: true,
              },
              {
                name: 'weekday',
                label: 'Day (for every week)',
                value: 'friday',
                options: [
                  'monday',
                  'tuesday',
                  'wednesday',
                  'thursday',
                  'friday',
                  'saturday',
                  'sunday',
                ].map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) })),
              },
              { name: 'time', label: 'Time', type: 'time', value: '20:00' },
              {
                name: 'warn',
                label: 'Warn so many minutes before',
                value: '15, 5',
                optional: true,
              },
            ],
            ok: 'Announce',
          });
          if (answer)
            await act('/api/schedule/announce', {
              words: answer.words,
              rule: announcementRule(answer),
              warn: answer.warn,
            });
        }),
      ),
    ),
    `It is ${data.now.shown} by the shard's clock (${data.timeZone}); the day turns at ${data.nextDay.shown.slice(11)}, the week on ${data.weekStart}s. The time zone and the week's first day are the schedule system's settings, under Scripts.`,
  ];
}

// ---- definitions made on the panel, on the Scripts page ----

/** What is chosen on the "Made on the panel" view. */
const made = {
  kind: 'encounter',
  data: null,
  draft: null,
  check: null,
  typing: 0,
};

/** A fresh draft of a kind: from its first example. */
function freshDraft(kind) {
  const example = Object.values(kind?.examples ?? {})[0];
  return {
    editing: '',
    name: '',
    description: '',
    group: '',
    numbers: JSON.stringify(example?.numbers ?? {}, null, 2),
    definition: JSON.stringify(example?.definition ?? {}, null, 2),
  };
}

async function loadMade() {
  try {
    made.data = await api('/api/definitions');
  } catch (problem) {
    if (problem instanceof SignedOut) return void showSignIn();
    made.data = { available: false, kinds: [], saved: [] };
  }
  if (!made.data.kinds.some((k) => k.kind === made.kind))
    made.kind = made.data.kinds[0]?.kind ?? '';
  if (!made.draft) made.draft = freshDraft(made.data.kinds.find((k) => k.kind === made.kind));
  drawMade();
  void checkMade();
}

/** Checks the draft as it stands: what is wrong and where, or what it comes to. */
async function checkMade() {
  const d = made.draft;
  if (!d || !made.kind) return;
  let query;
  try {
    query = new URLSearchParams({
      kind: made.kind,
      name: d.name,
      definition: JSON.stringify(JSON.parse(d.definition)),
      numbers: JSON.stringify(JSON.parse(d.numbers || '{}')),
    });
  } catch (problem) {
    made.check = { ok: false, problem: `Not JSON yet: ${problem.message}`, summary: [] };
    return drawMadeCheck();
  }
  try {
    made.check = await api(`/api/definitions/check?${query}`);
  } catch (problem) {
    made.check = { ok: false, problem: problem.message, summary: [] };
  }
  drawMadeCheck();
}

function drawMadeCheck() {
  if (!parts.madeCheck) return;
  const c = made.check;
  parts.madeCheck.replaceChildren(
    !c
      ? ''
      : c.ok
        ? el(
            'div',
            null,
            el('p', { class: 'good' }, 'It is right.'),
            el('ul', null, ...c.summary.map((line) => el('li', null, line))),
          )
        : el('p', { class: 'bad' }, c.problem),
  );
}

function drawMade() {
  if (!parts.madeView) return;
  const data = made.data;
  if (!data) return void parts.madeView.replaceChildren(el('p', { class: 'empty' }, 'Loading…'));
  if (!data.available)
    return void parts.madeView.replaceChildren(
      el('p', { class: 'empty' }, 'The definitions system is switched off.'),
    );
  const kind = data.kinds.find((k) => k.kind === made.kind);
  const saved = data.saved.filter((one) => one.kind === made.kind);
  const d = made.draft;
  const again = () => {
    clearTimeout(made.typing);
    made.typing = setTimeout(() => void checkMade(), 350);
  };
  const field = (label, key, attrs = {}) => {
    const input = el(attrs.rows ? 'textarea' : 'input', {
      ...attrs,
      class: attrs.rows ? 'fx-code' : '',
      spellcheck: 'false',
      oninput: (event) => {
        d[key] = event.target.value;
        again();
      },
    });
    input.value = d[key];
    return el('label', { class: 'field wide' }, el('span', null, label), input);
  };
  parts.madeView.replaceChildren(
    el(
      'div',
      { class: 'split' },
      card(
        { class: 'windows-side' },
        el(
          'div',
          { class: 'script-filters' },
          tabs(
            'Kind',
            data.kinds.map((k) => [k.kind, k.title]),
            made.kind,
            (value) => {
              made.kind = value;
              made.draft = freshDraft(data.kinds.find((k) => k.kind === value));
              made.check = null;
              drawMade();
              void checkMade();
            },
            'seg',
          ),
          button(
            'Make a new one',
            () => {
              made.draft = freshDraft(kind);
              made.check = null;
              drawMade();
              void checkMade();
            },
            'quiet small',
          ),
        ),
        el(
          'div',
          { class: 'script-list', role: 'listbox', 'aria-label': 'Made on the panel' },
          ...(saved.length === 0
            ? [
                el(
                  'p',
                  { class: 'empty' },
                  `No ${kind?.title.toLowerCase() ?? 'one'} has been made on the panel yet.`,
                ),
              ]
            : saved.map((one) =>
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'script-row',
                    role: 'option',
                    'aria-selected': String(d.editing === one.name),
                    onclick: () => {
                      made.draft = {
                        editing: one.name,
                        name: one.name,
                        description: one.description,
                        group: one.group,
                        numbers: JSON.stringify(one.numbers, null, 2),
                        definition: JSON.stringify(one.definition, null, 2),
                      };
                      drawMade();
                      void checkMade();
                    },
                  },
                  el('span', { class: 'script-name' }, one.name),
                  el(
                    'span',
                    { class: 'script-about' },
                    `${one.description || one.group || ''} · ${one.by}`,
                  ),
                ),
              )),
        ),
      ),
      card(
        { class: 'grow3 pad' },
        el(
          'h2',
          null,
          d.editing ? `Editing ${d.editing}` : `A new ${kind?.title.toLowerCase() ?? 'one'}`,
        ),
        el('p', { class: 'muted' }, kind?.description ?? ''),
        el(
          'div',
          { class: 'fx-editor' },
          el(
            'div',
            { class: 'row deco-line' },
            field('Name', 'name'),
            field('Group', 'group'),
            el(
              'select',
              {
                'aria-label': 'Start from an example',
                onchange: (event) => {
                  const example = kind?.examples?.[event.target.value];
                  if (!example) return;
                  d.numbers = JSON.stringify(example.numbers ?? {}, null, 2);
                  d.definition = JSON.stringify(example.definition, null, 2);
                  drawMade();
                  void checkMade();
                },
              },
              el('option', { value: '' }, 'Start from an example…'),
              ...Object.keys(kind?.examples ?? {}).map((name) =>
                el('option', { value: name }, name),
              ),
            ),
          ),
          field('What it is', 'description'),
          field(
            'Numbers (JSON: each key, with label, least, most, default; used as "$key")',
            'numbers',
            { rows: 4 },
          ),
          field('Definition (JSON)', 'definition', { rows: 18 }),
          (parts.madeCheck = el('div', { class: 'made-check' })),
          el(
            'div',
            { class: 'actions' },
            button(
              d.editing ? 'Save' : 'Make it',
              async () => {
                let definition;
                let numbers;
                try {
                  definition = JSON.parse(d.definition);
                  numbers = JSON.parse(d.numbers || '{}');
                } catch (problem) {
                  return notice(`Not JSON: ${problem.message}`, true);
                }
                const done = await act('/api/definitions/save', {
                  kind: made.kind,
                  name: d.name,
                  description: d.description,
                  group: d.group,
                  numbers,
                  definition,
                  ...(d.editing ? { renamedFrom: d.editing } : {}),
                });
                if (!done) return;
                d.editing = d.name;
                await loadMade();
              },
              '',
            ),
            d.editing &&
              button(
                'Delete',
                async () => {
                  const done = await act(
                    '/api/definitions/delete',
                    { kind: made.kind, name: d.editing },
                    {
                      title: `Delete ${d.editing}?`,
                      text: 'It is taken out of the game at once.',
                      ok: 'Delete',
                    },
                  );
                  if (!done) return;
                  made.draft = freshDraft(kind);
                  await loadMade();
                },
                'danger',
              ),
            made.kind === 'effect' &&
              button(
                'See it on the Effects view',
                () => {
                  win.view = 'effects';
                  fx.effect = d.editing || fx.effect;
                  go('windows');
                },
                'quiet',
              ),
            made.kind === 'encounter' &&
              d.editing &&
              button(
                'Stage it beside me…',
                async () => {
                  const answer = await ask({
                    title: `Stage ${d.editing}`,
                    text: 'A creature is made beside your character in the game, given this encounter.',
                    fields: [{ name: 'kind', label: 'Creature', value: 'lich' }],
                    ok: 'Make it',
                  });
                  if (answer)
                    await act('/api/encounters/spawn', { kind: answer.kind, encounter: d.editing });
                },
                'quiet',
              ),
          ),
        ),
      ),
    ),
  );
  drawMadeCheck();
}

// ---- the Properties page: everything someone or something is ----------------------------
//
// The panel's [props: the same properties, grouped as the game's window has
// them, to search, set and follow from one to another.

/** What the Properties page shows and remembers. It outlives leaving the page, so coming back finds it as it was. */
const propsPage = {
  serial: 0,
  /** The objects shown before this one, the latest first: what Back goes back to. */
  back: [],
  group: 'overview',
  search: '',
  /** Each value as last fetched, by property name, and whose they were: to light what has changed since. */
  last: null,
  lastOf: 0,
  /** When each property's value last changed, by name: lit for a few seconds after. */
  changedAt: new Map(),
  /** The page it was opened from, for Back when there is no object before this one. */
  from: null,
  arriving: null,
  /** A list or record a script keeps, opened to be set entry by entry: its name ("data.book.pages"), or null. */
  inside: null,
};

/** Shows someone's or something's properties: from another page, with the way back to it. */
function showProps(serial) {
  if (state.section === 'props') return openProps(serial);
  propsPage.arriving = { section: state.section, character: state.character };
  propsPage.serial = serial;
  propsPage.back = [];
  propsPage.group = 'overview';
  propsPage.search = '';
  propsPage.inside = null;
  return go('props');
}

/** Opens another's properties on the Properties page; Back comes back to this one. */
function openProps(serial) {
  if (!Number.isInteger(serial) || serial <= 0) return notice('That is not a serial.', true);
  if (serial === propsPage.serial) return refresh(true);
  if (propsPage.serial) {
    const shown = state.lastData?.serial === propsPage.serial ? state.lastData.name : undefined;
    propsPage.back = [
      { serial: propsPage.serial, name: shown ?? hex(propsPage.serial) },
      ...propsPage.back,
    ].slice(0, 20);
  }
  propsPage.serial = serial;
  propsPage.group = 'overview';
  propsPage.search = '';
  propsPage.inside = null;
  if (parts.propsSearch) parts.propsSearch.value = '';
  clearPropsView();
  return refresh(true);
}

/** Back: to the object shown before, or to the page the Properties were opened from. */
function propsBack() {
  const [previous, ...rest] = propsPage.back;
  if (previous !== undefined) {
    propsPage.back = rest;
    propsPage.serial = previous.serial;
    propsPage.group = 'overview';
    propsPage.search = '';
    propsPage.inside = null;
    if (parts.propsSearch) parts.propsSearch.value = '';
    clearPropsView();
    return refresh(true);
  }
  const from = propsPage.from;
  if (!from) return undefined;
  if (from.section === 'character') state.character = from.character;
  return go(from.section);
}

/** A serial as typed: decimal, or hex with 0x. */
const typedSerial = (typed) => {
  const said = typed.trim().toLowerCase();
  return /^0x[0-9a-f]+$/.test(said) || /^\d+$/.test(said) ? Number(said) : NaN;
};

/** Someone or something clicked in the game, to show the properties of. */
async function pickPropsInGame() {
  const picked = await pickInGame('Now click someone or something, in the game.');
  if (!picked) return;
  if (!picked.serial) return notice('That is the ground. Click someone or something on it.', true);
  if (state.section === 'props') await openProps(picked.serial);
  else await showProps(picked.serial);
}

/** What a Set box starts with: what the server says to type (a script's value whole, a list as JSON), else a number's first word ("87" of "87 / 100"), else the whole value. */
const propsStartValue = (line) =>
  line.typed ?? (line.type === 'number' ? (line.value.split(' ')[0] ?? '') : line.value);

async function setPropsLine(view, line) {
  const answer = await ask({
    title: `Set ${line.label}`,
    text: `Type ${line.set}. It is ${line.value || 'nothing'} now.`,
    fields: [{ name: 'value', label: line.label, value: propsStartValue(line), maxlength: 4000 }],
    ok: 'Set',
  });
  if (!answer) return;
  await act('/api/props/set', { serial: view.serial, name: line.name, value: answer.value });
}

/** Opens a list or record a script keeps, or goes up out of it a level (null: out altogether). */
function propsInto(name) {
  propsPage.inside = name;
  propsPage.search = '';
  if (parts.propsSearch) parts.propsSearch.value = '';
  if (!name) propsPage.group = 'data';
  clearPropsView();
  return refresh(true);
}

function clearPropsView() {
  state.lastData = null;
  lastRefresh = null;
  parts.propsCrumbs.replaceChildren();
  parts.hero.replaceChildren();
  parts.groups.replaceChildren();
  parts.list.replaceChildren();
  parts.foot.textContent = '';
}

/** Up a level out of what is opened: to the list or record it is in, or out to the Data group. */
const propsUp = () => {
  const parts = (propsPage.inside ?? '').split('.');
  return propsInto(parts.length > 2 ? parts.slice(0, -1).join('.') : null);
};

/** Adds an entry to the list or record opened: a record's asks its name too. */
async function addPropsEntry(view) {
  const inside = view.inside;
  const answer = await ask({
    title: inside.kind === 'list' ? `Add to the end of ${inside.title}` : `Add to ${inside.title}`,
    text: 'Type the value: words, a number, yes or no, or JSON for a list or record.',
    fields: [
      ...(inside.kind === 'record'
        ? [{ name: 'key', label: 'Its name', value: '', maxlength: 80 }]
        : []),
      { name: 'value', label: 'Value', value: '', maxlength: 4000 },
    ],
    ok: 'Add',
  });
  if (!answer) return;
  await act('/api/props/add', {
    serial: view.serial,
    name: inside.name,
    value: answer.value,
    ...(inside.kind === 'record' ? { key: answer.key } : {}),
  });
}

/** Where one stands, from its own lines, for Go there: nothing for a thing held or inside another. */
function propsSpot(view) {
  if (view.is === 'thing' && / · (held by |in |not in the world)/.test(view.summary)) return null;
  const lines = view.groups.flatMap((group) => group.lines);
  const at = lines.find((one) => one.name === 'location')?.value.match(/^(-?\d+), (-?\d+)/);
  const map = lines.find((one) => one.name === 'map')?.value.match(/\((\d+)\)$/);
  return at && map ? { x: Number(at[1]), y: Number(at[2]), map: Number(map[1]) } : null;
}

/** A small picture of a thing, where the tool has the game's pictures; nothing in a browser. */
function propsPicture(view) {
  if (view.is !== 'thing' || !(view.graphic > 0) || !state.tool || !deco.art) return false;
  const hue = view.hue;
  const canvas = el('canvas', { class: 'thumb', width: 44, height: 44, 'aria-hidden': 'true' });
  const picture = pictureOf(view.graphic, hue, () =>
    drawFit(canvas, deco.pictures.get(`${view.graphic}:${hue}`)),
  );
  if (picture) drawFit(canvas, picture);
  return canvas;
}

/** A small button for the lists of items: opens that one's properties. */
const propsButton = (serial) => button('Properties', () => showProps(serial));

const sections = {
  overview: {
    title: 'Overview',
    enter() {
      $('ov-search').value = state.playerSearch;
      placeMap($('map-slot-overview'));
    },
    fetch: async (api) => ({
      players: await api('/api/players'),
      // The map and its lists only, shared with others asking within five seconds.
      world: await api(`/api/world?map=${state.mapId}&systems=0&kept=1`),
      metrics: await api('/api/metrics'),
      // On the login service, the API covers every shard: its events are every shard's.
      events: await api(state.service ? '/api/service/events' : '/api/events/recent'),
    }),
    draw({ players, world, metrics, events }) {
      Object.assign(state, { players, world });
      const s = state.status;
      $('lede').textContent =
        `${plural(s.players, 'player', 'players')} online, up ${duration(s.uptimeSeconds)}.`;
      $('vitals').replaceChildren(
        ...stats([
          ['Players online', s.players],
          ['Game tick', `${s.tick.lastMs.toFixed(2)} ms`, `worst ${s.tick.worstMs.toFixed(1)} ms`],
          ['Ticks missed', s.tick.missed],
          ['Last save', `${s.save.lastMs.toFixed(1)} ms`, `worst ${s.save.worstMs.toFixed(1)} ms`],
          ['Memory', `${s.memoryMb} MB`],
          ['Accounts', s.accounts.toLocaleString(), `${s.characters.toLocaleString()} characters`],
          ['Creatures', s.creatures.toLocaleString(), `${s.spawners.toLocaleString()} spawners`],
          ['Items', s.items.toLocaleString(), `${s.houses.toLocaleString()} houses`],
        ]),
      );
      drawShards(s.loginService);
      drawMap();
      for (const trend of TRENDS) {
        trend.samples = metrics.samples;
        drawTrend(trend);
      }
      if (changed('players', [players, state.playerFilter, state.playerSearch])) {
        const shown = shownPlayers(players);
        const most = 8;
        $('ov-filters').replaceChildren(playerChips(players));
        $('ov-players').replaceChildren(
          playersTable(shown.slice(0, most), noPlayers(players)),
          el(
            'p',
            { class: 'card-foot', hidden: shown.length === 0 },
            shown.length > most
              ? `Showing ${most} of ${shown.length}`
              : plural(shown.length, 'player', 'players'),
            button('All players', () => go('players'), 'link'),
          ),
        );
      }
      const newest = events.events.slice(-6).reverse();
      if (
        changed(
          'events',
          newest.map((e) => e.id),
        )
      ) {
        $('ov-events').replaceChildren(
          ...(newest.length > 0
            ? eventRows(newest)
            : [el('p', { class: 'empty' }, 'Nothing has happened since the server started.')]),
        );
      }
    },
  },

  ingame: {
    title: 'In game',
    lede: 'What you do from where your character stands: press a button, then click in the game.',
    enter(root) {
      const number = (key, min, max, label) => {
        const input = el('input', {
          type: 'number',
          min,
          max,
          value: game[key],
          'aria-label': label,
          oninput: () =>
            (game[key] = Math.max(min, Math.min(max, Math.round(Number(input.value) || min)))),
        });
        return input;
      };
      const onPerson = (label, title, doing, run, kind) =>
        clicker(
          label,
          title,
          async () => {
            const who = await pickPerson(doing);
            if (who) await run(who);
          },
          kind,
        );
      const message = async (who) => {
        const answer = await ask({
          title: `Message ${who.name}`,
          text: 'Only this player sees it, as a system message.',
          fields: [{ name: 'text', label: 'Message' }],
          ok: 'Send',
        });
        if (answer) await act('/api/players/message', { serial: who.serial, text: answer.text });
      };

      // Someone else, by clicking them.
      const others = card(
        { class: 'pad' },
        el(
          'div',
          { class: 'meter-line' },
          el('h2', null, 'Someone else'),
          el('span', { class: 'muted' }, 'Pick one, then click them in the game'),
        ),
        el(
          'div',
          { class: 'actions' },
          onPerson('Heal', 'Restore them to full health, stamina and mana.', 'heal', (who) =>
            act('/api/characters/heal', { serial: who.serial }),
          ),
          onPerson('Cure', 'Free them of poison, paralysis and curses.', 'cure', (who) =>
            act('/api/characters/cure', { serial: who.serial }),
          ),
          onPerson('Resurrect', 'Bring a ghost back to life.', 'resurrect', (who) =>
            act('/api/characters/resurrect', { serial: who.serial }),
          ),
          onPerson('Bring to me', 'Move them to where you stand.', 'bring', (who) =>
            bringHere(who.serial),
          ),
          onPerson('Reveal', 'Bring someone hidden back into sight.', 'reveal', (who) =>
            act('/api/characters/reveal', { serial: who.serial }),
          ),
          onPerson('Pardon', 'Clear their murder counts and criminal flag.', 'pardon', (who) =>
            act('/api/characters/pardon', { serial: who.serial }),
          ),
          onPerson(
            'VvV',
            'From High Seas: put a member out of Vice vs Virtue at once, or begin their three days of quitting.',
            'take out of Vice vs Virtue',
            async (who) => {
              const answer = await ask({
                title: `Vice vs Virtue: ${who.name ?? who.serial}`,
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      { value: 'kick', label: 'Put them out now' },
                      { value: 'resign', label: 'Begin their three days of quitting' },
                    ],
                    value: 'kick',
                  },
                ],
                ok: 'Go',
              });
              if (answer)
                await act('/api/characters/vvv', { serial: who.serial, action: answer.action });
            },
          ),
          onPerson(
            'Look at',
            'Open their page: health, skills, what they carry.',
            'look at',
            (who) => openCharacter(who.serial),
          ),
          onPerson(
            'Their guild',
            "Open their guild's window to you in the game, with the leader's say in it, as [GuildProps does (from Samurai Empire on).",
            'see the guild of',
            async (who) => {
              const c = await api(`/api/character?serial=${who.serial}`).catch(() => null);
              if (!c?.guild) return void notice(`${who.name} is in no guild.`, true);
              await act('/api/guilds/show', { guild: c.guild.id });
            },
          ),
          onPerson(
            'Mastery',
            "From Stygian Abyss: put them on a mastery (a bard's, and from Time of Legends any), learnt whole as its quest gives it, or take theirs away.",
            'set the mastery of',
            async (who) => {
              const c = await api(`/api/character?serial=${who.serial}`).catch(() => null);
              if (!c?.masteries) return void notice('There are no masteries in this era.', true);
              const answer = await ask({
                title: `Mastery for ${c.name}`,
                fields: [
                  {
                    name: 'mastery',
                    label: 'Mastery',
                    value: c.masteries.current ?? '',
                    options: [
                      { value: '', label: 'None' },
                      ...c.masteries.available.map((one) => ({ value: one, label: one })),
                    ],
                  },
                ],
                ok: 'Set',
              });
              if (answer)
                await act('/api/characters/mastery', {
                  serial: who.serial,
                  mastery: answer.mastery === '' ? null : answer.mastery,
                });
            },
          ),
          onPerson('Message', 'Send them a line only they will see.', 'message', message),
          onPerson(
            'Freeze',
            'Hold them where they stand, as [freeze does, until unfrozen.',
            'freeze',
            (who) => act('/api/characters/freeze', { serial: who.serial, frozen: true }),
          ),
          onPerson('Unfreeze', 'Let someone frozen move again.', 'unfreeze', (who) =>
            act('/api/characters/freeze', { serial: who.serial, frozen: false }),
          ),
          onPerson(
            'Squelch',
            'Stop their words being heard, as [squelch does; it is saved.',
            'squelch',
            (who) => act('/api/characters/squelch', { serial: who.serial, squelched: true }),
          ),
          onPerson('Unsquelch', 'Let a squelched player speak again.', 'unsquelch', (who) =>
            act('/api/characters/squelch', { serial: who.serial, squelched: false }),
          ),
          onPerson(
            'Out of instance',
            'Put them out of the instance they are in (a crypt, a field), back where they went in.',
            'put out of their instance',
            (who) => act('/api/instances/leave', { serial: who.serial }),
          ),
          onPerson(
            'Kill',
            'Kill them where they stand, as [kill does.',
            'kill',
            (who) =>
              act(
                '/api/characters/kill',
                { serial: who.serial },
                {
                  title: `Kill ${who.name}?`,
                  text: 'They die where they stand, leaving a corpse.',
                  ok: 'Kill',
                },
              ),
            'danger',
          ),
          onPerson(
            'Gauntlet reward',
            "From Time of Legends (Publish 96): give them one of the Doom Gauntlet's fifteen equal rewards, chosen or at random.",
            'give a Gauntlet reward to',
            async (who) => {
              const answer = await ask({
                title: `A Gauntlet reward for ${who.name}`,
                fields: [
                  {
                    name: 'pick',
                    label: 'Reward',
                    value: '',
                    options: [
                      { value: '', label: 'At random' },
                      ...[
                        'Hat of the Magi',
                        'Staff of the Magi',
                        'Ornament of the Magician',
                        'Shadow Dancer Leggings',
                        'Ring of the Elements',
                        'Gauntlets of Nobility',
                        'Leggings of Bane',
                        'Midnight Bracers',
                        'Glenda',
                        'Bow of the Infinite Swarm',
                        'The Deceiver',
                        "The Scholar's Halo",
                        'A Doom recipe scroll',
                        'A legacy Doom artifact',
                        'A Prized item',
                      ].map((label, i) => ({ value: String(i), label })),
                    ],
                  },
                ],
                ok: 'Give',
              });
              if (answer)
                await act('/api/world/doom', {
                  action: 'reward',
                  serial: who.serial,
                  ...(answer.pick === '' ? {} : { pick: Number(answer.pick) }),
                });
            },
          ),
          onPerson(
            'Disconnect',
            'Put them out of the game.',
            'disconnect',
            (who) =>
              act(
                '/api/players/kick',
                { serial: who.serial },
                {
                  title: `Disconnect ${who.name}?`,
                  text: 'They can log straight back in. To keep someone out, ban their account.',
                  ok: 'Disconnect',
                },
              ),
            'danger',
          ),
        ),
        // What the scripts' systems offer to do to someone clicked in the game (their own `api`, `person`).
        (parts.scriptClickers = el('div', { class: 'actions' })),
      );
      api('/api/scripts/apis')
        .then(({ systems }) =>
          parts.scriptClickers?.append(
            ...systems.flatMap((offered) =>
              offered.actions
                .filter(
                  (action) =>
                    action.person && (action.access !== 'admin' || state.role === 'admin'),
                )
                .map((action) =>
                  onPerson(action.label, action.summary, action.label.toLowerCase(), (who) =>
                    scriptActOn(offered.system, action, who.serial),
                  ),
                ),
            ),
          ),
        )
        .catch(() => undefined);

      // A creature or a thing, by clicking it.
      const onCreature = (label, title, doing, run) =>
        clicker(label, title, async () => {
          const picked = await pickInGame(`Now click the creature to ${doing}, in the game.`);
          if (!picked) return;
          if (picked.kind !== 'mobile' || !picked.creature)
            return void notice('That is not a creature.', true);
          await run(picked);
        });
      const onThing = (label, title, doing, run) =>
        clicker(label, title, async () => {
          const picked = await pickInGame(`Now click the thing to ${doing}, in the game.`);
          if (!picked) return;
          if (picked.kind !== 'item')
            return void notice('That is not a thing. Click an item.', true);
          await run(picked);
        });
      const givePet = async (creature) => {
        const who = await pickPerson(`give ${creature.name || 'it'} to`);
        if (who) await act('/api/pets/give', { serial: who.serial, creature: creature.serial });
      };
      const trap = async (thing) => {
        const answer = await ask({
          title: 'Trap this chest',
          text: 'It goes off once, on whoever next opens it from close by.',
          fields: [{ name: 'harm', label: 'Harm it does, from 1 to 200', type: 'number' }],
          ok: 'Lay the trap',
        });
        if (answer)
          await act('/api/items/trap', {
            serial: thing.serial,
            harm: Math.round(Number(answer.harm)),
          });
      };
      /** Gives a thing a property, or raises a skill with it, from Age of Shadows on; 0 takes it off. */
      const magic = async (thing) => {
        let list;
        try {
          list = await api('/api/item-properties');
        } catch (problem) {
          return void notice(problem.message, true);
        }
        const item = await api(`/api/item?serial=${thing.serial}`).catch(() => null);
        const has = item?.magic ?? '';
        const skills = list.skills.names.map((name) => ({
          value: `skill:${name}`,
          label: `Skill: ${name} (0 to ${list.skills.most})`,
        }));
        const resists = list.resists.kinds.map((kind) => ({
          value: `resist:${kind}`,
          label: `Adds to ${kind} resist (${-list.resists.most} to ${list.resists.most})`,
        }));
        const damage = list.damage.map((kind) => ({
          value: `damage:${kind}`,
          label: `A weapon's ${kind} damage (0 to 100 per cent)`,
        }));
        const answer = await ask({
          title: 'Magic',
          text: `${has ? `It has ${has}.` : 'It has no properties.'} Choose one to set; 0 takes it off.`,
          fields: [
            {
              name: 'what',
              label: 'Property',
              options: [
                // The world's era's only: a later expansion's are not offered.
                ...list.properties.map((p) => ({
                  value: p.key,
                  label: `${p.name} (${p.flag ? '1 or 0' : `${p.least} to ${p.most}`})${p.since === 'hs' ? ', High Seas' : p.since === 'sa' ? ', Stygian Abyss' : p.since === 'ml' ? ", Mondain's Legacy" : ''}`,
                })),
                ...skills,
                ...resists,
                ...damage,
              ],
            },
            { name: 'amount', label: 'Amount', type: 'number', value: 1 },
          ],
          ok: 'Set it',
        });
        if (!answer) return;
        const amount = Math.round(Number(answer.amount));
        const [sort, name] = answer.what.includes(':')
          ? answer.what.split(':')
          : ['property', answer.what];
        const body =
          sort === 'skill'
            ? { skills: { [name]: amount } }
            : sort === 'resist'
              ? { resists: { [name]: amount } }
              : sort === 'damage'
                ? { damage: { [name]: amount } }
                : { properties: { [name]: amount } };
        await act('/api/items/properties', { serial: thing.serial, ...body });
      };
      /** What a thing is to Imbuing, from Stygian Abyss on, and the times it has been imbued, to set. */
      const imbuing = async (thing) => {
        const item = await api(`/api/item?serial=${thing.serial}`).catch(() => null);
        const state = item?.imbuing;
        if (!state)
          return void notice(
            'That is nothing to Imbuing, or the world is before Stygian Abyss.',
            true,
          );
        const answer = await ask({
          title: 'Imbuing',
          text: `${state.sort ? `As ${state.sort}` : 'Not a sort Imbuing gives properties to'}: ${state.properties} of ${state.maxProperties} properties, weight ${state.weight}${state.maxWeight !== null ? ` of ${state.maxWeight}` : ''} (${state.trueWeight} as the chance counts it). ${state.unravelsInto ? `It unravels into ${state.unravelsInto.ingredient}, for ${state.unravelsInto.skill} Imbuing.` : 'It cannot be unravelled.'}${state.notImbuable ? ` It may not be imbued: ${state.notImbuable}.` : ''} Imbued, it says so, cannot be unravelled, and teaches Imbuing until twenty times; 0 clears its mark.`,
          fields: [
            {
              name: 'times',
              label: 'Times imbued',
              type: 'number',
              min: 0,
              max: 1000,
              value: state.timesImbued,
            },
          ],
          ok: 'Set it',
        });
        if (answer)
          await act('/api/items/imbued', {
            serial: thing.serial,
            times: Math.round(Number(answer.times)),
          });
      };
      /** From High Seas: what the random item generator made of a thing, and staff's say over it. */
      const lootOf = async (thing) => {
        const [item, table] = await Promise.all([
          api(`/api/item?serial=${thing.serial}`).catch(() => null),
          api('/api/loot').catch(() => null),
        ]);
        if (!item || !table)
          return void notice('The random item generator is from High Seas on.', true);
        const state = item.loot;
        const names = [
          { value: '', label: 'by chance' },
          { value: '0', label: 'none' },
          ...table.names.map((name) => ({ value: String(name.id), label: name.name })),
        ];
        const answer = await ask({
          title: 'Loot',
          text: state
            ? `A ${state.powerName}${state.prefix ? `, ${state.prefix}` : ''}${state.suffix ? `, of ${state.suffix}` : ''}: weight ${state.weight} of ${state.mostWeight}${state.drawbacks.length ? `; ${state.drawbacks.join(', ')}` : ''}${state.noRepair ? '; cannot be repaired' : ''}.`
            : 'Not made by the random item generator.',
          fields: [
            {
              name: 'action',
              label: 'Do',
              options: [
                { value: 'generate', label: 'Make it anew from a budget' },
                { value: 'drawback', label: 'Give it a drawback (or none)' },
                { value: 'clear', label: 'Take its magic away' },
              ],
              value: 'generate',
            },
            {
              name: 'budget',
              label: 'Budget (1 to 1450)',
              type: 'number',
              min: 1,
              max: 1450,
              value: 500,
            },
            { name: 'prefix', label: 'Prefix', options: names, value: '' },
            { name: 'suffix', label: 'Suffix', options: names, value: '' },
            {
              name: 'drawback',
              label: 'Drawback',
              options: [
                { value: 'chance', label: 'by chance (to make anew)' },
                { value: 'none', label: 'none' },
                ...table.drawbacks.map((one) => ({ value: one, label: one })),
              ],
              value: 'chance',
            },
          ],
          ok: 'Do it',
        });
        if (!answer) return;
        const body = { serial: thing.serial, action: answer.action };
        if (answer.action === 'generate') {
          body.budget = Math.round(Number(answer.budget));
          if (answer.prefix !== '') body.prefix = Number(answer.prefix);
          if (answer.suffix !== '') body.suffix = Number(answer.suffix);
          if (answer.drawback === 'none') body.drawback = false;
        } else if (answer.action === 'drawback')
          body.drawback = answer.drawback === 'chance' ? 'none' : answer.drawback;
        await act('/api/items/loot', body);
      };
      /** From High Seas: a piece of armour's refinement, to set. */
      const refineOf = async (thing) => {
        const item = await api(`/api/item?serial=${thing.serial}`).catch(() => null);
        if (!item) return void notice('There is no such thing.', true);
        const now = item.refined ?? {};
        const kinds = ['physical', 'fire', 'cold', 'poison', 'energy'];
        const answer = await ask({
          title: 'Armor Refinement',
          text: 'Points on each resistance’s most (-5 to 5, five changes in all); Defense Chance Increase’s most moves the other way. All 0 clears it.',
          fields: kinds.map((kind) => ({
            name: kind,
            label: kind,
            type: 'number',
            min: -5,
            max: 5,
            value: now[kind] ?? 0,
          })),
          ok: 'Set it',
        });
        if (!answer) return;
        const refined = {};
        for (const kind of kinds) {
          const value = Math.round(Number(answer[kind]));
          if (value) refined[kind] = value;
        }
        await act('/api/items/loot', { serial: thing.serial, action: 'refine', refined });
      };
      /** Makes a weapon a slayer, or no longer one. */
      const slayer = async (thing) => {
        let list;
        try {
          list = await api('/api/item-properties');
        } catch (problem) {
          return void notice(problem.message, true);
        }
        const answer = await ask({
          title: 'Slayer',
          text: 'Twice as hard on the creatures it slays (a lesser slayer three times).',
          fields: [
            {
              name: 'slayer',
              label: 'Slayer',
              options: [
                { value: 'none', label: 'none' },
                ...list.slayers.map((name) => ({ value: name, label: name })),
              ],
            },
          ],
          ok: 'Set it',
        });
        if (answer)
          await act('/api/items/properties', { serial: thing.serial, slayer: answer.slayer });
      };
      const beasts = card(
        { class: 'pad' },
        el(
          'div',
          { class: 'meter-line' },
          el('h2', null, 'A creature or a thing'),
          el('span', { class: 'muted' }, 'Pick one, then click it in the game'),
        ),
        el(
          'div',
          { class: 'actions' },
          onCreature(
            'Give as a pet',
            'Make a creature someone’s pet: click it, then click its new master.',
            'give away',
            givePet,
          ),
          onCreature(
            'Give an encounter',
            'Make a creature a boss: fought in an encounter’s phases, with its abilities (World page, Encounters, to watch it).',
            'make a boss',
            async (creature) => {
              const { encounters = [] } = await api('/api/encounters').catch(() => ({}));
              if (encounters.length === 0) return notice('No encounter is named yet.', true);
              const answer = await ask({
                title: `Make ${creature.name || 'it'} a boss`,
                fields: [
                  {
                    name: 'encounter',
                    label: 'Encounter',
                    options: encounters.map((one) => ({ value: one.name, label: one.name })),
                  },
                ],
                ok: 'Give it',
              });
              if (answer)
                await act('/api/encounters/attach', {
                  serial: creature.serial,
                  encounter: answer.encounter,
                });
            },
          ),
          onCreature(
            'Release',
            'Free a pet from its master; send back what was summoned.',
            'release',
            (creature) => act('/api/pets/release', { creature: creature.serial }),
          ),
          onCreature(
            'Rename',
            'Give a creature a new name; a pet keeps it.',
            'rename',
            async (creature) => {
              const answer = await ask({
                title: `Rename ${creature.name || 'it'}`,
                fields: [
                  { name: 'name', label: 'New name', maxlength: 30, value: creature.name ?? '' },
                ],
                ok: 'Rename',
              });
              if (answer)
                await act('/api/creatures/rename', {
                  creature: creature.serial,
                  name: answer.name,
                });
            },
          ),
          onThing('Lock', 'Lock a chest, as if by magic.', 'lock', (thing) =>
            act('/api/items/lock', { serial: thing.serial }),
          ),
          onThing('Unlock', 'Unlock a chest.', 'unlock', (thing) =>
            act('/api/items/lock', { serial: thing.serial, locked: false }),
          ),
          onThing('Trap', 'Lay a trap on a chest.', 'trap', trap),
          onThing('Disarm', 'Take the trap off a chest.', 'disarm', (thing) =>
            act('/api/items/trap', { serial: thing.serial, harm: 0 }),
          ),
          onThing('Mend', 'Restore a worn weapon or piece of armour.', 'mend', (thing) =>
            act('/api/items/mend', { serial: thing.serial }),
          ),
          onThing(
            'Turn',
            "Turn a thing on the ground to its next way, as a house's interior decorator does (from Third Dawn).",
            'turn',
            (thing) => act('/api/items/decorate', { serial: thing.serial, action: 'turn' }),
          ),
          onThing(
            'Vault',
            "From Endless Journey: an account vault in a bank. Give it to an account, set its rent account or when its rent is due, put it past due or up for auction, or end its rental (what it holds to the bank of the account's first character).",
            'manage the account vault of',
            async (thing) => {
              const answer = await ask({
                title: 'This account vault',
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      ['assign', 'Give it to an account'],
                      ['balance', 'Set its rent account (gold)'],
                      ['due', 'Set its rent due, days from now'],
                      ['past-due', 'Put it past due now'],
                      ['auction', 'Put its contents up for auction now'],
                      ['release', 'End the rental'],
                    ],
                  },
                  { name: 'account', label: 'Account (to give it to)', optional: true },
                  { name: 'amount', label: 'Gold or days', type: 'number', min: 0, optional: true },
                ],
                ok: 'Do it',
              });
              if (!answer) return;
              const amount = Number(answer.amount);
              await act('/api/world/account-vaults', {
                action: answer.action,
                vault: thing.serial,
                ...(answer.action === 'assign' ? { account: answer.account } : {}),
                ...(answer.action === 'assign' && amount > 0 ? { days: amount } : {}),
                ...(answer.action === 'balance' ? { balance: amount } : {}),
                ...(answer.action === 'due' ? { days: amount } : {}),
              });
            },
          ),
          onThing(
            'Ship',
            "Mend a ship whole, set its hit points (from High Seas on), stop it, dry dock it into its owner's pack, or sink it: click its tillerman, wheel, hold, a plank or a rope.",
            'manage the ship of',
            async (thing) => {
              const answer = await ask({
                title: 'This ship',
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      ['repair', 'Mend it whole'],
                      ['hits', 'Set its hit points'],
                      ['stop', 'Stop it'],
                      ['dock', "Dry dock it into its owner's pack"],
                      ['sink', 'Sink it'],
                    ],
                  },
                  {
                    name: 'hits',
                    label: 'Hit points (to set)',
                    type: 'number',
                    min: 0,
                    optional: true,
                  },
                ],
                ok: 'Do it',
              });
              if (!answer) return;
              await act('/api/world/ships', {
                serial: thing.serial,
                action: answer.action,
                ...(answer.action === 'hits' ? { hits: Number(answer.hits) } : {}),
              });
            },
          ),
          onThing(
            'Cannon',
            'From High Seas: make a ship cannon ready to fire, fire it, empty it, mend it or take it away; or click any part of a galleon to put a cannon on every free weapon pad.',
            'work the cannon of',
            async (thing) => {
              // From Endless Journey the culverin, carronade and blundercannon, and their magazines.
              const ej = state.world?.cannons?.endlessJourney === true;
              const answer = await ask({
                title: 'This cannon',
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      ['ready', 'Make it ready to fire'],
                      ...(ej ? [['stock', 'Fill its magazine']] : []),
                      ['fire', 'Fire it'],
                      ['unload', 'Empty it'],
                      ['repair', 'Mend it'],
                      ['remove', 'Take it away'],
                      ['arm', 'Arm the whole galleon (a part of it clicked)'],
                    ],
                  },
                  {
                    name: 'ammo',
                    label: ej ? 'Shot (to make ready or stock)' : 'Shot (to make ready)',
                    options: [
                      ['cannonball', 'Cannonball'],
                      ['grapeshot', 'Grapeshot'],
                      ['flame', 'Flame shot'],
                      ['frost', 'Frost shot'],
                    ],
                  },
                  {
                    name: 'size',
                    label: 'Size (to arm)',
                    options: ej
                      ? [
                          ['light', 'Culverin'],
                          ['heavy', 'Carronade'],
                          ['massive', 'Blundercannon'],
                        ]
                      : [
                          ['light', 'Light'],
                          ['heavy', 'Heavy'],
                        ],
                  },
                ],
                ok: 'Do it',
              });
              if (!answer) return;
              await act('/api/world/cannons', {
                serial: thing.serial,
                action: answer.action,
                ...(answer.action === 'ready' || answer.action === 'stock'
                  ? { ammo: answer.ammo }
                  : {}),
                ...(answer.action === 'arm' ? { size: answer.size } : {}),
              });
            },
          ),
          clicker(
            'Pirate ship',
            "From High Seas: put a pirate's or a merchant's ship out on open water where you click, with its captain, crew, cannons and hold. Sink one with the Ship button (its crew go down with it).",
            async () => {
              const answer = await ask({
                title: "A pirate's or a merchant's ship",
                fields: [
                  {
                    name: 'sort',
                    label: 'Whose',
                    options: [
                      ['pirate', "A pirate's Orc galleon"],
                      ['merchant', "A merchant's galleon"],
                    ],
                  },
                ],
                ok: 'Choose where',
              });
              if (!answer) return;
              const spot = await pickSpot('put it out');
              if (spot)
                await act('/api/world/npc-ships', {
                  action: 'spawn',
                  sort: answer.sort,
                  map: spot.map,
                  x: spot.x,
                  y: spot.y,
                });
            },
          ),
          onThing(
            'Magic',
            'Give a weapon, armour or a jewel a property, or a bonus to a skill (from Age of Shadows on).',
            'give magic to',
            magic,
          ),
          onThing(
            'Slayer',
            'Make a weapon a slayer, or no longer one (from Age of Shadows on).',
            'make a slayer of',
            slayer,
          ),
          onThing(
            'Imbuing',
            'See what a thing is to Imbuing (its weight, properties and what it unravels into) and set the times it has been imbued (from Stygian Abyss on).',
            'look at for Imbuing',
            imbuing,
          ),
          onThing(
            'Loot',
            'From High Seas: see how strong the random item generator made a weapon, armour or a jewel (its power, names and drawback), make it anew from a budget, take its magic away, or give it a drawback.',
            'look at the loot of',
            lootOf,
          ),
          onThing(
            'Refine',
            "From High Seas: set a piece of armour's refinement, what it adds to (or takes from) each resistance's most, Defense Chance Increase's moving the other way.",
            'refine',
            refineOf,
          ),
          onThing(
            'City',
            "From High Seas: at a loyalty city's stone, move its election on, seat a governor (a character's serial; empty for none), set its treasury, or set its herald's announcement.",
            'act on (a city stone) of',
            async (thing) => {
              const answer = await ask({
                title: 'Loyalty city',
                text: "The city of the stone clicked: its election, its governor, its treasury, its herald's announcement.",
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      { value: 'election-start', label: 'Begin an election now' },
                      { value: 'election-voting', label: 'Close nominations: a week of voting' },
                      { value: 'election-end', label: 'End the election' },
                      { value: 'election-cancel', label: 'Call the election off' },
                      { value: 'governor', label: 'Seat a governor' },
                      { value: 'treasury', label: 'Set the treasury' },
                      { value: 'announce', label: "Set the herald's announcement" },
                    ],
                    value: 'election-start',
                  },
                  { name: 'value', label: 'Serial, gold or words', value: '', optional: true },
                ],
                ok: 'Go',
              });
              if (!answer) return;
              const value = answer.value.trim();
              const body = answer.action.startsWith('election-')
                ? { action: 'election', stage: answer.action.slice(9) }
                : answer.action === 'governor'
                  ? { action: 'governor', governor: value === '' ? null : Number(value) }
                  : answer.action === 'treasury'
                    ? { action: 'treasury', gold: Number(value.replace(/[, ]/g, '')) }
                    : { action: 'announce', text: value === '' ? null : value };
              await act('/api/world/city-loyalty', { serial: thing.serial, ...body });
            },
          ),
          onThing(
            'Magincia',
            "From High Seas: at a New Magincia plot's lottery stone, hold its draw now or begin it again; at a bazaar stall's sign, end its auction now.",
            'act on (a plot stone or a stall sign) of',
            async (thing) => {
              const answer = await ask({
                title: 'New Magincia',
                text: "A plot's stone: draw or begin again. A stall's sign: end its auction.",
                fields: [
                  {
                    name: 'action',
                    label: 'Do',
                    options: [
                      { value: 'draw', label: "Hold the plot's draw now" },
                      { value: 'restart', label: "Begin the plot's lottery again" },
                      { value: 'free', label: 'Let the plot go' },
                      { value: 'end-auction', label: "End the stall's auction now" },
                    ],
                    value: 'draw',
                  },
                ],
                ok: 'Go',
              });
              if (answer)
                await act('/api/world/new-magincia', {
                  serial: thing.serial,
                  action: answer.action,
                });
            },
          ),
          onThing(
            'Empty barrel',
            "From High Seas: empty a trash barrel now (a house's or a cleanup trash barrel), counting what is in it for Clean Up Britannia for whoever threw it away.",
            'empty',
            (thing) => act('/api/world/cleanup', { serial: thing.serial, action: 'empty' }),
          ),
          onThing(
            'Reset altar',
            "End a peerless altar's encounter (from Mondain's Legacy on): click its altar, a pillar, its gate or the pad out of its master's room.",
            'reset the encounter of',
            (thing) =>
              act(
                '/api/world/peerless/reset',
                { serial: thing.serial },
                {
                  title: 'End this encounter?',
                  text: 'Its master and helpers go, everyone in its room is put out, and its master keys and offering are lost.',
                  ok: 'End it',
                },
              ),
          ),
        ),
      );

      // Yourself.
      parts.hide = button('Hide me', async () => {
        const you = await whereIAm();
        if (you)
          await act(
            state.lastData?.me?.state?.hidden ? '/api/characters/reveal' : '/api/characters/hide',
            { serial: you.serial },
          );
      });
      parts.places = el('select', { 'aria-label': 'A place to go to' });
      const fillPlaces = (towns) => {
        parts.towns = towns ?? parts.towns ?? [];
        parts.places.replaceChildren(
          ...game.places.map((place, i) =>
            el('option', { value: `mine:${i}` }, `${place.name} (saved)`),
          ),
          ...parts.towns.map((place, i) =>
            el(
              'option',
              { value: `town:${i}` },
              `${place.name}${place.kind === 'town' && !place.guarded ? ' (no guards)' : ''}`,
            ),
          ),
        );
      };
      const chosenPlace = () => {
        const [from, at] = parts.places.value.split(':');
        return from === 'mine'
          ? { ...game.places[Number(at)], mine: Number(at) }
          : parts.towns?.[Number(at)];
      };
      fillPlaces();
      if (may('world'))
        api(`/api/places?map=${state.mapId}`)
          // The towns of the map the live map shows, each knowing it.
          .then(
            ({ places }) =>
              parts.places && fillPlaces(places.map((place) => ({ ...place, map: state.mapId }))),
          )
          .catch(() => undefined);
      const myself = card(
        { class: 'pad' },
        el('h2', null, 'Yourself'),
        el(
          'div',
          { class: 'actions' },
          button('Heal me', async () => {
            const you = await whereIAm();
            if (!you) return;
            await act('/api/characters/heal', { serial: you.serial });
            // Curing someone who was not ill is refused, and not worth a word.
            await api('/api/characters/cure', { serial: you.serial }).catch(() => undefined);
          }),
          parts.hide,
          clicker('Go where I click', 'Click a spot in the game and you are there.', async () => {
            const spot = await pickSpot('go');
            if (spot) await goToSpot(spot.x, spot.y, spot.map);
          }),
        ),
        el(
          'div',
          { class: 'row deco-line' },
          el('label', { class: 'inline grow' }, 'Go to', parts.places),
          button(
            'Go',
            () => {
              const place = chosenPlace();
              return place
                ? goToSpot(place.x, place.y, place.map)
                : notice('Choose a place first.', true);
            },
            '',
          ),
        ),
        el(
          'div',
          { class: 'row deco-line' },
          button(
            'Save this spot',
            async () => {
              const you = await whereIAm();
              const answer =
                you &&
                (await ask({
                  title: 'Save this spot',
                  text: 'What shall it be called? It goes to the top of the Go to list.',
                  fields: [{ name: 'name', label: 'Name', maxlength: 40 }],
                  ok: 'Save',
                }));
              if (!answer) return;
              game.places = [
                { name: answer.name, map: you.map, x: you.x, y: you.y },
                ...game.places.filter((place) => place.name !== answer.name),
              ];
              localStorage.setItem('uojs.places', JSON.stringify(game.places));
              fillPlaces();
              notice(`Saved ${answer.name}. It is at the top of the list.`);
            },
            'quiet small',
          ),
          button(
            'Forget this place',
            () => {
              const place = chosenPlace();
              if (place?.mine === undefined)
                return notice(
                  'Choose one of the places you saved; the towns are the server’s.',
                  true,
                );
              game.places.splice(place.mine, 1);
              localStorage.setItem('uojs.places', JSON.stringify(game.places));
              fillPlaces();
              notice(`Forgot ${place.name}.`);
            },
            'quiet small',
          ),
        ),
      );

      const columns = [others, beasts, myself];
      const right = [];

      // A creature, where you are.
      if (may('world')) {
        const creature = el('input', {
          value: game.creature,
          placeholder: 'orc',
          list: 'kinds',
          'aria-label': 'Creature',
          oninput: () => (game.creature = creature.value),
        });
        const keep = el('input', {
          type: 'checkbox',
          checked: game.keep,
          onchange: () => ((game.keep = keep.checked), (parts.keepRow.hidden = !game.keep)),
        });
        parts.keepRow = el(
          'div',
          { class: 'row deco-line', hidden: !game.keep },
          el(
            'label',
            { class: 'inline' },
            'They roam within',
            number('range', 0, 300, 'Range in tiles'),
            'tiles. A new one after',
            number('respawn', 1, 1440, 'Minutes to respawn'),
            'minutes.',
          ),
        );
        parts.undo = button(
          '',
          async () => {
            const undo = game.undo;
            game.undo = null;
            await undo?.run();
            redraw();
          },
          'quiet small',
        );
        right.push(
          card(
            { class: 'pad' },
            el('h2', null, 'Spawn a creature'),
            (parts.kinds = el('datalist', { id: 'kinds' })),
            el(
              'div',
              { class: 'row deco-line' },
              el('label', { class: 'inline grow' }, 'Which', creature),
              el('label', { class: 'inline' }, 'How many', number('count', 1, 50, 'How many')),
            ),
            el(
              'div',
              { class: 'row deco-line' },
              el(
                'label',
                {
                  class: 'check',
                  title:
                    'A spawner stays on the map, replaces its creatures when they die, and is saved with the world.',
                },
                keep,
                'Keep them coming back (a spawner)',
              ),
            ),
            parts.keepRow,
            el(
              'div',
              { class: 'row deco-line' },
              button(
                'At my feet',
                async () => {
                  const session = worldSession();
                  const you = await whereIAm();
                  if (you && session === worldSession()) await spawnAt(you.x, you.y, you.map);
                },
                '',
              ),
              clicker('Where I click', 'Click the ground in the game.', async () => {
                const session = worldSession();
                const spot = await pickSpot('put them');
                if (spot && session === worldSession()) await spawnAt(spot.x, spot.y, spot.map);
              }),
              parts.undo,
            ),
          ),
        );
        api('/api/creatures/names')
          .then(({ names }) =>
            parts.kinds?.replaceChildren(...names.map((value) => el('option', { value }))),
          )
          .catch(() => undefined);
      }

      // An item, found by name.
      if (may('items')) {
        let typing;
        parts.found = el('div', { class: 'found' });
        const showFound = (items, total) => {
          parts.found.replaceChildren(
            ...(items.length === 0
              ? [
                  el(
                    'p',
                    { class: 'muted' },
                    game.itemQuery.trim().length < 2
                      ? 'Type part of a name: gold, katana, bandage, robe.'
                      : 'Nothing is called that. Many graphics have no name; Decorate has them all by picture.',
                  ),
                ]
              : items.slice(0, 12).map((item) =>
                  el(
                    'button',
                    {
                      type: 'button',
                      class: 'quiet small',
                      'aria-pressed': String(game.item?.itemId === item.itemId),
                      onclick: () => ((game.item = item), showFound(items, total)),
                    },
                    `${item.name} ${hex(item.itemId)}`,
                  ),
                )),
            ...(total > 12
              ? [el('p', { class: 'muted' }, `… and ${total - 12} more. Type more of the name.`)]
              : []),
          );
        };
        const find = el('input', {
          type: 'search',
          value: game.itemQuery,
          placeholder: 'gold',
          'aria-label': 'Find an item by name',
          oninput: () => {
            clearTimeout(typing);
            typing = setTimeout(async () => {
              game.itemQuery = find.value;
              if (find.value.trim().length < 2) return showFound([], 0);
              const { items, total } = await api(
                `/api/items/search?q=${encodeURIComponent(find.value.trim())}`,
              ).catch(() => ({ items: [], total: 0 }));
              if (parts.found) showFound(items, total);
            }, 250);
          },
        });
        showFound(game.item ? [game.item] : [], 0);
        right.push(
          card(
            { class: 'pad' },
            el('h2', null, 'Make an item'),
            el(
              'div',
              { class: 'row deco-line' },
              el('label', { class: 'inline grow' }, 'Which', find),
              el('label', { class: 'inline' }, 'How many', number('amount', 1, 60000, 'How many')),
            ),
            parts.found,
            el(
              'div',
              { class: 'row deco-line' },
              button(
                'Into my pack',
                async () => {
                  const you = await whereIAm();
                  if (you) await makeItem({ character: you.serial });
                },
                '',
              ),
              button('At my feet', async () => {
                const you = await whereIAm();
                if (you) await makeItem({ x: you.x, y: you.y });
              }),
              clicker('Where I click', 'Click the ground in the game.', async () => {
                const spot = game.item && (await pickSpot('put it'));
                if (spot) await makeItem({ x: spot.x, y: spot.y });
                else if (!game.item) makeItem({});
              }),
              clicker('Give to someone I click', 'It goes into their pack.', async () => {
                const who = game.item && (await pickPerson('give it to'));
                if (who) await makeItem({ character: who.serial });
                else if (!game.item) makeItem({});
              }),
            ),
          ),
        );
      }

      // An effect, where you click: an explosion on the ground, a missile at someone, a nova on a thing.
      if (may('world')) {
        const effectPick = el('select', {
          'aria-label': 'Effect',
          onchange: () => (game.effect = effectPick.value),
        });
        const effectRange = el('input', {
          type: 'number',
          min: 0,
          max: 15,
          value: game.effectRange ?? 5,
          'aria-label': 'Range',
          oninput: () =>
            (game.effectRange = Math.max(0, Math.min(15, Number(effectRange.value) || 0))),
        });
        const effectAgain = el('input', {
          type: 'number',
          min: 0,
          max: 10,
          value: game.effectAgain ?? 0,
          'aria-label': 'Times again',
          oninput: () =>
            (game.effectAgain = Math.max(0, Math.min(10, Number(effectAgain.value) || 0))),
        });
        let effects = [];
        api('/api/effects')
          .then((data) => {
            effects = data.effects ?? [];
            const groups = new Map();
            for (const one of effects)
              groups.set(one.group, [...(groups.get(one.group) ?? []), one]);
            effectPick.replaceChildren(
              ...[...groups].map(([group, list]) =>
                el(
                  'optgroup',
                  { label: group },
                  ...list.map((one) =>
                    el('option', { value: one.name, selected: one.name === game.effect }, one.name),
                  ),
                ),
              ),
            );
            if (!effects.some((one) => one.name === game.effect)) game.effect = effects[0]?.name;
          })
          .catch(() => undefined);
        right.push(
          card(
            { class: 'pad' },
            el('h2', null, 'Play an effect'),
            el(
              'p',
              { class: 'muted' },
              'Then click where in the game: the ground, someone or something. A missile flies at what you click from where you stand. Placed, it plays there over and over while players are near (the Windows page lists them). It is only seen: nobody is harmed.',
            ),
            el(
              'div',
              { class: 'row deco-line' },
              effectPick,
              el('label', { class: 'inline' }, 'Range', effectRange),
              el('label', { class: 'inline' }, 'Again', effectAgain),
              button('Play', async () => {
                const effect = effects.find(
                  (one) => one.name === (game.effect ?? effectPick.value),
                );
                if (!effect) return notice('Choose an effect first.', true);
                const picked = await pickInGame(
                  effect.aims === 'target'
                    ? `Now click what the ${effect.name} flies at, in the game.`
                    : `Now click where to play the ${effect.name}, in the game.`,
                );
                if (!picked) return;
                const place =
                  picked.kind === 'ground'
                    ? { x: picked.x, y: picked.y, z: picked.z, map: picked.map }
                    : picked.serial;
                await act('/api/effects/play', {
                  effect: effect.name,
                  numbers: { range: game.effectRange ?? 5, repeat: game.effectAgain ?? 0 },
                  ...(effect.aims === 'target' ? { target: place } : { at: place }),
                });
              }),
              button('Place where I click', async () => {
                const effect = effects.find(
                  (one) => one.name === (game.effect ?? effectPick.value),
                );
                if (!effect) return notice('Choose an effect first.', true);
                const answer = await ask({
                  title: `Place ${effect.name}`,
                  text: 'It plays where you click, over and over while a player is near, kept with the shard.',
                  fields: [
                    { name: 'every', label: 'Every so many seconds', value: '10', type: 'number' },
                  ],
                  ok: 'Then click where',
                });
                if (!answer) return;
                const picked = await pickInGame(
                  `Now click where the ${effect.name} plays, in the game.`,
                );
                if (!picked) return;
                await act('/api/effects/place', {
                  effect: effect.name,
                  numbers: { range: game.effectRange ?? 5, repeat: 0 },
                  every: Number(answer.every) || 10,
                  at:
                    picked.kind === 'ground'
                      ? { x: picked.x, y: picked.y, z: picked.z, map: picked.map }
                      : picked.serial,
                });
              }),
            ),
          ),
        );
      }

      if (may('world')) {
        right.push(
          card(
            { class: 'pad' },
            el('h2', null, 'Clear around me'),
            el(
              'p',
              { class: 'muted' },
              'Creatures and loose items go. Spawners, houses, doors and players are left alone.',
            ),
            el(
              'div',
              { class: 'row deco-line' },
              el(
                'label',
                { class: 'inline' },
                'Within',
                number('clear', 0, 30, 'Range in tiles'),
                'tiles of me',
              ),
              button(
                'Clear',
                async () => {
                  const you = await whereIAm();
                  if (you)
                    await act(
                      '/api/world/clear',
                      { x: you.x, y: you.y, range: game.clear },
                      {
                        title: 'Clear this area?',
                        text: `Every creature and loose item within ${game.clear} tiles of you is removed.`,
                        ok: 'Clear area',
                      },
                    );
                },
                'danger',
              ),
            ),
          ),
        );
      }

      if (may('players')) {
        const text = el('input', {
          maxlength: 200,
          placeholder: 'Server restart in five minutes',
          'aria-label': 'Message to everyone online',
        });
        right.push(
          el(
            'form',
            {
              class: 'card pad broadcast',
              onsubmit: (event) => {
                event.preventDefault();
                if (text.value.trim())
                  act('/api/broadcast', { text: text.value.trim() }).then(
                    (sent) => sent && (text.value = ''),
                  );
              },
            },
            el('label', null, 'Tell everyone online'),
            el('div', { class: 'row' }, text, el('button', { type: 'submit' }, 'Send')),
          ),
        );
      }

      root.append(
        (parts.you = el('p', { class: 'callout' })),
        el(
          'div',
          { class: 'split' },
          el('div', { class: 'stack grow2' }, ...columns),
          el('div', { class: 'stack grow2' }, ...right),
        ),
      );
    },
    fetch: async (api) => {
      const you = await api('/api/staff/you');
      return {
        you,
        me: you.online
          ? await api(`/api/character?serial=${you.serial}`).catch(otherwise(null, 403, 404))
          : null,
      };
    },
    draw({ you, me }) {
      parts.you.textContent = you.online
        ? `In the game as ${you.name}, at ${you.x}, ${you.y}${me?.state?.hidden ? ', hidden' : ''}. A click you are asked for happens there.`
        : 'No character of this account is in the game. Log one in to use this page: everything here is done where they stand, or by clicking in the game.';
      parts.you.classList.toggle('warn', !you.online);
      parts.hide.textContent = me?.state?.hidden ? 'Show me' : 'Hide me';
      if (parts.undo) {
        parts.undo.hidden = !game.undo;
        parts.undo.textContent = game.undo?.text ?? '';
      }
    },
  },

  players: {
    title: 'Players',
    lede: 'Everyone in the game right now.',
    enter(root) {
      const search = searchBox(
        'Find a character, account or address',
        state.playerSearch,
        (text) => {
          state.playerSearch = text;
          redraw();
        },
      );
      root.append(
        card(
          null,
          el('div', { class: 'card-head' }, (parts.filters = el('div', { class: 'grow' })), search),
          (parts.list = el('div')),
          (parts.foot = el('p', { class: 'card-foot' })),
        ),
      );
      // The help menu's page queue, as staff in the game see it with [pages; and the chat window's channels.
      root.append(
        card(
          null,
          el(
            'div',
            { class: 'card-head' },
            el('h2', { class: 'grow' }, 'Help pages'),
            button('Predefined responses', () => editPredefined(), 'quiet small'),
          ),
          (parts.pages = el('div')),
        ),
        card(
          null,
          el(
            'div',
            { class: 'card-head' },
            el('h2', { class: 'grow' }, 'Chat'),
            button(
              'Open a channel',
              async () => {
                const answer = await ask({
                  title: 'Open a channel',
                  text: 'It stays in the chat window even when nobody is in it, until it is removed here.',
                  fields: [{ name: 'name', label: 'Name', maxlength: 40 }],
                  ok: 'Open',
                });
                if (answer) await act('/api/chat/create', { name: answer.name });
              },
              'quiet small',
            ),
          ),
          (parts.chat = el('div')),
        ),
      );
      if (!may('characters')) return;
      const anyone = searchBox('Part of a name', state.anyoneSearch ?? '', (text) => {
        state.anyoneSearch = text;
        refresh(true);
      });
      root.append(
        card(
          null,
          el('div', { class: 'card-head' }, el('h2', null, 'Anyone, online or not'), anyone),
          (parts.anyone = el('div')),
          (parts.anyoneFoot = el('p', { class: 'card-foot' })),
        ),
      );
    },
    fetch: async (api) => ({
      players: await api('/api/players'),
      // Every character there is, asked for only once something is typed.
      anyone:
        may('characters') && state.anyoneSearch
          ? await api(`/api/characters?q=${encodeURIComponent(state.anyoneSearch)}`)
          : null,
      // Null where no script offers them.
      pages: await api('/api/pages').catch(otherwise(null, 403, 404)),
      chat: await api('/api/chat').catch(otherwise(null, 403, 404)),
    }),
    draw({ players, anyone, pages, chat }) {
      state.predefined = pages?.predefined ?? [];
      drawPages(pages);
      drawChat(chat);
      if (parts.anyone) {
        const found = (anyone ?? [])
          .slice()
          .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
        parts.anyone.replaceChildren(
          anyone === null
            ? el(
                'p',
                { class: 'empty' },
                'Type part of a name to find a character who is not in the game now.',
              )
            : table(
                ['Character', 'Account', 'Now', 'Position'],
                found.slice(0, 50).map((c) =>
                  el(
                    'tr',
                    null,
                    el(
                      'td',
                      null,
                      button(c.name, () => openCharacter(c.serial), 'link'),
                    ),
                    el('td', null, c.account),
                    el(
                      'td',
                      null,
                      c.dead
                        ? tag('dead', true)
                        : c.online
                          ? tag('online', 'good')
                          : tag('offline'),
                    ),
                    el('td', null, mapLink(c.x, c.y, c.map)),
                  ),
                ),
                'Nobody is called that.',
              ),
        );
        parts.anyoneFoot.textContent =
          found.length > 50 ? `Showing 50 of ${found.length}. Type more of the name.` : '';
      }
      state.players = players;
      const shown = shownPlayers(players);
      parts.filters.replaceChildren(playerChips(players));
      parts.list.replaceChildren(playersTable(shown, noPlayers(players)));
      parts.foot.textContent =
        shown.length === players.length
          ? `${plural(players.length, 'player', 'players')} online.`
          : `Showing ${shown.length} of ${players.length} online.`;
    },
  },

  accounts: {
    title: 'Accounts',
    enter(root) {
      const search = searchBox('Find an account or character', state.accountSearch, (text) => {
        state.accountSearch = text;
        redraw();
      });
      root.append(
        el(
          'div',
          { class: 'split' },
          card(
            { class: 'grow3' },
            el(
              'div',
              { class: 'card-head' },
              (parts.filters = el('div', { class: 'grow' })),
              search,
            ),
            (parts.list = el('div')),
            (parts.foot = el('p', { class: 'card-foot' })),
          ),
          el(
            'div',
            { class: 'grow1' },
            tool(
              'Create an account',
              'For when accounts are not created on first login. The password is 1 to 30 characters; the player can be given it and an admin can change it later.',
              [
                { name: 'account', label: 'Account name', maxlength: 30, forget: true, wide: true },
                {
                  name: 'password',
                  label: 'Password',
                  type: 'password',
                  autocomplete: 'new-password',
                  maxlength: 30,
                  forget: true,
                  wide: true,
                },
              ],
              'Create account',
              (values) => act('/api/accounts/create', values),
            ),
            // ServUO's Firewall, IPLimiter and AccountAttackLimiter: who is turned away, and who is slowed down.
            (parts.security = card({ class: 'pad' })),
          ),
        ),
      );
    },
    fetch: async (api) => ({
      accounts: await api('/api/accounts'),
      security: await api('/api/security').catch(otherwise(null, 403, 404)),
    }),
    draw({ accounts, security }) {
      drawSecurity(security);
      const filters = [
        ['all', 'All', () => true],
        ['online', 'Online', (a) => a.online],
        ['staff', 'Staff', (a) => Boolean(a.staff)],
        ['banned', 'Banned', (a) => a.banned],
      ];
      const wanted = filters.find(([key]) => key === state.accountFilter)[2];
      const text = state.accountSearch;
      const shown = accounts.filter(
        (a) =>
          wanted(a) &&
          (!text ||
            `${a.username} ${a.characters.map((c) => c.name).join(' ')}`
              .toLowerCase()
              .includes(text)),
      );
      const characters = accounts.reduce((sum, a) => sum + a.characters.length, 0);
      const shared = state.status.loginService;
      $('lede').textContent =
        `${plural(accounts.length, 'account', 'accounts')}, ${plural(characters, 'character', 'characters')}.` +
        (shared
          ? shared.connected
            ? " Shared with every shard on the login service: a change here is made on all of them. The characters are this shard's."
            : ' The login service cannot be reached, so accounts cannot be changed until it can.'
          : '');
      parts.filters.replaceChildren(
        chips(
          'Filter accounts',
          filters.map(([key, label, test]) => [key, `${label} ${accounts.filter(test).length}`]),
          state.accountFilter,
          (key) => {
            state.accountFilter = key;
            redraw();
          },
        ),
      );
      const setPassword = async (a) => {
        const answer = await ask({
          title: `New password for ${a.username}`,
          text: a.staff
            ? 'This is a staff account, so you will be asked for your own password as well.'
            : '',
          fields: [
            {
              name: 'password',
              label: 'New password',
              type: 'password',
              autocomplete: 'new-password',
              maxlength: 30,
            },
          ],
          ok: 'Change password',
        });
        if (answer)
          act('/api/accounts/password', { account: a.username, password: answer.password });
      };
      parts.list.replaceChildren(
        table(
          ['Account', 'Characters', 'Created', 'Role', ''],
          shown.map((a) => {
            const mine = a.username.toLowerCase() === state.me.toLowerCase();
            const role = el(
              'select',
              {
                'aria-label': `Role of ${a.username}`,
                // One's own role may be raised (a login service's admin taking a role on a shard), never lowered.
                disabled: mine && a.staff === 'admin',
                onchange: () =>
                  act('/api/accounts/role', { account: a.username, role: role.value }),
              },
              ...[
                ['', 'Player'],
                ['gm', 'Game master'],
                ['admin', 'Admin'],
              ].map(([value, label]) =>
                el('option', { value, selected: value === a.staff }, label),
              ),
            );
            return el(
              'tr',
              null,
              el(
                'td',
                null,
                el('strong', null, a.username),
                mine && tag('you', 'info'),
                a.online && tag('online', 'good'),
                a.banned && tag('banned', true),
                a.comments?.length > 0 &&
                  tag(
                    `${a.comments.length} ${a.comments.length === 1 ? 'comment' : 'comments'}`,
                    'info',
                  ),
                ...(a.tags ?? []).map((t) => tag(`${t.name}: ${t.value}`)),
                a.restrictions?.length > 0 && tag('kept to addresses', 'warn'),
                // Time of Legends' account gold on this shard, which its characters share.
                a.gold > 0 && tag(goldWords(a.gold), 'info'),
                // Endless Journey's free account, on this shard.
                a.kind === 'endless' && tag('Endless Journey account', 'warn'),
              ),
              el(
                'td',
                null,
                a.characters.length === 0
                  ? el('span', { class: 'muted' }, 'None yet')
                  : a.characters.map((c) => button(c.name, () => openCharacter(c.serial), 'link')),
              ),
              el('td', { class: 'nowrap' }, new Date(a.created).toLocaleDateString()),
              el(
                'td',
                null,
                role,
                // An admin of the login service is an admin here whatever this shard's role says.
                mine &&
                  state.service?.admin &&
                  el('div', { class: 'role-note' }, tag('service admin', 'info')),
              ),
              el(
                'td',
                { class: 'act' },
                button('Set password', () => setPassword(a)),
                button('Notes', () => accountNotes(a)),
                a.gold !== null && a.gold !== undefined && button('Gold', () => accountGold(a)),
                button('Account kind', () => accountKind(a)),
                // The server refuses these on the account you are signed in with, so they are not offered.
                !mine &&
                  (a.banned
                    ? button('Lift ban', () =>
                        act('/api/accounts/ban', { account: a.username, banned: false }),
                      )
                    : button('Ban', () =>
                        act(
                          '/api/accounts/ban',
                          { account: a.username, banned: true },
                          {
                            title: `Ban ${a.username}?`,
                            text: 'They are disconnected and cannot log in until the ban is lifted.',
                            ok: 'Ban',
                          },
                        ),
                      )),
                !mine &&
                  button(
                    'Delete',
                    () =>
                      act(
                        '/api/accounts/delete',
                        { account: a.username },
                        {
                          title: `Delete ${a.username}?`,
                          text: `The account, its ${a.characters.length} ${a.characters.length === 1 ? 'character' : 'characters'} and everything they own are removed. This cannot be undone.`,
                          ok: 'Delete account',
                        },
                      ),
                    'danger',
                  ),
              ),
            );
          }),
          accounts.length === 0 ? 'No accounts exist yet.' : 'No account matches that.',
        ),
      );
      parts.foot.textContent =
        shown.length === accounts.length
          ? 'Changing a role asks for your password again.'
          : `Showing ${shown.length} of ${accounts.length}.`;
    },
  },

  character: {
    title: 'Character',
    enter(root) {
      const serial = state.character;
      root.append(
        el(
          'nav',
          { class: 'crumbs', 'aria-label': 'Where this is' },
          button(BACK[state.cameFrom], () => go(state.cameFrom), 'link'),
          el('span', { 'aria-hidden': 'true' }, '/'),
          (parts.crumb = el('span')),
        ),
        (parts.hero = card({ class: 'hero' })),
        (parts.split = el(
          'div',
          { class: 'split' },
          (parts.sheet = card({ class: 'pad sheet grow1' })),
          (parts.skills = card({ class: 'pad grow1' })),
          card(
            { class: 'tools-card grow1' },
            el(
              'div',
              { class: 'card-head' },
              el('h2', null, 'Staff tools'),
              button('Properties', () => showProps(serial)),
            ),
            tool(
              'Move',
              'Puts the character on the ground at this spot, online or not.',
              spotFields(),
              'Move',
              (values) => act('/api/characters/move', { serial, ...values }),
            ),
            (parts.skillForm = tool(
              'Set a skill',
              'From 0 to 100, in steps of a tenth.',
              [
                { name: 'skill', label: 'Skill', options: [], wide: true },
                { name: 'points', label: 'Points', type: 'number', min: 0, max: 100, step: 0.1 },
              ],
              'Set skill',
              (values) =>
                act('/api/characters/skill', {
                  serial,
                  skill: Number(values.skill),
                  points: values.points,
                }),
            )),
            (parts.statForm = tool(
              'Set strength, dexterity and intelligence',
              'From 10 to 125 each. What magic has added or taken for now stays on top.',
              [
                { name: 'str', label: 'Strength', type: 'number', min: 10, max: 125 },
                { name: 'dex', label: 'Dexterity', type: 'number', min: 10, max: 125 },
                { name: 'int', label: 'Intelligence', type: 'number', min: 10, max: 125 },
              ],
              'Set stats',
              (values) =>
                act('/api/characters/stats', {
                  serial,
                  str: values.str,
                  dex: values.dex,
                  int: values.int,
                }),
            )),
            (parts.standingForm = tool(
              'Set fame and karma',
              'Fame from 0 to 32,000, karma from -32,000 to 32,000; from Age of Shadows on, tithing points too. They make the title on the paperdoll.',
              [
                { name: 'fame', label: 'Fame', type: 'number', min: 0, max: 32000 },
                { name: 'karma', label: 'Karma', type: 'number', min: -32000, max: 32000 },
                {
                  name: 'tithing',
                  label: 'Tithing points',
                  type: 'number',
                  min: 0,
                  max: 1000000,
                  optional: true,
                },
              ],
              'Set fame and karma',
              (values) =>
                act('/api/characters/standing', {
                  serial,
                  fame: values.fame,
                  karma: values.karma,
                  ...(parts.standingForm.inputs.tithing.closest('label').hidden
                    ? {}
                    : { tithing: values.tithing }),
                }),
            )),
            tool(
              'Give an item',
              'Type what it is called and choose from the list, or give its graphic number: 0xeed is gold. Things that do not stack arrive one by one.',
              [
                {
                  name: 'itemId',
                  label: 'Item',
                  placeholder: 'gold, or 0xeed',
                  wide: true,
                  forget: true,
                  lookup: true,
                },
                { name: 'amount', label: 'How many', type: 'number', min: 1, max: 60000, value: 1 },
                {
                  name: 'to',
                  label: 'Into',
                  options: [
                    ['pack', 'Pack'],
                    ['bank', 'Bank box'],
                  ],
                },
              ],
              'Give',
              (values) =>
                act('/api/items/create', {
                  itemId: Number(values.itemId),
                  amount: values.amount,
                  character: serial,
                  bank: values.to === 'bank',
                }),
            ),
          ),
        )),
        (parts.belongingsCard = card(
          null,
          el(
            'div',
            { class: 'card-head tabbed' },
            el('h2', null, 'Belongings'),
            (parts.itemTabs = el('div')),
          ),
          (parts.items = el('div')),
          el('p', { class: 'card-foot' }, 'Indented rows are inside the container above them.'),
        )),
        // Where they stand with each of the shard's systems, one line each; or one system's own page.
        (parts.standing = card({ class: 'standing' })),
      );
    },
    fetch: async (api) => {
      const { character: serial, characterSystem } = state;
      const [character, belongings] = await Promise.all([
        api(`/api/character?serial=${serial}`),
        api(`/api/character/items?serial=${serial}`),
      ]).catch(otherwise([null, null], 404));
      if (!character) return null;
      const scriptApis =
        (await api('/api/scripts/apis').catch(otherwise(null, 403, 404)))?.systems ?? [];
      // On a script's system's page of them, how that system lays it out.
      const viewing = scriptApis.find(
        (one) => one.character?.view && systemKey(one.system) === characterSystem,
      );
      const query = (more) => new URLSearchParams({ serial: String(serial), ...more });
      return {
        ...character,
        belongings,
        scriptApis,
        scriptStanding:
          (await api(`/api/scripts/standing?${query()}`).catch(otherwise(null, 403, 404)))
            ?.systems ?? [],
        scriptView: viewing
          ? {
              system: viewing.system,
              view:
                (
                  await api(`/api/scripts/view?${query({ system: viewing.system })}`).catch(
                    otherwise(null, 403, 404),
                  )
                )?.view ?? null,
            }
          : null,
        currencies: await api(`/api/currencies/of?serial=${serial}`).catch(
          otherwise(null, 403, 404),
        ),
        // From Endless Journey on: a Mystical Polymorph Totem's shape on them, from the totem script's own read.
        totemShape: scriptApis.some((one) => one.system === 'polymorph-totem')
          ? ((
              await api('/api/scripts/read?system=polymorph-totem&read=shapes').catch(
                otherwise(null, 403, 404),
              )
            )?.find?.((one) => one.serial === serial) ?? null)
          : null,
      };
    },
    draw(c) {
      $('title').textContent = c.name;
      const select = parts.skillForm.inputs.skill;
      if (select.options.length === 0)
        select.append(...c.skills.map((s) => el('option', { value: s.id }, s.name)));
      // The form starts from what they have, once, and is then left to whoever is typing in it.
      if (parts.statForm.inputs.str.value === '')
        for (const stat of ['str', 'dex', 'int']) parts.statForm.inputs[stat].value = c[stat];
      const standing = parts.standingForm.inputs;
      // A server started before fame and karma were offered says nothing of them: the form waits for one that does.
      parts.standingForm.hidden = !c.standing;
      if (c.standing) standing.tithing.closest('label').hidden = c.standing.tithing === null;
      if (c.standing && standing.fame.value === '')
        for (const key of ['fame', 'karma', 'tithing']) standing[key].value = c.standing[key] ?? '';
      const s = c.state;
      const called = (thing) => thing.name || hex(thing.itemId);
      const signed = (n) => (n > 0 ? `+${n}` : String(n));
      const weakened = ['str', 'dex', 'int'].some((stat) => s.statChanges[stat] < 0);
      const wards = [
        s.reactiveArmour > 0 && `Reactive Armor (${s.reactiveArmour} left)`,
        s.magicReflection && 'Magic Reflection',
        s.protection && 'Protection',
        s.armourBonus > 0 && `armour +${s.armourBonus}`,
      ].filter(Boolean);
      const w = c.weapon;

      parts.hero.replaceChildren(
        el(
          'div',
          { class: 'tags' },
          c.online ? tag('online', 'good') : tag('offline'),
          // An elf or a gargoyle says so; a human, the race of every era, does not.
          c.race && c.race !== 'human' && tag(c.race, 'info'),
          c.dead && tag('dead', true),
          c.murderer && tag('murderer', true),
          c.criminal && tag('criminal', true),
          c.jailed && tag('jailed', 'warn'),
          c.releaseOwed &&
            el(
              'span',
              { class: 'tag info', title: releaseOwedWords(c.releaseOwed) },
              'released, let out at next login',
            ),
          c.permaFlaggedBy?.length > 0 &&
            el(
              'span',
              { class: 'tag warn', title: permaFlaggedWords(c.permaFlaggedBy) },
              `attackable by ${c.permaFlaggedBy.length} they stole from`,
            ),
          s.hidden && tag('hidden'),
          s.poison && tag(`${s.poison.name} poison`, true),
          s.paralyzed && tag('paralysed', true),
          s.casting && tag('casting', 'info'),
          s.meditating && tag('meditating', 'info'),
          s.warMode && tag('in war mode', 'warn'),
          s.frozen && tag('frozen', true),
          // A gargoyle in the air, from Stygian Abyss on.
          s.flying && tag('flying', 'info'),
          // Battle Lust's points, from Stygian Abyss on: 15% a foe at the full fifteen.
          s.battleLust > 0 && tag(`battle lust ${s.battleLust}`, 'warn'),
          // A scroll of alacrity's time, and the treasure chests' charged artifacts at work, from Stygian Abyss on.
          s.alacrity && tag(`accelerated skillgain: ${s.alacrity.skill}`, 'info'),
          s.charged?.phase > 0 && tag(`mana phase (${s.charged.phase} free)`, 'info'),
          s.charged?.surge &&
            tag(
              `surge of ${s.charged.surge === 'hits' ? 'hit points' : s.charged.surge === 'stam' ? 'stamina' : 'mana'}`,
              'info',
            ),
          s.charged?.ward &&
            tag(`warded against ${s.charged.ward === 'spell' ? 'spells' : 'blows'}`, 'info'),
          s.squelched && tag('squelched', 'warn'),
          c.help?.pagingSquelched && tag('may not page', 'warn'),
          c.ethic && tag(c.ethic.ethic === 'hero' ? 'Hero' : 'Evil', 'info'),
          tag(c.account ? `account ${c.account}` : 'no account'),
        ),
        el(
          'div',
          { class: 'row' },
          c.dead &&
            button('Resurrect', () => act('/api/characters/resurrect', { serial: c.serial }), ''),
          !c.dead &&
            c.hits !== null &&
            c.hits < c.hitsMax &&
            button('Heal fully', () => act('/api/characters/heal', { serial: c.serial }), ''),
          (s.poison || s.paralyzed || weakened) &&
            button('Cure', () => act('/api/characters/cure', { serial: c.serial }), ''),
          s.hidden && button('Reveal', () => act('/api/characters/reveal', { serial: c.serial })),
          s.disguise &&
            button('End disguise', () => act('/api/characters/undisguise', { serial: c.serial })),
          c.online &&
            !c.dead &&
            !s.hidden &&
            button('Hide', () => act('/api/characters/hide', { serial: c.serial })),
          button('Go to', () => goToSpot(c.x, c.y, c.map)),
          button('Bring here', () => bringHere(c.serial)),
          c.jailed
            ? button('Release from jail', () =>
                act('/api/characters/jail', { serial: c.serial, release: true }),
              )
            : c.online &&
                button('Jail', () =>
                  act(
                    '/api/characters/jail',
                    { serial: c.serial },
                    {
                      title: `Jail ${c.name}?`,
                      text: 'They are taken to the jail, where they cannot cast, fight or use skills, until they are released.',
                      ok: 'Jail',
                    },
                  ),
                ),
          (c.kills > 0 || c.shortMurders > 0 || c.criminal) &&
            button('Pardon', () =>
              act(
                '/api/characters/pardon',
                { serial: c.serial },
                {
                  title: `Pardon ${c.name}?`,
                  text: 'Their murder counts are cleared and they are no longer a criminal.',
                  ok: 'Pardon',
                },
              ),
            ),
          // ServUO's [freeze, [squelch and [kill, as the game's staff commands do them.
          c.online &&
            button(s.frozen ? 'Unfreeze' : 'Freeze', () =>
              act('/api/characters/freeze', { serial: c.serial, frozen: !s.frozen }),
            ),
          button(s.squelched ? 'Unsquelch' : 'Squelch', () =>
            act('/api/characters/squelch', { serial: c.serial, squelched: !s.squelched }),
          ),
          // A gargoyle in the air brought down where it is (Stygian Abyss's flight).
          s.flying && button('Land', () => act('/api/characters/land', { serial: c.serial })),
          c.online &&
            !c.dead &&
            button(
              'Kill',
              () =>
                act(
                  '/api/characters/kill',
                  { serial: c.serial },
                  {
                    title: `Kill ${c.name}?`,
                    text: 'They die where they stand, as [kill does, leaving a corpse.',
                    ok: 'Kill',
                  },
                ),
              'danger',
            ),
          c.help &&
            button(c.help.pagingSquelched ? 'Let them page' : 'Stop them paging', () =>
              act('/api/characters/paging', {
                serial: c.serial,
                squelched: !c.help.pagingSquelched,
              }),
            ),
          c.chat && button('Put out of chat', () => act('/api/chat/kick', { serial: c.serial })),
          button('Show on map', () => showOnMap(c.x, c.y)),
          state.role === 'admin' &&
            button(
              'Delete character',
              async () => {
                const from = state.cameFrom;
                if (
                  await act(
                    '/api/characters/delete',
                    { serial: c.serial },
                    {
                      title: `Delete ${c.name}?`,
                      text: 'The character and everything they own are removed. This cannot be undone.',
                      ok: 'Delete character',
                    },
                  )
                )
                  go(from);
              },
              'danger',
            ),
        ),
      );

      const hits = c.hits === null ? c.hitsMax : c.hits;
      const tile = (name, value, change = 0) =>
        el(
          'div',
          { class: 'tile' },
          el('span', null, name),
          el(
            'strong',
            null,
            value,
            change !== 0 && el('em', { class: change > 0 ? 'up' : false }, signed(change)),
          ),
        );
      // Where the facts of the character end and their standing with the shard's systems begins.
      const STANDING = ['', ''];
      const facts = [
        ['Position', mapLink(c.x, c.y, c.map)],
        ...(s.fighting
          ? [
              [
                'Fighting',
                s.fighting.player
                  ? button(s.fighting.name, () => openCharacter(s.fighting.serial), 'link')
                  : s.fighting.name,
              ],
            ]
          : []),
        ...(s.bandaging
          ? [
              [
                'Bandaging',
                `${s.bandaging.name}${s.bandaging.slips > 0 ? `, ${s.bandaging.slips} ${s.bandaging.slips === 1 ? 'slip' : 'slips'} so far` : ''}`,
              ],
            ]
          : []),
        [
          'In hand',
          w
            ? `${called(w)}: ${w.skill}, ${w.damage[0]} to ${w.damage[1]} damage${w.ranged?.thrown ? `, thrown ${w.reach ?? w.ranged.range} tiles by their strength (best ${w.ranged.range})` : w.ranged ? `, shoots ${w.ranged.range} tiles` : ''}${w.moves ? `; moves ${w.moves.map(moveName).join(' and ')}` : ''}`
            : 'Nothing that is a weapon',
        ],
        // Before Age of Shadows armour is a rating; from it on, what they resist of each kind of harm.
        c.resists
          ? [
              'Resistances',
              `physical ${c.resists.physical}, fire ${c.resists.fire}, cold ${c.resists.cold}, poison ${c.resists.poison}, energy ${c.resists.energy}`,
            ]
          : ['Armour rating', c.armour],
        ...(wards.length > 0 ? [['Wards', wards.join(', ')]] : []),
        ...(s.disguise
          ? [
              [
                'Disguise',
                s.disguise === 'polymorph'
                  ? 'In another shape (Polymorph)'
                  : s.disguise === 'kit'
                    ? `In a disguise kit's disguise${s.disguiseSeconds != null ? ` (${Math.ceil(s.disguiseSeconds / 60)} minutes of play left)` : ''}`
                    : 'Going by another name (Incognito)',
              ],
            ]
          : []),
        // From Endless Journey on: the shape a Mystical Polymorph Totem gives them, and its time left.
        ...(c.totemShape
          ? [
              [
                'Polymorph Totem',
                `In the shape of its ${c.totemShape.costume} costume (body 0x${c.totemShape.body.toString(16)}), ${
                  c.totemShape.until * 1000 > Date.now()
                    ? `${duration(Math.ceil(c.totemShape.until - Date.now() / 1000))} left`
                    : 'ending now'
                }; totem ${c.totemShape.totem}`,
              ],
            ]
          : []),
        // From Mondain's Legacy on, the buff and debuff icons by their status bar, with the seconds each has left.
        ...((c.buffs ?? []).length > 0
          ? [
              [
                'Buff icons',
                c.buffs
                  .map((b) => {
                    const name = (b.name ?? `icon ${b.icon}`).replace(/\b\w/g, (l) =>
                      l.toUpperCase(),
                    );
                    return b.seconds === null ? name : `${name} (${b.seconds} s)`;
                  })
                  .join(', '),
              ],
            ]
          : []),
        // From High Seas on, their New Magincia messages, each with a way to delete it as they may in the game.
        ...(c.maginciaMessages ?? []).map((m) => [
          'Magincia message',
          el(
            'span',
            null,
            maginciaMessageWords(m),
            ' ',
            m.id !== null &&
              button('Delete', () =>
                act(
                  '/api/characters/magincia-message',
                  { serial: c.serial, id: m.id },
                  {
                    title: `Delete ${c.name}'s message?`,
                    text: 'It is gone from their New Magincia messages, as if they had deleted it themselves.',
                    ok: 'Delete',
                  },
                ),
              ),
          ),
        ]),
        // Each pet, where it is, and a way to part them.
        ...(c.pets ?? []).map((p) => [
          p.summoned ? 'Summoned' : 'Pet',
          el(
            'span',
            null,
            `${p.name}${p.mood ? `, ${p.mood}` : ''}, ${p.hits} of ${p.hitsMax} hit points${
              p.training
                ? `, ${p.training.slots} of ${p.training.maxSlots} slots, taming ${p.training.tame}${
                    p.training.begun
                      ? `, training ${p.training.progress}% with ${p.training.points} points${p.training.powerHour ? ' (Power Hour)' : ''}`
                      : ''
                  }${p.training.advancements.length > 0 ? `, trained in ${p.training.advancements.length}` : ''}`
                : ''
            }, at `,
            mapLink(p.x, p.y),
            ' ',
            // From Time of Legends: its animal training readied, or ended.
            ...(p.training && !p.summoned
              ? [
                  button('Ready to train', () =>
                    act('/api/pets/training', { creature: p.serial, action: 'ready' }),
                  ),
                  ' ',
                  ...(p.training.begun
                    ? [
                        button('End training', () =>
                          act(
                            '/api/pets/training',
                            { creature: p.serial, action: 'end' },
                            {
                              title: `End ${p.name}'s training?`,
                              text: 'Its training points not spent are lost.',
                              ok: 'End training',
                            },
                          ),
                        ),
                        ' ',
                      ]
                    : []),
                ]
              : []),
            button(p.summoned ? 'Send back' : 'Release', () =>
              act(
                '/api/pets/release',
                { creature: p.serial },
                {
                  title: `${p.summoned ? 'Send back' : 'Release'} ${p.name}?`,
                  text: p.summoned
                    ? 'It goes back where it came from.'
                    : 'It is its own again, and stays where it is.',
                  ok: p.summoned ? 'Send back' : 'Release',
                },
              ),
            ),
          ),
        ]),
        ...(c.standing
          ? [
              [
                'Fame and karma',
                `fame ${c.standing.fame}, karma ${c.standing.karma}${c.standing.karmaLocked ? ' (locked)' : ''}${c.standing.title ? `: ${c.standing.title}` : ''}`,
              ],
            ]
          : []),
        ...(c.standing && c.standing.tithing !== null
          ? [['Tithing points', String(c.standing.tithing)]]
          : []),
        ...(c.standing?.form
          ? [['Necromancer form', c.standing.form.replace(/^./, (first) => first.toUpperCase())]]
          : []),
        [
          'Weight',
          `${c.weight} of ${c.maxWeight} stones${c.weight > c.maxWeight ? ', overloaded' : ''}`,
        ],
        ['Murders reported', `${c.kills} (${c.shortMurders} recent)`],
        // The scroll on their paperdoll: what they wrote, whether staff have locked it, and ways to change both.
        ...(c.profile
          ? [
              [
                'Profile',
                el(
                  'span',
                  null,
                  c.profile.text
                    ? el('span', { class: 'prewrap' }, c.profile.text)
                    : el('span', { class: 'muted' }, 'Nothing written'),
                  c.profile.locked && tag('locked', 'warn'),
                  ' ',
                  button('Edit', () => editProfile(c), 'link'),
                  ' ',
                  button(
                    c.profile.locked ? 'Unlock' : 'Lock',
                    () =>
                      act('/api/characters/profile', {
                        serial: c.serial,
                        locked: !c.profile.locked,
                      }),
                    'link',
                  ),
                  c.profile.text && ' ',
                  c.profile.text &&
                    button(
                      'Clear',
                      () =>
                        act(
                          '/api/characters/profile',
                          { serial: c.serial, text: '' },
                          {
                            title: `Clear ${c.name}'s profile?`,
                            text: 'What they wrote on their paperdoll is gone.',
                            ok: 'Clear',
                          },
                        ),
                      'link',
                    ),
                ),
              ],
            ]
          : []),
        // The quest they are on, with its newest objective, and a way to end it.
        ...(c.quest
          ? [
              [
                'Quest',
                el(
                  'span',
                  null,
                  c.quest.key
                    ? `${c.quest.key}${c.quest.objective ? `: ${c.quest.objective}${c.quest.done ? ' (done)' : c.quest.progress ? ` (${c.quest.progress})` : ''}` : ''}`
                    : el('span', { class: 'muted' }, 'On no quest'),
                  c.quest.waiting.length > 0 &&
                    el(
                      'span',
                      { class: 'muted' },
                      ` · waiting to take again: ${c.quest.waiting.join(', ')}`,
                    ),
                  ' ',
                  c.quest.key &&
                    button(
                      'End',
                      () =>
                        act(
                          '/api/characters/quest',
                          { serial: c.serial },
                          {
                            title: `End ${c.name}'s quest?`,
                            text: 'It ends as if they had cancelled it.',
                            ok: 'End it',
                          },
                        ),
                      'link',
                    ),
                  ' ',
                  c.quest.waiting.length > 0 &&
                    button(
                      'Let them take every quest again',
                      () => act('/api/characters/quest', { serial: c.serial, forget: true }),
                      'link',
                    ),
                ),
              ],
            ]
          : []),
        ...(c.help?.page
          ? [
              [
                'Help',
                el(
                  'span',
                  null,
                  `A page in the queue (number ${c.help.page}) `,
                  button('See the queue', () => go('players'), 'link'),
                ),
              ],
            ]
          : []),
        ...(c.guild
          ? [
              [
                'Guild',
                el(
                  'span',
                  null,
                  `${c.guild.name}${c.guild.rank === null ? '' : `, ${GUILD_RANKS[c.guild.rank] ?? 'Member'}`}${c.guild.title ? ` (${c.guild.title})` : ''} `,
                  button(
                    'See the guilds',
                    () => {
                      state.worldList = 'guilds';
                      state.worldSearch = c.guild.name.toLowerCase();
                      go('world');
                    },
                    'link',
                  ),
                  ' ',
                  button(
                    'Take out of the guild',
                    () =>
                      act(
                        '/api/guilds/manage',
                        { guild: c.guild.id, member: c.serial, remove: true },
                        {
                          title: `Take ${c.name} out of ${c.guild.name}?`,
                          text: 'They are told they were dismissed. The last member out ends the guild.',
                          ok: 'Take out',
                        },
                      ),
                    'link',
                  ),
                ),
              ],
            ]
          : []),
        ...(c.chat
          ? [
              [
                'Chat',
                c.chat.channel ? `In the channel ${c.chat.channel}` : 'In the chat, in no channel',
              ],
            ]
          : []),
        // The rest is where they stand with the shard's systems, drawn in a card of its own below.
        STANDING,
        // From Mondain's Legacy on: the quests they hold, the chains they have begun and what is remembered as done.
        ...(c.mlQuests ? [['ML quests', mlQuestsView(c)]] : []),
        ...(c.ethic
          ? [
              [
                'Ethic',
                el(
                  'span',
                  null,
                  `${c.ethic.ethic === 'hero' ? 'Hero' : 'Evil'}: ${c.ethic.power} life force, ${c.ethic.history} history${c.ethic.shielded ? ', shielded' : ''}${c.ethic.open ? '' : ' (ethics are shut)'} `,
                  button('Change', () => editEthic(c), 'link'),
                  ' ',
                  button(
                    'Take away',
                    () =>
                      act(
                        '/api/characters/ethic',
                        { serial: c.serial, ethic: null },
                        {
                          title: `Take ${c.name}'s ethic away?`,
                          text: 'Their life force and history go with it.',
                          ok: 'Take away',
                        },
                      ),
                    'link',
                  ),
                ),
              ],
            ]
          : c.online
            ? [
                [
                  'Ethic',
                  el(
                    'span',
                    null,
                    el('span', { class: 'muted' }, 'None '),
                    button('Give one', () => editEthic(c), 'link'),
                  ),
                ],
              ]
            : []),
        // From Mondain's Legacy on: Spellweaving learnt or not, the arcane focus, and what the art has on them.
        ...(c.spellweaving
          ? [
              [
                'Spellweaving',
                el(
                  'span',
                  null,
                  c.spellweaving.learned
                    ? 'Learnt '
                    : el('span', { class: 'muted' }, 'Not learnt '),
                  button(
                    c.spellweaving.learned ? 'Take away' : 'Teach',
                    () =>
                      act(
                        '/api/characters/spellweaving',
                        { serial: c.serial, learned: !c.spellweaving.learned },
                        c.spellweaving.learned
                          ? {
                              title: `Take Spellweaving from ${c.name}?`,
                              text: 'They will not be able to cast its spells until they learn it again.',
                              ok: 'Take away',
                            }
                          : undefined,
                      ),
                    'link',
                  ),
                  c.spellweaving.focus && c.spellweaving.focus.strength > 0
                    ? ` · arcane focus ${c.spellweaving.focus.strength}, ${Math.ceil(c.spellweaving.focus.seconds / 60)} min left`
                    : '',
                  ...c.spellweaving.effects.map(
                    (one) =>
                      ` · ${one.name}${one.amount !== undefined ? ` ${one.amount}` : ''}${one.seconds !== undefined ? ` (${one.seconds}s)` : ''}`,
                  ),
                ),
              ],
            ]
          : []),
        // From Stygian Abyss on: their power in Mysticism, and what the art has on them.
        ...(c.mysticism
          ? [
              [
                'Mysticism',
                el(
                  'span',
                  null,
                  c.mysticism.power === null
                    ? el('span', { class: 'muted' }, 'Not in the game')
                    : `Power ${c.mysticism.power}`,
                  ...c.mysticism.effects.map(
                    (one) =>
                      ` · ${one.name}${one.amount !== undefined ? ` ${one.amount}` : ''}${one.seconds !== undefined ? ` (${one.seconds}s)` : ''}`,
                  ),
                ),
              ],
            ]
          : []),
        // Their champion titles, to set the points of; and from Stygian Abyss what they show in each place of the titles menu, to set.
        ...(c.titles
          ? [
              [
                'Titles',
                el(
                  'span',
                  null,
                  c.titles.paperdoll ? `${c.titles.paperdoll} ` : '',
                  c.titles.champion.titles.length > 0
                    ? `· champion: ${c.titles.champion.titles.map((one) => one.title.replace(/^: /, '')).join(', ')} `
                    : el('span', { class: 'muted' }, '· no champion title '),
                  button(
                    'Champion points',
                    async () => {
                      const answer = await ask({
                        title: `Champion title points for ${c.name}`,
                        text: 'Above 300, 600 and 800 a spawn gives its three titles; they fade by 90 a day. The Harrower title of Evil is 1 to 10 (0 for none) and never fades.',
                        fields: [
                          {
                            name: 'type',
                            label: 'Spawn',
                            value: c.titles.spawns[0],
                            options: [...c.titles.spawns, 'harrower'].map((one) => ({
                              value: one,
                              label: one,
                            })),
                          },
                          { name: 'points', label: 'Points', type: 'number', value: '0' },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/champion-title', {
                          serial: c.serial,
                          type: answer.type,
                          points: Number(answer.points),
                        });
                    },
                    'link',
                  ),
                  c.titles.menu
                    ? button(
                        'Choose a title',
                        async () => {
                          const answer = await ask({
                            title: `A title for ${c.name}`,
                            text: 'As the titles menu has it: prefix (a fame and karma title, or empty for the default), suffix (a skill), champion (a spawn or harrower), overhead (skill:<skill> above 90, mastery or guild) or subtitle (skill:<skill> or guild). Empty clears it.',
                            fields: [
                              {
                                name: 'place',
                                label: 'Place',
                                value: 'overhead',
                                options: [
                                  'prefix',
                                  'suffix',
                                  'champion',
                                  'overhead',
                                  'subtitle',
                                ].map((one) => ({ value: one, label: one })),
                              },
                              { name: 'title', label: 'Title', value: '' },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/characters/title', {
                              serial: c.serial,
                              place: answer.place,
                              title: answer.title === '' ? null : answer.title,
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // From Stygian Abyss on: their mastery with its title, to set or take away, the songs they have going and those on them.
        ...(c.masteries
          ? [
              [
                'Mastery',
                el(
                  'span',
                  null,
                  c.masteries.current
                    ? `${c.masteries.current} (${c.masteries.title}) `
                    : el('span', { class: 'muted' }, 'None '),
                  button(
                    'Set',
                    async () => {
                      // From Time of Legends a mastery is learnt to a level, kept with the rest, or given as a primer.
                      const tol = c.masteries.available.length > 3;
                      const answer = await ask({
                        title: `Mastery for ${c.name}`,
                        text: tol
                          ? 'Put them on a mastery at a level, learn one without leaving their own, or give them a primer of it; None takes them off theirs (what they have learnt is kept). What they have going ends. They must be in the game.'
                          : 'Put them on a mastery, learnt whole as its quest gives it (one mastery to a bard: any other is forgotten), or take theirs away. Their songs going end. They must be in the game.',
                        fields: [
                          {
                            name: 'mastery',
                            label: 'Mastery',
                            value: c.masteries.current ?? '',
                            options: [
                              { value: '', label: 'None' },
                              ...c.masteries.available.map((one) => ({ value: one, label: one })),
                            ],
                          },
                          ...(tol
                            ? [
                                {
                                  name: 'level',
                                  label: 'Level',
                                  value: '3',
                                  options: ['1', '2', '3'].map((one) => ({
                                    value: one,
                                    label: one,
                                  })),
                                },
                                {
                                  name: 'how',
                                  label: 'How',
                                  value: 'on',
                                  options: [
                                    { value: 'on', label: 'Put them on it' },
                                    { value: 'keep', label: 'Learn it, keeping their own' },
                                    { value: 'primer', label: 'Give a primer of it' },
                                  ],
                                },
                              ]
                            : []),
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/mastery', {
                          serial: c.serial,
                          mastery: answer.mastery === '' ? null : answer.mastery,
                          ...(tol && answer.mastery !== ''
                            ? {
                                level: Number(answer.level),
                                ...(answer.how === 'keep' ? { keep: true } : {}),
                                ...(answer.how === 'primer' ? { primer: true } : {}),
                              }
                            : {}),
                        });
                    },
                    'link',
                  ),
                  ...c.masteries.songs.map(
                    (one) =>
                      ` · ${one.ability} going (${one.upkeep} mana a tick${one.rounds !== null ? `, ${one.rounds} rounds left` : `, on ${one.affected}`})`,
                  ),
                  ...c.masteries.on.map((one) => ` · under ${one.ability}`),
                  // From Time of Legends: the levels learnt, the passives held, the abilities going and the wait to switch.
                  Object.keys(c.masteries.learned ?? {}).length > 0 &&
                    c.masteries.available.length > 3
                    ? ` · learnt ${Object.entries(c.masteries.learned)
                        .map(([skill, level]) => `${skill} ${level}`)
                        .join(', ')}`
                    : '',
                  ...(c.masteries.passives ?? []).map((one) => ` · ${one.passive} ${one.value}`),
                  ...(c.masteries.abilities?.going ?? []).map(
                    (one) =>
                      ` · ${one.ability} going${one.secondsLeft !== null ? ` (${one.secondsLeft}s)` : ''}${one.upkeep ? `, ${one.upkeep} mana a tick` : ''}`,
                  ),
                  ...(c.masteries.abilities?.on ?? []).map((one) => ` · under ${one.ability}`),
                  c.masteries.abilities?.readied
                    ? ` · ${c.masteries.abilities.readied} readied`
                    : '',
                  c.masteries.switchWaitSeconds > 0
                    ? ` · may switch in ${Math.ceil(c.masteries.switchWaitSeconds / 60)} min`
                    : '',
                  c.masteries.virtuoso.seconds > 0
                    ? ` · Virtuoso's bonus ${c.masteries.virtuoso.seconds}s`
                    : '',
                ),
              ],
            ]
          : []),
        // Their virtues, each to set; from Time of Legends their Humility Hunt, the Spirituality shield on them and the pets they embraced.
        ...(c.virtues
          ? [
              [
                'Virtues',
                el(
                  'span',
                  null,
                  `${
                    c.virtues.virtues
                      .filter((v) => v.points > 0)
                      .map(
                        (v) =>
                          `${v.virtue} ${v.points.toLocaleString('en-US')}${v.path ? ` (${v.path})` : ''}`,
                      )
                      .join(', ') || 'none'
                  }${c.virtues.hunt ? ` · on a Humility Hunt${c.virtues.hunt.ending ? ', ending' : ''}` : ''}${c.virtues.shield ? ` · a Spirituality shield of ${c.virtues.shield.reduction}% with ${c.virtues.shield.pool} left` : ''}${c.virtues.embraced.length > 0 ? ` · ${c.virtues.embraced.length} pet${c.virtues.embraced.length === 1 ? '' : 's'} embraced with Humility` : ''} `,
                  button(
                    'Set',
                    async () => {
                      const answer = await ask({
                        title: `A virtue of ${c.name}`,
                        text: 'From 4,000 points a Seeker, from 10,000 a Follower, and a Knight at the most (20,000 for Honor, 22,000 for Sacrifice, 21,000 for the rest).',
                        fields: [
                          {
                            name: 'virtue',
                            label: 'Virtue',
                            options: c.virtues.virtues.map((v) => ({
                              value: v.virtue,
                              label: v.virtue,
                            })),
                            value: 'humility',
                          },
                          { name: 'points', label: 'Points', type: 'number', value: '0' },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/virtues', {
                          serial: c.serial,
                          virtue: answer.virtue,
                          points: Number(answer.points),
                        });
                    },
                    'link',
                  ),
                ),
              ],
            ]
          : []),
        // From Stygian Abyss on: their loyalty to the Gargoyle Queen, to set, and the Sacred Quest done or not, to give or take away.
        ...(c.queensLoyalty
          ? [
              [
                "Queen's loyalty",
                el(
                  'span',
                  null,
                  `${c.queensLoyalty.rank} (${c.queensLoyalty.points} points) `,
                  button(
                    'Set',
                    async () => {
                      const answer = await ask({
                        title: `Loyalty to the Gargoyle Queen for ${c.name}`,
                        text: "Below 0 an Enemy, to 1,999 a Friend, to 9,999 a Citizen, from 10,000 a Noble, who may build on Ter Mur and use the Queen's forge.",
                        fields: [
                          {
                            name: 'points',
                            label: 'Points',
                            type: 'number',
                            value: String(c.queensLoyalty.points),
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/loyalty', {
                          serial: c.serial,
                          points: Number(answer.points),
                        });
                    },
                    'link',
                  ),
                ),
              ],
            ]
          : []),
        // From High Seas on: their Clean Up Britannia points, to set.
        ...(c.cleanupPoints !== null && c.cleanupPoints !== undefined
          ? [
              [
                'Clean Up Britannia',
                el(
                  'span',
                  null,
                  `${c.cleanupPoints.toLocaleString('en-US')} points `,
                  button(
                    'Set',
                    async () => {
                      const answer = await ask({
                        title: `Clean Up Britannia points for ${c.name}`,
                        text: "Earned by throwing things in trash barrels; spent on the Cleanup Officers' rewards.",
                        fields: [
                          {
                            name: 'points',
                            label: 'Points',
                            type: 'number',
                            value: String(c.cleanupPoints),
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/cleanup', {
                          serial: c.serial,
                          points: Number(answer.points),
                        });
                    },
                    'link',
                  ),
                ),
              ],
            ]
          : []),
        // From High Seas on: their Vice vs Virtue standing and silver, to set; or their place in it.
        ...(c.vvv
          ? [
              [
                'Vice vs Virtue',
                el(
                  'span',
                  null,
                  `${c.vvv.active ? (c.vvv.resigningUntil ? `Quitting until ${new Date(c.vvv.resigningUntil).toLocaleString()}` : 'A member') : 'Not a member'}${c.vvv.participant ? ' · a participant (open to attack for two hours after they last fought, or until a member kills them)' : ''} · ${c.vvv.silver.toLocaleString('en-US')} silver · score ${c.vvv.score.toLocaleString('en-US')}, ${c.vvv.kills} kills, ${c.vvv.deaths} deaths, ${c.vvv.assists} assists, ${c.vvv.returned} sigils returned (${c.vvv.totalKills} kills and ${c.vvv.totalDeaths} deaths in all) `,
                  button(
                    'Set silver',
                    async () => {
                      const answer = await ask({
                        title: `Vice vs Virtue silver for ${c.name}`,
                        text: 'Earned in the battles; traded at the Silver Traders. At most 10,000.',
                        fields: [
                          {
                            name: 'silver',
                            label: 'Silver',
                            type: 'number',
                            value: String(c.vvv.silver),
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/vvv', {
                          serial: c.serial,
                          silver: Number(answer.silver),
                        });
                    },
                    'link',
                  ),
                  ...(c.vvv.active
                    ? [
                        ' ',
                        button(
                          'Put out',
                          () => act('/api/characters/vvv', { serial: c.serial, action: 'kick' }),
                          'link',
                        ),
                      ]
                    : []),
                ),
              ],
            ]
          : []),
        // From High Seas on: what the loyalty cities think of them, their citizenship and titles, and their trade orders; to set.
        ...(c.cityLoyalty
          ? [
              [
                'City loyalty',
                el(
                  'span',
                  null,
                  `${c.cityLoyalty.citizen ? `Citizen of ${c.cityLoyalty.cities.find((one) => one.city === c.cityLoyalty.citizen)?.name ?? c.cityLoyalty.citizen}${c.cityLoyalty.titles.length > 1 ? ` (${c.cityLoyalty.titles.filter((t) => t !== 'citizen').join(', ')})` : ''}${c.cityLoyalty.customTitle ? `, "${c.cityLoyalty.customTitle}"` : ''}` : 'No citizen'}${c.cityLoyalty.deal ? ` · using the trade deal of the ${c.cityLoyalty.deal}` : ''} · ${
                    c.cityLoyalty.cities
                      .filter(
                        (one) =>
                          one.rating !== 'Unknown' || one.love + one.hate + one.neutrality > 0,
                      )
                      .map(
                        (one) =>
                          `${one.name} ${one.rating} (${one.love}/${one.hate}/${one.neutrality})`,
                      )
                      .join(', ') || 'unknown in every city'
                  }${c.cityLoyalty.trades ? ` · ${c.cityLoyalty.trades.completed} trade orders delivered, ${c.cityLoyalty.trades.slim} to Slim${c.cityLoyalty.trades.carrying ? ', carrying one' : ''}` : ''} `,
                  button(
                    'Set',
                    async () => {
                      const answer = await ask({
                        title: `City loyalty for ${c.name}`,
                        text: 'Their love, hate and neutrality in one city; the largest gives the rating (250 Commended or Disfavored or Doubted, up to 1,000,000 Venerated, Abhorred or Denigrated).',
                        fields: [
                          {
                            name: 'city',
                            label: 'City',
                            options: c.cityLoyalty.cities.map((one) => ({
                              value: one.city,
                              label: one.name,
                            })),
                            value: c.cityLoyalty.citizen ?? 'britain',
                          },
                          {
                            name: 'love',
                            label: 'Love',
                            type: 'number',
                            value: '',
                            optional: true,
                          },
                          {
                            name: 'hate',
                            label: 'Hate',
                            type: 'number',
                            value: '',
                            optional: true,
                          },
                          {
                            name: 'neutrality',
                            label: 'Neutrality',
                            type: 'number',
                            value: '',
                            optional: true,
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/city-loyalty', {
                          serial: c.serial,
                          city: answer.city,
                          ...(answer.love !== '' ? { love: Number(answer.love) } : {}),
                          ...(answer.hate !== '' ? { hate: Number(answer.hate) } : {}),
                          ...(answer.neutrality !== ''
                            ? { neutrality: Number(answer.neutrality) }
                            : {}),
                        });
                    },
                    'link',
                  ),
                  ' ',
                  button(
                    'Citizenship',
                    async () => {
                      const answer = await ask({
                        title: `Citizenship for ${c.name}`,
                        text: 'Make them a citizen of a city, or of none, without the week a renouncing asks. They must be in the game.',
                        fields: [
                          {
                            name: 'city',
                            label: 'City',
                            options: [
                              { value: '', label: 'None' },
                              ...c.cityLoyalty.cities.map((one) => ({
                                value: one.city,
                                label: one.name,
                              })),
                            ],
                            value: c.cityLoyalty.citizen ?? '',
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/city-loyalty', {
                          serial: c.serial,
                          citizen: answer.city === '' ? null : answer.city,
                        });
                    },
                    'link',
                  ),
                  ...(c.cityLoyalty.trades?.carrying
                    ? [
                        ' ',
                        button(
                          'Give up their trade order',
                          () =>
                            act(
                              '/api/characters/city-loyalty',
                              { serial: c.serial, cancelOrder: true },
                              {
                                title: 'Give up the trade order?',
                                text: 'The crate goes, its goods back in their pack.',
                                ok: 'Give it up',
                              },
                            ),
                          'link',
                        ),
                      ]
                    : []),
                ),
              ],
            ]
          : []),
        // From High Seas on: their standing with the fishmongers, their orders, and the fish pies they are under.
        ...(c.fishing
          ? [
              [
                'Fishmongers',
                el(
                  'span',
                  null,
                  `${c.fishing.reputation} reputation`,
                  ...c.fishing.orders.map(
                    (order) =>
                      ` · order ${order.id}, ${order.from} to ${order.to}: ${order.lines
                        .map((line) => `${line.have}/${line.need} ${line.fish}`)
                        .join(', ')}`,
                  ),
                  ...c.fishing.pies.map((one) => ` · ${one.pie}`),
                ),
              ],
            ]
          : []),
        // From High Seas on: their arena stats.
        ...(c.arenas
          ? [
              [
                'Arenas',
                `Survival ${c.arenas.survival.wins}/${c.arenas.survival.losses}/${c.arenas.survival.draws} · team ${c.arenas.team.wins}/${c.arenas.team.losses}/${c.arenas.team.draws} (won, lost, drawn) · ${c.arenas.kills} kills, ${c.arenas.deaths} deaths · stats ${c.arenas.openStats ? 'open' : 'closed'}`,
              ],
            ]
          : []),
        // From High Seas on: their Fire Casino chips, to set while they are in the game.
        ...(c.casinoChips !== null && c.casinoChips !== undefined
          ? [
              [
                'Fire Casino',
                el(
                  'span',
                  null,
                  `${c.casinoChips.toLocaleString('en-US')} chips `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Fire Casino chips for ${c.name}`,
                            text: 'Bought from the cashiers at 100 gold each and cashed back there.',
                            fields: [
                              {
                                name: 'chips',
                                label: 'Chips',
                                type: 'number',
                                value: String(c.casinoChips),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/fire-casino', {
                              action: 'chips',
                              serial: c.serial,
                              chips: Number(answer.chips),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // From High Seas on: their Treasures of Doom points, to set while they are in the game.
        ...(c.treasuresOfDoom
          ? [
              [
                'Treasures of Doom',
                el(
                  'span',
                  null,
                  `${c.treasuresOfDoom.points.toLocaleString('en-US')} points, ${c.treasuresOfDoom.count} toward an artifact `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Treasures of Doom points for ${c.name}`,
                            text: 'Earned by handing Artifacts of Doom to Carey; spent on his rewards.',
                            fields: [
                              {
                                name: 'points',
                                label: 'Points',
                                type: 'number',
                                value: String(c.treasuresOfDoom.points),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/treasures-of-doom', {
                              action: 'points',
                              serial: c.serial,
                              points: Number(answer.points),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // Their account's veterans' rewards: the level, the count chosen, and while they are in the game a reward to give, the count to set, the list to show, the stat reward and the titles.
        ...(c.veteranRewards
          ? [
              [
                "Veterans' rewards",
                el(
                  'span',
                  null,
                  `level ${c.veteranRewards.level}, ${c.veteranRewards.chosen} chosen of ${c.veteranRewards.most}` +
                    `${c.veteranRewards.statReward ? ', had the stat reward' : c.veteranRewards.statRewardDue ? ', the stat reward due' : ''}` +
                    `${c.veteranRewards.titles.length > 0 ? `, ${c.veteranRewards.titles.length} veterans' titles` : ''} `,
                  button(
                    'Give',
                    async () => {
                      const answer = await ask({
                        title: `A veteran's reward for ${c.name}`,
                        text: 'Made in their pack, of its year and blessed, without counting against the account.',
                        fields: [
                          {
                            name: 'reward',
                            label: 'Reward',
                            options: c.veteranRewards.mayChoose.map((one) => ({
                              value: String(one.id),
                              label: `Year ${one.year}: ${one.kind}`,
                            })),
                            value: String(c.veteranRewards.mayChoose[0]?.id ?? ''),
                          },
                        ],
                        ok: 'Give',
                      });
                      if (answer && answer.reward !== '')
                        await act('/api/characters/veteran-reward', {
                          serial: c.serial,
                          action: 'give',
                          reward: Number(answer.reward),
                        });
                    },
                    'link',
                  ),
                  ' ',
                  button(
                    'Set chosen',
                    async () => {
                      const answer = await ask({
                        title: `Rewards chosen by ${c.name}'s account`,
                        fields: [
                          {
                            name: 'chosen',
                            label: 'Chosen',
                            type: 'number',
                            value: String(c.veteranRewards.chosen),
                          },
                        ],
                        ok: 'Set',
                      });
                      if (answer)
                        await act('/api/characters/veteran-reward', {
                          serial: c.serial,
                          action: 'chosen',
                          chosen: Number(answer.chosen),
                        });
                    },
                    'link',
                  ),
                  ' ',
                  button(
                    'Offer',
                    () =>
                      act('/api/characters/veteran-reward', { serial: c.serial, action: 'offer' }),
                    'link',
                  ),
                  ...(c.veteranRewards.statRewardDue
                    ? [
                        ' ',
                        button(
                          'Stat reward',
                          () =>
                            act('/api/characters/veteran-reward', {
                              serial: c.serial,
                              action: 'stat',
                            }),
                          'link',
                        ),
                      ]
                    : []),
                ),
              ],
            ]
          : []),
        // From Time of Legends on: their Treasures of Kotl City points, to set while they are in the game.
        ...(c.kotlCity
          ? [
              [
                'Treasures of Kotl City',
                el(
                  'span',
                  null,
                  `${c.kotlCity.points.toLocaleString('en-US')} points, ${c.kotlCity.count} toward an artifact `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Treasures of Kotl City points for ${c.name}`,
                            text: 'Earned by handing Artifacts of the Kotl to Hal; spent on his rewards.',
                            fields: [
                              {
                                name: 'points',
                                label: 'Points',
                                type: 'number',
                                value: String(c.kotlCity.points),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/kotl-city', {
                              action: 'points',
                              serial: c.serial,
                              points: Number(answer.points),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // From Endless Journey on: their Treasures of Khaldun points, to set while they are in the game, and how far along Going Gumshoe they are.
        ...(c.treasuresOfKhaldun
          ? [
              [
                'Treasures of Khaldun',
                el(
                  'span',
                  null,
                  `${c.treasuresOfKhaldun.points.toLocaleString('en-US')} points, ${c.treasuresOfKhaldun.count} toward an artifact `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Treasures of Khaldun points for ${c.name}`,
                            text: 'Earned by handing Artifacts of the Cult to the Researcher at the camp before Khaldun; spent on his rewards.',
                            fields: [
                              {
                                name: 'points',
                                label: 'Points',
                                type: 'number',
                                value: String(c.treasuresOfKhaldun.points),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/treasures-of-khaldun', {
                              action: 'points',
                              serial: c.serial,
                              points: Number(answer.points),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        ...(c.goingGumshoe
          ? [
              [
                'Going Gumshoe',
                `${c.goingGumshoe.clues} of 12 clues, ${c.goingGumshoe.headstones} of 4 headstones read; the cipher text ${c.goingGumshoe.cipherFound ? 'found' : 'not found'}`,
              ],
            ]
          : []),
        // From Time of Legends on: their Treasures of the Sorcerer's Dungeon points, to set while they are in the game.
        ...(c.sorcerersDungeon
          ? [
              [
                "Treasures of the Sorcerer's Dungeon",
                el(
                  'span',
                  null,
                  `${c.sorcerersDungeon.points.toLocaleString('en-US')} points, ${c.sorcerersDungeon.count} toward an artifact `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Treasures of the Sorcerer's Dungeon points for ${c.name}`,
                            text: 'Earned by handing Artifacts of Enchanted Origin to the Researcher; spent on his rewards.',
                            fields: [
                              {
                                name: 'points',
                                label: 'Points',
                                type: 'number',
                                value: String(c.sorcerersDungeon.points),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/sorcerers-dungeon', {
                              action: 'points',
                              serial: c.serial,
                              points: Number(answer.points),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // From Endless Journey on: their Rising Tide doubloons, to set while they are in the game.
        ...(c.risingTide
          ? [
              [
                'Rising Tide doubloons',
                el(
                  'span',
                  null,
                  `${c.risingTide.doubloons.toLocaleString('en-US')} `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `Rising Tide doubloons for ${c.name}`,
                            text: 'Earned by selling maritime trade cargo to the Black Market Merchant; spent on his rewards. 300,000 at most.',
                            fields: [
                              {
                                name: 'doubloons',
                                label: 'Doubloons',
                                type: 'number',
                                value: String(c.risingTide.doubloons),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/rising-tide', {
                              action: 'doubloons',
                              serial: c.serial,
                              doubloons: Number(answer.doubloons),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // From Endless Journey on: the account vaults their account rents on this shard, and its vault tokens.
        ...(c.accountVaults
          ? [
              [
                'Account vaults',
                el(
                  'span',
                  null,
                  c.accountVaults.vaults.length === 0
                    ? 'None rented. '
                    : `${c.accountVaults.vaults
                        .map(
                          (one) =>
                            `${one.serial} (# ${one.index}, ${one.location}): ${one.items} items, ${goldWords(one.balance)} in its rent account, ${one.pastDue ? `past due until ${new Date(one.pastDue).toLocaleString()}` : `due ${new Date(one.rentDue).toLocaleDateString()}`}`,
                        )
                        .join('; ')}. `,
                  `${c.accountVaults.tokens} vault token${c.accountVaults.tokens === 1 ? '' : 's'} `,
                  c.account
                    ? button(
                        'Set tokens',
                        async () => {
                          const answer = await ask({
                            title: `Vault tokens of ${c.account}`,
                            text: "Each pays a month's rent of a vault, before the rent account's gold. Three at most.",
                            fields: [
                              {
                                name: 'tokens',
                                label: 'Tokens',
                                type: 'number',
                                value: String(c.accountVaults.tokens),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/account-vaults', {
                              action: 'tokens',
                              account: c.account,
                              tokens: Number(answer.tokens),
                            });
                        },
                        'link',
                      )
                    : '',
                ),
              ],
            ]
          : []),
        // The holiday gifts they have had, by year (2014's of High Seas, 2015 on of Time of Legends and Endless Journey).
        ...(c.holidayGifts
          ? [
              [
                'Holiday gifts',
                c.holidayGifts.length === 0 ? 'None yet' : c.holidayGifts.join(', '),
              ],
            ]
          : []),
        // From Time of Legends on: the anniversary gifts they have had.
        ...(c.anniversaryGifts
          ? [
              [
                'Anniversary gifts',
                c.anniversaryGifts.length === 0
                  ? 'None yet'
                  : c.anniversaryGifts.map((year) => `the ${year}th`).join(', '),
              ],
            ]
          : []),
        // From High Seas on (Publish 74): the bulk orders each trade's vendors keep for them, to set while they are in the game.
        ...(c.bulkOrderCache
          ? [
              [
                'Bulk orders kept',
                el(
                  'span',
                  null,
                  ...Object.entries(c.bulkOrderCache).map(([trade, one], i) =>
                    el(
                      'span',
                      null,
                      `${i > 0 ? ' · ' : ''}${BOD_TRADE_WORDS[trade] ?? trade} ${one.count} of 3${one.nextAt ? ` (next ${new Date(one.nextAt).toLocaleString()})` : ''} `,
                      c.online
                        ? button(
                            'Set',
                            async () => {
                              const answer = await ask({
                                title: `${BOD_TRADE_WORDS[trade] ?? trade} orders kept for ${c.name}`,
                                text: 'The vendors keep up to three, one more every six hours and one for each order handed in.',
                                fields: [
                                  {
                                    name: 'count',
                                    label: 'Orders kept (0 to 3)',
                                    type: 'number',
                                    value: String(one.count),
                                  },
                                ],
                                ok: 'Set',
                              });
                              if (answer)
                                await act('/api/world/bulk-orders', {
                                  action: 'cache',
                                  serial: c.serial,
                                  trade,
                                  count: Number(answer.count),
                                });
                            },
                            'link',
                          )
                        : '',
                    ),
                  ),
                ),
              ],
            ]
          : []),
        // From Time of Legends on (Publish 90): their account's gold on this shard, which all its characters share, and their own secure account.
        ...(c.accountGold
          ? [
              [
                'Account gold',
                el(
                  'span',
                  null,
                  `${goldWords(c.accountGold.gold)} in ${c.account || 'the'} account; ${c.accountGold.secure.toLocaleString('en-US')} gold in their secure account `,
                  c.account &&
                    button(
                      'Change',
                      () => accountGold({ username: c.account, gold: c.accountGold.gold }),
                      'link',
                    ),
                ),
              ],
            ]
          : []),
        // From Time of Legends on (Publish 95): how they bank a bulk order's points, and each trade's points banked and reward owed, each to set while they are in the game.
        ...(c.bulkOrderPoints
          ? [
              [
                'Bulk order points',
                el(
                  'span',
                  null,
                  `Banking ${c.bulkOrderPoints.mode} `,
                  c.online
                    ? button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `How ${c.name} banks bulk order points`,
                            text: 'Enabled asks at each turn-in; disabled always claims a reward; automatic always banks.',
                            fields: [
                              {
                                name: 'mode',
                                label: 'Banking',
                                options: [
                                  { value: 'enabled', label: 'Enabled' },
                                  { value: 'disabled', label: 'Disabled' },
                                  { value: 'automatic', label: 'Automatic' },
                                ],
                                value: c.bulkOrderPoints.mode,
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act('/api/world/bulk-orders', {
                              action: 'points',
                              serial: c.serial,
                              mode: answer.mode,
                            });
                        },
                        'link',
                      )
                    : '',
                  ...Object.entries(c.bulkOrderPoints.trades).map(([trade, one]) =>
                    el(
                      'span',
                      null,
                      ` · ${bulkOrderTradeWords(BOD_TRADE_WORDS[trade] ?? trade, one)} `,
                      c.online
                        ? button(
                            'Set',
                            async () => {
                              const answer = await ask({
                                title: `${BOD_TRADE_WORDS[trade] ?? trade} bulk order points of ${c.name}`,
                                text: "Banked points buy rewards from the trade's vendors; a reward owed (of an order not yet claimed) stops them taking another until it is claimed. Setting what is owed forgets the share it would bank (a large order's fifth): banked, it banks a small order's.",
                                fields: [
                                  {
                                    name: 'banked',
                                    label: 'Points banked',
                                    type: 'number',
                                    value: String(one.banked ?? 0),
                                  },
                                  {
                                    name: 'owed',
                                    label: 'Reward owed, in points (0 for none)',
                                    type: 'number',
                                    value: String(one.owed ?? 0),
                                  },
                                ],
                                ok: 'Set',
                              });
                              if (answer)
                                await act('/api/world/bulk-orders', {
                                  action: 'points',
                                  serial: c.serial,
                                  trade,
                                  banked: Number(answer.banked),
                                  owed: Number(answer.owed),
                                });
                            },
                            'link',
                          )
                        : '',
                    ),
                  ),
                ),
              ],
            ]
          : []),
        // From High Seas on: their points of the revamped dungeons, Shame's and the Void Pool's, each to set.
        ...(c.dungeonPoints
          ? [
              [
                'Dungeon points',
                el(
                  'span',
                  null,
                  ...[
                    ['shame', 'Shame', c.dungeonPoints.shame],
                    ['void-pool', 'Void Pool', c.dungeonPoints.voidPool],
                  ].flatMap(([dungeon, label, points], i) => [
                    `${i > 0 ? ' · ' : ''}${label} ${points} `,
                    button(
                      'Set',
                      async () => {
                        const answer = await ask({
                          title: `${label} points for ${c.name}`,
                          text:
                            dungeon === 'shame'
                              ? "Crystals of Shame spent become these points; the Guardian's Altars take 10, 20 and 30 to call their guardians."
                              : "Won defending the Void Pool; Vela in Cove gives the pool's rewards for them.",
                          fields: [
                            {
                              name: 'points',
                              label: 'Points',
                              type: 'number',
                              value: String(points),
                            },
                          ],
                          ok: 'Set',
                        });
                        if (answer)
                          await act('/api/characters/dungeon-points', {
                            serial: c.serial,
                            dungeon,
                            points: Number(answer.points),
                          });
                      },
                      'link',
                    ),
                  ]),
                ),
              ],
            ]
          : []),
        // From High Seas on: Despise's Dungeon Crystal Points and Blackthorn's points (each to set), their step of Exploring the Deep and its title, and the Scroll of Valiant Commendation.
        ...(c.despise || c.blackthorn || c.exploringTheDeep || c.exodus
          ? [
              [
                'Later revamps',
                el(
                  'span',
                  null,
                  ...[
                    ['despise', 'Despise crystals', c.despise?.crystals],
                    ['blackthorn-dungeon', 'Blackthorn points', c.blackthorn?.points],
                  ]
                    .filter(([, , points]) => points !== undefined)
                    .flatMap(([dungeon, label, points]) => [
                      `${label} ${points} `,
                      button(
                        'Set',
                        async () => {
                          const answer = await ask({
                            title: `${label} for ${c.name}`,
                            text:
                              dungeon === 'despise'
                                ? 'Putrid hearts become these; the mysterious wisp by Despise sells for them.'
                                : 'A point for each Minax artifact turned in to an Agent of the Crown, spent on the crest of Blackthorn.',
                            fields: [
                              {
                                name: 'points',
                                label: 'Points',
                                type: 'number',
                                value: String(points),
                              },
                            ],
                            ok: 'Set',
                          });
                          if (answer)
                            await act(`/api/world/${dungeon}`, {
                              action: 'points',
                              serial: c.serial,
                              points: Number(answer.points),
                            });
                        },
                        'link',
                      ),
                      ' · ',
                    ]),
                  c.exploringTheDeep
                    ? `Exploring the Deep: ${c.exploringTheDeep.step} (${c.exploringTheDeep.stepNumber} of ${c.exploringTheDeep.of})${c.exploringTheDeep.title ? ', Salvager of the Deep' : ''}`
                    : '',
                  c.exodus?.valiantCommendation ? ' · Valiant Commendation read' : '',
                ),
              ],
            ]
          : []),
        ...(c.sacredQuest !== null && c.sacredQuest !== undefined
          ? [
              [
                'Sacred Quest',
                el(
                  'span',
                  null,
                  c.sacredQuest
                    ? 'Done: may pass into the Abyss '
                    : el('span', { class: 'muted' }, 'Not done '),
                  button(
                    c.sacredQuest ? 'Take away' : 'Give',
                    () =>
                      act(
                        '/api/characters/sacred-quest',
                        { serial: c.serial, done: !c.sacredQuest },
                        c.sacredQuest
                          ? {
                              title: `Take the Sacred Quest from ${c.name}?`,
                              text: 'The guardians will bar them from the Stygian Abyss until they do it again at the Shrine of Singularity.',
                              ok: 'Take away',
                            }
                          : undefined,
                      ),
                    'link',
                  ),
                ),
              ],
            ]
          : []),
        // From Lord Blackthorn's Revenge on: Publish 16's specialization books they have read, each to teach or take away, and whether they dig stone too.
        ...(c.specializations
          ? [
              [
                'Specializations',
                el(
                  'span',
                  null,
                  ...[
                    ['glassblowing', 'Glassblowing'],
                    ['masonry', 'Masonry'],
                    ['sandMining', 'Sand mining'],
                    ['stoneMining', 'Stone mining'],
                    // From Stygian Abyss on, the book of basket weaving and Sutek's Mechanical Life Manual.
                    ['basketWeaving', 'Basket weaving'],
                    ['mechanicalLife', 'Mechanical life'],
                    // From Stygian Abyss on, Mining for Quality Gems too.
                    ['gemMining', 'Gem mining'],
                  ]
                    .filter(([key]) => key in c.specializations)
                    .flatMap(([key, title], at) => [
                      at > 0 ? ' · ' : '',
                      el('span', c.specializations[key] ? null : { class: 'muted' }, `${title} `),
                      button(
                        c.specializations[key] ? 'take away' : 'teach',
                        () =>
                          act(
                            '/api/characters/specialization',
                            {
                              serial: c.serial,
                              specialization: key,
                              learned: !c.specializations[key],
                            },
                            c.specializations[key]
                              ? {
                                  title: `Take ${title.toLowerCase()} from ${c.name}?`,
                                  text: 'They will need to read its book again to have it back.',
                                  ok: 'Take away',
                                }
                              : undefined,
                          ),
                        'link',
                      ),
                    ]),
                  c.specializations.mineStone ? ' · mining ore and stone' : '',
                  c.specializations.mineGems ? ' · mining ore and gems' : '',
                ),
              ],
            ]
          : []),
        // From Mondain's Legacy on: the recipes of the recipe scrolls they have learnt, each to teach or take away, or all at once.
        ...(c.recipes
          ? [
              [
                'Recipes',
                el(
                  'span',
                  null,
                  `${c.recipes.filter((one) => one.learned).length} of ${c.recipes.length} learnt `,
                  c.recipes.some((one) => !one.learned) &&
                    button(
                      'Teach all',
                      () =>
                        act('/api/characters/recipe', {
                          serial: c.serial,
                          recipe: 'all',
                          learned: true,
                        }),
                      'link',
                    ),
                  ' ',
                  c.recipes.some((one) => one.learned) &&
                    button(
                      'Forget all',
                      () =>
                        act(
                          '/api/characters/recipe',
                          { serial: c.serial, recipe: 'all', learned: false },
                          {
                            title: `Take every recipe from ${c.name}?`,
                            text: 'They will not be able to make those things until they learn them again from a scroll.',
                            ok: 'Take away',
                          },
                        ),
                      'link',
                    ),
                  el(
                    'details',
                    null,
                    el('summary', null, 'Each recipe'),
                    ...[...new Set(c.recipes.map((one) => one.trade))].map((trade) =>
                      el(
                        'div',
                        null,
                        el('strong', null, `${trade}: `),
                        ...c.recipes
                          .filter((one) => one.trade === trade)
                          .flatMap((one, at) => [
                            at > 0 ? ', ' : '',
                            el('span', one.learned ? null : { class: 'muted' }, `${one.item} `),
                            button(
                              one.learned ? 'take away' : 'teach',
                              () =>
                                act('/api/characters/recipe', {
                                  serial: c.serial,
                                  recipe: one.recipe,
                                  learned: !one.learned,
                                }),
                              'link',
                            ),
                          ]),
                      ),
                    ),
                  ),
                ),
              ],
            ]
          : []),
        // From Mondain's Legacy on: their points with each Community Collection, and their reward titles.
        ...(c.collections ? collectionRows(c) : []),
        // From Mondain's Legacy on: the talisman they wear (its powers, charges and recharging), and a minor artifact or a talisman to give.
        ...(c.mlArtifacts
          ? [
              [
                'Talisman',
                el(
                  'span',
                  null,
                  c.mlArtifacts.talisman
                    ? talismanSummary(c.mlArtifacts.talisman)
                    : el('span', { class: 'muted' }, 'None worn'),
                  c.mlArtifacts.talisman &&
                    (c.mlArtifacts.talisman.chargeTimeLeft > 0 ||
                      (c.mlArtifacts.talisman.charges !== null &&
                        c.mlArtifacts.talisman.charges < c.mlArtifacts.talisman.maxCharges)) &&
                    button(
                      'Recharge',
                      () =>
                        act('/api/items/talisman', {
                          serial: c.mlArtifacts.talisman.serial,
                          recharge: true,
                        }),
                      'link',
                    ),
                  ' ',
                  c.online &&
                    button(
                      'Give a talisman',
                      () => act('/api/characters/talisman', { serial: c.serial }),
                      'link',
                    ),
                  ' ',
                  c.online && button('Give an artifact', () => giveMlArtifact(c), 'link'),
                ),
              ],
            ]
          : []),
        // From Mondain's Legacy on: their points towards a virtue artifact, an Ankh Pendant's hour and a sculpture's luck, and an artifact to give.
        ...(c.virtueArtifacts
          ? [
              [
                'Virtue artifacts',
                el(
                  'span',
                  null,
                  `${c.virtueArtifacts.points.toLocaleString()} points`,
                  c.virtueArtifacts.pendant
                    ? ` · at the shrine of ${c.virtueArtifacts.pendant.virtue} (${Math.ceil(c.virtueArtifacts.pendant.seconds / 60)} min left)`
                    : c.virtueArtifacts.pendantWaitSeconds
                      ? ` · the shrines again in ${Math.ceil(c.virtueArtifacts.pendantWaitSeconds / 3600)} h`
                      : '',
                  c.virtueArtifacts.sculptureLuckSeconds
                    ? ` · ${c.virtueArtifacts.sculptureLuck} luck from the sculpture (${Math.ceil(c.virtueArtifacts.sculptureLuckSeconds / 60)} min left)`
                    : '',
                  ' ',
                  c.online && button('Give one', () => giveVirtueArtifact(c), 'link'),
                  ' ',
                  c.online &&
                    button(
                      'Set points',
                      async () => {
                        const answer = await ask({
                          title: `Virtue artifact points for ${c.name}`,
                          text: 'The likelier an artifact, the more points: about one in a thousand at none.',
                          fields: [
                            {
                              name: 'points',
                              label: 'Points',
                              value: String(c.virtueArtifacts.points),
                            },
                          ],
                          ok: 'Set',
                        });
                        if (answer)
                          await act('/api/characters/virtue-artifact', {
                            serial: c.serial,
                            points: Number(answer.points),
                          });
                      },
                      'link',
                    ),
                ),
              ],
            ]
          : []),
        // From Mondain's Legacy on: the item sets they wear pieces of, whole or not, and a set or a piece to give.
        ...(c.itemSets
          ? [
              [
                'Item sets',
                el(
                  'span',
                  null,
                  c.itemSets.length > 0
                    ? c.itemSets
                        .map(
                          (set) =>
                            `${set.name} ${set.whole ? '(whole)' : `(${set.worn.length} of ${set.pieces})`}`,
                        )
                        .join(', ')
                    : el('span', { class: 'muted' }, 'None worn'),
                  ' ',
                  c.online && button('Give a set or a piece', () => giveSetPiece(c), 'link'),
                ),
              ],
            ]
          : []),
      ];
      const own = facts.slice(0, facts.indexOf(STANDING));
      // The shard's systems: the game's own, each a row above, and the scripts' (with what they
      // define of the currencies system).
      const systems = [
        ...facts
          .slice(facts.indexOf(STANDING) + 1)
          .map(([name, value]) => builtInSystem(c, name, value)),
        ...scriptSystems(c),
      ];
      const shownSystem = systems.find((one) => one.key === state.characterSystem);
      // A system's own page, at the character's address and the system's name.
      parts.split.hidden = Boolean(shownSystem);
      parts.belongingsCard.hidden = Boolean(shownSystem);
      parts.crumb.replaceChildren(
        ...(shownSystem
          ? [button(c.name, () => openSystem(null), 'link'), ' / ', shownSystem.title]
          : [c.name]),
      );
      parts.standing.hidden = systems.length === 0;
      parts.standing.replaceChildren(
        ...(shownSystem ? systemPage(shownSystem) : systemsCard(systems)),
      );
      parts.sheet.replaceChildren(
        el('h2', null, 'Sheet'),
        el(
          'div',
          null,
          el(
            'div',
            { class: 'meter-line' },
            el('strong', null, 'Hit points'),
            c.hits === null ? `${c.hitsMax} (full)` : `${c.hits} of ${c.hitsMax}`,
          ),
          wideBar(hits, c.hitsMax, hits * 2 < c.hitsMax ? 'low' : ''),
        ),
        el('div', { class: 'tiles' }, tile('Stamina', c.stam), tile('Mana', c.mana)),
        el(
          'div',
          { class: 'tiles' },
          tile('Strength', c.str, s.statChanges.str),
          tile('Dexterity', c.dex, s.statChanges.dex),
          tile('Intelligence', c.int, s.statChanges.int),
        ),
        el(
          'dl',
          { class: 'facts' },
          ...own.flatMap(([name, value]) => [el('dt', null, name), el('dd', null, value)]),
        ),
      );

      const trained = c.skills
        .filter((skill) => skill.points > 0)
        .sort((a, b) => b.points - a.points);
      parts.skills.replaceChildren(
        el(
          'div',
          { class: 'meter-line' },
          el('h2', null, 'Skills'),
          el('span', { class: 'muted' }, `${trained.length} trained`),
        ),
        ...(trained.length === 0
          ? [el('p', { class: 'muted' }, 'No skill above zero yet.')]
          : trained.map((skill) =>
              el(
                'div',
                { class: 'skill' },
                el(
                  'div',
                  { class: 'meter-line' },
                  el('span', null, skill.name),
                  el('strong', null, skill.points.toFixed(1)),
                ),
                wideBar(skill.points, 100, 'plain'),
              ),
            )),
      );

      const b = c.belongings;
      parts.itemTabs.replaceChildren(
        tabs(
          'Where',
          [
            ['worn', `Worn ${b.worn.length}`],
            ['pack', `Pack ${b.pack.length}`],
            ['bank', `Bank ${b.bank.length}`],
          ],
          state.itemTab,
          (key) => {
            state.itemTab = key;
            redraw();
          },
        ),
      );
      const remove = (item) =>
        button(
          'Delete',
          () =>
            act(
              '/api/items/delete',
              { serial: item.serial },
              {
                title: `Delete ${item.name ? `the ${item.name}` : `item ${hex(item.itemId)}`}?`,
                text: item.container
                  ? 'Anything inside it goes too. This cannot be undone.'
                  : 'This cannot be undone.',
                ok: 'Delete item',
              },
            ),
          'danger',
        );
      const worn = state.itemTab === 'worn';
      parts.items.replaceChildren(
        table(
          ['What', 'Graphic', 'Amount', 'Serial', ''],
          b[state.itemTab].map((item) => {
            const what = el(
              'td',
              null,
              item.name || el('span', { class: 'muted' }, 'Unnamed'),
              item.container && tag('container'),
              item.hue > 0 && tag(`hue ${item.hue}`),
              item.spells && tag(`spellbook, ${item.spells.length} spells`),
              item.mark && tag(`rune for ${item.markName || `${item.mark.x}, ${item.mark.y}`}`),
              ...(item.notes ?? []).map((note) => tag(note)),
            );
            // Each level of container a thing is inside moves it a step to the right.
            if (!worn && item.depth > 0) what.style.paddingLeft = `${1 + item.depth * 1.375}rem`;
            return el(
              'tr',
              null,
              what,
              el('td', { class: 'mono' }, hex(item.itemId)),
              el('td', null, item.amount),
              el('td', { class: 'mono' }, hex(item.serial)),
              // A pack is part of the character; everything else can go.
              el(
                'td',
                { class: 'act' },
                propsButton(item.serial),
                !(worn && item.layer === 21) && remove(item),
              ),
            );
          }),
          {
            worn: 'This character wears nothing.',
            pack: 'The pack is empty.',
            bank: 'The bank box is empty.',
          }[state.itemTab],
        ),
      );
    },
  },

  world: {
    title: 'World',
    lede: 'Click the map to pick a spot. The tools beside it start from there.',
    enter(root) {
      const kind = {
        name: 'kind',
        label: 'Creature',
        placeholder: 'orc',
        list: 'kinds',
        wide: true,
      };
      const forms = {
        spawner: tool(
          'Add a spawner',
          'Keeps a number of one creature alive around a spot, and is saved with the world. The dashed square on the map is how far they will roam.',
          [
            kind,
            ...spotFields(),
            { name: 'count', label: 'Keep alive', type: 'number', min: 1, max: 50, value: 5 },
            { name: 'range', label: 'Range (tiles)', type: 'number', min: 0, max: 300, value: 8 },
            {
              name: 'respawnSeconds',
              label: 'Respawn (s)',
              type: 'number',
              min: 1,
              max: 86400,
              value: 60,
            },
          ],
          'Add spawner',
          (values) => act('/api/spawners/create', values),
        ),
        spawn: tool(
          'Spawn creatures now',
          'A one-off: they are not replaced when killed. They are saved with the world.',
          [
            kind,
            ...spotFields(),
            { name: 'count', label: 'How many', type: 'number', min: 1, max: 50, value: 1 },
          ],
          'Spawn',
          (values) => act('/api/creatures/spawn', values),
        ),
        item: tool(
          'Place an item',
          'On the ground at a spot. Type what it is called and choose from the list, or give its graphic number (0xeed is gold). Scenery cannot be taken by players and never decays.',
          [
            {
              name: 'itemId',
              label: 'Item',
              placeholder: 'gold, or 0xeed',
              wide: true,
              lookup: true,
            },
            ...spotFields(),
            { name: 'amount', label: 'How many', type: 'number', min: 1, max: 60000, value: 1 },
            {
              name: 'kind',
              label: 'As',
              options: [
                ['loose', 'A loose item'],
                ['fixed', 'Scenery'],
              ],
            },
          ],
          'Place',
          (values) =>
            act('/api/items/create', {
              itemId: Number(values.itemId),
              map: values.map,
              x: values.x,
              y: values.y,
              amount: values.amount,
              fixed: values.kind === 'fixed',
            }),
        ),
        worldSpawns: tool(
          "Raise the world's spawns",
          "The game's spawners, for every map the world has and the expansions its era includes. Points already raised are left as they are, so after moving to a later era this adds what the era brings.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise what is not yet raised'],
                ['remove', 'Take them all away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/spawns',
                  { remove: true },
                  {
                    title: "Take away the world's spawns?",
                    text: 'Every spawner raised from them goes, with its creatures. Spawners placed by hand stay.',
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/spawns', {}),
        ),
        champions: tool(
          'Raise the champion spawns',
          'The champion spawns, with their altars and idols, for the maps the world has and its era.',
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise what is not yet raised'],
                ['remove', 'Take them all away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/champions',
                  { remove: true },
                  {
                    title: 'Take away the champion spawns?',
                    text: 'Every altar goes, with its creatures and champion.',
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/champions', {}),
        ),
        factions: tool(
          'Raise the factions',
          "The factions on Felucca: each faction's signup stone, faction stone and monoliths in its stronghold, and each town's stone, monolith and sigil.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise what is not yet raised'],
                ['remove', 'Take them all away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/factions',
                  { remove: true },
                  {
                    title: 'Take away the factions?',
                    text: "Every faction stone and monolith goes, and the towns' sigils, guards and faction shopkeepers. Members keep their membership and kill points.",
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/factions', {}),
        ),
        decoration: tool(
          "Place the world's decoration",
          "The game's decoration, for every map the world has and the expansions its era includes: signs, lamps, furniture, doors, ankhs, books, dungeon traps and teleporters. What already stands is left, so after moving to a later era this adds what the era brings.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place what is not yet placed'],
                ['remove', 'Take it all away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/decoration',
                  { remove: true },
                  {
                    title: "Take away the world's decoration?",
                    text: 'Everything placed from it goes: signs, lamps, furniture, doors, books and traps. What was placed by hand stays.',
                    ok: 'Take it away',
                  },
                )
              : act('/api/world/decoration', {}),
        ),
        quests: tool(
          "Place the quests' people",
          "The people and fittings of the quests that the decoration does not place: from Age of Shadows Uzeraan's Turmoil in Haven (Uzeraan, Schmendrick, the Dryad, the mansion guards, the teleporter, the blood chest) and Dark Tides on Malas (the teleporters, Maabus's coffin, the barriers, the scroll box); from Samurai Empire Haochi's Trials (the candles, treasure chests and katana tile, and the trials' creatures) and Emino's Undertaking (the guardians' barrier, the green, blue and white tiles, the katana's chest, the henchmen) at the dojos on Malas, with their people where the world's spawns have not put them; from Mondain's Legacy the Cloak of Humility (Gareth and the seven humble citizens, on Felucca and Trammel). The other quests' people stand where the world's spawns put them.",
          [
            {
              name: 'quest',
              label: 'Quest',
              options: [
                ['haven', "Uzeraan's Turmoil"],
                ['dark-tides', 'Dark Tides'],
                ['haochi', "Haochi's Trials"],
                ['emino', "Emino's Undertaking"],
                ['humility', 'The Cloak of Humility'],
              ],
            },
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place them'],
                ['remove', 'Take them away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/quests',
                  { quest: values.quest, remove: true },
                  {
                    title: 'Take them away?',
                    text: "The quest's people and fittings go. Players on the quest keep it.",
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/quests', { quest: values.quest }),
        ),
        treasure: tool(
          'Treasure maps',
          "Put a treasure map in a character's pack (they must be in the game). Before Stygian Abyss a map is for Felucca or Trammel and leads to one of the content's fixed spots; from it (Publish 67) a map may be for any facet and leads to a spot of open country chosen afresh, guarded by the facet's own creatures. From Endless Journey (Publish 105) there are five levels, Stash to Trove, each map leading to a profession's treasure, and Ter Mur's may lead to the Valley of Eodon. A youthful map leads to Haven.",
          [
            { name: 'serial', label: 'Character serial', type: 'number', min: 1 },
            {
              name: 'level',
              label: 'Level',
              options: [
                ['1', '1, plainly drawn (a Stash from Endless Journey)'],
                ['2', '2, expertly drawn (a Supply)'],
                ['3', '3, adeptly drawn (a Cache)'],
                ['4', '4, cleverly drawn (a Hoard)'],
                ['5', '5, deviously drawn (a Trove)'],
                ['6', '6, ingeniously drawn (before Endless Journey)'],
                ['7', '7, diabolically drawn (High Seas to Time of Legends)'],
                ['0', 'Youthful (Haven)'],
              ],
            },
            {
              name: 'package',
              label: 'Whose treasure (Endless Journey)',
              options: [
                ['', 'Drawn at random'],
                ['artisan', 'An Artisan'],
                ['assassin', 'An Assassin'],
                ['mage', 'A Mage'],
                ['ranger', 'A Ranger'],
                ['warrior', 'A Warrior'],
              ],
            },
            {
              name: 'eodon',
              label: 'Valley of Eodon (Endless Journey, Ter Mur)',
              options: [
                ['', 'No'],
                ['true', 'Yes'],
              ],
            },
            {
              name: 'map',
              label: 'Facet',
              options: [
                ['', 'Where they stand'],
                ['0', 'Felucca'],
                ['1', 'Trammel'],
                ['2', 'Ilshenar'],
                ['3', 'Malas'],
                ['4', 'Tokuno'],
                ['5', 'Ter Mur'],
              ],
            },
          ],
          'Give',
          (values) =>
            act('/api/world/treasure-map', {
              serial: Number(values.serial),
              level: Number(values.level),
              ...(values.map === '' ? {} : { map: Number(values.map) }),
              ...(values.package === '' ? {} : { package: values.package }),
              ...(values.eodon === 'true' ? { eodon: true } : {}),
            }),
        ),
        tokuno: tool(
          'Treasures of Tokuno',
          "The first Treasures of Tokuno, from Samurai Empire: minor treasures from Tokuno's creatures (when the treasures-of-tokuno script's setting says so), traded with Ihara Soko in Zento ten for a greater one. Place the blockers about him; he comes with the world spawns.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place the blockers'],
                ['remove', 'Take them away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/tokuno-treasures',
                  { remove: true },
                  {
                    title: 'Take the blockers away?',
                    text: 'The blockers about Ihara Soko go. He and what players have handed in stay.',
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/tokuno-treasures', {}),
        ),
        collections: tool(
          'Community Collections',
          "From Mondain's Legacy: the Vesper Museum's and the Moonglow Zoo's donation boxes (placed with the world's decoration) and the Britain Library's twelve sections, each on Felucca and Trammel. Set a collection's points (its tier follows, with what stands in the world at each), or place Sam, of the library's Britannia's Waters, whom the world's spawns leave out.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['points', "Set a collection's points"],
                ['place', 'Place Sam'],
                ['remove', 'Take Sam away'],
              ],
            },
            {
              name: 'collection',
              label: 'Collection',
              options: [
                ['vesper museum', 'The Vesper Museum'],
                ['moonglow zoo', 'The Moonglow Zoo'],
                ...[
                  'mace and blade',
                  'folded steel',
                  'trades',
                  'arts',
                  'songs of note',
                  'understanding animals',
                  'light and might',
                  'oil and oubliette',
                  'wizards compendium',
                  'britannias waters',
                  'past treasures',
                  'skeleton key',
                ].map((key) => [key, `The library: ${key}`]),
              ],
            },
            {
              name: 'map',
              label: 'Facet',
              options: [
                ['1', 'Trammel'],
                ['0', 'Felucca'],
              ],
            },
            { name: 'points', label: 'Points', type: 'number', min: 0, value: '0', optional: true },
          ],
          'Go',
          (values) =>
            values.what === 'place'
              ? act('/api/world/collections/place', {})
              : values.what === 'remove'
                ? act('/api/world/collections/place', { remove: true })
                : act('/api/world/collections', {
                    collection: values.collection,
                    map: Number(values.map),
                    points: Number(values.points),
                  }),
        ),
        seaMarket: tool(
          'The Sea Market',
          "From High Seas: the Sea Market's dockmaster (who dry docks ships and unloads their holds for 2,500 gold), its shipwright (who sells the Tokuno and Gargoyle galleons and the rowboat), its boat painter, its docks alchemist (who sells saltpeter for the cannons' powder), its two crab fishers (lobster traps), the Winds Tavern's keeper (the fish pies' seasonings) and the officer who gives the pirates' bounty quest, with the bounty boards, on Felucca and Trammel, and the docks alchemists by five towns' docks (and from Endless Journey Britain's and Moonglow's), whom the world's spawns leave out.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place its people'],
                ['remove', 'Take them away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/sea-market',
                  { remove: true },
                  {
                    title: "Take away the Sea Market's people?",
                    text: 'Their spawners go, with them.',
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/sea-market', {}),
        ),
        npcShips: tool(
          'Pirates and merchants',
          "From High Seas: the pirates' Orc galleons and the merchants' Gargoyle and Tokuno galleons, put out every fifteen minutes where a stretch of sea has fewer than its facet's number (the npc-ships script's settings), off Jhelom and Moonglow, about the Britain bay and the eastern isles on Felucca and Trammel, and in Tokuno's waters. Put one out now, fill every stretch of sea, sink them all, or place the Sea Market's bounty boards (placed with its people too).",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['round', 'Fill every stretch of sea'],
                ['spawn', 'Put one out in a stretch of sea'],
                ['clear', 'Sink them all'],
                ['boards', 'Place the bounty boards'],
                ['unboards', 'Take the bounty boards away'],
              ],
            },
            {
              name: 'zone',
              label: 'Stretch of sea',
              options: [
                ['trammel jhelom pirates', 'Pirates off Jhelom (Trammel)'],
                ['felucca jhelom pirates', 'Pirates off Jhelom (Felucca)'],
                ['trammel moonglow pirates', 'Pirates off Moonglow (Trammel)'],
                ['felucca moonglow pirates', 'Pirates off Moonglow (Felucca)'],
                ['tokuno pirates', 'Pirates in Tokuno'],
                ['trammel western merchants', 'Merchants of the Britain bay (Trammel)'],
                ['felucca western merchants', 'Merchants of the Britain bay (Felucca)'],
                ['trammel eastern merchants', 'Merchants of the eastern isles (Trammel)'],
                ['felucca eastern merchants', 'Merchants of the eastern isles (Felucca)'],
                ['tokuno merchants', 'Merchants in Tokuno'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'clear'
              ? act(
                  '/api/world/npc-ships',
                  { action: 'clear' },
                  {
                    title: "Sink every pirate's and merchant's ship?",
                    text: "Their captains and crews go with them; a captain bound on a player's ship stays.",
                    ok: 'Sink them',
                  },
                )
              : act('/api/world/npc-ships', {
                  action: values.what,
                  ...(values.what === 'spawn' ? { zone: values.zone } : {}),
                }),
        ),
        seaFishing: tool(
          'Sea fishing',
          "From High Seas: the fishmongers at the eight ports' docks, who give and take the fishing guild's orders; Corgul's altar in Coventus, where a treasure map, a map of the world and blood raise him on his island; and the search for Charybdis, which the Oracle of the Sea begins. The World read's seaFishing tells how each stands, the traps in the water and who is under a fish pie.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place-fishmongers', 'Place the fishmongers'],
                ['remove-fishmongers', 'Take the fishmongers away'],
                ['place-altars', "Place Corgul's altars"],
                ['remove-altars', "Take Corgul's altars away"],
                ['reset-corgul', 'End a raising of Corgul'],
                ['reset-charybdis', 'End the search for Charybdis'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'place-fishmongers'
              ? act('/api/world/fishmongers', {})
              : values.what === 'remove-fishmongers'
                ? act(
                    '/api/world/fishmongers',
                    { remove: true },
                    {
                      title: 'Take away the fishmongers?',
                      text: 'Their spawners go, with them. Orders out are kept, and are delivered once they stand again.',
                      ok: 'Take them away',
                    },
                  )
                : values.what === 'reset-corgul' ||
                    values.what === 'reset-charybdis' ||
                    values.what === 'remove-altars'
                  ? act(
                      '/api/world/sea-bosses',
                      { action: values.what },
                      {
                        title:
                          values.what === 'reset-charybdis'
                            ? 'End the search for Charybdis?'
                            : "End Corgul's raising?",
                        text:
                          values.what === 'reset-charybdis'
                            ? 'She sinks back, if she has risen, and the Oracle may seek her again.'
                            : 'Everyone on his island is put ashore at Coventus, and their ships sent off.',
                        ok: 'End it',
                      },
                    )
                  : act('/api/world/sea-bosses', { action: values.what }),
        ),
        eodon: tool(
          'The Valley of Eodon',
          "From Time of Legends: the Valley on Ter Mur and its copy on Felucca. Its creatures give a tailor's recipe scroll or a piece of Aloron's or Darden's armour now and then; its twenty-three macaw nests hold foil sheets that cannot be taken, and whoever reaches for one may have the nest's macaws fly at them. The nests are laid as the scripts are read; lay them again here where any is gone, or take them away. Its Dragon Turtle is with the champion spawns.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Lay the macaw nests'],
                ['remove', 'Take the macaw nests away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/eodon',
                  { remove: true },
                  {
                    title: 'Take away the macaw nests?',
                    text: 'Every nest and its foil sheet goes; the macaws already out stay.',
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/eodon', {}),
        ),
        valleyOfOne: tool(
          'The Valley of One',
          "From Time of Legends (Publish 92): Hawkwind in Castle Blackthorn sends players with King Blackthorn's orders to Sir Geoffrey, who asks for the trust of five of Eodon's tribes, each won by its High Chief's quest: the Rex slain, five dragon turtle hatchlings saved from poachers at the nests, five lava rocks dug from the Great Volcano, five tiger cubs freed from the trappers' enclosures, the Great Ape defeated. The nests and enclosures are laid as the scripts are read where the spawns keep them; lay them again here, take them away, or let the volcano's lava flow now. Hawkwind's foe of the day for A Time For Legends is drawn anew below.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Lay the nests and enclosures'],
                ['remove', 'Take the nests and enclosures away'],
                ['lava', "Let the volcano's lava flow"],
                ['foe', "Draw Hawkwind's foe of the day anew"],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'foe'
              ? act('/api/world/time-for-legends', {})
              : values.what === 'remove'
                ? act(
                    '/api/world/valley-of-one',
                    { action: 'remove' },
                    {
                      title: 'Take away the nests and enclosures?',
                      text: 'Every nest and enclosure goes, with their poachers, hatchlings and cubs; quests already won stay won.',
                      ok: 'Take them away',
                    },
                  )
                : act('/api/world/valley-of-one', { action: values.what }),
        ),
        myrmidexThreat: tool(
          'The Myrmidex Threat',
          "From Time of Legends (Publish 93): players pledge to the Eodonians or the Myrmidex at the idols in Sir Geoffrey's camp and the Barrab village, and fight in the Myrmidex Pits, where each side sends waves toward the other's banner; a side's victory opens its quests to those of it with credit enough: Professor Rafkin's against the Myrmidex Queen, the Barrab tinker's to wake and slay Zipactriotl in the Kotl antechamber. Its idols, banners, ways, chambers and spawners are laid as the scripts are read; lay them again or take them away here, turn the battle on or off, send a wave, or wake Zipactriotl or put the chambers out.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Lay the Myrmidex Threat'],
                ['remove', 'Take the Myrmidex Threat away'],
                ['battle-on', 'Turn the battle in the pits on'],
                ['battle-off', 'Turn the battle in the pits off'],
                ['wave-myrmidex', "Send the Myrmidex's wave"],
                ['wave-eodonians', "Send the Eodonians' wave"],
                ['wake', 'Wake Zipactriotl'],
                ['dark', "Put the antechamber's chambers out"],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/myrmidex-threat',
                  { action: 'remove' },
                  {
                    title: 'Take away the Myrmidex Threat?',
                    text: 'Its idols, banners, ways, chambers and spawners go, and the field is cleared; pledges and quests stay.',
                    ok: 'Take it away',
                  },
                )
              : act('/api/world/myrmidex-threat', { action: values.what }),
        ),
        rewardAddons: tool(
          "Veterans' add-ons",
          "From Mondain's Legacy: the veterans' house add-ons that work (tree stumps, mining carts, sheep statues and rugs that fill by the day or week; decorative cannons and craft stations with charges; Davies' Locker; lighthouses; gadgetry tables). Fill one by its first piece's serial: its store to its most, its charges full, a gadgetry table ready now.",
          [{ name: 'addon', label: "Add-on's serial", type: 'number', min: 1 }],
          'Fill it',
          (values) =>
            act('/api/world/reward-addons', { action: 'fill', serial: Number(values.addon) }),
        ),
        auctionSafes: tool(
          'Auction safes',
          "From Time of Legends (Publish 91): a first-year veteran's reward, placed in a public house, where its owner auctions an item to bidders paying from their account, with a Buy Now price; the winner has three days to claim it. End a running auction now by its safe's serial.",
          [{ name: 'safe', label: "Safe's serial", type: 'number', min: 1 }],
          'End its auction',
          (values) =>
            act(
              '/api/world/auction-safes',
              { end: Number(values.safe) },
              {
                title: 'End this auction now?',
                text: 'The seller is paid the current bid and the winner has three days to claim it; with no bids its item stays on show.',
                ok: 'End it',
              },
            ),
        ),
        contestHouses: tool(
          'Contest houses and fallen houses',
          "From Endless Journey: the thirty-three contest castles and keeps (Publishes 101 to 107), placed from the house placement tool and swapped for a keep or castle from its sign; and (Publish 108) a fallen house's ground fenced off for an hour while its things are packed into barrels, which unarmed players then break. Take a site's fence down now by its number.",
          [{ name: 'site', label: "Site's number", type: 'number', min: 1 }],
          'Take the fence down',
          (values) => act('/api/world/house-collapse', { open: Number(values.site) }),
        ),
        dungeons: tool(
          'Revamped dungeons',
          "From High Seas: Shame's Guardian's Altars (crystals of Shame call each level's guardian) and its cave troll walls; Wrong's Prison of Nightmares, with its vanishing maze, barred doors, cell, treasure room and the prisoners' bedrolls, and its stealable artifacts; and Covetous's Void Pool, which Cora's waves come for, with Vela in Cove and Cora's lair. The World read's shame, wrong and voidPool tell how each stands.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['shame place', "Place Shame's altars and walls"],
                ['shame reset', "Ready Shame's altars"],
                ['shame raise-walls', "Stand Shame's walls again"],
                ['shame remove', "Take Shame's altars and walls away"],
                ['wrong place', "Place Wrong's prison and treasure room"],
                ['wrong bedrolls', "Lay Wrong's bedrolls out afresh"],
                ['wrong refill', "Fill Wrong's treasure chests again"],
                ['wrong remove', "Take Wrong's pieces away"],
                ['void-pool place', 'Place the Void Pool, Vela and Cora'],
                ['void-pool start', 'Begin a Void Pool battle now'],
                ['void-pool end', 'End the Void Pool battle now'],
                ['void-pool clear-stats', "Clear the Void Pool's scores"],
                ['void-pool remove', 'Take the Void Pool away'],
              ],
            },
            {
              name: 'map',
              label: 'Facet',
              options: [
                ['', 'Both'],
                ['1', 'Trammel'],
                ['0', 'Felucca'],
              ],
            },
          ],
          'Go',
          (values) => {
            const [dungeon, action] = values.what.split(' ');
            const body = { action, ...(values.map !== '' ? { map: Number(values.map) } : {}) };
            return action === 'remove' || action === 'clear-stats'
              ? act(`/api/world/${dungeon}`, body, {
                  title: action === 'remove' ? 'Take it away?' : "Clear the Void Pool's scores?",
                  text:
                    action === 'remove'
                      ? 'What was placed goes, with its creatures; points kept by characters stay.'
                      : 'The best battles, best scores and overall totals are forgotten.',
                  ok: action === 'remove' ? 'Take it away' : 'Clear them',
                })
              : act(`/api/world/${dungeon}`, body);
          },
        ),
        laterDungeons: tool(
          'Despise to Blackthorn',
          "From High Seas: Despise's war of good and evil on Trammel (the stone ankhs, the gates between its levels, the mysterious wisp and its shop, the Call to Arms and the Final Battle); the Exodus Encounter (Clockwork Exodus in Ver Lor Reg and the Exodus Dungeon's Nexus); Exploring the Deep (Hepler Paulson's chain, Cousteau Perron's house, the Sorcerer's plates, Gravewater Lake and the BMV Ararat); and Castle Blackthorn's dungeon (its doors and blockers, and the invasions sealed in it). The World read's despise, exodusEncounter, exploringTheDeep and blackthornDungeon tell how each stands.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['despise place', "Place Despise's ankhs, gates and wisp"],
                ['despise call', 'Sound the Call to Arms now'],
                ['despise end', 'End the Final Battle'],
                ['despise restock', "Restock the wisp's shop"],
                ['despise remove', "Take Despise's things away"],
                ['exodus-encounter place', 'Place Clockwork Exodus and the Nexus'],
                ['exodus-encounter raise', 'Raise Clockwork Exodus now'],
                ['exodus-encounter reset', 'End the summoning tome, open the gate'],
                ['exodus-encounter remove', 'Take the Exodus Encounter away'],
                ['exploring-the-deep place', 'Place Exploring the Deep'],
                ['exploring-the-deep reset', "Ready Exploring the Deep's lockers and plates"],
                ['exploring-the-deep remove', 'Take Exploring the Deep away'],
                ['blackthorn-dungeon place-fixtures', "Place Blackthorn's doors and blockers"],
                ['blackthorn-dungeon start', 'Begin an invasion'],
                ['blackthorn-dungeon end', 'End an invasion'],
                ['blackthorn-dungeon remove-fixtures', "Take Blackthorn's doors away"],
              ],
            },
            {
              name: 'map',
              label: 'Facet (an invasion)',
              options: [
                ['', 'Both'],
                ['1', 'Trammel'],
                ['0', 'Felucca'],
              ],
            },
          ],
          'Go',
          (values) => {
            const [dungeon, action] = values.what.split(' ');
            const body = {
              action,
              ...(values.map !== '' && dungeon === 'blackthorn-dungeon'
                ? { map: Number(values.map) }
                : {}),
            };
            return action === 'remove' || action === 'remove-fixtures' || action === 'end'
              ? act(`/api/world/${dungeon}`, body, {
                  title: action === 'end' ? 'End it now?' : 'Take it away?',
                  text:
                    action === 'end'
                      ? 'Everyone in it is sent out, and it begins again in its own time.'
                      : 'What was placed goes, with its creatures; what characters carry and their points stay.',
                  ok: action === 'end' ? 'End it' : 'Take it away',
                })
              : act(`/api/world/${dungeon}`, body);
          },
        ),
        cityLoyalty: tool(
          'Loyalty cities',
          "From High Seas: the nine loyalty cities' governments (City Loyalty, Publishes 74 to 86). Place their stones, heralds, bulletin boards, guard captains, Ministers of Trade and Slim the Fence, or take them away; for one city, move its election on, seat a governor (a character's serial; empty for none), set its treasury, make its trade deal (a guild, empty for none; without its cost or the week's wait), or set its herald's announcement or its board's headline.",
          [
            {
              name: 'action',
              label: 'Do',
              options: [
                ['election-start', 'Begin an election now'],
                ['election-voting', 'Close nominations: a week of voting'],
                ['election-end', 'End the election'],
                ['election-cancel', 'Call the election off'],
                ['governor', 'Seat a governor'],
                ['treasury', 'Set the treasury'],
                ['trade-deal', 'Make the trade deal'],
                ['announce', "Set the herald's announcement"],
                ['news', "Set the board's headline"],
                ['place', "Place the cities' stones and people"],
                ['remove', "Take the cities' stones and people away"],
              ],
            },
            {
              name: 'city',
              label: 'City',
              options: [
                ['britain', 'Britain'],
                ['jhelom', 'Jhelom'],
                ['new magincia', 'Magincia'],
                ['minoc', 'Minoc'],
                ['moonglow', 'Moonglow'],
                ['skara brae', 'Skara Brae'],
                ['trinsic', 'Trinsic'],
                ['vesper', 'Vesper'],
                ['yew', 'Yew'],
              ],
            },
            { name: 'value', label: 'Serial, gold, guild or words', value: '', optional: true },
          ],
          'Go',
          (values) => {
            const city = values.city;
            const value = values.value.trim();
            if (values.action === 'place' || values.action === 'remove')
              return act(
                '/api/world/city-loyalty',
                { action: values.action },
                values.action === 'remove'
                  ? {
                      title: "Take the loyalty cities' people away?",
                      text: "The stones, boards, boxes, crates, posts and the spawners of the heralds, captains, ministers and Slim go. What the cities keep (governors, treasuries, elections) stays, and the herald's donations stay hidden where they were.",
                      ok: 'Take them away',
                    }
                  : undefined,
              );
            if (values.action.startsWith('election-'))
              return act('/api/world/city-loyalty', {
                action: 'election',
                city,
                stage: values.action.slice(9),
              });
            if (values.action === 'governor')
              return act('/api/world/city-loyalty', {
                action: 'governor',
                city,
                governor: value === '' ? null : Number(value),
              });
            if (values.action === 'treasury')
              return act('/api/world/city-loyalty', {
                action: 'treasury',
                city,
                gold: Number(value.replace(/[, ]/g, '')),
              });
            if (values.action === 'trade-deal')
              return act('/api/world/city-loyalty', {
                action: 'trade-deal',
                city,
                deal: value === '' ? null : value.toLowerCase(),
              });
            if (values.action === 'news')
              return act('/api/world/city-loyalty', {
                action: 'news',
                city,
                part: 'headline',
                text: value,
              });
            return act('/api/world/city-loyalty', {
              action: 'announce',
              city,
              text: value === '' ? null : value,
            });
          },
        ),
        magincia: tool(
          'New Magincia',
          "From High Seas: New Magincia's housing lottery (twenty-two plots on each facet, tickets at their stones, a draw after thirty days, the winner's writ of lease to build there) and its bazaar (fifty stalls on each facet leased weekly by auction, with their brokers). Hold a plot's draw now, begin its lottery again, let it go to the usual rules of building, or end a stall's auction now. Leave the plot or stall empty for every one on both facets.",
          [
            {
              name: 'action',
              label: 'Do',
              options: [
                ['draw', "Hold a plot's draw now"],
                ['restart', "Begin a plot's lottery again"],
                ['free', 'Let a plot go'],
                ['end-auction', "End a stall's auction now"],
              ],
            },
            {
              name: 'map',
              label: 'Facet',
              options: [
                ['', 'Both'],
                ['1', 'Trammel'],
                ['0', 'Felucca'],
              ],
            },
            { name: 'which', label: 'Plot or stall', value: '', optional: true },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/new-magincia',
              {
                action: values.action,
                ...(values.map !== '' ? { map: Number(values.map) } : {}),
                ...(values.which
                  ? values.action === 'end-auction'
                    ? { stall: values.which }
                    : { plot: values.which }
                  : {}),
              },
              values.action === 'restart'
                ? {
                    title: 'Begin the lottery again?',
                    text: 'Its tickets are forgotten and not refunded, and a writ not yet spent runs out.',
                    ok: 'Begin it again',
                  }
                : undefined,
            ),
        ),
        cleanup: tool(
          'Clean Up Britannia',
          "From High Seas: points for what players throw in trash barrels (a house's, or one placed with Place item as a cleanup trash barrel), spent at the Cleanup Officers by the banks of Britain, New Magincia, New Haven, the Royal City and Buccaneer's Den (from Endless Journey, Trammel's Britain officer in the Britain Commons, with the Cleanup Point Exchange stone beside it). Place the officers where none stand, take them away, empty a barrel now (its serial), counting what is in it, or set what an account holds in the exchange.",
          [
            {
              name: 'action',
              label: 'Do',
              options: [
                ['place-officers', 'Place the officers'],
                ['remove-officers', 'Take the officers away'],
                ['empty', 'Empty a barrel now'],
                ['exchange', "Set an account's exchange (Endless Journey)"],
              ],
            },
            { name: 'serial', label: "Barrel's serial", value: '', optional: true },
            { name: 'account', label: 'Account', value: '', optional: true },
            { name: 'points', label: 'Points in the exchange', value: '', optional: true },
          ],
          'Go',
          (values) =>
            act('/api/world/cleanup', {
              action: values.action,
              ...(values.serial ? { serial: Number(values.serial) } : {}),
              ...(values.account ? { account: values.account } : {}),
              ...(values.points ? { points: Number(values.points) } : {}),
            }),
        ),
        vvv: tool(
          'Vice vs Virtue',
          "From High Seas (Publish 86, in the factions' place): guilds' members fight on Felucca, and a battle for one of eight cities begins whenever members of two guilds not allied are in the game. Place the Silver Traders by the cities' banks, take them away, begin a battle now (in a city, or one at random), end the one being fought (its silver given out), or set a city aside from battles or back.",
          [
            {
              name: 'action',
              label: 'Do',
              options: [
                ['place', 'Place the Silver Traders'],
                ['remove', 'Take the Silver Traders away'],
                ['start', 'Begin a battle now'],
                ['end', 'End the battle'],
                ['exempt', 'Set a city aside'],
                ['include', 'Let a city be fought for again'],
              ],
            },
            {
              name: 'city',
              label: 'City',
              options: [
                ['', 'Any'],
                ['britain', 'Britain'],
                ['jhelom', 'Jhelom'],
                ['minoc', 'Minoc'],
                ['moonglow', 'Moonglow'],
                ['ocllo', 'Ocllo'],
                ['skara brae', 'Skara Brae'],
                ['trinsic', 'Trinsic'],
                ['yew', 'Yew'],
              ],
            },
          ],
          'Go',
          (values) =>
            act('/api/world/vvv', {
              action: values.action,
              ...(values.city ? { city: values.city } : {}),
            }),
        ),
        mlDungeons: tool(
          "Mondain's Legacy's dungeons",
          "From Mondain's Legacy: the ways into its dungeons (the Prism of Light's ticket stairs, the Palace's sinkhole, Blighted Grove's roots and hollow tree, the Twisted Weald's fairy ring, Bedlam's iron maiden, the Labyrinth's teleporters, the Citadel's crate on Tokuno) and the Citadel's secret walls and switches. Sanctuary's and the Painted Caves' stairs are the world's teleporters. Whether each dungeon is open is the ml-dungeons script's setting.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place them'],
                ['remove', 'Take them away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/ml-dungeons',
                  { remove: true },
                  {
                    title: 'Take the ways in away?',
                    text: "The dungeons' ways in, the Citadel's walls and switches, and the crystal field's crystals go. Tickets, ropes and machetes players carry stay.",
                    ok: 'Take them away',
                  },
                )
              : act('/api/world/ml-dungeons', {}),
        ),
        terMur: tool(
          "Ter Mur's places",
          "From Stygian Abyss, where Ter Mur is open: the Shrine of Singularity in the Holy City, where the Sacred Quest is begun (its books are the world's decoration); the Tomb of Kings' levers and chambers, the Serpent's Breath, the hidden bridge with its guardians before the Abyss, and the Arisen of the Holy City's road by night; the Stygian Abyss's thirteen mini-champions, which people it in waves; and the Underworld's secrets: the Tripartite Key's secret rooms and fragments, Flint's barrels and the passage's goblin traps, the Maze of Death with its compass and puzzle box, Navrey Night-Eyes' lair with its three stone ruins, Sir Wilber's Puzzle Room and Experimental Room; and Sutek the Mage's workshop in the Abyss, where his quest's clockwork recipe is worked.",
          [
            {
              name: 'part',
              label: 'Place',
              options: [
                ['shrine', 'The Shrine of Singularity'],
                ['tomb', 'The Tomb of Kings'],
                ['mini-champs', "The Abyss's mini-champions"],
                ['underworld', "The Underworld's secrets"],
                ['workshop', "Sutek's workshop"],
              ],
            },
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place it'],
                ['remove', 'Take it away'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/ter-mur',
                  { part: values.part, remove: true },
                  {
                    title: 'Take it away?',
                    text: 'Its things go, and the creatures it raised. What players have done (the Sacred Quest, their loyalty) stays.',
                    ok: 'Take it away',
                  },
                )
              : act('/api/world/ter-mur', { part: values.part }),
        ),
        doom: tool(
          'Raise Dungeon Doom',
          "Doom on Malas, from Age of Shadows: the Gauntlet's six rooms with their doors, pentagrams and bosses, its healer and dealer, the Bell of the Dead, the lever puzzle and the guardian room, and its stealable artifacts. From Time of Legends (Publish 96) the Gauntlet's fifteen equal rewards, the blood of the Dark Father, and Vrulkax in the Royal City, who makes the new artifacts a gargoyle's.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise it'],
                ['remove', 'Take it away'],
                ['stealables', 'Lay the stealables missing now'],
                ['remove stealables', 'Take the stealables away'],
                ['reward', 'Give a Gauntlet reward (Time of Legends)'],
                ['vrulkax', 'Place Vrulkax (Time of Legends)'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (for a reward)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'pick',
              label: 'Reward',
              options: [
                ['', 'At random'],
                ['0', 'Hat of the Magi'],
                ['1', 'Staff of the Magi'],
                ['2', 'Ornament of the Magician'],
                ['3', 'Shadow Dancer Leggings'],
                ['4', 'Ring of the Elements'],
                ['5', 'Gauntlets of Nobility'],
                ['6', 'Leggings of Bane'],
                ['7', 'Midnight Bracers'],
                ['8', 'Glenda'],
                ['9', 'Bow of the Infinite Swarm'],
                ['10', 'The Deceiver'],
                ['11', "The Scholar's Halo"],
                ['12', 'A Doom recipe scroll'],
                ['13', 'A legacy Doom artifact'],
                ['14', 'A Prized item'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'stealables' ||
            values.what === 'remove stealables' ||
            values.what === 'vrulkax'
              ? act('/api/world/doom', { action: values.what })
              : values.what === 'reward'
                ? act('/api/world/doom', {
                    action: 'reward',
                    serial: values.serial,
                    ...(values.pick !== '' && values.pick !== undefined
                      ? { pick: Number(values.pick) }
                      : {}),
                  })
                : values.what === 'remove'
                  ? act(
                      '/api/world/doom',
                      { remove: true },
                      {
                        title: 'Take Doom away?',
                        text: "The Gauntlet's doors, pentagrams, bosses and traps go, with the bell, the levers and the healer.",
                        ok: 'Take it away',
                      },
                    )
                  : act('/api/world/doom', {}),
        ),
        stealables: tool(
          'Stealable artifacts',
          "The dungeons' stealable artifacts of the era, for a thief of 100 Stealing, each back in its place a while after it is taken: the Yomotsu Mines' and the Fan Dancer's Dojo's (Samurai Empire), Bedlam's (Mondain's Legacy), the Abyss's and the Underworld's (Stygian Abyss), the BMV Ararat's and Castle Blackthorn's (High Seas), the Valley of Eodon's (Time of Legends). Doom's come with Doom.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place them'],
                ['lay', 'Lay those missing now'],
                ['remove', 'Take them away'],
              ],
            },
            {
              name: 'region',
              label: 'Dungeon',
              options: [
                ['', 'Every one of the era'],
                ['yomotsu', 'The Yomotsu Mines'],
                ['fan dancer', "The Fan Dancer's Dojo"],
                ['bedlam', 'Bedlam'],
                ['abyss', 'The Stygian Abyss'],
                ['underworld', 'The Underworld'],
                ['ararat', 'The BMV Ararat'],
                ['blackthorn', 'Castle Blackthorn'],
                ['eodon', 'The Valley of Eodon'],
                ['doom', 'Dungeon Doom (lay or remove)'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/stealables',
              { action: values.what, ...(values.region ? { region: values.region } : {}) },
              values.what === 'remove'
                ? {
                    title: 'Take the stealables away?',
                    text: 'Those standing go; those stolen stay with their thieves.',
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        peerless: tool(
          'The peerless altars',
          "Mondain's Legacy's six dungeon masters, each called up at its altar by an offering of keys: Bedlam's Monstrous Interred Grizzle, the Blighted Grove's Lady Melisande, the Citadel's Travesty, the Palace of Paroxysmus's Chief Paroxysmus, the Prism of Light's Shimmering Effusion and the Twisted Weald's Dread Horn. Raise their altars, pillars, gate and the pads out of their rooms, take them away, or end one altar's encounter.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise them'],
                ['reset', 'End an encounter'],
                ['remove', 'Take them away'],
              ],
            },
            {
              name: 'altar',
              label: 'Altar',
              options: [
                ['bedlam:3', 'Bedlam (Malas)'],
                ['grove:1', 'Blighted Grove (Trammel)'],
                ['grove:0', 'Blighted Grove (Felucca)'],
                ['citadel:3', 'The Citadel (Malas)'],
                ['palace:1', 'Palace of Paroxysmus (Trammel)'],
                ['palace:0', 'Palace of Paroxysmus (Felucca)'],
                ['prism:1', 'Prism of Light (Trammel)'],
                ['prism:0', 'Prism of Light (Felucca)'],
                ['weald:2', 'Twisted Weald (Ilshenar)'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/peerless',
                  { remove: true },
                  {
                    title: 'Take the peerless altars away?',
                    text: 'Every altar, pillar, gate and pad goes, with the Weald’s cotton and briar; every encounter ends, its master gone and its fighters put out.',
                    ok: 'Take them away',
                  },
                )
              : values.what === 'reset'
                ? act(
                    '/api/world/peerless/reset',
                    { altar: values.altar },
                    {
                      title: 'End this encounter?',
                      text: 'Its master and helpers go, everyone in its room is put out, and its master keys and offering are lost.',
                      ok: 'End it',
                    },
                  )
                : act('/api/world/peerless', {}),
        ),
        saPeerless: tool(
          'The instanced lairs',
          "Stygian Abyss's Medusa and Stygian Dragon, each fought by one party at a time in one of three copies of its lair, after four keys are laid on its platform's braziers (rare serpent eggs for Medusa, from the serpents' nests; lesser draconic orbs for the dragon, from fairy dragons). Raise their platforms, gates out and nests, take them away, or free a copy.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise them'],
                ['reset', 'Free a copy'],
                ['remove', 'Take them away'],
              ],
            },
            {
              name: 'lair',
              label: 'Lair',
              options: [
                ['medusa', "Medusa's"],
                ['stygian dragon', "The Stygian Dragon's"],
              ],
            },
            {
              name: 'copy',
              label: 'Copy',
              options: [
                ['1', 'First'],
                ['2', 'Second'],
                ['3', 'Third'],
              ],
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/sa-peerless',
                  { remove: true },
                  {
                    title: 'Take the lairs away?',
                    text: 'The platforms, braziers, lights, gates out and serpents’ nests go; every copy is freed, its master gone and its party put out.',
                    ok: 'Take them away',
                  },
                )
              : values.what === 'reset'
                ? act(
                    '/api/world/sa-peerless/reset',
                    { lair: values.lair, copy: Number(values.copy) },
                    {
                      title: 'Free this copy?',
                      text: 'Its master and what it called up go, and everyone in it is put out by the platform.',
                      ok: 'Free it',
                    },
                  )
                : act('/api/world/sa-peerless', {}),
        ),
        shadowguard: tool(
          'Shadowguard',
          "From Time of Legends: Minax's fortress above the Valley of Eodon, on Ter Mur. A party chooses one of its six encounters at the lobby's crystal ball (the Bar, the Orchard, the Armory, the Fountain and the Belfry, and the Roof once all five are bested); thirteen towers and four rooftops hold them, a party queued when all are taken. Raise the lobby's ball, doors and ankh and the rooftops' centrepieces, take it all away, end an instance's encounter, or give a character the five towers (or take them away).",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise it'],
                ['reset', 'End an instance'],
                ['give', 'Give the towers'],
                ['clear', 'Take the towers away'],
                ['remove', 'Take it away'],
              ],
            },
            { name: 'instance', label: 'Instance (1 to 17)', type: 'number', min: 1, value: 1 },
            { name: 'serial', label: 'Character serial', type: 'number', min: 0, value: '' },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/shadowguard',
                  { remove: true },
                  {
                    title: 'Take Shadowguard away?',
                    text: 'The ball, doors, ankh, rooftop pieces and every room laid go; every encounter ends and its party is put out.',
                    ok: 'Take it away',
                  },
                )
              : values.what === 'reset'
                ? act(
                    '/api/world/shadowguard/reset',
                    { instance: Number(values.instance) },
                    {
                      title: 'End this instance?',
                      text: "What it called up goes, and everyone in it is put out by the lobby's ankh.",
                      ok: 'End it',
                    },
                  )
                : values.what === 'give' || values.what === 'clear'
                  ? act('/api/world/shadowguard/progress', {
                      serial: Number(values.serial),
                      towers: values.what === 'give' ? 'all' : 'none',
                    })
                  : act('/api/world/shadowguard', {}),
        ),
        news: tool(
          "Set the town criers' news",
          'What the town criers cry, every five minutes and to whoever asks for the news: for every crier, or for the criers of one town. Lines are split at each |.',
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['add', 'Add news'],
                ['remove', 'Take news away'],
              ],
            },
            {
              name: 'lines',
              label: 'Lines',
              placeholder: 'Hear ye! | The dragon is slain.',
              wide: true,
              optional: true,
            },
            {
              name: 'minutes',
              label: 'Lasts (minutes)',
              type: 'number',
              min: 1,
              max: 525600,
              value: 60,
            },
            { name: 'town', label: 'Town (optional)', placeholder: 'Britain', optional: true },
            {
              name: 'id',
              label: 'News number (to take away)',
              type: 'number',
              min: 1,
              max: 1000000000,
              value: 1,
            },
          ],
          'Go',
          (values) =>
            values.what === 'remove'
              ? act(
                  '/api/world/news',
                  { remove: values.id },
                  {
                    title: `Take away news #${values.id}?`,
                    text: 'The criers stop crying it.',
                    ok: 'Take it away',
                  },
                )
              : act('/api/world/news', {
                  lines: String(values.lines).split('|'),
                  minutes: values.minutes,
                  ...(String(values.town).trim() ? { town: String(values.town).trim() } : {}),
                }),
        ),
        arenas: tool(
          'Arenas',
          "From High Seas (Publish 73, with Publish 74's titles): the duelling arenas of the Lost Lands on Trammel and Felucca, Haven and Ocllo, each an arena stone (to host or join a duel by its rules), two exit banners and an Arena Manager. Raise or lower them, call off an arena's duels, or clear its rankings.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['raise', 'Raise'],
                ['lower', 'Lower'],
                ['cancel', 'Call off its duels'],
                ['reset', 'Clear its rankings'],
              ],
            },
            {
              name: 'arena',
              label: 'Arena',
              options: [
                ['', 'Every arena (raise and lower)'],
                ['lost-lands-trammel', 'The Lost Lands (Trammel)'],
                ['lost-lands-felucca', 'The Lost Lands (Felucca)'],
                ['haven', 'Haven'],
                ['ocllo', 'Ocllo'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/arenas',
              { action: values.what, ...(values.arena ? { arena: values.arena } : {}) },
              values.what === 'lower' || values.what === 'reset'
                ? {
                    title: values.what === 'lower' ? 'Lower the arenas?' : 'Clear its rankings?',
                    text:
                      values.what === 'lower'
                        ? 'Their stones, banners and managers go, and any duel there ends.'
                        : 'Every rating at the arena is forgotten.',
                    ok: values.what === 'lower' ? 'Lower' : 'Clear',
                  }
                : undefined,
            ),
        ),
        fireCasino: tool(
          "Fortune's Fire Casino",
          "From High Seas (Publish 78; Dice Rider from Publish 79): the casino on Trammel's Fire Island, its two tents, cashiers (chips at 100 gold), the dealers of Chuckles' Luck, Hi-Middle-Lo and Dice Rider, and the drinks girls.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place it'],
                ['remove', 'Take it away'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/fire-casino',
              { action: values.what },
              values.what === 'remove'
                ? {
                    title: "Take Fortune's Fire Casino away?",
                    text: 'Its tents and people go; the chips players hold are kept.',
                    ok: 'Take it away',
                  }
                : undefined,
            ),
        ),
        huntmaster: tool(
          "The Huntmaster's Challenge",
          "From High Seas (Publish 88): the Huntmaster in Skara Brae's Ranger's Guild, who sells hunting permits, and the guild's trophy displays of the month's best kills. End the month now (each lead a point), or clear its leads.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place the guild'],
                ['remove', 'Take it away'],
                ['end-month', 'End the month now'],
                ['reset', "Clear this month's leads"],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/huntmaster',
              { action: values.what },
              values.what === 'remove' || values.what === 'reset' || values.what === 'end-month'
                ? {
                    title:
                      values.what === 'remove'
                        ? 'Take the Huntmaster and his displays away?'
                        : values.what === 'reset'
                          ? "Clear this month's leads?"
                          : 'End the month now?',
                    text:
                      values.what === 'reset'
                        ? 'Nobody is given a point for them.'
                        : values.what === 'end-month'
                          ? 'Each lead, ties and all, is a point for its hunter, and a new month begins.'
                          : 'The permits players hold are kept.',
                    ok: 'Go',
                  }
                : undefined,
            ),
        ),
        doomTreasures: tool(
          'Treasures of Doom',
          "From High Seas (Publish 87): the research camp outside Dungeon Doom, Artifacts of Doom from Doom's creatures, Carey's rewards, the clay vases and Owain's monastery. Whether it runs is the treasures-of-doom script's setting (off, on, or in season: 21 October to 6 December); while it runs it is placed by itself.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place it now'],
                ['remove', 'Take it away'],
                ['vases', 'Lay the clay vases'],
                ['artifact', 'Give an Artifact of Doom'],
                ['reward', 'Give a reward'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['lantern of light', 'Lantern of Light'],
                ['tincture of silver', 'Tincture of Silver'],
                ['antique documents kit', 'Antique Documents Kit'],
                ['title 1155603', 'Title deed (Atoned)'],
                ['title 1155600', 'Title deed (Defender of the Living)'],
                ['title 1155602', 'Title deed (Preserver of the Faith)'],
                ['crook of humility', 'Crook of Humility'],
                ['scepter of pride', 'Scepter of Pride'],
                ['cloak of light', 'Cloak of Light'],
                ['boots of escaping', 'Boots of Escaping'],
                ['sterling silver ring', 'Sterling Silver Ring'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/treasures-of-doom',
              {
                action: values.what,
                ...(values.what === 'artifact' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: 'Take the Treasures of Doom away?',
                    text: 'Its camp, monastery and vases go; while the setting runs it is placed again.',
                    ok: 'Take it away',
                  }
                : undefined,
            ),
        ),
        seasonalEvents: tool(
          'Seasonal events',
          "The seasonal events together: the Treasures of Tokuno (Samurai Empire), the holiday gifts (2014, Publish 88; 2015 to 2019, each its era's), the Treasures of Doom (Publish 87) and the Treasures of Kotl City (Publish 94). Set one off, on, or to run in its season (the Treasures of Tokuno and the 2014 holiday gift have no season: off or on). Each is its own script's setting, on the Scripts page too, where a season's first day and length are changed.",
          [
            {
              name: 'event',
              label: 'Event',
              options: [
                ['treasures-of-tokuno', 'Treasures of Tokuno'],
                ['holiday-gifts', 'The 2014 holiday gift'],
                ['holiday-gifts:2015', 'The 2015 holiday gift'],
                ['holiday-gifts:2016', 'The 2016 holiday gift'],
                ['holiday-gifts:2017', 'The 2017 holiday gift'],
                ['holiday-gifts:2018', 'The 2018 holiday gift'],
                ['holiday-gifts:2019', 'The 2019 holiday gift'],
                ['treasures-of-doom', 'Treasures of Doom'],
                ['kotl-city', 'Treasures of Kotl City'],
              ],
            },
            {
              name: 'mode',
              label: 'Set to',
              options: [
                ['off', 'Off'],
                ['on', 'On'],
                ['in season', 'In season'],
              ],
            },
          ],
          'Set',
          async (values) => {
            const events = await api('/api/seasonal-events').catch(() => []);
            const event = events.find((one) => one.key === values.event);
            if (!event) return notice('That event is not running here.');
            return act('/api/scripts/setting', {
              script: event.setting.script,
              key: event.setting.name,
              value: event.season === null ? values.mode === 'on' : values.mode,
            });
          },
        ),
        kotlCity: tool(
          'Treasures of Kotl City',
          "From Time of Legends (Publish 94): Kotl City below the Valley of Eodon's pyramid, its circuit and Time Room, the Wheels of Time, the energy tiles, the eight docking stations and the battle simulation, the hidden regal chests, the automaton statues and Hal the Researcher. It stands by itself where Ter Mur is open; while the event runs (the kotl-city script's setting: off, on, or in season, from 1 October for sixty days) its creatures give Artifacts of the Kotl, which Hal takes for points.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Lay the city now'],
                ['remove', 'Take it away'],
                ['reset', 'Set it as it first was'],
                ['simulate', 'Begin the battle simulation'],
                ['end', 'End the battle simulation'],
                ['artifact', 'Give an Artifact of the Kotl'],
                ['reward', 'Give a reward'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['skeletal hangman', 'Skeletal Hangman'],
                ['kotl sacrificial altar', 'Kotl Sacrificial Altar'],
                ['blackrock moonstone', 'Black Moonstone'],
                ['recipe 170', 'Recipe: Kotl Black Rod'],
                ['recipe 457', "Recipe: Dr. Spector's Lenses"],
                ['recipe 458', 'Recipe: Kotl Automaton'],
                ['automaton actuator', 'Automaton Actuator'],
                ['title 1156987', 'Title deed (1156987)'],
                ['title 1156986', 'Title deed (1156986)'],
                ['title 1156985', 'Title deed (1156985)'],
                ['urali banner', 'Urali banner'],
                ['barrab banner', 'Barrab banner'],
                ['sakkhra banner', 'Sakkhra banner'],
                ['barako banner', 'Barako banner'],
                ['kurak banner', 'Kurak banner'],
                ['jukari banner', 'Jukari banner'],
                ['katalkotls ring', "Katalkotl's Ring"],
                ['talons of escaping', 'Talons of Escaping'],
                ['boots of escaping', 'Boots of Escaping'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/kotl-city',
              {
                action: values.what,
                ...(values.what === 'artifact' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove' || values.what === 'reset'
                ? {
                    title: values.what === 'remove' ? 'Take Kotl City away?' : 'Reset Kotl City?',
                    text:
                      values.what === 'remove'
                        ? 'Its fixtures, chests, statues and Hal go, and any simulation ends; it is laid again within a minute while the era and Ter Mur have it.'
                        : 'The door is sealed, the barrier raised, the stations spent and the chests laid and hidden again.',
                    ok: values.what === 'remove' ? 'Take it away' : 'Reset',
                  }
                : undefined,
            ),
        ),
        artisanFestival: tool(
          'The Artisan Festival',
          "From Time of Legends (Publish 95, with Endless Journey's additions): while it runs (the artisan-festival script's setting: off, on, or in season from 1 December, 31 days, 36 from Endless Journey) a holiday tree and its elf stand in each loyalty city in turn, three days each, from Yew backwards (the startCity setting), the cityGold setting (1,000,000) taken from the city's treasury as it comes there; a city without it is passed over. Bulk orders given to the elf grow the tree; then for seventeen hours Santa's Gift Bag gives the raffle's winners their Special Gifts.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['start', 'Begin a round now'],
                ['claim', "End the city's days: draw the raffle"],
                ['next', 'Go on to the next city'],
                ['grow', 'Grow the tree a stage'],
                ['stop', 'End the festival'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/artisan-festival',
              { action: values.what },
              values.what === 'stop' || values.what === 'next' || values.what === 'start'
                ? {
                    title:
                      values.what === 'stop'
                        ? 'End the Artisan Festival?'
                        : values.what === 'next'
                          ? 'Go on to the next city?'
                          : 'Begin the Artisan Festival now?',
                    text:
                      values.what === 'stop'
                        ? 'Its tree, elf and gift bag are taken away, and unclaimed gifts are lost.'
                        : "The next city's treasury pays its gold as the festival comes there.",
                    ok: 'Go',
                  }
                : undefined,
            ),
        ),
        sorcerersDungeon: tool(
          "Treasures of the Sorcerer's Dungeon",
          "From Time of Legends (Publish 98): while the event runs (the sorcerers-dungeon script's setting: off, on, or in season, from 15 August for 92 days), the Pumpkin King's minions hold the Sorcerer's Dungeon in Ilshenar a room at a time, its creatures give Artifacts of Enchanted Origin, and the Researcher outside takes them for rewards.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place the Researcher and camp now'],
                ['remove', 'Take them and the rooms away'],
                ['room', 'Wake a room'],
                ['leader', "Bring the room's leader now"],
                ['artifact', 'Give an Artifact of Enchanted Origin'],
                ['reward', 'Give a reward'],
              ],
            },
            {
              name: 'index',
              label: 'Room',
              options: [
                ['0', 'Nightmare Fairy'],
                ['1', 'Jack in the Box'],
                ['2', 'Headless Elf'],
                ['3', 'Abominable Snowman'],
                ['4', 'Twisted Holiday Tree'],
                ['5', 'Rabid Reindeer'],
                ['6', 'Garish Gingerman'],
                ['7', 'Stocking Serpent'],
                ['8', 'Jack the Pumpkin King'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['jacks bag of tricks', "Jack's Bag of Tricks"],
                ['serpents jawbone', "Serpent's Jawbone"],
                ['jack in the box', 'Jack in the Box'],
                ['shackled heart', 'Shackled Heart of the Pumpkin King'],
                ['title 1157649', 'Title: Hero of the Unloved'],
                ['title 1157651', 'Title: Savior of the Demented'],
                ['title 1157650', 'Title: Slayer of the Pumpkin King'],
                ['sterling silver ring', 'Sterling Silver Ring'],
                ['talons of escaping', 'Talons of Escaping'],
                ['boots of escaping', 'Boots of Escaping'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/sorcerers-dungeon',
              {
                action: values.what,
                ...(values.what === 'room' ? { index: Number(values.index) } : {}),
                ...(values.what === 'artifact' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: "Take the Treasures of the Sorcerer's Dungeon away?",
                    text: 'The Researcher, his camp and every creature of the rooms go; they are placed again within a minute while the event runs.',
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        treasuresOfKhaldun: tool(
          'Treasures of Khaldun',
          "From Endless Journey (Publish 101): while the event runs (the treasures-of-khaldun script's setting: off, on, or in season, from 1 October for 61 days), Khal Ankur's champion spawn stands deep in Khaldun on both facets, its creatures harmed only by Caddellite; Caddellite is gathered in the Lost Lands with Krett the Tinker's tools and worked at the camp before Khaldun; Khaldun's creatures give Artifacts of the Cult, which the Researcher at the camp takes for rewards; and hidden chests lie in Khaldun. The camp, its guards and fences (only a wearer of Going Gumshoe's RBG Detective Branch credential passes in) and Khaldun on Trammel are there from Endless Journey.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place its people, spawns and chests now'],
                ['remove', 'Take them away'],
                ['camp', 'Lay the camp again'],
                ['chests', 'Hide the chests afresh'],
                ['artifact', 'Give an Artifact of the Cult'],
                ['reward', 'Give a reward'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['first aid belt', 'First Aid Belt'],
                ['mask of khal ankur', 'Mask of Khal Ankur'],
                ['pendant of khal ankur', 'Pendant of Khal Ankur'],
                ['title 1158682', 'Title: Seeker of the Fallen Star'],
                ['title 1158684', 'Title: Zealot of Khal Ankur'],
                ['title 1158683', 'Title: Prophet'],
                ['cultists ritual tome', "Cultist's Ritual Tome"],
                ['sterling silver ring', 'Sterling Silver Ring'],
                ['talons of escaping', 'Talons of Escaping'],
                ['boots of escaping', 'Boots of Escaping'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/treasures-of-khaldun',
              {
                action: values.what,
                ...(values.what === 'artifact' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: 'Take the Treasures of Khaldun away?',
                    text: "The Researcher, the Lead Investigator, Krett the Tinker, Khal Ankur's spawns and the hidden chests go; they are placed again within a minute while the event runs.",
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        astronomy: tool(
          'Astronomy',
          "From Endless Journey (Publish 101): the shard's thousand constellations, each seen through a telescope in one period of the night (5 to 8 pm, 9 to 11 pm, midnight, 1 to 4 am, the game's time) at one right ascension and declination. A star chart, made with a mapmaker's pen, charts what a telescope shows; named and handed to Willebrord the Astronomer in his tent by the Moonglow Telescope on Trammel, the first to find a constellation has it in the ledger, the telescope recipe and the Astronomer title. Constellations are numbered in GET /api/world's astronomy.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', "Place Willebrord's tent"],
                ['remove', 'Take the tent away'],
                ['forget', 'Forget a discovery'],
                ['chart', 'Give a star chart of a constellation'],
                ['reset', 'Make the constellations afresh, the ledger empty'],
              ],
            },
            {
              name: 'id',
              label: 'Constellation',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/astronomy',
              {
                action: values.what,
                ...(values.what === 'forget' || values.what === 'chart'
                  ? { id: Number(values.id) }
                  : {}),
                ...(values.what === 'chart' ? { serial: values.serial } : {}),
              },
              values.what === 'reset'
                ? {
                    title: 'Make the constellations afresh?',
                    text: 'A thousand new constellations take the place of the old, and the ledger is emptied of every discovery. Charts of the old show nothing.',
                    ok: 'Make them afresh',
                  }
                : undefined,
            ),
        ),
        krampusEncounter: tool(
          'Krampus encounter',
          "From Endless Journey (Publish 103, with Publish 107's and 111's rewards): while the event runs (the krampus-encounter script's setting: off, on, or in season, from 1 December for 60 days), trade crates are gift boxes and the trade routes are ambushed by icy creatures in waves as orders are delivered (each 5, a setting), then by Krampus's minions; then Krampus is sighted on Trammel and comes five minutes on with his guardians and two frost drakes, and no trade orders are given until he falls. His fall rewards each trader with a right to his loot: whips, recipes, the titles Nice, Naughty and Punisher, and his coin purse.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['summon', 'Call Krampus beside a player'],
                ['remove', 'Take Krampus away'],
                ['orders', 'Set the orders counted'],
                ['reward', 'Give a reward'],
              ],
            },
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '', optional: true },
            {
              name: 'orders',
              label: 'Orders counted',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['', 'Drawn by weight'],
                ['barbed whip', 'Barbed whip'],
                ['bladed whip', 'Bladed whip'],
                ['spiked whip', 'Spiked whip'],
                ['minion hat recipe', 'Recipe: minion hat'],
                ['minion boots recipe', 'Recipe: minion boots'],
                ['minion talons recipe', 'Recipe: minion talons'],
                ['minion earrings recipe', 'Recipe: minion earrings'],
                ['title nice', 'Title: Nice'],
                ['title naughty', 'Title: Naughty'],
                ['title punisher', 'Title: Punisher'],
                ['coin purse', "Krampus' Coin Purse"],
                ['barbed whip recipe', 'Recipe: barbed whip'],
                ['spiked whip recipe', 'Recipe: spiked whip'],
                ['bladed whip recipe', 'Recipe: bladed whip'],
                ['shield orb recipe', 'Recipe: shield orb'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/krampus-encounter',
              {
                action: values.what,
                ...(values.what === 'summon' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'orders' ? { orders: Number(values.orders) } : {}),
                ...(values.what === 'reward' && values.key ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: 'Take Krampus away?',
                    text: 'Krampus, his guardians and the minions he called go, unbeaten; nobody is rewarded, and the orders counted stay.',
                    ok: 'Take him away',
                  }
                : undefined,
            ),
        ),
        forsakenFoes: tool(
          'Forsaken Foes',
          "From Endless Journey (Publish 106): while the event runs (the forsaken-foes script's setting: off, on, or in season, from 17 September for 189 days), Rising Tide's crews, Osiredon, Charybdis, Corgul, a plunder beacon's creatures and a treasure chest's untameable guardians are Soulbound; their souls fill the ethereal soulbinders at the top of their killers' packs, and the Fellowship in East Britain cleanses them for Fellowship Silver, spent at the Adept's shop on the Halloween 2019 rewards and six tailoring recipes. From the era whether or not it runs, the Mining Cooperative in Minoc sells ethereal sand (5,000 to an account until Corgul falls) and the sea bosses drop the new recipes, the coconut crab statuette, the rum and the mempo.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place the Fellowship'],
                ['remove', 'Take the Fellowship away'],
                ['restock', "A new shipment of the Cooperative's sand"],
                ['silver', 'Give a player Fellowship Silver'],
                ['soul', "Fill a player's soulbinder"],
                ['reward', 'Give a shop reward'],
              ],
            },
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '', optional: true },
            { name: 'amount', label: 'Silver', type: 'number', value: '', optional: true },
            {
              name: 'points',
              label: 'Soul points',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['tincture', 'Tincture of Silver'],
                ['pumpkin cannon', 'Pumpkin Cannon'],
                ['pumpkin rowboat', 'Pumpkin Rowboat'],
                ['jack o lantern helm', "Jack o' Lantern Helm"],
                ['pumpkin spice ale', "Admiral Jack's Pumpkin Spice Ale"],
                ['exploding jack o lantern', "Exploding Jack o' Lantern"],
                ['captain', 'Title: Captain'],
                ['commander', 'Title: Commander'],
                ['ensign', 'Title: Ensign'],
                ['cowl of the mace and shield recipe', 'Recipe: cowl of the mace & shield'],
                [
                  'mages hood of scholarly insight recipe',
                  "Recipe: mage's hood of scholarly insight",
                ],
                ['elegant collar of fortune recipe', 'Recipe: elegant collar of fortune'],
                ['crimson dagger belt recipe', 'Recipe: crimson dagger belt'],
                ['crimson sword belt recipe', 'Recipe: crimson sword belt'],
                ['crimson mace belt recipe', 'Recipe: crimson mace belt'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/forsaken-foes',
              {
                action: values.what,
                ...(['silver', 'soul', 'reward'].includes(values.what)
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'silver' ? { amount: Number(values.amount) } : {}),
                ...(values.what === 'soul' && values.points !== ''
                  ? { points: Number(values.points) }
                  : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: 'Take the Fellowship away?',
                    text: 'The Fellowship Adept and the soulcleanser go until the event is placed again; players keep their silver.',
                    ok: 'Take it away',
                  }
                : undefined,
            ),
        ),
        aquariums: tool(
          'Aquariums',
          "From Mondain's Legacy: the aquariums fishermen sell, with their creatures, food and water, reckoned every other day; from Endless Journey (Publish 106) the elegant aquariums of the carpenter's recipes and the ancient creatures of the ancient aquarium net. Act on one by its first piece.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['evaluate', 'Reckon it now'],
                ['feed', 'Give a unit of food'],
                ['water', 'Give a unit of water'],
                ['fill', 'Give it what keeps it'],
                ['vacation', 'Set vacation days'],
                ['empty', 'Take out all it holds'],
              ],
            },
            { name: 'serial', label: 'Aquarium', type: 'number', min: 1, value: '' },
            {
              name: 'days',
              label: 'Vacation days',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/aquarium',
              {
                action: values.what,
                serial: Number(values.serial),
                ...(values.what === 'vacation' && values.days !== ''
                  ? { days: Number(values.days) }
                  : {}),
              },
              values.what === 'empty'
                ? {
                    title: 'Empty the aquarium?',
                    text: 'Every creature and decoration in it is gone, not given back.',
                    ok: 'Empty it',
                  }
                : undefined,
            ),
        ),
        jollyRoger: tool(
          'Jolly Roger',
          "From Endless Journey (Publish 107, with Publish 108's renouncing): while the event runs (the jolly-roger script's setting: on, as it stayed, or off), Admiral Jack's wreck, Iver's Rounding with Shamino and the ghosts, and Sherry the Mouse's lutes stand on Trammel and Felucca, and Castle Sallé Dacil and the Well of Souls in Ilshenar. A tenth of the treasure maps' chests hold a mysterious fragment; eight laid at the shrine of their colour lure out three masters of the Fellowship with ten henchmen each. A master's fall credits each player with a right to its loot nearby with an army at that shrine and one to three Fellowship artifacts; eight armies at one's title's shrine claim the Tabard of Virtue, three at every shrine the Cloak of the Virtuous.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['battle', 'Lure an army out at a shrine'],
                ['end', 'End the battle at a shrine'],
                ['fragment', 'Give a player a fragment'],
                ['record', "Set a player's fragments and armies at a shrine"],
                ['place', 'Place what it raises'],
                ['remove', 'Take away what it raises'],
              ],
            },
            {
              name: 'shrine',
              label: 'Shrine',
              options: [
                ['honesty', 'Honesty'],
                ['compassion', 'Compassion'],
                ['valor', 'Valor'],
                ['justice', 'Justice'],
                ['sacrifice', 'Sacrifice'],
                ['honor', 'Honor'],
                ['spirituality', 'Spirituality'],
                ['humility', 'Humility'],
              ],
            },
            {
              name: 'map',
              label: 'Facet',
              options: [
                ['1', 'Trammel'],
                ['0', 'Felucca'],
              ],
            },
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '', optional: true },
            {
              name: 'fragments',
              label: 'Fragments laid there',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'armies',
              label: 'Armies bested there',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/jolly-roger',
              {
                action: values.what,
                ...(['battle', 'end', 'fragment', 'record'].includes(values.what)
                  ? { shrine: values.shrine }
                  : {}),
                ...(values.what === 'battle' || values.what === 'end'
                  ? { map: Number(values.map) }
                  : {}),
                ...(values.what === 'fragment' || values.what === 'record'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'record' && values.fragments !== ''
                  ? { fragments: Number(values.fragments) }
                  : {}),
                ...(values.what === 'record' && values.armies !== ''
                  ? { armies: Number(values.armies) }
                  : {}),
              },
              values.what === 'remove'
                ? {
                    title: 'Take Jolly Roger away?',
                    text: "The wreck, Iver's Rounding, Sherry's lutes, Castle Sallé Dacil and the Well of Souls go, with their people, and every shrine battle ends; what players have done is kept.",
                    ok: 'Take it away',
                  }
                : undefined,
            ),
        ),
        risingTide: tool(
          'Rising Tide',
          "From Endless Journey (Publish 104, with Publish 110's rewards): while the event runs (the rising-tide script's setting: on, as it stayed, or off), plunderbeacons stand in the seas south of Britannia and about Tokuno with their orc gunners, cannons and sea creatures, maritime trade cargo is found on them and on the pirates' and merchants' ships, and the Black Market Merchant outside Buccaneer's Den's bank buys it for doubloons (300,000 at most) and sells his rewards; a City Trade minister's crate takes it for the city's treasury.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place the merchants and beacons now'],
                ['remove', 'Take them all away'],
                ['beacon', 'Put out a beacon in a zone'],
                ['cargo', 'Give a cargo'],
                ['reward', 'Give a reward'],
              ],
            },
            {
              name: 'zone',
              label: 'Zone',
              options: [
                ['felucca', 'Felucca, south of Britannia'],
                ['trammel', 'Trammel, south of Britannia'],
                ['tokuno 1', 'Tokuno 1'],
                ['tokuno 2', 'Tokuno 2'],
                ['tokuno 3', 'Tokuno 3'],
                ['tokuno 4', 'Tokuno 4'],
              ],
            },
            {
              name: 'serial',
              label: 'Player (to give)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            {
              name: 'quality',
              label: 'Cargo',
              options: [
                ['', 'At random'],
                ['grandmaster', 'Grandmaster'],
                ['exalted', 'Exalted'],
                ['legendary', 'Legendary'],
                ['mythical', 'Mythical'],
              ],
            },
            {
              name: 'key',
              label: 'Reward',
              options: [
                ['powder monkey title', 'Powder Monkey title deed (10,000)'],
                ['wood carving', "Wood Carving of [Ship's Name] (15,000)"],
                ['shoulder parrot', 'Shoulder Parrot (100,000)'],
                ['botswain title', 'Botswain title deed (15,000)'],
                ['blundercannon', 'Blundercannon (25,000)'],
                ['dragon cannon', 'Decorative Dragon Cannon (120,000)'],
                ['sailing master title', 'Sailing Master title deed (20,000)'],
                ['mysterious statue', 'Mysterious Statue (35,000)'],
                ['triton', 'Triton (140,000)'],
                ['quartermaster title', 'Quartermaster title deed (25,000)'],
                ['pirate wall map', 'Pirate Wall Map (45,000)'],
                ['spiked whip of plundering', 'Spiked Whip of Plundering (180,000)'],
                ['bladed whip of plundering', 'Bladed Whip of Plundering (180,000)'],
                ['barbed whip of plundering', 'Barbed Whip of Plundering (180,000)'],
                ['fellowship medallion', 'Fellowship Medallion (10,000)'],
                ['gargish fellowship medallion', 'Gargish Fellowship Medallion (10,000)'],
                ['pirate chest', 'Pirate Chest (180,000)'],
                ['peculiar coconut', 'Peculiar Coconut (75,000)'],
                ['landlubber title', 'Landlubber title deed (30,000)'],
                ['sea wasp title', 'Sea Wasp title deed (50,000)'],
                ['hooks treasure map', "Hook's Treasure Map (150,000)"],
                ['orchid', 'Orchid (15,000)'],
                ['orchid (two)', 'Orchid (15,000)'],
                ['orchid (three)', 'Orchid (15,000)'],
                ['first mate title', 'First Mate title deed (150,000)'],
                ['pirate shield recipe', 'Pirate Shield recipe (50,000)'],
                ['hooks shield', "Hook's Shield (200,000)"],
                ['pirate lord title', 'Pirate Lord title deed (300,000)'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/rising-tide',
              {
                action: values.what,
                ...(values.what === 'beacon' ? { zone: values.zone } : {}),
                ...(values.what === 'cargo' || values.what === 'reward'
                  ? { serial: values.serial }
                  : {}),
                ...(values.what === 'cargo' && values.quality ? { quality: values.quality } : {}),
                ...(values.what === 'reward' ? { key: values.key } : {}),
              },
              values.what === 'remove'
                ? {
                    title: "Take Rising Tide's merchants and beacons away?",
                    text: 'The Black Market Merchants, every plunderbeacon with its gunners and creatures go; they are placed again within a minute while the event runs.',
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        townCryer: tool(
          'The Town Cryer',
          "From Endless Journey (Publish 99): the paper the town criers hand out, double-clicked or asked for the news; the criers stand at the banks, the starting inns and the Eodon moongate. Its News articles offer the nine Town Cryer quests; governors post their city's news (1 to 14 days, five at once) and guilds' leaders and warlords of twenty members their events (one each, 150 in all, this month or next) from a crier's menu. Post an EM article (1 to 30 days, fifteen at once) or a greeting of the shard's own (shown to everyone coming in, 1 to 30 days), take anything posted away, or bar a guild from posting.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['em', 'Post an EM article'],
                ['greeting', 'Write a greeting'],
                ['remove', 'Take something posted away'],
                ['bar', 'Bar a guild from posting'],
                ['unbar', 'Let a guild post again'],
              ],
            },
            { name: 'title', label: 'Headline', wide: true, optional: true },
            { name: 'body1', label: 'Paragraph 1', wide: true, optional: true },
            { name: 'body2', label: 'Paragraph 2', wide: true, optional: true },
            { name: 'body3', label: 'Paragraph 3', wide: true, optional: true },
            { name: 'days', label: 'Lasts (days)', type: 'number', min: 1, max: 30, value: 7 },
            {
              name: 'link',
              label: 'Greeting link (optional)',
              placeholder: 'https://',
              optional: true,
            },
            { name: 'linkText', label: "Link's words (optional)", optional: true },
            {
              name: 'section',
              label: 'Section (to take away)',
              options: [
                ['em', 'EM Events'],
                ['city', 'City'],
                ['guild', 'Guild'],
                ['greeting', 'Greeting'],
              ],
            },
            {
              name: 'id',
              label: 'Number (to change or take away)',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            { name: 'guild', label: 'Guild id (to bar)', optional: true },
          ],
          'Go',
          (values) => {
            const id = values.id === '' || values.id === undefined ? {} : { id: Number(values.id) };
            if (values.what === 'remove')
              return act(
                '/api/world/town-cryer',
                { action: 'remove', section: values.section, ...id },
                {
                  title: `Take ${values.section} #${values.id} away?`,
                  text: 'It goes from the paper at once.',
                  ok: 'Take it away',
                },
              );
            if (values.what === 'bar' || values.what === 'unbar')
              return act('/api/world/town-cryer', { action: values.what, guild: values.guild });
            return act('/api/world/town-cryer', {
              action: values.what,
              title: values.title,
              ...(values.body1 ? { body1: values.body1 } : {}),
              ...(values.body2 ? { body2: values.body2 } : {}),
              ...(values.body3 ? { body3: values.body3 } : {}),
              days: Number(values.days),
              ...(values.what === 'greeting' && values.link ? { link: values.link } : {}),
              ...(values.what === 'greeting' && values.linkText
                ? { linkText: values.linkText }
                : {}),
              ...id,
            });
          },
        ),
        britainCommons: tool(
          'Britain Commons',
          'From Endless Journey (Publish 99): the open square south-east of the First Bank of Britain on Trammel, in the map of the era’s clients, with its banker at the hall’s desk and its stable master by the stable’s hitching post, placed at once. Place them or take them away; the Town Cryer quests’ givers (Morz, Arnold, the Sheriff of Minoc, the Legendary Cartographer and the Master Provisioner), the would-be paladin’s remains and Bennet Yardley’s corpse likewise.',
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['commons place', "Place the Commons' people"],
                ['commons remove', "Take the Commons' people away"],
                ['quests place', "Place the Town Cryer quests' people"],
                ['quests remove', "Take the Town Cryer quests' people away"],
              ],
            },
          ],
          'Go',
          (values) => {
            const [which, action] = String(values.what).split(' ');
            return act(
              which === 'commons' ? '/api/world/britain-commons' : '/api/world/town-cryer-quests',
              { action },
              action === 'remove'
                ? {
                    title: 'Take them away?',
                    text: 'They are gone until placed again (or the server starts in the era).',
                    ok: 'Take them away',
                  }
                : undefined,
            );
          },
        ),
        accountVaults: tool(
          'Account vaults',
          "From Endless Journey (2018): a vault holds 125 items for every character of an account on this shard, rented from a Vault Manager at nine banks (Britain Commons, Delucia, New Haven, Minoc, Moonglow, Trinsic, Yew and Wind laid out by the server; Royal City's placed by staff in the game with [vaults add and [vaults manager), one per account at each, for gold a month (the account-vaults script's settings: 1,000 for 30 days), paid from the vault rent account (6,000 at most) or a vault token. Unpaid, it is past due for 168 hours, then its contents go up for auction at Britain Commons' auction gazebo. Lay them out or take them away; for a vault by its serial: give it to an account, set its rent account or when its rent is due (days from now), put it past due or up for auction now, or end the rental (its contents to the bank of the account's first character); or set an account's vault tokens.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Lay out the managers and vaults'],
                ['remove', 'Take away the managers and free vaults'],
                ['assign', 'Give a vault to an account'],
                ['balance', 'Set its rent account (gold)'],
                ['due', 'Set its rent due, days from now'],
                ['past-due', 'Put it past due now'],
                ['auction', 'Put its contents up for auction now'],
                ['release', 'End the rental'],
                ['tokens', "Set an account's vault tokens"],
              ],
            },
            {
              name: 'vault',
              label: "Vault's serial",
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            { name: 'account', label: 'Account', value: '', optional: true },
            {
              name: 'amount',
              label: 'Gold, days or tokens',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/account-vaults',
              {
                action: values.what,
                ...(['assign', 'balance', 'due', 'past-due', 'auction', 'release'].includes(
                  values.what,
                )
                  ? { vault: values.vault }
                  : {}),
                ...(values.what === 'assign' || values.what === 'tokens'
                  ? { account: values.account }
                  : {}),
                ...(values.what === 'balance' ? { balance: values.amount } : {}),
                ...(values.what === 'due' || (values.what === 'assign' && values.amount > 0)
                  ? { days: values.amount }
                  : {}),
                ...(values.what === 'tokens' ? { tokens: values.amount } : {}),
              },
              values.what === 'auction' || values.what === 'release' || values.what === 'remove'
                ? {
                    title:
                      values.what === 'auction'
                        ? 'Put this vault up for auction now?'
                        : values.what === 'release'
                          ? 'End this rental?'
                          : 'Take the vault managers and free vaults away?',
                    text:
                      values.what === 'auction'
                        ? 'What it holds goes to an auction vault in Britain Commons, and its renter loses it.'
                        : values.what === 'release'
                          ? "What it holds goes in a chest to the bank box of the account's first character, and the vault is free."
                          : 'Rented vaults stay where they stand; they are laid out again at the next start.',
                    ok: 'Do it',
                  }
                : undefined,
            ),
        ),
        holidayGifts: tool(
          'Holiday gifts',
          "The holiday gifts, each of its era: High Seas' 2014 box (Publish 88), Time of Legends' tokens of 2015 (Publish 91: a chocolate nutcracker or runic atlas recipe), 2016 (Publish 95: a box of grass, snow or sand tiles) and 2017 (Publish 98.2: bells, ribbon, candy cane, firefly garland or jewelry box), and Endless Journey's of 2018 (Publish 103: a wreath, a candlelit sign or a recipe book) and 2019 (Publish 107: wall art, a dove cage or a jolly holiday tree), each given once to every character thirty days old entering the game while its setting (the holiday-gifts script: off, on, or in its season) gives it. Give one to a player now, whatever its setting.",
          [
            {
              name: 'year',
              label: 'Gift',
              options: [
                ['2014', 'The 2014 box'],
                ['2015', 'The 2015 token'],
                ['2016', 'The 2016 token'],
                ['2017', 'The 2017 token'],
                ['2018', 'The 2018 token'],
                ['2019', 'The 2019 token'],
              ],
            },
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '' },
          ],
          'Give',
          (values) =>
            act('/api/world/holiday-gifts', {
              year: Number(values.year),
              serial: values.serial,
            }),
        ),
        anniversaryGifts: tool(
          'Anniversary gifts',
          "The anniversary gifts, each of its era: Mondain's Legacy's 9th (Publish 43) and 10th (Publish 47, two Heritage Tokens and a fireworks wand), Stygian Abyss's 12th (Publish 61), High Seas' 13th to 17th (Publishes 68.3, 72, 78, 83 and 86) and Time of Legends' 18th (Publish 90), 19th (Publish 94) and 20th (Publish 98.1), and Endless Journey's 21st (Publish 101, a brass orrery or a telescope), each given once to every character thirty days old entering the game while its setting (the anniversary-gifts script: off, on, or in its season) gives it. Give one to a player now, whatever its setting.",
          [
            {
              name: 'year',
              label: 'Gift',
              options: [
                ['9', 'The 9th'],
                ['10', 'The 10th'],
                ['12', 'The 12th'],
                ['13', 'The 13th'],
                ['14', 'The 14th'],
                ['15', 'The 15th'],
                ['16', 'The 16th'],
                ['17', 'The 17th'],
                ['18', 'The 18th'],
                ['19', 'The 19th'],
                ['20', 'The 20th'],
                ['21', 'The 21st'],
              ],
            },
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '' },
          ],
          'Give',
          (values) =>
            act('/api/world/anniversary-gifts', {
              year: Number(values.year),
              serial: values.serial,
            }),
        ),
        booksOfLore: tool(
          'Books of lore',
          "From Endless Journey (Publishes 109 to 111): the pages of lore of a story, which go into a Book of Lore and are read a page at a time; the game masters' events gave them, so staff do here. Give a player a story's pages, one or all, or a book.",
          [
            { name: 'serial', label: 'Player', type: 'number', min: 0, value: '' },
            {
              name: 'page',
              label: 'Page (none for every page)',
              type: 'number',
              min: 1,
              value: '',
            },
            {
              name: 'what',
              label: 'Give',
              options: [
                ['pages', 'Pages of Sherry the Mouse'],
                ['book', 'A Book of Lore'],
              ],
            },
          ],
          'Give',
          (values) =>
            act('/api/world/books-of-lore', {
              serial: values.serial,
              story: 'sherry the mouse',
              ...(values.what === 'book'
                ? { book: true }
                : values.page
                  ? { page: Number(values.page) }
                  : { all: true }),
            }),
        ),
        heritageItems: tool(
          'Heritage items',
          "From Mondain's Legacy: the Heritage Token (the 10th and 15th anniversaries' gifts), used from the pack to choose one of the sixty-seven heritage items: the 7th and 8th anniversaries' arms and treasures, the Talismans of the Fey, the Quiver of Infinity, the Ossian Grimoire and the house decorations (the heritage-items script). Give a player a token now.",
          [{ name: 'serial', label: 'Player', type: 'number', min: 0, value: '' }],
          'Give a token',
          (values) => act('/api/world/heritage-items', { serial: values.serial }),
        ),
        characterStatues: tool(
          'Character statues',
          "From Mondain's Legacy (Publish 42): the veterans' statues, a sixth year's reward, each a player's likeness on a plinth in their house. Take one down by its number: its deed, which may restore it, is left where it stood.",
          [{ name: 'id', label: 'Statue', type: 'number', min: 1, value: '' }],
          'Take it down',
          (values) =>
            act(
              '/api/world/character-statues',
              { id: values.id },
              {
                title: `Take down statue #${values.id}?`,
                text: 'The statue and its plinth go; its deed is left on the floor where it stood.',
                ok: 'Take it down',
              },
            ),
        ),
        mannequins: tool(
          'Mannequins',
          "From High Seas: the mannequins house owners place from their deeds and dress on the paperdoll. Redeed one by its serial: it goes, as its deed, into its house's moving crate with what it wore.",
          [{ name: 'serial', label: 'Mannequin serial', type: 'number', min: 1, value: '' }],
          'Redeed',
          (values) =>
            act(
              '/api/scripts/act',
              { system: 'mannequins', action: 'redeed', serial: values.serial },
              {
                title: `Redeed mannequin ${values.serial}?`,
                text: "It becomes its deed again, in its house's moving crate with what it wore.",
                ok: 'Redeed',
              },
            ),
        ),
        dishBestServedCold: tool(
          'Salis the Ophidian Cook',
          'From High Seas (Publish 69): Salis gives "A Dish Best Served Cold", the blackrock stew\'s recipe, in the Lost Lands\' temple on Felucca and Trammel. Her spawners are placed by themselves once the world is of High Seas; place or take them away here.',
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place her spawners'],
                ['remove', 'Take them away'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/dish-best-served-cold',
              { action: values.what },
              values.what === 'remove'
                ? {
                    title: "Take Salis's spawners away?",
                    text: 'She goes with them, and stays away, over restarts too, until her spawners are placed here again.',
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        honesty: tool(
          "Honesty's lost items",
          "From High Seas (Publish 72): lost items about Felucca's and Trammel's open country (as many as the honesty script's setting), to be handed to the lost and found boxes in the eight virtue towns' banks or to their owners for Honesty.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place-boxes', 'Place the lost and found boxes'],
                ['remove-boxes', 'Take the boxes away'],
                ['generate', 'Lay lost items now'],
                ['clear', 'Take the lost items away'],
              ],
            },
          ],
          'Go',
          (values) =>
            act(
              '/api/world/honesty',
              { action: values.what },
              values.what === 'clear' || values.what === 'remove-boxes'
                ? {
                    title:
                      values.what === 'clear'
                        ? 'Take the lost items away?'
                        : 'Take the lost and found boxes away?',
                    text:
                      values.what === 'clear'
                        ? 'Those lying on the ground go; those players carry are kept.'
                        : 'Lost items can no longer be handed in at the banks.',
                    ok: 'Take them away',
                  }
                : undefined,
            ),
        ),
        ritual: tool(
          'The Ritual',
          "From High Seas: Ter Mur's quests for Queen Zhah's ritual. Place the Crystal Lotus's tiles and Bexil's playground, or place Queen Oakwhisper at the spot picked on the map (Ter Mur). Its givers and the Night Terrors come with the world's spawns.",
          [
            {
              name: 'what',
              label: 'Do',
              options: [
                ['place', 'Place its puzzle'],
                ['remove', 'Take it away'],
                ['oakwhisper', 'Place Queen Oakwhisper here'],
              ],
            },
            ...spotFields().map((f) => ({ ...f, optional: true })),
          ],
          'Go',
          (values) =>
            act(
              '/api/world/the-ritual',
              values.what === 'oakwhisper'
                ? { action: 'oakwhisper', map: values.map, x: values.x, y: values.y }
                : { action: values.what },
            ),
        ),
        bulkOrders: tool(
          'Bulk order bribes',
          "From High Seas (Publish 74): the smiths and tailors (from Time of Legends every trade's vendors) players have bribed to better their bulk orders, each vendor's greed and whether the Guild has it under scrutiny. Take a vendor out from under scrutiny by its serial. A player's orders kept, and from Time of Legends their banked points and rewards owed, are on their character.",
          [
            {
              name: 'vendor',
              label: 'Vendor serial',
              type: 'number',
              min: 1,
              value: '',
            },
          ],
          'Lift the scrutiny',
          (values) =>
            act('/api/world/bulk-orders', { action: 'clear-scrutiny', vendor: values.vendor }),
        ),
        vendorSearch: tool(
          'Vendor search',
          "From High Seas (Publish 85.4): the player vendors' goods, searched as a player's Search Vendors window does. Criteria by key, comma separated, :value for one that takes a value.",
          [
            { name: 'name', label: 'Name has', value: '', optional: true },
            {
              name: 'min',
              label: 'Least price',
              type: 'number',
              min: 0,
              value: '',
              optional: true,
            },
            { name: 'max', label: 'Most price', type: 'number', min: 0, value: '', optional: true },
            { name: 'criteria', label: 'Criteria', value: '', optional: true, wide: true },
          ],
          'Search',
          async (values) => {
            const query = new URLSearchParams({ sort: 'low' });
            if (values.name) query.set('name', values.name);
            if (values.min) query.set('min', String(values.min));
            if (values.max) query.set('max', String(values.max));
            if (values.criteria) query.set('criteria', values.criteria);
            const said = forms.vendorSearch.querySelector('p.results');
            try {
              const { results, criteria } = await api(`/api/vendor-search?${query}`);
              said.textContent =
                results.length === 0
                  ? `Nothing for sale matches. Criteria: ${criteria.map((c) => c.key).join(', ')}.`
                  : results
                      .slice(0, 100)
                      .map(
                        (one) =>
                          `${one.item.name}${one.item.amount > 1 ? ` (${one.item.amount})` : ''} for ${one.price.toLocaleString('en-US')} gold, from ${one.vendor.name} (#${one.vendor.serial}) at ${one.vendor.x}, ${one.vendor.y}, ${one.facet}${one.inContainer ? ', in a container' : ''}`,
                      )
                      .join('; ');
            } catch (problem) {
              notice(problem.message, true);
            }
            return false;
          },
        ),
        vendors: tool(
          'Player vendors',
          'The vendors and barkeepers players have placed in their houses. Taking one away leaves its goods, and the gold it held for its owner, in a pack where it stood.',
          [
            {
              name: 'id',
              label: 'Vendor number',
              type: 'number',
              min: 1,
              max: 1000000000,
              value: 1,
            },
          ],
          'Take it away',
          (values) =>
            act(
              '/api/world/player-vendors',
              { remove: values.id },
              {
                title: `Take away player vendor #${values.id}?`,
                text: 'What it held is left in a pack where it stood.',
                ok: 'Take it away',
              },
            ),
        ),
        clear: tool(
          'Clear an area',
          'Removes creatures and loose items around a spot. Doors, house signs and players stay. The dashed square on the map is what would be cleared.',
          [
            ...spotFields(),
            { name: 'range', label: 'Range (tiles)', type: 'number', min: 0, max: 30, value: 5 },
          ],
          'Clear',
          (values) =>
            act('/api/world/clear', values, {
              title: 'Clear this area?',
              text: `Every creature and loose item within ${values.range} tiles of ${values.x}, ${values.y} is removed.`,
              ok: 'Clear area',
            }),
        ),
      };
      parts.toolForms = forms;
      // The spawner editor, with every choice, and the spawner at the spot picked.
      forms.spawner.append(spawnerToolExtras(forms.spawner));
      // High Seas' account and town systems say how they stand under their help, and the vendor search its results.
      for (const key of [
        'arenas',
        'fireCasino',
        'huntmaster',
        'doomTreasures',
        'honesty',
        'ritual',
        'bulkOrders',
        'seasonalEvents',
        'kotlCity',
        'sorcerersDungeon',
        'artisanFestival',
        'treasuresOfKhaldun',
        'astronomy',
        'krampusEncounter',
        'forsakenFoes',
        'aquariums',
        'jollyRoger',
        'risingTide',
        'townCryer',
        'britainCommons',
        'accountVaults',
        'seaMarket',
        'holidayGifts',
        'anniversaryGifts',
        'heritageItems',
        'booksOfLore',
        'characterStatues',
        'mannequins',
        'dishBestServedCold',
      ])
        forms[key].append(el('p', { class: 'status' }));
      forms.vendorSearch.append(el('p', { class: 'results' }), el('p', { class: 'status' }));
      // The outline on the map follows what is typed.
      for (const form of Object.values(forms)) form.addEventListener('input', drawMap);
      // World is in parts, each at an address of its own: the map with what is done at a spot,
      // the world's systems, and the lists that are whole areas of their own.
      const page = WORLD_PAGES.some(([key]) => key === state.worldPage) ? state.worldPage : 'map';
      state.worldPage = page;
      const slot = el('div', { class: 'grow3' });
      const search = searchBox('Find in this list', state.worldSearch, (text) => {
        state.worldSearch = text;
        state.spawnerShown = 50;
        redraw();
      });
      // What the page says under its title: what this part is for.
      $('lede').textContent = WORLD_LEDES[page];
      root.append(
        (parts.kinds = el('datalist', { id: 'kinds' })),
        (parts.worldNav = el('div', { class: 'world-nav' })),
        ...(page === 'map'
          ? [
              el(
                'div',
                { class: 'split stretch' },
                slot,
                card(
                  { class: 'tools-card grow1' },
                  el('div', { class: 'card-head' }, el('h2', null, 'At a spot')),
                  (parts.toolTabs = el('div', { class: 'tool-chips' })),
                  el('div', null, ...SPOT_TOOLS.map((key) => forms[key])),
                ),
              ),
            ]
          : []),
        page === 'systems'
          ? (parts.systems = card({ class: 'world-systems' }))
          : card(
              null,
              el(
                'div',
                { class: 'card-head tabbed' },
                (parts.listTabs = el('div', { class: 'grow' })),
                search,
              ),
              (parts.list = el('div')),
              (parts.foot = el('p', { class: 'card-foot' })),
            ),
      );
      if (page === 'map') {
        placeMap(slot);
        // What is done at a spot picked on the map: one of four, chosen.
        if (!SPOT_TOOLS.includes(state.worldTool)) state.worldTool = 'spawner';
        const showTool = () => {
          parts.toolTabs.replaceChildren(
            chips(
              'What to do there',
              SPOT_TOOLS.map((key) => [key, SPOT_TOOL_WORDS[key]]),
              state.worldTool,
              (key) => {
                state.worldTool = key;
                showTool();
              },
            ),
          );
          for (const key of SPOT_TOOLS) forms[key].hidden = key !== state.worldTool;
          drawMap();
        };
        showTool();
      }
      // Names for the creature fields to suggest. The Content section searches the whole list.
      api('/api/creatures/names')
        .then(({ names }) =>
          parts.kinds?.replaceChildren(...names.map((value) => el('option', { value }))),
        )
        .catch(() => undefined);
    },
    fetch: async (api) => {
      const [world, guilds, instances, encounters, schedule, currencies] = await Promise.all([
        // The systems' reports only on the part that lists them; an answer up to five seconds old will do.
        api(
          `/api/world?map=${state.mapId}${state.worldPage === 'systems' ? '' : '&systems=0'}&kept=1`,
        ),
        api('/api/guilds').catch(otherwise({ system: null, guilds: [], alliances: [] }, 403, 404)),
        api('/api/instances').catch(otherwise({ available: false, kinds: [], open: [] }, 403, 404)),
        api('/api/encounters').catch(
          otherwise({ available: false, encounters: [], fights: [] }, 403, 404),
        ),
        api('/api/schedule').catch(
          otherwise({ available: false, jobs: [], seasons: [] }, 403, 404),
        ),
        api('/api/currencies').catch(
          otherwise({ available: false, currencies: [], unlocks: [], shops: [] }, 403, 404),
        ),
      ]);
      return { world, guilds, instances, encounters, schedule, currencies };
    },
    draw({ world, guilds, instances, encounters, schedule, currencies }) {
      state.world = world;
      // How far the world's spawns have been raised, said under their tool.
      const said = parts.toolForms?.worldSpawns?.querySelector('p.muted');
      if (said && world.worldSpawns)
        said.textContent = `The game's spawners, for every map the world has and the expansions its era includes: ${world.worldSpawns.raised} of ${world.worldSpawns.open} points raised (${world.worldSpawns.points} in all). Points already raised are left as they are, so after moving to a later era this adds what the era brings.`;
      // How the champion spawns and the factions stand, said under their tools.
      const champions = parts.toolForms?.champions?.querySelector('p.muted');
      if (champions && world.champions)
        champions.textContent =
          world.champions.length === 0
            ? 'The champion spawns, with their altars and idols, for the maps the world has and its era. None is raised yet.'
            : `${world.champions.length} raised, ${world.champions.filter((one) => one.active).length} running: ${
                world.champions
                  .filter((one) => one.active)
                  .map((one) => `${one.type} (level ${one.level})`)
                  .join(', ') || 'none'
              }.`;
      // The kinds of spawn the era has, each with its champion and the era it came with, its artifacts, and the skills of its scrolls.
      if (champions && world.championTypes?.length) {
        const eraName = { sa: 'Stygian Abyss', tol: 'Time of Legends' };
        champions.append(
          el('br'),
          `Kinds this era: ${world.championTypes
            .map(
              (one) =>
                `${one.name} (${one.champion}${one.since ? `, from ${eraName[one.since] ?? one.since}` : ''}; artifacts: ${
                  [
                    ...one.artifacts.unique,
                    ...one.artifacts.shared,
                    ...one.artifacts.decorative,
                  ].join(', ') || 'none'
                })`,
            )
            .join('; ')}.`,
        );
        if (world.championScrollSkills?.length)
          champions.append(
            el('br'),
            `Scrolls of power of: ${world.championScrollSkills.join(', ')}.`,
          );
        if (world.lichPuzzle?.standing)
          champions.append(
            el('br'),
            `The Primeval Lich's lever puzzle stands${world.lichPuzzle.solvedBy ? `, solved by ${world.lichPuzzle.solvedBy}` : ', unsolved'}.`,
          );
      }
      const factions = parts.toolForms?.factions?.querySelector('p.muted');
      if (factions && world.factions)
        factions.textContent = world.factions.ended
          ? 'There are no factions from High Seas on: Publish 86 ended them, and Vice vs Virtue, which took their place, is not built yet.'
          : !world.factions.raised
            ? 'The factions on Felucca, not raised yet.'
            : `${world.factions.factions.map((one) => `${one.name}: ${one.members} members, ${one.treasury} silver`).join('; ')}. Towns: ${world.factions.towns.map((one) => `${one.name} ${one.owner ?? 'neutral'}`).join(', ')}.`;
      const decoration = parts.toolForms?.decoration?.querySelector('p.muted');
      if (decoration && world.decoration)
        decoration.textContent = `The game's decoration, for every map the world has and the expansions its era includes: ${world.decoration.placed} things placed, of ${world.decoration.open} for this world (${world.decoration.pieces} in all). What already stands is left, so after moving to a later era this adds what the era brings.`;
      const questsSaid = parts.toolForms?.quests?.querySelector('p.muted');
      if (questsSaid && world.quests) {
        const on = world.quests.players.length;
        questsSaid.textContent = `The people and fittings of the quests that the decoration does not place. Uzeraan's Turmoil: ${world.haven?.raised ? 'placed' : 'not placed'}; Dark Tides: ${world.darkTides?.raised ? 'placed' : 'not placed'}${world.haochi ? `; Haochi's Trials: ${world.haochi.raised ? 'placed' : 'not placed'} (${world.haochi.people} of its people stand)` : ''}${world.emino ? `; Emino's Undertaking: ${world.emino.raised ? 'placed' : 'not placed'} (${world.emino.people} of its people stand)` : ''}${world.humility ? `; the Cloak of Humility: ${world.humility.raised ? 'placed' : 'not placed'} (${world.humility.people} of its people stand${world.humility.on.length > 0 ? `; on its last step: ${world.humility.on.map((p) => p.name).join(', ')}` : ''})` : ''}. ${on === 0 ? 'Nobody in the game is on a quest.' : `On a quest now: ${world.quests.players.map((p) => `${p.name} (${p.quest})`).join(', ')}.`}${mlQuestsSaid(world.mlQuests)}${newHavenSaid(world.newHaven)}${heritageSaid(world.heritage)}`;
      }
      const doom = parts.toolForms?.doom?.querySelector('p.muted');
      // The criers' news, each piece by its number, and the camps standing.
      const news = parts.toolForms?.news?.querySelector('p.muted');
      if (news && world.news)
        news.textContent =
          world.news.length === 0
            ? 'The criers have no news. Lines are split at each |.'
            : `${world.news.map((one) => `#${one.id}${one.town ? ` (${one.town})` : ''}: ${one.lines.join(' / ')}, until ${new Date(one.expires).toLocaleString()}`).join('; ')}. Lines are split at each |.`;
      if (said && world.camps)
        said.textContent += ` ${world.camps.length} camps standing, ${world.camps.filter((one) => one.prisoner).length} with a prisoner still in chains.`;
      // The dungeons' treasure chests, and the fields' crops, which are listed with the spawners.
      if (said && world.treasureChests)
        said.textContent += ` ${world.treasureChests.standing} treasure chests standing at ${world.treasureChests.points} points, ${world.treasureChests.opened} of them opened and going.`;
      const fields = (world.itemSpawners ?? []).filter((one) =>
        String(one.id).startsWith('crops:'),
      );
      if (said && fields.length > 0)
        said.textContent += ` ${fields.length} fields of crops, ${fields.reduce((sum, one) => sum + one.standing, 0)} plants growing.`;
      // The player vendors, each by its number.
      const vendors = parts.toolForms?.vendors?.querySelector('p.muted');
      if (vendors && world.playerVendors)
        vendors.textContent =
          world.playerVendors.length === 0
            ? 'No player has placed a vendor or a barkeeper.'
            : world.playerVendors
                .map(
                  (one) =>
                    `#${one.id} ${one.name} (${one.kind === 'vendor' ? `${one.shop}, ${one.goods} goods, ${one.held} gold held${one.rented ? ', rented' : ''}${one.commission ? ', on commission' : ''}${one.unpaidSince ? `, unpaid since ${new Date(one.unpaidSince).toLocaleString()} (it leaves an hour after)` : ''}` : (one.title ?? 'no title')}), ${one.ownerName ?? one.owner}'s, at ${one.x}, ${one.y}`,
                )
                .join('; ');
      const tokuno = parts.toolForms?.tokuno?.querySelector('p.muted');
      const treasure = parts.toolForms?.treasure?.querySelector('p.muted');
      if (treasure && world.treasureMaps) {
        const t = world.treasureMaps;
        treasure.textContent = `${t.forgotten ? "Publish 105's treasure hunting (Endless Journey): five levels, Stash to Trove, each map leading to a profession's treasure, its chest of a quality by Cartography, trapped for Remove Trap to take apart." : t.revamped ? "Publish 67's treasure hunting (Stygian Abyss): maps for every facet open, to spots chosen afresh." : 'Treasure hunting before Stygian Abyss: maps for Felucca and Trammel, to the fixed spots.'} Levels: ${(t.levels ?? []).join(', ')}. Maps are for: ${t.facets
          .filter((f) => f.open)
          .map((f) => f.name)
          .join(
            ', ',
          )}${t.eodon ? ', and the Valley of Eodon' : ''}. ${t.chests === 1 ? 'One dug-up chest stands' : `${t.chests} dug-up chests stand`}.${t.forgotten ? ` ${(t.disarming ?? []).length === 0 ? 'Nobody is taking a trap apart' : (t.disarming ?? []).map((d) => `${d.by} is taking apart a level ${d.level} chest's trap`).join('; ')}; ${t.ancientGuardians ?? 0} Ancient Chest Guardians are up. The Collector of Oddities sells the trap training kits at ${(t.kitPrice ?? 0).toLocaleString()} gold.` : ''}`;
      }
      if (tokuno && world.tokunoTreasures) {
        const t = world.tokunoTreasures;
        tokuno.textContent = `Tokuno's creatures ${t.drops ? 'give' : 'do not give'} treasures (the treasures-of-tokuno script's setting). Ihara Soko ${t.ihara ? 'stands in Zento' : 'is not in the world: he comes with the world spawns'}; his blockers are ${t.placed ? `placed (${t.blockers})` : 'not placed'}. ${t.players.length === 0 ? 'Nobody in the game has points or treasures handed in.' : t.players.map((p) => `${p.name}: ${p.points} points, ${p.turnIns} handed in`).join('; ')}.`;
      }
      const stealablesSaid = parts.toolForms?.stealables?.querySelector('p.muted');
      if (stealablesSaid && world.stealableArtifacts)
        stealablesSaid.textContent =
          world.stealableArtifacts
            .map(
              (one) =>
                `${one.name}: ${one.placed ? `${one.standing} of ${one.total} standing` : 'not placed'}`,
            )
            .join('; ') + '.';
      if (doom && world.doom) {
        const stealables =
          (world.stealableArtifacts ?? []).find((one) => one.key === 'doom')?.items ?? [];
        const rework = world.doomRework;
        doom.textContent = [
          world.doom.raised
            ? `Raised: the Gauntlet's room ${world.doom.room} is being fought, ${world.doom.bosses} of its bosses standing; ${stealables.filter((one) => one.standing).length} of its ${stealables.length} stealables stand.`
            : 'Doom on Malas, from Age of Shadows. Not raised yet.',
          rework?.active
            ? `Publish 96's rework: ${
                Object.entries(rework.given)
                  .map(([what, n]) => `${n} ${what}`)
                  .join(', ') || 'no rewards given yet'
              }; ${rework.blood} blood of the Dark Father given; Vrulkax ${rework.vrulkax.standing ? `stands at ${rework.vrulkax.at.x}, ${rework.vrulkax.at.y}` : 'is not placed'}, ${rework.converted} converted.`
            : '',
        ]
          .filter(Boolean)
          .join(' ');
      }
      // Stygian Abyss's instanced lairs: a line for each, and how each of its copies stands.
      const lairsSaid = parts.toolForms?.saPeerless?.querySelector('p.muted');
      if (lairsSaid && world.saPeerless) {
        const raisedLairs = world.saPeerless.filter((one) => one.raised);
        const copyLine = (copy) =>
          `${copy.index + 1}: ${copy.state}${copy.state === 'available' ? '' : `, ${copy.fighters} of a party of ${copy.party} in`}${copy.boss ? `, its master at ${copy.boss.hits.toLocaleString()} of ${copy.boss.hitsMax.toLocaleString()}` : ''}${copy.minutesLeft !== null ? `, ${copy.minutesLeft} minutes left` : ''}`;
        lairsSaid.replaceChildren(
          el(
            'span',
            null,
            raisedLairs.length === 0
              ? "Stygian Abyss's instanced lairs, on Ter Mur. Not raised yet."
              : `${raisedLairs.length} of ${world.saPeerless.length} lairs raised.`,
          ),
          ...raisedLairs.map((one) =>
            el(
              'span',
              { style: 'display:block' },
              `${one.name}: ${one.keysLaid} of 4 keys laid${one.summoner ? ` by ${one.summoner}` : ''}, ${one.queued} parties queued; ${one.copies.map(copyLine).join('; ')}.`,
            ),
          ),
        );
      }
      // The peerless altars: a line for each, how its encounter stands.
      const peerlessSaid = parts.toolForms?.peerless?.querySelector('p.muted');
      if (peerlessSaid && world.peerless) {
        const raisedOnes = world.peerless.filter((one) => one.raised);
        peerlessSaid.replaceChildren(
          el(
            'span',
            null,
            raisedOnes.length === 0
              ? "Mondain's Legacy's six dungeon masters and their altars. Not raised yet."
              : `${raisedOnes.length} of ${world.peerless.length} altars raised.`,
          ),
          ...raisedOnes.map((one) =>
            el(
              'span',
              { style: 'display:block' },
              `${one.name} (${facetName(one.map)}, ${one.id}): ${
                one.state === 'idle'
                  ? 'waiting for an offering'
                  : one.state === 'offering'
                    ? `${one.owner}'s offering, ${one.offered} of ${one.keysWanted} keys in`
                    : one.state === 'awake'
                      ? `awake, ${one.owner ? `${one.owner}'s, ` : ''}${one.boss ? `its master at ${one.boss.hits.toLocaleString()} of ${one.boss.hitsMax.toLocaleString()} hit points, ` : ''}${one.fighters} fighters, ${one.minutesLeft} minutes left, ${one.masterKeys} master keys out`
                      : `slain, ${one.fighters} fighters still in its room for ${one.minutesLeft} minutes`
              }.`,
            ),
          ),
        );
      }
      // The Community Collections: each on each facet, its tier and points.
      const collectionsSaid = parts.toolForms?.collections?.querySelector('p.muted');
      if (collectionsSaid) {
        const c = world.collections;
        const facet = ['Felucca', 'Trammel'];
        collectionsSaid.textContent = !c
          ? "The Community Collections come with Mondain's Legacy (or the collections script is switched off)."
          : `${c.publicDonations ? 'Open to donations' : 'Shut to all but staff'}${c.decays ? '' : ', losing no points by the day'}. ${c.collections
              .map(
                (one) =>
                  `${one.title} (${facet[one.map] ?? one.map}): tier ${one.tier} of ${one.maxTier}, ${one.points.toLocaleString()} points${one.toNextTier > 0 ? `, ${one.toNextTier.toLocaleString()} to the next` : ''}${one.standing ? '' : `, its ${one.keeper} not standing`}`,
              )
              .join('; ')}. Sam ${c.samPlaced ? 'is placed' : 'is not placed'}.`;
      }
      // Mondain's Legacy's dungeons: each open or shut, and its ways in.
      // The loyalty cities: their governments and elections.
      const citiesSaid = parts.toolForms?.cityLoyalty?.querySelector('p.muted');
      if (citiesSaid) {
        const c = world.cityLoyalty;
        if (!c) citiesSaid.textContent = 'City Loyalty comes with High Seas.';
        else
          citiesSaid.replaceChildren(
            el(
              'span',
              { style: 'display:block' },
              `${c.placed ? 'Their stones and people stand' : 'Their stones and people are not placed'} (${c.facet === 1 ? 'Trammel' : 'Felucca'}). Elections begin in months ${c.electionMonths.join(', ') || 'none'}; the next ${c.nextElection ? when(c.nextElection) : 'is not set'}. ${c.trades?.orders?.length ?? 0} trade orders are being carried.`,
            ),
            ...c.cities.map((one) =>
              el(
                'span',
                { style: 'display:block' },
                `${one.name}: governor ${one.governor?.name ?? (one.pending ? 'awaiting the King' : 'none')}${one.elect ? `, elect ${one.elect.name}` : ''} (term ${one.term}); treasury ${one.treasury.toLocaleString()}; ${one.deal ? `trade deal with the ${one.deal.deal}` : 'no trade deal'}; ${one.trades} orders delivered; ${one.citizens} citizens${one.announcement ? `; crying "${one.announcement}"` : ''}${one.election ? `; election ${one.election.stage}: ${one.election.candidates.map((x) => `${x.name} (${x.endorsements} endorsements, ${x.votes} votes)`).join(', ') || 'no candidates'}` : ''}`,
              ),
            ),
          );
      }
      // Clean Up Britannia: its officers, barrels waiting and stewards.
      const cleanupSaid = parts.toolForms?.cleanup?.querySelector('p.muted');
      if (cleanupSaid) {
        const c = world.cleanup;
        if (!c) cleanupSaid.textContent = 'Clean Up Britannia comes with High Seas.';
        else
          cleanupSaid.textContent = `Officers ${c.officersOn ? 'stand in the towns' : 'are switched off'}: ${(
            c.towns ?? []
          )
            .map(
              (one) =>
                `${one.town} (${one.map === 0 ? 'Felucca' : one.map === 1 ? 'Trammel' : 'Ter Mur'}) ${one.placed ? 'placed' : 'not placed'}`,
            )
            .join(', ')}. Barrels waiting: ${
            (c.barrels ?? [])
              .map((one) => `${one.serial} (${one.items} things, ${one.points} points)`)
              .join(', ') || 'none'
          }. Stewards: ${(c.stewards ?? []).map((one) => `${one.name} of ${one.ownerName ?? one.owner}${one.keyword ? `, keyword "${one.keyword}"` : ''}`).join('; ') || 'none'}. Players in the game with points: ${
            (c.players ?? []).map((one) => `${one.name} ${one.points}`).join(', ') || 'none'
          }.${
            c.exchange?.era
              ? ` The exchange stone ${c.exchange.stone ? `stands at ${c.exchange.stone.x}, ${c.exchange.stone.y}` : 'is not placed'}; accounts holding points in it: ${(c.exchange.accounts ?? []).map((one) => `${one.account} ${one.points}`).join(', ') || 'none'}.`
              : ''
          }`;
      }
      // Vice vs Virtue: its battle, members and Silver Traders.
      const vvvSaid = parts.toolForms?.vvv?.querySelector('p.muted');
      if (vvvSaid) {
        const v = world.vvv;
        if (!v)
          vvvSaid.textContent = 'Vice vs Virtue comes with High Seas; before it, the factions.';
        else {
          const b = v.battle;
          vvvSaid.textContent = `${v.members} members, ${v.participants} participants (non-members who attacked a member, open to attack for two hours after they last fought or until a member kills them); ${v.traders} Silver Traders placed. ${
            b
              ? `A battle in ${b.city}, ending ${new Date(b.endsAt).toLocaleTimeString()}: ${
                  b.sides
                    .map((t) => `${t.name} ${t.score} (${t.silver} silver, ${t.players} fighting)`)
                    .join(', ') || 'no sides yet'
                }; ${b.altar >= 0 ? `altar ${b.altar + 1} lit` : 'no altar lit'}; the sigil ${b.sigil ?? 'not out'}; ${b.traps} traps, ${b.turrets} turrets.${b.messages.length ? ` Last: ${b.messages.join(' ')}` : ''}`
              : v.cooldownEnds
                ? `No battle: the next may begin at ${new Date(v.cooldownEnds).toLocaleTimeString()}.`
                : 'No battle is being fought.'
          } Set aside: ${v.exempt.join(', ') || 'none'}. Best: ${
            v.top.map((one) => `${one.name} ${one.score}`).join(', ') || 'nobody yet'
          }.`;
        }
      }
      // New Magincia: the lottery's plots and the bazaar's stalls.
      const maginciaSaid = parts.toolForms?.magincia?.querySelector('p.muted');
      if (maginciaSaid) {
        const m = world.newMagincia;
        if (!m) maginciaSaid.textContent = 'New Magincia comes with High Seas.';
        else {
          const plots = m.lottery?.plots ?? [];
          const count = (state) => plots.filter((one) => one.state === state).length;
          const stalls = m.bazaar?.stalls ?? [];
          maginciaSaid.replaceChildren(
            el(
              'span',
              { style: 'display:block' },
              `The map files have ${m.lottery?.map === 'new magincia' ? 'New Magincia' : m.lottery?.map === 'old magincia' ? 'Magincia as it was before it fell' : 'neither town (or none)'}. Plots: ${count('lottery')} in lottery, ${count('won')} won and waiting to be claimed, ${count('leased')} leased, ${count('free')} let go, ${count('ended')} ended with nothing won; ${m.lottery?.gardeners ?? 0} gardeners stand; ${m.lottery?.messages ?? 0} characters have messages waiting.`,
            ),
            el(
              'span',
              { style: 'display:block' },
              plots
                .filter((one) => one.state !== 'free')
                .map(
                  (one) =>
                    `${one.facet} ${one.plot}${one.north ? ' (north)' : ''}: ${one.state === 'lottery' ? `${one.tickets} tickets by ${one.entrants}, drawn ${when(one.endsAt)}` : one.state === 'ended' ? 'ended' : `won by ${one.winner}, until ${when(one.expiresAt)}`}`,
                )
                .join('; ') || 'Every plot is let go.',
            ),
            el(
              'span',
              { style: 'display:block' },
              `The bazaar: ${stalls.filter((one) => one.owner).length} of ${stalls.length} stalls leased; ${m.bazaar?.nextAvailable ?? 0} bids for the next stall free; ${m.bazaar?.stored ?? 0} former renters' goods in the warehouse. ${stalls
                .filter((one) => one.owner || one.bids > 0)
                .map(
                  (one) =>
                    `${one.facet} ${one.stall}${one.owner ? `: ${one.owner}${one.shop ? `'s ${one.shop}` : ''}${one.broker ? ` (${one.broker} broker, ${one.balance}gp, ${one.stock} in stock)` : ''}` : ''}${one.bids > 0 ? `, ${one.bids} bids, top ${one.topBid}gp` : ''}, auction within ${one.endsInHours} hours`,
                )
                .join('; ')}`,
            ),
          );
        }
      }
      // Ter Mur's places: the shrine, the tomb and the mini-champions, each placed or not, and how each stands.
      const terMurSaid = parts.toolForms?.terMur?.querySelector('p.muted');
      if (terMurSaid) {
        const t = world.terMur;
        if (!t) terMurSaid.textContent = "Ter Mur's places come with Stygian Abyss.";
        else {
          const champs = t.miniChamps?.champs ?? [];
          terMurSaid.replaceChildren(
            el(
              'span',
              { style: 'display:block' },
              `The Shrine of Singularity: ${t.shrine?.placed ? 'placed' : 'not placed'}${t.shrine?.done?.length ? `; in the game and through the Sacred Quest: ${t.shrine.done.map((p) => p.name).join(', ')}` : ''}.`,
            ),
            el(
              'span',
              { style: 'display:block' },
              t.tombOfKings?.placed
                ? `The Tomb of Kings: placed; ${t.tombOfKings.chambersOpen} chambers open, ${t.tombOfKings.chamberCreatures} awake in them; the Flame of Order ${t.tombOfKings.orderOut ? 'out' : 'burning'}, of Chaos ${t.tombOfKings.chaosOut ? 'out' : 'burning'}; the Arisen ${t.tombOfKings.arisen ? `walk (${t.tombOfKings.arisenOut} out)` : 'sleep until midnight'}.`
                : 'The Tomb of Kings: not placed.',
            ),
            el(
              'span',
              { style: 'display:block' },
              `Niporailem the Thief: ${t.niporailem?.about ? `in the Tomb of Kings (${t.niporailem.hits} of ${t.niporailem.hitsMax} hits, ${t.niporailem.spectralArmour} spectral armour called up)` : 'not about'}; his thrown gold still gold: ${t.niporailem?.goldPiles ?? 0}.`,
            ),
            el(
              'span',
              { style: 'display:block' },
              t.sutek?.placed
                ? `Sutek's workshop: placed; Sutek ${t.sutek.sutek ? 'there' : 'gone (back within a minute)'}; ${t.sutek.ingredients} things on his tables; working his recipe now: ${t.sutek.working}.`
                : "Sutek's workshop: not placed.",
            ),
            el(
              'span',
              { style: 'display:block' },
              t.miniChamps?.placed
                ? `The Abyss's mini-champions: ${champs
                    .map(
                      (one) =>
                        `${one.name} ${one.resting ? 'resting' : `wave ${one.level} of ${one.levels} (${one.wave.map((w) => `${w.kind} ${w.slain}/${w.wanted}`).join(', ')})`}`,
                    )
                    .join('; ')}.`
                : "The Abyss's mini-champions: not placed.",
            ),
            el(
              'span',
              { style: 'display:block' },
              t.underworld?.placed
                ? `The Underworld: placed; Navrey ${t.underworld.navrey.alive ? 'in her lair' : t.underworld.navrey.back ? `back at ${when(t.underworld.navrey.back)}` : 'gone'} (ruins ${t.underworld.navrey.pillars.map((p) => `${p.seconds}s ${p.state}`).join(', ')}${t.underworld.navrey.raining ? ', the roof coming down' : ''}); Flint's things ${t.underworld.kept.filter((k) => k.lying).length} of ${t.underworld.kept.length} lying; goblin traps ${t.underworld.traps.filter((k) => k.armed).length} of ${t.underworld.traps.length} armed; experimental gems at work ${t.underworld.gems.length}; waiting a day: ${t.underworld.waiting.mazePuzzle} at the maze's puzzle box, ${t.underworld.waiting.experimentalRoom} at the Experimental Room.`
                : 'The Underworld: not placed.',
            ),
            el(
              'span',
              { style: 'display:block' },
              t.quests?.givers
                ? `Farmer Nash's weeds: ${t.quests.givers.weeds.sown ? `${t.quests.givers.weeds.standing} standing, ${t.quests.givers.weeds.growing} growing back` : 'not sown yet (his quest sows them)'}; Laifem's customers in the game: ${t.quests.givers.laifemCustomers}; pets fed a treat or essence: ${(t.quests.fed ?? []).length}.`
                : '',
            ),
            el(
              'span',
              { style: 'display:block' },
              t.battleChickens
                ? `Battle chickens: ${t.battleChickens.eggsGrowing} egg${t.battleChickens.eggsGrowing === 1 ? '' : 's'} growing in incubators; ${t.battleChickens.coops.length} chicken coop${t.battleChickens.coops.length === 1 ? '' : 's'} keeping ${t.battleChickens.coops.reduce((n, c) => n + c.chickens.length, 0)} chicken${t.battleChickens.coops.reduce((n, c) => n + c.chickens.length, 0) === 1 ? '' : 's'}${t.battleChickens.coops.length ? ` (${t.battleChickens.coops.map((c) => `${c.x}, ${c.y}: ${c.chickens.map((k) => k.name).join(', ') || 'empty'}`).join('; ')})` : ''}.`
                : '',
            ),
          );
        }
      }
      // Time of Legends' Shadowguard: each instance in use, and the queue.
      const shadowguard = parts.toolForms?.shadowguard?.querySelector('p.muted');
      if (shadowguard) {
        const v = world.shadowguard;
        const busy = v ? v.instances.filter((one) => one.encounter) : [];
        const line = (one) =>
          `${one.index}: the ${one.encounter.type}, ${one.encounter.phase}, led by ${one.encounter.leader}, ${one.encounter.inside} inside${one.encounter.secondsLeft !== null ? `, ${Math.ceil(one.encounter.secondsLeft / 60)} minutes left` : ''}; ${one.encounter.detail}`;
        shadowguard.textContent = !v
          ? 'Shadowguard is from Time of Legends (or the shadowguard script is switched off).'
          : `${v.raised ? 'Raised.' : 'Not raised yet.'} ${busy.length === 0 ? 'No encounter under way.' : `${busy.map(line).join('. ')}.`} ${v.queue.length === 0 ? 'Nobody queued.' : `Queued: ${v.queue.map((one) => `${one.leader} (${one.type}${one.held ? `, instance ${one.held} held for them` : ''})`).join(', ')}.`} Bested ${v.bested}, failed ${v.expired}, artifacts given ${v.artifacts}.`;
      }
      const eodon = parts.toolForms?.eodon?.querySelector('p.muted');
      if (eodon) {
        const v = world.eodon;
        eodon.textContent = !v
          ? 'The Valley of Eodon is from Time of Legends (or the eodon script is switched off).'
          : `Macaw nests: ${v.nests.placed} of ${v.nests.spots} laid${v.nests.bare ? `, ${v.nests.bare} bare of their foil sheet for now` : ''}. Given so far: ${v.drops.recipes} recipe scroll${v.drops.recipes === 1 ? '' : 's'} and ${v.drops.armour} piece${v.drops.armour === 1 ? '' : 's'} of armour.${
              // Animal training (Publish 97): the pets in training in the world.
              world.petTraining
                ? ` Pets in animal training: ${
                    world.petTraining.pets.length === 0
                      ? 'none'
                      : world.petTraining.pets
                          .map(
                            (one) =>
                              `${one.name} (${one.progress}%, ${one.points} points, ${one.slots} of ${one.max} slots${one.powerHour ? ', Power Hour' : ''})`,
                          )
                          .join(', ')
                  }.`
                : ''
            }`;
      }
      const valleyOfOne = parts.toolForms?.valleyOfOne?.querySelector('p.muted');
      if (valleyOfOne) {
        const v = world.valleyOfOne;
        const tribes = world.eodonTribes;
        const foe = world.timeForLegends;
        valleyOfOne.textContent = !v
          ? 'The Valley of One is from Time of Legends (or the valley-of-one script is switched off).'
          : `Nests: ${v.nests.placed} of ${v.nests.wanted} laid (${v.nests.busy} fought over, ${v.nests.resting} resting). Enclosures: ${v.enclosures.placed} of ${v.enclosures.wanted}; ${v.cubs.freed} cub${v.cubs.freed === 1 ? '' : 's'} on the way home. The lava ${v.lava.stage > 0 ? `flows (stage ${v.lava.stage})` : 'rests'}. Rescued so far: ${v.rescued.hatchlings} hatchlings, ${v.rescued.cubs} cubs, ${v.rescued.lavaRocks} lava rocks.${tribes ? ` Tribesmen in the world: ${tribes.tribes.map((one) => `${one} ${tribes.people[one].warriors + tribes.people[one].shamans + tribes.people[one].chieftains}`).join(', ')}.` : ''}${foe ? ` Hawkwind's foe of the day: ${foe.foe}, for ${Math.ceil(foe.secondsLeft / 3600)} more hours.` : ''}`;
      }
      const myrmidexThreat = parts.toolForms?.myrmidexThreat?.querySelector('p.muted');
      if (myrmidexThreat) {
        const v = world.myrmidexThreat;
        const waves = (list) =>
          list.length === 0
            ? 'no wave'
            : list.map((one) => `${one.alive} of ${one.of}`).join(' and ');
        myrmidexThreat.textContent = !v
          ? 'The Myrmidex Threat is from Time of Legends (or the myrmidex-threat script is switched off).'
          : `${v.placed ? 'Laid' : 'Not laid'}. Pledged in the game: ${v.pledged.eodonians} to the Eodonians, ${v.pledged.myrmidex} to the Myrmidex. The pits: the battle ${v.battle.active ? 'on' : 'off'}, ${v.battle.players} player${v.battle.players === 1 ? '' : 's'} in them; the Myrmidex ${waves(v.battle.waves.myrmidex)}, the Eodonians ${waves(v.battle.waves.eodonians)}; victories ${v.battle.victories.myrmidex} to the Myrmidex, ${v.battle.victories.eodonians} to the Eodonians. The antechamber: ${v.chambers.lit} of ${v.chambers.of} chambers lit, Zipactriotl ${v.chambers.awake ? `awake (${v.chambers.zipactriotl} hit points), ${v.chambers.generators.standing} generators standing` : 'asleep'}${v.chambers.darkIn !== null ? `, dark in ${Math.ceil(v.chambers.darkIn / 60)} minutes` : ''}. The Queen ${v.queen.alive ? 'stands' : 'is fallen'}. Myrmidex hills: ${v.hills.map((one) => `${one.village} ${one.standing}`).join(', ')}.`;
      }
      const rewardAddons = parts.toolForms?.rewardAddons?.querySelector('p.muted');
      if (rewardAddons) {
        const v = world.rewardAddons;
        rewardAddons.textContent = !v
          ? "The veterans' house add-ons are from Mondain's Legacy (or the reward-addons script is switched off)."
          : v.placed.length === 0
            ? `None is placed; ${v.braziers} brazier${v.braziers === 1 ? '' : 's'} burn.`
            : `${v.placed
                .map(
                  (one) =>
                    `${one.serial} ${one.deed.replace(/ deed$/, '')} at ${one.x}, ${one.y} (${facetName(one.map)})${one.held !== null ? `, ${one.held} of ${one.most}` : ''}${one.charges !== null ? `, ${one.charges} charges${one.on === false ? ' (off)' : ''}` : ''}${one.maps !== null ? `, ${one.maps} maps` : ''}`,
                )
                .join('; ')}. ${v.braziers} brazier${v.braziers === 1 ? '' : 's'} burn.`;
      }
      const auctionSafes = parts.toolForms?.auctionSafes?.querySelector('p.muted');
      if (auctionSafes) {
        const list = world.auctionSafes?.safes;
        auctionSafes.textContent = !list
          ? 'Auction safes are from Time of Legends (or the auction-safe script is switched off).'
          : list.length === 0
            ? 'No auction safe is placed.'
            : list
                .map((one) => {
                  const a = one.auction;
                  const state = a.winner
                    ? `won for ${goldWords(a.winner.price)}, to be claimed by ${new Date(a.winner.until).toLocaleString()}`
                    : a.startedAt
                      ? `running until ${new Date(a.endsAt).toLocaleString()}, the current bid ${goldWords(a.current)}${a.highest ? '' : ' (no bids)'}`
                      : a.item
                        ? 'an item on show, not running'
                        : 'empty';
                  return `${one.serial} at ${one.x}, ${one.y} (${facetName(one.map)}): ${state}.`;
                })
                .join(' ');
      }
      const contestHouses = parts.toolForms?.contestHouses?.querySelector('p.muted');
      if (contestHouses) {
        const designs = world.contestHouses?.designs;
        const sites = world.houseCollapse?.sites ?? [];
        contestHouses.textContent = !designs
          ? "The contest houses and the fallen houses' barrels are from Endless Journey."
          : `${designs.filter((one) => one.known).length} of the ${designs.length} designs are in the client files${
              designs.some((one) => !one.known)
                ? ` (missing: ${designs
                    .filter((one) => !one.known)
                    .map((one) => one.name)
                    .join(', ')})`
                : ''
            }; ${designs.reduce((sum, one) => sum + one.standing, 0)} stand. ${sites.length === 0 ? 'No fallen house is fenced or has barrels.' : sites.map((one) => `Site ${one.id}, ${one.name} at ${one.x}, ${one.y} (${facetName(one.map)}): ${one.fencedUntil ? `fenced until ${new Date(one.fencedUntil).toLocaleString()}` : 'open'}, ${one.barrels} barrel${one.barrels === 1 ? '' : 's'} (${one.packed} packed, ${one.deleted} deleted).`).join(' ')}`;
      }
      const npcShips = parts.toolForms?.npcShips?.querySelector('p.muted');
      if (npcShips) {
        const n = world.npcShips;
        npcShips.textContent = !n
          ? 'Pirates and merchants sail from High Seas (or the npc-ships script is switched off).'
          : `${n.sail ? 'They sail.' : 'Not put out (the setting is off).'} At sea: ${n.ships.filter((one) => one.sort === 'pirate').length} pirate and ${n.ships.filter((one) => one.sort === 'merchant').length} merchant ship${n.ships.length === 1 ? '' : 's'}. On the bounty board${n.boards === 1 ? '' : 's'} (${n.boards} placed): ${n.bounties.length === 0 ? 'nobody' : n.bounties.map((one) => `${one.bounty.toLocaleString()} gold`).join(', ')}. Bounty hunters: ${n.hunts.length === 0 ? 'none' : n.hunts.map((one) => `${one.hunterName ?? one.hunter}${one.captive ? ' (a captive aboard)' : ''}`).join(', ')}.`;
      }
      // High Seas' account and town systems, each said under its tool.
      {
        const status = (key, text) => {
          const p = parts.toolForms?.[key]?.querySelector('p.status');
          if (p) p.textContent = text;
        };
        const off = (what, script) =>
          `${what} from High Seas (or the ${script} script is switched off).`;
        const a = world.arenas;
        status(
          'arenas',
          !a
            ? off('The arenas are', 'arenas')
            : a.arenas
                .map(
                  (one) =>
                    `${one.name}: ${!one.open ? 'its facet is not open' : one.raised ? `raised${one.manager ? '' : ', its manager not standing'}${one.duel ? `, a ${one.duel.rules.mode} duel ${one.duel.stage} (${one.duel.teams.map((team) => team.map((p) => p.name).join(', ')).join(' against ')})` : ''}${one.pending.length + one.booked.length > 0 ? `, ${one.pending.length + one.booked.length} waiting` : ''}${one.rankings.survival.length + one.rankings.team.length > 0 ? `, led by ${[...one.rankings.survival.slice(0, 1).map((r) => `${r.name} ${r.rating} (survival)`), ...one.rankings.team.slice(0, 1).map((r) => `${r.name} ${r.rating} (team)`)].join(' and ')}` : ''}` : 'not raised'}`,
                )
                .join('; ') + '.',
        );
        const f = world.fireCasino;
        status(
          'fireCasino',
          !f
            ? off("Fortune's Fire Casino is", 'fire-casino')
            : `${f.placed ? `Placed: ${f.cashiers} cashiers, ${f.dealers.length} dealers, ${f.waitresses} drinks girls.` : f.open ? 'Not placed.' : 'Trammel is not open.'} Chips sold ${f.ledger.sold.toLocaleString('en-US')}, cashed ${f.ledger.cashed.toLocaleString('en-US')}; ${Object.entries(
                f.ledger.games,
              )
                .map(([game, g]) => `${game} ${g.played} played, ${g.bet} bet, ${g.paid} paid`)
                .join(
                  '; ',
                )}. ${f.players.length === 0 ? 'Nobody in the game holds chips.' : `Holding chips: ${f.players.map((p) => `${p.name} ${p.chips}`).join(', ')}.`}`,
        );
        const h = world.huntmaster;
        status(
          'huntmaster',
          !h
            ? off("The Huntmaster's Challenge is", 'huntmaster')
            : `${h.placed.huntmasters > 0 ? `Placed (${h.placed.things} things, ${h.standing} displays standing).` : 'Not placed.'} ${h.leaders.length} species hunted, ${(h.rewards ?? []).length} rewards to be had. ${h.month}: ${
                h.leaders.filter((one) => one.entries.length > 0).length === 0
                  ? 'no kill handed in yet'
                  : h.leaders
                      .filter((one) => one.entries.length > 0)
                      .map(
                        (one) =>
                          `${one.species} ${one.entries.map((e) => `${e.name} ${e.measurement}`).join(' and ')}`,
                      )
                      .join(', ')
              }. ${h.permits} permits out. ${h.unclaimed.length === 0 ? 'No points unspent.' : `Points to spend: ${h.unclaimed.map((p) => `${p.name} ${p.points}`).join(', ')}.`}`,
        );
        const d = world.treasuresOfDoom;
        status(
          'doomTreasures',
          !d
            ? off('The Treasures of Doom are', 'treasures-of-doom')
            : `The setting is ${d.setting} (in season ${d.season.from} to ${d.season.to}): ${d.running ? 'running' : 'not running'}, ${d.placed ? `placed (Carey ${d.carey ? 'stands' : 'is not standing'}, Elizabeth ${d.elizabeth ? 'stands' : 'is not standing'}, Owain ${d.owain ? 'stands' : 'is not standing'}), ${d.vases.length} clay vases lying${d.nextVase ? `, another at ${new Date(d.nextVase).toLocaleTimeString()}` : ''}` : 'not placed'}. ${d.players.length === 0 ? 'Nobody in the game has points.' : d.players.map((p) => `${p.name} ${p.points} points`).join(', ')}.`,
        );
        const events = world.seasonalEvents;
        status(
          'seasonalEvents',
          !events
            ? off('The seasonal events are', 'seasonal-events')
            : events
                .map(
                  (one) =>
                    `${one.name} (${one.publish}): ${one.ofEra ? `${one.mode}, ${one.running ? 'running' : 'not running'}` : 'not of this era'}${one.next ? `, its season from ${new Date(one.next.start).toLocaleDateString()} for ${one.season.days} days` : ''}`,
                )
                .join('. ') + '.',
        );
        const k = world.kotlCity;
        const ka = world.kotlAutomatons;
        status(
          'kotlCity',
          !k
            ? off('Kotl City is', 'kotl-city')
            : `The setting is ${k.setting} (in season from ${k.season.starts} for ${k.season.days} days): ${k.running ? 'running' : 'not running'}. ${k.placed ? `Placed; Hal ${k.hal ? 'stands' : 'is not standing'}; the circuit ${k.circuit.thrown} of ${k.circuit.order.length} thrown${k.circuit.unsealedUntil ? `, the Time Room open until ${new Date(k.circuit.unsealedUntil).toLocaleTimeString()}` : ''}; the Wheels ${k.wheels.turning ? `turning until ${new Date(k.wheels.until).toLocaleTimeString()}` : 'still'}; ${k.stations.powered} of ${k.stations.of} stations powered; the simulation ${k.simulation.active ? `at level ${k.simulation.level}, ${k.simulation.kills} slain, ${k.simulation.out} out` : 'not under way'}; ${k.chests.filter((c) => c.hidden).length} of ${k.chests.length} chests hidden; statues ${k.statues.map((st) => `${st.standing}/${st.of}`).join(', ')}` : k.removed ? 'Taken away by staff (it stays away until placed again)' : 'Not placed'}. ${k.players.length === 0 ? 'Nobody in the game has points.' : k.players.map((pl) => `${pl.name} ${pl.points} points`).join(', ') + '.'}${ka ? ` Automatons: ${ka.pets.filter((one) => one.master !== null).length} pets, ${ka.broken.length} broken.` : ''}`,
        );
        const af = world.artisanFestival;
        status(
          'artisanFestival',
          !af
            ? off('The Artisan Festival is', 'artisan-festival')
            : `The setting is ${af.setting} (in season from ${af.season.starts} for ${af.season.days} days): ${af.running ? 'running' : 'not running'}; it begins in ${af.startCity}, taking ${af.cityGold.toLocaleString('en-US')} gold from each city. ${
                !af.round || af.round.done || !af.round.city
                  ? 'In no city now.'
                  : `In ${af.round.cityName}: the tree at stage ${af.round.treeStage}, ${af.round.points.toLocaleString('en-US')} points${af.round.toNext ? ` of ${af.round.toNext.toLocaleString('en-US')} for the next` : ''} from ${af.round.entrants.length} players; ${af.round.claiming ? `the gifts given, ${af.round.winners.filter((w) => w.claimed).length} of ${af.round.winners.length} claimed (${af.round.winners.map((w) => w.name).join(', ') || 'no winners'}), until ${new Date(af.round.claimEnds).toLocaleString()}` : `the raffle at ${new Date(af.round.festivalEnds).toLocaleString()}`}; still to come: ${af.round.left.join(', ') || 'none'}.`
              } Treasuries: ${af.treasuries.map((t) => `${t.name} ${t.treasury.toLocaleString('en-US')}`).join(', ')}.${
                af.history.length > 0
                  ? ` Lately: ${af.history
                      .slice(-3)
                      .map(
                        (h) =>
                          `${h.city} stage ${h.treeStage}, ${h.entrants} gave, ${h.claimed} of ${h.winners} gifts`,
                      )
                      .join('; ')}.`
                  : ''
              }`,
        );
        const sd = world.sorcerersDungeon;
        status(
          'sorcerersDungeon',
          !sd
            ? off("The Treasures of the Sorcerer's Dungeon are", 'sorcerers-dungeon')
            : `The setting is ${sd.setting} (in season from ${sd.season.starts} for ${sd.season.days} days): ${sd.running ? 'running' : 'not running'}. ${sd.placed ? `Placed; the Researcher ${sd.researcher ? 'stands' : 'is not standing'}; ${sd.room ? (sd.room.nextAt ? `the ${sd.room.boss}'s room wakes at ${new Date(sd.room.nextAt).toLocaleTimeString()}` : `the ${sd.room.boss}'s room, ${sd.room.kills} of ${sd.room.toKill} fallen, ${sd.room.troops} of ${sd.room.most} standing${sd.room.leader ? `, its leader come (${sd.room.leader.hits} of ${sd.room.leader.hitsMax} hits)` : ''}`) : 'no room awake'}; ${sd.lanterns} jack o' lanterns lying` : 'Not placed'}. ${sd.players.length === 0 ? 'Nobody in the game has points.' : sd.players.map((pl) => `${pl.name} ${pl.points} points`).join(', ') + '.'}`,
        );
        const tk = world.treasuresOfKhaldun;
        const gg = world.goingGumshoe;
        status(
          'treasuresOfKhaldun',
          !tk
            ? off('The Treasures of Khaldun are', 'treasures-of-khaldun')
            : `The setting is ${tk.setting} (in season from ${tk.season.starts} for ${tk.season.days} days): ${tk.running ? 'running' : 'not running'}. The camp ${tk.camp ? `laid on ${tk.campMap === 1 ? 'Trammel' : 'Felucca'}, ${tk.guards} guards` : 'not laid'}. ${tk.placed ? `Placed; the Researcher ${tk.researcher ? 'stands' : 'is not standing'}, the Lead Investigator ${tk.investigator ? 'stands' : 'is not standing'}, Krett ${tk.tinker ? 'stands' : 'is not standing'}; ${tk.champions.map((one) => `${one.id}: ${!one.raised ? 'not raised' : one.khalAnkur ? `Khal Ankur ${one.khalAnkur.hits} of ${one.khalAnkur.hitsMax} hits${one.khalAnkur.shielded ? `, shielded by ${one.khalAnkur.generals} Generals` : ''}` : 'spawning'}`).join(', ')}; ${tk.chests.filter((c) => c.hidden).length} of ${tk.chests.length} chests hidden; ${tk.treatedPets.length} pets infused` : 'Not placed'}. ${tk.players.length === 0 ? 'Nobody in the game has points.' : tk.players.map((pl) => `${pl.name} ${pl.points} points`).join(', ') + '.'}${gg ? ` Going Gumshoe: ${gg.placed ? `placed on ${gg.map === 1 ? 'Trammel' : 'Felucca'}; ${Object.values(gg.people).filter(Boolean).length} of 4 people standing; ${gg.doors.filter((d) => d.found).length} of 4 trap doors found; ${gg.players.length === 0 ? 'nobody on it' : gg.players.map((pl) => `${pl.name} step ${pl.step}, ${pl.clues} clues`).join(', ')}` : 'not placed'}.` : ''}`,
        );
        const as = world.astronomy;
        status(
          'astronomy',
          !as
            ? off('Astronomy is', 'astronomy')
            : `${as.discovered} of ${as.constellations} constellations discovered (${as.periods.map((p) => `${p.period} ${p.discovered}/${p.constellations}`).join(', ')}). Willebrord's tent is ${as.placed ? `placed on ${as.tentMap === 1 ? 'Trammel' : 'Felucca'}; Willebrord ${as.willebrord ? 'stands' : 'is not standing'}` : as.removed ? 'taken away by staff (it stays away until placed again)' : 'not placed'}.${
                as.discoveries.length === 0
                  ? ''
                  : ` The ledger: ${as.discoveries
                      .slice(-10)
                      .map(
                        (d) =>
                          `#${d.id} ${d.name} by ${d.byName} (${d.period}, RA ${d.ra} DEC ${d.dec})`,
                      )
                      .join('; ')}${as.discoveries.length > 10 ? ', and more' : ''}.`
              }`,
        );
        const kr = world.krampusEncounter;
        status(
          'krampusEncounter',
          !kr
            ? off('The Krampus encounter is', 'krampus-encounter')
            : `The setting is ${kr.setting} (in season from ${kr.season.starts} for ${kr.season.days} days): ${kr.running ? 'running' : 'not running'}. ${kr.orders} orders counted, ${kr.ordersPerWave} to a wave: wave ${kr.wave}${kr.wave > 5 ? ' (Krampus)' : ''}. ${kr.coming ? `Krampus comes at ${kr.coming.x}, ${kr.coming.y} (map ${kr.coming.map}) at ${new Date(kr.coming.at).toLocaleTimeString()}. ` : ''}${kr.krampus ? `Krampus stands at ${kr.krampus.x}, ${kr.krampus.y} (map ${kr.krampus.map}): ${kr.krampus.hits} of ${kr.krampus.hitsMax} hits, ${kr.krampus.guardians} guardians, ${kr.krampus.called} minions called. ` : ''}${kr.traders.length === 0 ? 'No trader has orders counted.' : kr.traders.map((t) => `${t.name} ${t.orders}`).join(', ') + '.'}`,
        );
        const ff = world.forsakenFoes;
        status(
          'forsakenFoes',
          !ff
            ? off('Forsaken Foes is', 'forsaken-foes')
            : `The setting is ${ff.setting} (in season from ${ff.season.starts} for ${ff.season.days} days): ${ff.running ? 'running' : 'not running'}. ${ff.fellowship.length > 0 ? `The Fellowship stands on ${ff.fellowship.map((f) => `${f.map === 1 ? 'Trammel' : 'Felucca'} (Adept ${f.adept ?? 'coming'}, soulcleanser ${f.cleanser ?? 'gone'})`).join(' and ')}.` : 'The Fellowship is not placed.'} ${ff.cooperative.filter((c) => c.merchant !== null).length} Mining Cooperative merchants standing; ${ff.sandBought.length === 0 ? 'no sand bought since Corgul last fell' : ff.sandBought.map((b) => `${b.account} ${b.amount}`).join(', ') + ' sand bought'}.`,
        );
        const aq = world.aquariums;
        status(
          'aquariums',
          !aq
            ? off('Aquariums are', 'aquariums')
            : aq.tanks.length === 0
              ? 'No aquarium stands.'
              : aq.tanks
                  .map(
                    (t) =>
                      `#${t.serial} ${t.deed.replace(/ deed$/, '')} at ${t.x}, ${t.y}: ${t.live} of ${t.most} live, ${t.dead} dead, food ${t.food.state} (${t.food.added} given), water ${t.water.state} (${t.water.added} given)${t.vacation ? `, ${t.vacation} vacation days` : ''}${t.reward ? ', a reward waiting' : ''}`,
                  )
                  .join('; ') + '.',
        );
        const jr = world.jollyRoger;
        status(
          'jollyRoger',
          !jr
            ? off('Jolly Roger is', 'jolly-roger')
            : `The setting is ${jr.setting}: ${jr.running ? 'running' : 'not running'}, ${jr.placed ? `placed (the castle hall dressed for the ${jr.castleDressed ?? 'day'}; ${jr.ghosts} ghosts walking)` : 'not placed'}. ${
                jr.shrines
                  .filter((sh) => sh.fragments > 0 || sh.battle)
                  .map(
                    (sh) =>
                      `${sh.virtue} (${sh.map === 1 ? 'Trammel' : 'Felucca'}): ${sh.fragments} of 8 fragments${sh.battle ? `, a battle: ${sh.battle.masters.map((m) => `${m.specialty} of ${m.army} (${m.blessed ? `blessed, ${m.henchmen} henchmen` : `${m.hits} hits`})`).join(', ')}` : ''}`,
                  )
                  .join('; ') || 'No fragments laid and no battle fought.'
              }${jr.players.length === 0 ? '' : ` ${jr.players.map((pl) => `${pl.name}: ${pl.title ?? 'no title'}, ${pl.fragments} fragments, ${pl.armies} armies${pl.tabard ? ', the tabard' : ''}${pl.cloak ? ', the cloak' : ''}`).join('; ')}.`}`,
        );
        const rt = world.risingTide;
        status(
          'risingTide',
          !rt
            ? off('Rising Tide is', 'rising-tide')
            : `The setting is ${rt.setting}: ${rt.running ? 'running' : 'not running'}. ${rt.placed ? `Placed; ${rt.merchants} Black Market Merchants standing; ${rt.zones.map((z) => `${z.key} ${z.beacons} of ${z.most}`).join(', ')} beacons` : 'Not placed'}. ${rt.beacons.map((b) => `Beacon at ${b.x}, ${b.y} (map ${b.map}): ${b.hits ?? '?'} of ${b.hitsMax ?? '?'} hits, ${b.gunners} gunners, ${b.vulnerable ? 'open to harm' : 'guarded'}, ${b.spawn} creatures${b.sinking ? ', sinking' : ''}`).join('; ')}${rt.beacons.length > 0 ? '. ' : ''}${rt.players.length === 0 ? 'Nobody in the game has doubloons.' : rt.players.map((pl) => `${pl.name} ${pl.doubloons.toLocaleString('en-US')} doubloons`).join(', ') + '.'}`,
        );
        const tc = world.townCryer;
        status(
          'townCryer',
          !tc
            ? off('The Town Cryer is', 'town-cryer')
            : [
                `${tc.articles.length} News articles (${tc.articles.filter((a) => a.questReady).length} with their quests); ${tc.criers} criers' spots; guild events in ${tc.timeZone}.`,
                `EM Events: ${tc.em.length === 0 ? 'none' : tc.em.map((e) => `#${e.id} ${e.title} (${e.author}, until ${new Date(e.expires).toLocaleDateString()})`).join('; ')}.`,
                `City: ${tc.city.length === 0 ? 'none' : tc.city.map((e) => `#${e.id} ${e.cityName}: ${e.title} (${e.author}, until ${new Date(e.expires).toLocaleDateString()})`).join('; ')}.`,
                `Guild: ${tc.guild.length === 0 ? 'none' : tc.guild.map((e) => `#${e.id} [${e.abbreviation}] ${e.title} on ${new Date(e.event).toLocaleString()} (${e.author}; guild ${e.guild})`).join('; ')}.`,
                `Greetings of the shard's own: ${
                  tc.greetings.filter((g) => g.custom).length === 0
                    ? 'none'
                    : tc.greetings
                        .filter((g) => g.custom)
                        .map(
                          (g) =>
                            `#${g.id} ${g.title} (until ${new Date(g.expires).toLocaleDateString()})`,
                        )
                        .join('; ')
                }.`,
                tc.barred.length === 0
                  ? 'No guild is barred from posting.'
                  : `Barred from posting: ${tc.barred.map((b) => `${b.name} (${b.guild})`).join(', ')}.`,
              ].join(' '),
        );
        const bc = world.britainCommons;
        const tq = world.townCryerQuests;
        status(
          'britainCommons',
          !bc
            ? off('Britain Commons is', 'britain-commons')
            : `${bc.era ? 'Of the era' : 'Not of the era (Trammel shut)'}; ${bc.placed ? 'placed' : bc.removed ? 'taken away by staff (it stays away over restarts until placed again)' : 'not placed'}: ${bc.people.map((p) => `${p.key} at ${p.x}, ${p.y} ${p.standing ? 'standing' : 'not standing'}`).join(', ')}; ${bc.decorationGone} places of the decoration of before gone.${tq ? ` The Town Cryer quests' people are ${tq.placed ? 'placed' : 'not placed'}.` : ''}`,
        );
        status(
          'seaMarket',
          !world.seaMarket
            ? off('The Sea Market is', 'sea-market')
            : seaMarketWords(world.seaMarket),
        );
        const av = world.accountVaults;
        status(
          'accountVaults',
          !av
            ? 'Account vaults are from Endless Journey (or the account-vaults script is switched off).'
            : `${av.on ? 'Rented' : 'Not rented (the setting is off)'}: ${goldWords(av.rent)} for ${av.days} days, a rent account of ${goldWords(av.most)} at most, ${av.graceHours} hours past due. ${av.locations
                .map(
                  (one) =>
                    `${one.name}: ${one.vaults} vaults, ${one.free} free, ${one.managers} manager${one.managers === 1 ? '' : 's'}`,
                )
                .join('; ')}. ${(() => {
                const rented = av.vaults.filter((one) => one.account);
                return rented.length === 0
                  ? 'None is rented.'
                  : `Rented: ${rented
                      .map(
                        (one) =>
                          `${one.serial} (# ${one.index}, ${one.location}) by ${one.account}, ${one.items} items, ${goldWords(one.balance)} in its rent account, ${one.pastDue ? `past due until ${new Date(one.pastDue).toLocaleString()}${one.awaiting ? ', awaiting an auction vault' : ''}` : `due ${new Date(one.rentDue).toLocaleDateString()}`}`,
                      )
                      .join('; ')}.`;
              })()} ${av.auctionVaults.filter((one) => !one.free).length} of ${av.auctionVaults.length} auction vaults busy${av.storage.length ? `; ${av.storage.length} prize${av.storage.length === 1 ? '' : 's'} put by` : ''}.${av.tokens.length ? ` Vault tokens: ${av.tokens.map((one) => `${one.account} ${one.tokens}`).join(', ')}.` : ''}`,
        );
        const hg = world.holidayGifts;
        status(
          'holidayGifts',
          !hg
            ? off('The holiday gifts are', 'holiday-gifts')
            : hg.gifts
                .filter((one) => one.ofEra)
                .map(
                  (one) =>
                    `${one.name} (${one.publish}): ${one.setting}, ${one.running ? 'given now' : 'not given now'}${one.season ? `, its season from ${one.season.starts} for ${one.season.days} days` : ''}; ${one.given} given${one.choices.length ? `, ${one.redeemed} redeemed` : ''}`,
                )
                .join('. ') + `. Characters must be ${hg.minimumDays} days old.`,
        );
        const ag = world.anniversaryGifts;
        status(
          'anniversaryGifts',
          !ag
            ? off('The anniversary gifts are', 'anniversary-gifts')
            : ag.gifts
                .map(
                  (one) =>
                    `${one.name} (${one.publish}): ${one.setting}, ${one.running ? 'given now' : 'not given now'}, its season from ${one.season.starts} for ${one.season.days} days; ${one.given} given`,
                )
                .join('. ') +
                `. Characters must be ${ag.minimumDays} days old; the cards are from ${ag.cardFrom}.`,
        );
        const hi = world.heritageItems;
        status(
          'heritageItems',
          !hi
            ? off('The heritage items are', 'heritage-items')
            : `${hi.choices} heritage items to choose among; ${hi.redeemed} Heritage Tokens redeemed; ${hi.placed} decorations placed that do something; ${hi.roses} Roses of Trinsic growing.`,
        );
        const bl = world.booksOfLore;
        status(
          'booksOfLore',
          !bl
            ? off('The books of lore are', 'books-of-lore')
            : `${bl.stories.map((one) => `${one.name}, ${one.pages} pages`).join('; ')}. ${bl.given} pages and books given.`,
        );
        const mq = world.mannequins;
        status(
          'mannequins',
          !mq
            ? off('Mannequins are', 'mannequins')
            : mq.length === 0
              ? 'No mannequin stands in a house.'
              : `${plural(mq.length, 'mannequin', 'mannequins')} standing: ` +
                mq
                  .map(
                    (one) =>
                      `${one.serial} of ${one.ownerName ?? one.owner ?? 'nobody'} in house #${one.house ?? '?'} at ${one.x}, ${one.y} (body 0x${one.body.toString(16)})${one.description ? ` ("${one.description}")` : ''}, wearing ${one.wears.map((w) => w.name).join(', ') || 'nothing'}`,
                  )
                  .join('; ') +
                '.',
        );
        const salis = world.dishBestServedCold;
        status(
          'dishBestServedCold',
          !salis
            ? off('Salis is', 'dish-best-served-cold')
            : salis.placed
              ? "Salis's spawners stand in the Lost Lands' temple."
              : "Salis's spawners are not placed.",
        );
        const vr = world.veteranRewardItems;
        status(
          'characterStatues',
          !vr
            ? off("Veterans' reward items are", 'veteran-reward-items')
            : vr.statues.length === 0
              ? 'No character statue stands.'
              : vr.statues
                  .map(
                    (one) =>
                      `#${one.id} ${one.name} (${one.type}, ${one.pose}) at ${one.x}, ${one.y} in house #${one.house}${one.sculptedBy ? `, by ${one.sculptedBy}` : ''}${one.standing ? '' : ', not raised'}`,
                  )
                  .join('; ') + '.',
        );
        const o = world.honesty;
        status(
          'honesty',
          !o
            ? off("Honesty's lost items are", 'honesty')
            : `${o.enabled ? `${o.lying} of ${o.target} lost items lying (${o.byFacet.felucca} on Felucca, ${o.byFacet.trammel} on Trammel), ${o.carried} carried` : 'Lost items are off'}; ${o.boxes} lost and found boxes. Returned: ${o.returned.box} to a box, ${o.returned.home} to a home town's box, ${o.returned.owner} to their owners; ${o.expired} kept by their finders.`,
        );
        const r = world.theRitual;
        status(
          'ritual',
          !r
            ? off('The Ritual is', 'the-ritual')
            : `The Crystal Lotus ${r.placed ? `placed (${r.tiles} tiles)` : 'not placed'}. Givers standing: ${
                Object.entries(r.givers)
                  .filter(([, up]) => up)
                  .map(([name]) => name)
                  .join(', ') || 'none'
              }; ${r.nightTerrors} Night Terrors. ${r.players.length === 0 ? 'Nobody is at the lotus.' : r.players.map((p) => `${p.name} ${p.patterns} of 5 patterns${p.playing ? ', playing' : ''}`).join(', ')}.`,
        );
        const b = world.bulkOrders;
        status(
          'bulkOrders',
          !b
            ? 'Bribery is from High Seas (Publish 74).'
            : b.vendors.length === 0
              ? 'No vendor has taken a bribe.'
              : b.vendors
                  .map(
                    (one) =>
                      `${one.name} (#${one.serial}${one.trade ? `, ${one.trade}` : ''}): greed ${one.multiplier}, ${one.recentBribes} recent bribes${one.watchedUntil ? `, under scrutiny until ${new Date(one.watchedUntil).toLocaleString()}` : ''}`,
                  )
                  .join('; ') + `. ${b.pending.length} bribes offered and not yet answered.`,
        );
        const v = world.vendorSearch;
        status(
          'vendorSearch',
          !v
            ? off('Vendor search is', 'vendor-search')
            : `${v.goods} goods on ${v.vendors} vendors. ${v.maps.length === 0 ? 'No vendor maps out.' : `Vendor maps out: ${v.maps.map((m) => `${m.holderName ?? 'nobody'}'s to ${m.vendorName}${m.forSale ? '' : ' (sold)'}`).join(', ')}.`}`,
        );
      }
      const mlDungeons = parts.toolForms?.mlDungeons?.querySelector('p.muted');
      if (mlDungeons) {
        const d = world.mlDungeons;
        mlDungeons.textContent = !d
          ? "Mondain's Legacy's dungeons come with Mondain's Legacy (or the ml-dungeons script is switched off)."
          : `${d.dungeons
              .map(
                (one) =>
                  `${one.name}: ${one.open ? 'open' : 'shut'}, ${one.entrances + one.teleporters} ways in`,
              )
              .join(
                '; ',
              )}. The Citadel: ${d.walls} secret walls and ${d.switches} switches. ${d.placed === 0 ? 'Not placed yet.' : `${d.placed} things placed.`}`;
      }
      const data = {
        spawners: [...world.spawners, ...(world.itemSpawners ?? [])],
        houses: world.houses,
        ships: world.ships ?? [],
        npcShips: world.npcShips?.ships ?? [],
        corpses: world.corpses,
        towns: world.towns,
        guilds: guilds.guilds,
        guildSystem: guilds.system,
        instances,
        encounters,
        schedule,
        currencies,
      };
      drawMap();
      const page = state.worldPage;
      // The parts of World, each with how many it holds.
      parts.worldNav.replaceChildren(
        tabs(
          'Parts of the world',
          WORLD_PAGES.map(([key, label]) => {
            const count = {
              systems: Object.keys(SYSTEM_TOOL_GROUPS).length,
              guilds: data.guilds.length,
              instances: data.instances.open.length + data.encounters.fights.length,
              schedule: data.schedule.jobs.length,
              currencies: data.currencies.currencies.length,
            }[key];
            return [key, count === undefined ? label : `${label} ${count}`];
          }),
          page,
          openWorldPage,
        ),
      );
      if (page === 'systems') {
        parts.systems.replaceChildren(...worldSystemsCard(parts.toolForms));
        return;
      }
      // Each part's lists: on the map's page what stands on it, under Instances and encounters
      // the two, and elsewhere the one the part is.
      const listsHere = {
        map: [
          ['spawners', `Spawners ${data.spawners.length}`],
          ['houses', `Houses ${data.houses.length}`],
          ['ships', `Ships ${data.ships.length}`],
          ['corpses', `Corpses of players ${data.corpses.length}`],
          ['towns', `Towns ${data.towns.length}`],
        ],
        instances: [
          ['instances', `Instances ${data.instances.open.length}`],
          ['encounters', `Encounters ${data.encounters.fights.length}`],
        ],
      }[page] ?? [[page, WORLD_PAGES.find(([key]) => key === page)[1]]];
      if (!listsHere.some(([key]) => key === state.worldList)) state.worldList = listsHere[0][0];
      const which = state.worldList;
      const text = state.worldSearch;
      const has = (...words) => !text || words.join(' ').toLowerCase().includes(text);
      const listed = which === 'spawners' ? spawnersListed(data.spawners, has) : null;
      if (changed('tabs', [page, which, ...listsHere.map(([, label]) => label)])) {
        parts.listTabs.replaceChildren(
          listsHere.length === 1
            ? el('h2', null, listsHere[0][1])
            : tabs('What is listed', listsHere, which, (key) => {
                state.worldList = key;
                redraw();
              }),
        );
      }
      if (
        !changed('list', [
          which,
          text,
          which === 'spawners'
            ? [state.spawnerScope, listed]
            : which === 'instances'
              ? data.instances
              : which === 'encounters'
                ? data.encounters
                : which === 'schedule'
                  ? data.schedule
                  : data[which],
        ])
      )
        return;
      const manageMember = async (g) => {
        const ranked = data.guildSystem === 'new';
        const answer = await ask({
          title: `A member of ${g.name}`,
          text: ranked
            ? 'Set their rank (Guild Leader makes them the leader) or title, or take them out.'
            : 'Make them guildmaster, or take them out.',
          fields: [
            {
              name: 'member',
              label: 'Member',
              options: g.members.map((m) => ({ value: String(m.serial), label: m.name })),
            },
            {
              name: 'what',
              label: 'Do',
              options: [
                ...(ranked
                  ? GUILD_RANKS.map((name, rank) => ({
                      value: `rank:${rank}`,
                      label: `Rank: ${name}`,
                    }))
                  : [{ value: 'rank:4', label: 'Make guildmaster' }]),
                ...(ranked ? [{ value: 'title', label: 'Set their title (below)' }] : []),
                { value: 'remove', label: 'Take them out of the guild' },
              ],
            },
            ...(ranked
              ? [{ name: 'title', label: 'Title (empty for none)', optional: true, maxlength: 20 }]
              : []),
          ],
          ok: 'Do it',
        });
        if (!answer) return;
        const member = Number(answer.member);
        if (answer.what === 'remove')
          return act('/api/guilds/manage', { guild: g.id, member, remove: true });
        if (answer.what === 'title')
          return act('/api/guilds/manage', { guild: g.id, member, title: answer.title ?? '' });
        return act('/api/guilds/manage', {
          guild: g.id,
          member,
          rank: Number(answer.what.slice(5)),
        });
      };
      const changeGuild = async (g) => {
        const answer = await ask({
          title: `Change ${g.name}`,
          fields: [
            { name: 'name', label: 'Name', value: g.name, maxlength: 40 },
            {
              name: 'abbreviation',
              label: 'Abbreviation',
              value: g.abbreviation,
              maxlength: data.guildSystem === 'new' ? 4 : 3,
            },
            { name: 'charter', label: 'Charter', value: g.charter, optional: true, maxlength: 50 },
            { name: 'website', label: 'Website', value: g.website, optional: true, maxlength: 50 },
          ],
          ok: 'Change',
        });
        if (!answer) return;
        const body = { guild: g.id };
        for (const key of ['name', 'abbreviation', 'charter', 'website'])
          if ((answer[key] ?? '') !== (g[key] ?? '')) body[key] = answer[key];
        if (Object.keys(body).length === 1) return notice('Nothing was changed.');
        return act('/api/guilds/manage', body);
      };
      const endWar = async (g) => {
        const answer = await ask({
          title: `End a war of ${g.name}`,
          text: 'It ends won by neither, and nobody is told who won.',
          fields: [
            {
              name: 'other',
              label: 'With',
              options: [...g.wars, ...g.proposals].map((w) => ({
                value: w.opponent,
                label: w.name,
              })),
            },
          ],
          ok: 'End it',
        });
        if (answer) await act('/api/guilds/manage', { guild: g.id, endWar: answer.other });
      };
      const setShipHits = async (s) => {
        const answer = await ask({
          title: `Hit points of ${s.name ? `the ${s.name}` : s.kind}`,
          text: `From 0 to ${s.hitsMax.toLocaleString()}. Below a quarter it is scuttled; a galleon shows its damage.`,
          fields: [
            {
              name: 'hits',
              label: 'Hit points',
              type: 'number',
              min: 0,
              max: s.hitsMax,
              value: String(s.hits),
            },
          ],
          ok: 'Set',
        });
        if (answer)
          await act('/api/world/ships', {
            serial: s.serial,
            action: 'hits',
            hits: Number(answer.hits),
          });
      };
      // High Seas' cannons: on every free pad, or for every cannon of the ship (the cannons script). From Endless Journey the
      // culverin, carronade and blundercannon, each with its magazine.
      const shipCannons = async (s) => {
        const ej = data.cannons?.endlessJourney === true;
        const answer = await ask({
          title: `Cannons of ${s.name ? `the ${s.name}` : s.kind}`,
          text:
            (s.cannons ?? []).length === 0
              ? 'It has no cannons. Arm it to put one on every weapon pad.'
              : `${s.cannons.length} cannon${s.cannons.length === 1 ? '' : 's'}: ${s.cannons
                  .map(
                    (c) =>
                      `${c.kind ?? c.size} at the ${c.position} (${c.ready ? 'ready' : c.ammo ? `loaded with ${c.ammo}` : 'empty'}, ${c.damage.toLowerCase()}${c.magazine ? `; its magazine ${c.magazine.length === 0 ? 'empty' : c.magazine.map((m) => `${m.amount} ${m.kind}`).join(', ')}` : ''})`,
                  )
                  .join('; ')}.`,
          fields: [
            {
              name: 'action',
              label: 'Do',
              options: [
                ['arm', 'Put a cannon on every free pad'],
                ['ready', 'Make them ready to fire'],
                ...(ej ? [['stock', 'Fill their magazines']] : []),
                ['fire', 'Fire those ready'],
                ['unload', 'Empty them'],
                ['repair', 'Mend them'],
                ['remove', 'Take them away'],
              ],
            },
            {
              name: 'size',
              label: 'Size (to arm)',
              options: ej
                ? [
                    ['light', 'Culverin'],
                    ['heavy', 'Carronade'],
                    ['massive', 'Blundercannon'],
                  ]
                : [
                    ['light', 'Light'],
                    ['heavy', 'Heavy'],
                  ],
            },
            {
              name: 'ammo',
              label: ej ? 'Shot (to make ready or stock)' : 'Shot (to make ready)',
              options: [
                ['cannonball', 'Cannonball'],
                ['grapeshot', 'Grapeshot'],
                ['flame', 'Flame shot'],
                ['frost', 'Frost shot'],
              ],
            },
          ],
          ok: 'Do it',
        });
        if (!answer) return;
        await act('/api/world/cannons', {
          serial: s.serial,
          action: answer.action,
          ...(answer.action === 'arm' ? { size: answer.size } : {}),
          ...(answer.action === 'ready' || answer.action === 'stock' ? { ammo: answer.ammo } : {}),
        });
      };
      const newOwner = async (h) => {
        const answer = await ask({
          title: `New owner for "${h.name}"`,
          fields: [{ name: 'character', label: 'Character name', maxlength: 30 }],
          ok: 'Change owner',
        });
        if (answer) act('/api/houses/owner', { serial: h.serial, character: answer.character });
      };
      const lists = {
        guilds: () => [
          table(
            [
              'Guild',
              'Leader',
              'Members',
              data.guildSystem === 'old' ? 'Stone' : 'Alliance',
              'Wars',
              '',
            ],
            data.guilds
              .filter((g) =>
                has(g.name, g.abbreviation, g.leader.name, ...g.members.map((m) => m.name)),
              )
              .map((g) =>
                el(
                  'tr',
                  null,
                  el(
                    'td',
                    null,
                    el('strong', null, g.name),
                    ` [${g.abbreviation}]`,
                    g.type !== 'standard' && tag(g.type === 'order' ? 'Order' : 'Chaos', 'info'),
                  ),
                  el(
                    'td',
                    null,
                    button(g.leader.name, () => openCharacter(g.leader.serial), 'link'),
                  ),
                  el(
                    'td',
                    null,
                    `${g.members.length}: `,
                    g.members
                      .map(
                        (m) =>
                          `${m.name}${m.rank === null ? '' : ` (${GUILD_RANKS[m.rank]})`}${m.online ? ', on' : ''}${fealtyWords(g, m)}`,
                      )
                      .join('; '),
                  ),
                  el(
                    'td',
                    null,
                    data.guildSystem === 'old'
                      ? g.stone
                        ? mapLink(g.stone.x, g.stone.y)
                        : tag('no stone', true)
                      : g.alliance
                        ? `${g.alliance.name}${g.alliance.leads ? ', leading' : ''}${g.alliance.member ? '' : ' (asked)'}`
                        : '',
                  ),
                  el(
                    'td',
                    null,
                    [
                      ...g.wars.map((w) =>
                        w.kills === undefined
                          ? `at war with ${w.name}`
                          : `${w.name} ${w.kills} to ${w.theirKills}${w.maxKills ? ` of ${w.maxKills}` : ''}${w.ends ? `, until ${new Date(w.ends).toLocaleString()}` : ''}`,
                      ),
                      ...g.proposals.map(
                        (p) => `${p.proposedByUs ? 'challenged' : 'challenged by'} ${p.name}`,
                      ),
                    ].join('; '),
                  ),
                  el(
                    'td',
                    { class: 'act' },
                    button('Members', () => manageMember(g)),
                    button('Change', () => changeGuild(g)),
                    (g.wars.length > 0 || g.proposals.length > 0) &&
                      button('End a war', () => endWar(g)),
                    g.alliance &&
                      button('Out of alliance', () =>
                        act(
                          '/api/guilds/manage',
                          { guild: g.id, leaveAlliance: true },
                          {
                            title: `Take ${g.name} out of ${g.alliance.name}?`,
                            text: 'An alliance left with one guild ends.',
                            ok: 'Take out',
                          },
                        ),
                      ),
                    data.guildSystem === 'new' &&
                      button('Open in game', () => act('/api/guilds/show', { guild: g.id })),
                    button(
                      'Disband',
                      () =>
                        act(
                          '/api/guilds/manage',
                          { guild: g.id, disband: true },
                          {
                            title: `Disband ${g.name}?`,
                            text:
                              data.guildSystem === 'old'
                                ? 'Every member is told, and its guildstone goes with it.'
                                : 'Every member is told; its wars are lost and it leaves its alliance.',
                            ok: 'Disband',
                          },
                        ),
                      'danger',
                    ),
                  ),
                ),
              ),
            data.guilds.length === 0
              ? data.guildSystem === null
                ? 'No guilds script is running.'
                : 'There are no guilds yet.'
              : 'No guild matches that.',
          ),
          data.guildSystem === 'new'
            ? "From Samurai Empire on, players found guilds from the paperdoll's guild button; staff have the leader's say in every guild's window (Open in game)."
            : // Which spawners, the table of them and how many more there are, then the note under it.
              "Before Samurai Empire, a guild is founded with a guild deed in its leader's house, and run from its guildstone.",
        ],
        spawners: () => [
          el(
            'div',
            { class: 'spawner-list' },
            chips(
              'Which spawners',
              [
                ['view', `In view ${listed.counts[0].toLocaleString()}`],
                [
                  'map',
                  `On ${shownMap()?.name ?? 'this map'} ${listed.counts[1].toLocaleString()}`,
                ],
                ['all', `Everywhere ${listed.counts[2].toLocaleString()}`],
              ],
              state.spawnerScope,
              (scope) => {
                state.spawnerScope = scope;
                state.spawnerShown = 50;
                redraw();
              },
            ),
            table(
              ['Spawner', 'Keeps alive', 'Position', 'Range', 'Respawn', ''],
              listed.rows.map((s) =>
                el(
                  'tr',
                  null,
                  el('td', { class: 'muted' }, s.id),
                  el(
                    'td',
                    null,
                    el('strong', null, `${s.count} ${s.kind}`),
                    // A treasure chest's or a crop's: how many stand now, and of chests how many are open and going.
                    s.standing !== undefined
                      ? ` (${s.standing} standing${s.opened ? `, ${s.opened} opened` : ''})`
                      : '',
                  ),
                  el('td', null, mapLink(s.x, s.y, s.map)),
                  el('td', null, `${s.range} tiles`),
                  el('td', null, `${s.respawnSeconds} s`),
                  el(
                    'td',
                    { class: 'act' },
                    // A treasure chest's or a crop's point is its own system's: removed, not changed.
                    typeof s.id === 'number' ? button('Edit', () => editSpawner(s)) : '',
                    button(
                      'Remove',
                      () =>
                        act(
                          '/api/spawners/delete',
                          { id: s.id },
                          {
                            title: `Remove spawner ${s.id}?`,
                            text: `Its ${s.kind} go with it.`,
                            ok: 'Remove',
                          },
                        ),
                      'danger',
                    ),
                  ),
                ),
              ),
              data.spawners.length === 0
                ? 'There are no spawners yet.'
                : text
                  ? 'No spawner matches that.'
                  : state.spawnerScope === 'view'
                    ? 'No spawner in view: move or zoom the map, or list those on the whole map.'
                    : `No spawner on ${shownMap()?.name ?? 'this map'}.`,
            ),
            listed.found > listed.rows.length
              ? el(
                  'p',
                  { class: 'muted' },
                  `Showing ${listed.rows.length.toLocaleString()} of ${listed.found.toLocaleString()}. `,
                  button(`Show ${Math.min(50, listed.found - listed.rows.length)} more`, () => {
                    state.spawnerShown += 50;
                    redraw();
                  }),
                )
              : '',
          ),
          'Removing a spawner removes its creatures with it.',
        ],
        ships: () => [
          table(
            ['Ship', 'Owner', 'Condition', 'Aboard', 'Position', ''],
            data.ships
              .filter((s) => has(s.name ?? '', s.kind, s.ownerName ?? ''))
              .map((s) =>
                el(
                  'tr',
                  null,
                  el(
                    'td',
                    null,
                    el('strong', null, s.name ? `the ${s.name}` : s.kind),
                    s.name ? el('div', { class: 'muted' }, s.kind) : '',
                  ),
                  el(
                    'td',
                    null,
                    s.ownerName ?? 'nobody',
                    s.npc ? tag(s.npc === 'pirate' ? 'pirate captain' : 'merchant captain') : '',
                    (() => {
                      // A pirate's or a merchant's: its bounty, its crew, whom it fights, when it sinks (the npc-ships script).
                      const n = data.npcShips.find((one) => one.serial === s.serial);
                      if (!n) return '';
                      const said = [
                        n.bounty !== null ? `bounty ${n.bounty.toLocaleString()} gold` : '',
                        `${n.crew} crew`,
                        n.fighting ? `fighting ${n.fighting}` : '',
                        n.captain?.captive ? 'its captain taken' : '',
                        n.sinksAt ? shipSinkingWords(n) : '',
                      ].filter(Boolean);
                      return el('div', { class: 'muted' }, said.join(', '));
                    })(),
                  ),
                  el(
                    'td',
                    null,
                    s.hits === null
                      ? 'No hit points before High Seas'
                      : `${s.damage} (${s.hits.toLocaleString()} / ${s.hitsMax.toLocaleString()})`,
                    s.scuttled ? tag('scuttled', true) : '',
                    s.abandoned ? tag('abandoned', true) : '',
                    (s.cannons ?? []).length > 0
                      ? el(
                          'div',
                          { class: 'muted' },
                          `${s.cannons.length} cannon${s.cannons.length === 1 ? '' : 's'}, ${s.cannons.filter((c) => c.ready).length} ready`,
                        )
                      : '',
                    s.course
                      ? el(
                          'div',
                          { class: 'muted' },
                          s.course.nav >= 0
                            ? `on its course: nav point ${s.course.nav + 1} of ${s.course.points.length}`
                            : `a course of ${s.course.points.length} nav points`,
                        )
                      : '',
                  ),
                  el(
                    'td',
                    null,
                    s.piloted ? `piloted by ${s.piloted}` : '',
                    s.aboard.length > 0 ? el('div', { class: 'muted' }, s.aboard.join(', ')) : '',
                    s.hold > 0 ? el('div', { class: 'muted' }, `${s.hold} things in the hold`) : '',
                  ),
                  el(
                    'td',
                    null,
                    mapLink(s.x, s.y, s.map),
                    el('div', { class: 'muted' }, `facing ${s.facing}`),
                  ),
                  el(
                    'td',
                    { class: 'act' },
                    propsButton(s.serial),
                    s.hits !== null && s.hits < s.hitsMax
                      ? button('Repair', () =>
                          act('/api/world/ships', { serial: s.serial, action: 'repair' }),
                        )
                      : '',
                    s.hits !== null ? button('Hit points', () => setShipHits(s)) : '',
                    s.sort === 'galleon' && s.hits !== null
                      ? button('Cannons', () => shipCannons(s))
                      : '',
                    s.moving || s.piloted
                      ? button('Stop', () =>
                          act('/api/world/ships', { serial: s.serial, action: 'stop' }),
                        )
                      : '',
                    s.npc
                      ? ''
                      : button('Dry dock', () =>
                          act(
                            '/api/world/ships',
                            { serial: s.serial, action: 'dock' },
                            {
                              title: `Dry dock ${s.name ? `the ${s.name}` : s.kind}?`,
                              text:
                                s.sort === 'rowboat'
                                  ? 'A rowboat dry docked is gone.'
                                  : "It goes into its owner's pack, who must be in the game; what its hold held goes to their bank.",
                              ok: 'Dry dock',
                            },
                          ),
                        ),
                    button(
                      'Sink',
                      () =>
                        act(
                          '/api/world/ships',
                          { serial: s.serial, action: 'sink' },
                          {
                            title: `Sink ${s.name ? `the ${s.name}` : s.kind}?`,
                            text: 'It is gone for good, with its fittings and what its hold held.',
                            ok: 'Sink',
                          },
                        ),
                      'danger',
                    ),
                  ),
                ),
              ),
            data.ships.length === 0 ? 'There are no ships on the water.' : 'No ship matches that.',
          ),
          'Players put ships on the water from their deeds. From High Seas ships have hit points, and galleons their own security and cannons on their weapon pads.',
        ],
        houses: () => [
          table(
            ['House', 'Owner', 'Position', ''],
            data.houses
              .filter((h) => has(h.name, h.owner))
              .map((h) =>
                el(
                  'tr',
                  null,
                  el('td', null, el('strong', null, h.name)),
                  el('td', null, h.owner),
                  el('td', null, mapLink(h.x, h.y, h.map)),
                  el(
                    'td',
                    { class: 'act' },
                    propsButton(h.serial),
                    button('Change owner', () => newOwner(h)),
                    button(
                      'Demolish',
                      () =>
                        act(
                          '/api/houses/demolish',
                          { serial: h.serial },
                          {
                            title: `Demolish "${h.name}"?`,
                            text: 'Its door and sign go with it.',
                            ok: 'Demolish',
                          },
                        ),
                      'danger',
                    ),
                  ),
                ),
              ),
            data.houses.length === 0
              ? 'There are no houses. Staff build them in the game with [house.'
              : 'No house matches that.',
          ),
          'Staff build houses in the game with [house.',
        ],
        towns: () => [
          table(
            ['Town', 'Guards', 'Centre'],
            data.towns
              .filter((t) => has(t.name))
              .map((t) => {
                const [x, y, w, h] = t.rects[0] ?? [0, 0, 0, 0];
                return el(
                  'tr',
                  null,
                  el('td', null, el('strong', null, t.name)),
                  el('td', null, t.guarded ? 'Guarded' : tag('no guards', true)),
                  el(
                    'td',
                    null,
                    mapLink(Math.round(x + w / 2), Math.round(y + h / 2), state.mapId),
                  ),
                );
              }),
            data.towns.length === 0
              ? 'No towns are loaded, so there are no guards anywhere.'
              : 'No town matches that.',
          ),
          'In a guarded town a crime brings a guard, who kills. Towns come from the content folder.',
        ],
        corpses: () => [
          table(
            ['Whose', 'Position', 'Died', 'Holds', ''],
            data.corpses
              .filter((c) => has(c.name))
              .map((c) =>
                el(
                  'tr',
                  null,
                  el('td', null, el('strong', null, c.name), c.bones && tag('bones')),
                  el('td', null, mapLink(c.x, c.y, c.map)),
                  el('td', null, new Date(c.died).toLocaleTimeString()),
                  el('td', null, `${c.items} ${c.items === 1 ? 'thing' : 'things'}`),
                  el(
                    'td',
                    { class: 'act' },
                    propsButton(c.serial),
                    button(
                      'Delete',
                      () =>
                        act(
                          '/api/items/delete',
                          { serial: c.serial },
                          {
                            title: `Delete the remains of ${c.name}?`,
                            text: 'Everything in the corpse goes with it. This cannot be undone.',
                            ok: 'Delete corpse',
                          },
                        ),
                      'danger',
                    ),
                  ),
                ),
              ),
            data.corpses.length === 0 ? 'No player lies dead.' : 'No corpse matches that.',
          ),
          'A corpse lies for seven minutes, is bones for seven more, and then goes with whatever is still in it.',
        ],
      };
      lists.instances = () => instancesList(data.instances, has);
      lists.encounters = () => encountersList(data.encounters, has);
      lists.schedule = () => scheduleList(data.schedule, has);
      lists.currencies = () => currenciesList(data.currencies, has);
      const [list, note] = lists[which]();
      parts.list.replaceChildren(list);
      parts.foot.textContent = note;
    },
  },

  props: {
    title: 'Properties',
    lede: 'Everything someone or something is, as staff see it in the game with [props: to search, set, and follow to whom or what it leads.',
    enter(root) {
      propsPage.from = propsPage.arriving;
      propsPage.arriving = null;
      const serialBox = el('input', {
        type: 'text',
        class: 'search',
        placeholder: 'Serial, as 0x1a2b or 6699',
        'aria-label': 'Serial',
        autocomplete: 'off',
        value: propsPage.serial ? hex(propsPage.serial) : '',
      });
      parts.propsSerial = serialBox;
      parts.propsSearch = searchBox('Search every group', propsPage.search, (typed) => {
        propsPage.search = typed;
        redraw();
      });
      root.append(
        (parts.propsCrumbs = el('nav', { class: 'crumbs', 'aria-label': 'Where this is' })),
        card(
          null,
          el(
            'form',
            {
              class: 'card-head',
              onsubmit: (event) => {
                event.preventDefault();
                const serial = typedSerial(serialBox.value);
                if (!(serial > 0))
                  return notice('Type a serial: a number, or hex as 0x1a2b.', true);
                void openProps(serial);
              },
            },
            el('h2', null, 'Whose properties'),
            serialBox,
            el('button', { type: 'submit' }, 'Show'),
            clicker(
              'Pick in game…',
              'Click someone or something in the game, with a character of this account',
              pickPropsInGame,
            ),
          ),
        ),
        (parts.hero = card({ class: 'hero' })),
        card(
          null,
          el(
            'div',
            { class: 'card-head tabbed' },
            (parts.groups = el('div', { class: 'grow' })),
            parts.propsSearch,
          ),
          (parts.list = el('div')),
          (parts.foot = el('p', { class: 'card-foot' })),
        ),
      );
    },
    fetch: async (api) => {
      const serial = propsPage.serial;
      if (!serial) return { serial: 0 };
      const inside = propsPage.inside;
      let view;
      let stepOut = false;
      const asked = (inside) =>
        api(`/api/props?serial=${serial}${inside ? `&inside=${encodeURIComponent(inside)}` : ''}`);
      try {
        try {
          view = await asked(inside);
        } catch (problem) {
          // What was opened may be gone, or no longer a list or record: back to the Data group.
          if (!inside || problem.status !== 404) throw problem;
          stepOut = true;
          view = await asked(null);
        }
      } catch (problem) {
        if (problem.status !== 404) throw problem;
        return { serial, missing: problem.message };
      }
      // What has changed since the last look is lit for a few seconds.
      const values = {};
      for (const one of [
        ...view.groups.flatMap((group) => group.lines),
        ...(view.inside?.lines ?? []),
      ])
        values[one.name] = one.value;
      const changedAt = new Map(propsPage.lastOf === serial ? propsPage.changedAt : []);
      if (propsPage.lastOf === serial && propsPage.last)
        for (const [name, value] of Object.entries(values))
          if (propsPage.last[name] !== undefined && propsPage.last[name] !== value)
            changedAt.set(name, Date.now());
      const lately = Date.now() - 6000;
      const changed = [...changedAt].filter(([, at]) => at > lately).map(([name]) => name);
      return { ...view, changed, changedAt, values, stepOut };
    },
    draw(data) {
      if (data.serial !== propsPage.serial) return;
      if (data.values) {
        propsPage.changedAt = data.changedAt;
        propsPage.last = data.values;
        propsPage.lastOf = data.serial;
      }
      if (data.stepOut) {
        propsPage.inside = null;
        propsPage.group = 'data';
      }
      const before = propsPage.back[0];
      const from = propsPage.from;
      const backLabel = before
        ? `Back to ${before.name}`
        : from
          ? `Back to ${from.section === 'character' ? 'the character' : (sections[from.section]?.title ?? 'where you were')}`
          : null;
      parts.propsCrumbs.replaceChildren(
        ...(backLabel
          ? [button(backLabel, propsBack, 'link'), el('span', { 'aria-hidden': 'true' }, '/')]
          : []),
        el('span', null, data.name ?? (data.serial ? hex(data.serial) : 'Nobody chosen')),
      );
      if (data.serial && document.activeElement !== parts.propsSerial)
        parts.propsSerial.value = hex(data.serial);
      if (!data.serial || data.missing) {
        parts.hero.hidden = !data.missing;
        parts.hero.replaceChildren(el('p', { class: 'notice warn' }, data.missing ?? ''));
        parts.groups.replaceChildren();
        parts.list.replaceChildren(
          el(
            'p',
            { class: 'empty' },
            data.missing
              ? 'Type another serial, or pick someone or something in the game.'
              : 'Type a serial, or pick someone or something in the game: a player, a creature or an item.',
          ),
        );
        parts.foot.textContent = '';
        return;
      }

      parts.hero.hidden = false;
      const spot = propsSpot(data);
      parts.hero.replaceChildren(
        el(
          'div',
          { class: 'props-who' },
          propsPicture(data),
          el('div', null, el('h2', null, data.name), el('div', { class: 'muted' }, data.summary)),
        ),
        el(
          'div',
          { class: 'row' },
          !data.mayChange && tag('of your rank or higher: not to be changed', 'warn'),
          spot && button('Go there', () => goToSpot(spot.x, spot.y, spot.map)),
          data.is === 'player' &&
            data.mayChange &&
            button('Bring here', () => bringHere(data.serial)),
          data.is === 'player' && button('Character page', () => openCharacter(data.serial)),
        ),
      );

      const total = data.groups.reduce((n, group) => n + group.lines.length, 0);
      const searching = propsPage.search !== '';
      // A group it has none of (a thing has no skills) is not the one shown.
      const group =
        propsPage.group === 'all' || data.groups.some((one) => one.key === propsPage.group)
          ? propsPage.group
          : (data.groups[0]?.key ?? 'all');
      parts.groups.replaceChildren(
        tabs(
          'Groups',
          [
            ...data.groups.map((one) => [one.key, `${one.title} ${one.lines.length}`]),
            ['all', `All ${total}`],
          ],
          searching || data.inside ? (searching ? 'all' : null) : group,
          (key) => {
            propsPage.group = key;
            propsPage.inside = null;
            // A group chosen is shown whole, as the game's window does.
            propsPage.search = '';
            parts.propsSearch.value = '';
            redraw();
          },
        ),
      );

      const inside = data.inside ?? null;
      const lines = (
        inside
          ? inside.lines
          : searching || group === 'all'
            ? data.groups.flatMap((one) => one.lines)
            : (data.groups.find((one) => one.key === group)?.lines ?? [])
      ).filter(
        (one) =>
          !searching ||
          `${one.label}\n${one.name}\n${one.value}`.toLowerCase().includes(propsPage.search),
      );
      const changed = new Set(data.changed);
      const value = (one) => {
        if (one.links?.length > 0)
          return one.links.map((link) =>
            el(
              'div',
              null,
              button(link.name, () => openProps(link.serial), 'link'),
              ' ',
              el('span', { class: 'muted mono' }, hex(link.serial)),
            ),
          );
        return one.value === '' ? el('span', { class: 'muted' }, '—') : one.value;
      };
      parts.list.replaceChildren(
        // Where a list or record a script keeps is opened: the way up, where it is, and a way to add to it.
        ...(inside
          ? [
              el(
                'div',
                { class: 'row props-inside' },
                button('Up', propsUp),
                el('strong', { class: 'grow' }, `In ${inside.title}`),
                data.mayChange &&
                  button(inside.kind === 'list' ? 'Add to the end…' : 'Add an entry…', () =>
                    addPropsEntry(data),
                  ),
              ),
            ]
          : []),
        table(
          ['Property', 'Value', ''],
          lines.map((one) =>
            el(
              'tr',
              { class: changed.has(one.name) ? 'changed' : false },
              el(
                'td',
                null,
                one.label,
                one.label.toLowerCase() !== one.name.toLowerCase() &&
                  el('div', { class: 'muted mono prop-name' }, one.name),
              ),
              el('td', { class: 'prop-value' }, value(one)),
              el(
                'td',
                { class: 'act' },
                one.opens && button('Edit', () => propsInto(one.name)),
                data.mayChange &&
                  one.set !== undefined &&
                  button('Set…', () => setPropsLine(data, one)),
                data.mayChange &&
                  one.removable &&
                  button('Remove', () =>
                    act(
                      '/api/props/remove',
                      { serial: data.serial, name: one.name },
                      {
                        title: `Take ${one.label} out?`,
                        text: `It is ${one.value || 'nothing'} now.`,
                        ok: 'Remove',
                      },
                    ),
                  ),
              ),
            ),
          ),
          searching
            ? `Nothing here matches "${propsPage.search}".`
            : inside
              ? 'It is empty: Add puts something in it.'
              : 'Nothing to show in this group.',
        ),
      );
      parts.foot.textContent = `${searching ? `${lines.length} of ${total} match` : `${lines.length} of ${total}`} · lit: changed in the last few seconds${data.mayChange ? ' · Set… changes one' : ''}`;
    },
  },

  content: {
    title: 'Scripts',
    lede: 'Every script the server runs: what each does, the settings it offers, and a switch for it. The data they work with is under Data.',
    enter(root) {
      // Which half of the page is on show, and how the scripts are narrowed: kept while the panel is open.
      state.contentView ??= 'scripts';
      state.scriptOnly ??= [];
      state.scriptOpen ??= {};
      state.scriptView ??= 'list';
      // What is made on the panel is loaded as the page opens on it.
      if (state.contentView === 'made') setTimeout(() => void loadMade(), 0);
      if (
        !['all', 'System', 'Spell', 'Skill', 'Creature', 'Item', 'Engine'].includes(
          state.scriptKind,
        )
      )
        state.scriptKind = 'all';
      let typing;
      const search = el('input', {
        type: 'search',
        class: 'search',
        placeholder: 'Find a creature, a weapon, armour or a recipe',
        value: state.search,
        'aria-label': 'Search creatures, weapons, armour and recipes',
        oninput: () => {
          clearTimeout(typing);
          typing = setTimeout(() => {
            state.search = search.value.trim();
            refresh(true);
          }, 250);
        },
      });
      const find = searchBox(
        'Find a script, a command or a setting',
        state.scriptSearch,
        (text) => {
          state.scriptSearch = text;
          redraw();
        },
      );
      const scriptsOn = state.contentView === 'scripts';
      root.append(
        el(
          'div',
          { class: 'row script-bar' },
          // The scripts, or the data they work with: two things, so two views, one at a time.
          tabs(
            'Scripts, or the data they work with',
            [
              ['scripts', 'Scripts'],
              ['data', 'Data'],
              ['made', 'Made on the panel'],
            ],
            state.contentView,
            (view) => {
              state.contentView = view;
              go('content');
            },
            'seg',
          ),
          scriptsOn
            ? button('Reload scripts', () => {
                // Reading every script again takes a while: said until it is done.
                notice('Reading the scripts again…', false, true);
                return act('/api/scripts/reload', {});
              })
            : state.contentView === 'data'
              ? button('Reload content from disk', () => {
                  notice('Reading the content from disk again…', false, true);
                  return act('/api/content/reload', {});
                })
              : '',
        ),
        // Things made on the panel as JSON, of every kind: effects, encounters, a script's own.
        (parts.madeView = el('div', { hidden: state.contentView !== 'made' })),
        (parts.scriptAlert = el('div', {
          class: 'notice failed script-alert',
          role: 'alert',
          hidden: true,
        })),
        card(
          { hidden: !scriptsOn },
          (parts.scripts = el(
            'div',
            { class: 'scripts' },
            el(
              'div',
              { class: 'script-side' },
              el(
                'div',
                { class: 'script-filters' },
                find,
                (parts.scriptKinds = el('div')),
                (parts.scriptOnly = el('div', {
                  class: 'only',
                  role: 'group',
                  'aria-label': 'Only those that are',
                })),
              ),
              (parts.scriptList = el('div', {
                class: 'script-list',
                role: 'listbox',
                'aria-label': 'Scripts',
              })),
            ),
            (parts.scriptDetail = el('div', { class: 'script-detail' })),
          )),
          (parts.scriptsFoot = el('p', { class: 'card-foot' })),
        ),
        card(
          { hidden: state.contentView !== 'data' },
          el(
            'div',
            { class: 'card-head tabbed' },
            (parts.tabs = el('div', { class: 'grow' })),
            search,
          ),
          (parts.list = el('div')),
          (parts.foot = el('p', { class: 'card-foot' })),
        ),
      );
    },
    fetch: async (api) => {
      const q = encodeURIComponent(state.search);
      const [creatures, weapons, armour, crafts, scripts] = await Promise.all([
        api(`/api/creatures?q=${q}`),
        api(`/api/weapons?q=${q}`),
        api(`/api/armour?q=${q}`),
        api(`/api/crafts?q=${q}`),
        api('/api/scripts'),
      ]);
      // Creatures are listed without their settings, there being hundreds of them: those of the one being looked at are asked for.
      const creature = /#creature:(.+)$/.exec(state.scriptPick ?? '');
      const pickedSettings = creature
        ? await api(
            `/api/scripts/settings?script=${encodeURIComponent(`creature:${creature[1].toLowerCase()}`)}`,
          ).catch(otherwise(null, 403, 404))
        : null;
      return { ...creatures, weapons, armour, crafts, scripts: { ...scripts, pickedSettings } };
    },
    draw({ total, creatures, weapons, armour, crafts, scripts }) {
      // Drawn afresh whenever anything has changed, and otherwise too unless a setting is being typed into.
      const typingIn =
        parts.scriptDetail.contains(document.activeElement) &&
        document.activeElement.matches('input, select');
      if (
        changed('scripts', [scripts, state.scriptKind, state.scriptSearch, state.scriptPick]) ||
        !typingIn
      ) {
        const WHEN = {
          onSpawn: 'on appearing',
          onThink: 'as it thinks',
          onNotice: 'on noticing a player',
          onSpeech: 'when spoken near',
          onUse: 'when used',
          onSwing: 'before it swings',
          onHit: 'when it hits',
          onHurt: 'when hurt',
          onDeath: 'on dying',
          onEquip: 'when put on',
          onUnequip: 'when taken off',
          onStep: 'when stepped on',
          onOrder: 'when told to',
          onReceive: 'when something is dropped on it',
          onLook: 'when looked at',
          onStruck: 'when its wearer is struck',
          onDrop: 'when put down',
          onDecay: 'when its time on the ground is up',
        };
        const does = (hooks, abilities = []) =>
          [...abilities, ...hooks.map((hook) => WHEN[hook] ?? hook)].join(', ') || 'Numbers only';
        // A system is a whole feature; say what it has set up, in the order a person would ask.
        const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
        const RULES = {
          harm: 'harming',
          cast: 'casting',
          use: 'using things',
          lift: 'taking things',
          drop: 'leaving things',
          step: 'where one may walk',
          speak: 'speech',
          skill: 'using skills',
          equip: 'what is worn',
          buy: 'buying',
          sell: 'selling',
        };
        const ADJUSTS = {
          hitChance: 'the chance of a hit',
          damage: 'how hard blows land',
          spellDamage: 'how hard spells land',
          skillGain: 'how fast skills improve',
          buyPrice: 'what vendors ask',
          sellPrice: 'what vendors pay',
        };
        const systemDoes = (sys) =>
          [
            sys.commands.length > 0 &&
              `adds ${sys.commands.map((c) => `[${c.name}${c.access === 'player' ? '' : ` (${c.access})`}`).join(', ')}`,
            sys.regions.length > 0 && `marks out ${sys.regions.map((r) => r.name).join(', ')}`,
            (sys.rules ?? []).length > 0 &&
              `has rules on ${sys.rules.map((rule) => RULES[rule] ?? rule).join(', ')}`,
            (sys.adjusts ?? []).length > 0 &&
              `changes ${sys.adjusts.map((what) => ADJUSTS[what] ?? what).join(', ')}`,
            (sys.packets ?? []).length > 0 &&
              `reads the client's packets ${sys.packets.map((id) => `0x${id.toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}`,
            sys.events.includes('player.enter') && 'is told of arrivals',
            sys.events.includes('player.leave') && 'is told of departures',
            sys.events.some((type) => !/^player\.(enter|leave)$/.test(type)) &&
              `follows ${[...new Set(sys.events)].filter((type) => !/^player\.(enter|leave)$/.test(type)).join(', ')}`,
            sys.listens.speech && 'listens to what is said',
            sys.listens.deaths && 'is told of deaths',
            sys.timers > 0 && `runs on ${count(sys.timers, 'timer', 'timers')}`,
            sys.keeps > 0 && `keeps ${count(sys.keeps, 'record', 'records')}`,
          ]
            .filter(Boolean)
            .join('; ') || 'has set nothing up of its own';
        const AIMED = {
          self: 'cast on oneself',
          harmful: 'cast to harm someone',
          helpful: 'cast to help someone',
          spot: 'cast at a spot',
          item: 'cast on an item',
        };
        // The school a spell of a book is of, by its place: as the client numbers each school's book.
        const schoolOf = (book) =>
          book >= 678 && book <= 693
            ? 'Mysticism'
            : book >= 601 && book <= 616
              ? 'Spellweaving'
              : book >= 501 && book <= 508
                ? 'Ninjitsu'
                : book >= 401 && book <= 406
                  ? 'Bushido'
                  : book >= 201 && book <= 210
                    ? 'Chivalry'
                    : book >= 101 && book <= 117
                      ? 'Necromancy'
                      : 'Magery';
        const spellDoes = (sp) => {
          const how =
            sp.book === null
              ? 'not in the spellbook: learnt and cast from [spells, or handed out by a script'
              : sp.replaces
                ? `in the spellbook, in place of ${sp.replaces}`
                : `in the ${schoolOf(sp.book)} book, spell ${sp.book}`;
          return `Circle ${sp.circle}, ${AIMED[sp.target] ?? sp.target}; ${how}${sp.reagents.length > 0 ? `; uses ${sp.reagents.join(', ')}` : ''}`;
        };
        const skillDoes = (sk) => {
          const what = !sk.own
            ? 'What using it from the skill list does'
            : sk.usable
              ? "A skill of this shard's own, seen and used from [skills"
              : "A skill of this shard's own, tested by other scripts and seen in [skills";
          return sk.usable
            ? `${what}; ${count(sk.delay, 'second', 'seconds')} before another skill`
            : what;
        };

        // Every script as one list, each with what it is, what it does, and what it offers.
        const made = (kind, entry, name, shown, what) => {
          const settings = entry.settings ?? [];
          // How many settings it has and how many are changed: counted from the settings, or for a creature as the server counted them.
          return {
            ...entry,
            kind,
            name,
            shown,
            what,
            game: entry.file.startsWith('game/'),
            settings,
            settingCount: entry.settingCount ?? settings.length,
            changedCount: entry.changedCount ?? settings.filter((st) => st.changed).length,
          };
        };
        const all = [
          ...(scripts.systems ?? []).map((sys) => ({
            ...made('System', sys, sys.key, '', systemDoes(sys)),
            about: sys.about,
          })),
          ...(scripts.spells ?? []).map((sp) =>
            made('Spell', sp, sp.name ?? sp.key, sp.words, spellDoes(sp)),
          ),
          ...(scripts.skills ?? []).map((sk) => made('Skill', sk, sk.key, '', skillDoes(sk))),
          ...scripts.creatures.map((k) =>
            made(
              'Creature',
              k,
              k.key,
              k.name,
              does(k.hooks, [...(k.traits ?? []), ...k.abilities]) +
                (k.loot ? `, ${k.loot} kinds of loot` : ''),
            ),
          ),
          ...scripts.items.map((k) =>
            made(
              'Item',
              k,
              k.key,
              k.name,
              does(
                k.hooks,
                [
                  k.weapon && 'a weapon',
                  k.armour !== null && 'armour',
                  k.everyOne && 'every one with its graphic',
                  k.plain && 'a name for the plain item of its graphic',
                ].filter(Boolean),
              ),
            ),
          ),
          ...(scripts.kernels ?? []).map((k) =>
            made(
              'Engine',
              k,
              k.key,
              '',
              "How the server's own parts ask the system of this name: written against the server itself, not the handles. Set up once as the server starts; a change takes a restart.",
            ),
          ),
          ...(scripts.off ?? []).map((k) => ({
            ...made(
              `${k.made[0].toUpperCase()}${k.made.slice(1)}`,
              k,
              k.key,
              '',
              'Switched off: the server passes it over when it reads the scripts.',
            ),
            game: k.game,
            off: true,
          })),
          // Written for other eras than the world's: read, and put to no use unless mixed in.
          ...(scripts.outOfEra ?? []).map((k) => ({
            ...made(
              `${k.made[0].toUpperCase()}${k.made.slice(1)}`,
              k,
              k.key,
              '',
              `Written for use ${k.eras}, and the world is in ${scripts.era?.name ?? 'another era'}: not in use unless mixed in.`,
            ),
            game: k.game,
            off: true,
            otherEra: true,
          })),
        ];
        // What went wrong in a script is filed under what kind of thing it is and its name, or under its file if it would not load.
        const errorsOf = (it) =>
          scripts.errors.filter(
            (e) =>
              e.where === it.file ||
              e.where === `${it.kind.toLowerCase()} ${it.key}` ||
              e.where.startsWith(`${it.kind.toLowerCase()} ${it.key},`),
          );
        const idOf = (it) => it.ref ?? `engine:${it.key}`;
        // Opened at a script's address: that script, shown whatever the list was narrowed to.
        if (state.scriptWanted) {
          const wanted = all.find((it) => scriptWords(idOf(it), it.kind) === state.scriptWanted);
          if (wanted) {
            Object.assign(state, {
              scriptPick: idOf(wanted),
              scriptKind: 'all',
              scriptOnly: [],
              scriptSearch: '',
              scriptView: 'detail',
              scriptAllSettings: false,
              scriptAddress: state.scriptWanted,
            });
          } else {
            // No script goes by that name here: the address says the page alone.
            state.scriptAddress = null;
            history.replaceState(null, '', addressOf());
          }
          state.scriptWanted = null;
        }
        // What kind of thing a script is, and what is so of it now, are two questions: one is chosen, the others are added.
        const KINDS = [
          ['all', 'All'],
          ['System', 'Systems'],
          ['Spell', 'Spells'],
          ['Skill', 'Skills'],
          ['Creature', 'Creatures'],
          ['Item', 'Items'],
          ['Engine', 'Engines'],
        ];
        const ONLY = [
          ['changed', 'Changed', (it) => it.changedCount > 0, 'warn'],
          ['off', 'Switched off', (it) => it.off === true && !it.otherEra, ''],
          ['wrong', 'Went wrong', (it) => errorsOf(it).length > 0, 'bad'],
          ['shard', "This shard's", (it) => !it.game, 'info'],
          ['eras', 'Other eras', (it) => it.otherEra === true || it.mixed === true, 'info'],
          // Every creature has its numbers as settings, so this is kept for the scripts that offer some of their own.
          [
            'settings',
            'With settings',
            (it) => it.kind !== 'Creature' && it.settings.length > 0,
            '',
          ],
        ];
        const inKind = (it, kind) => kind === 'all' || it.kind === kind;
        const typed = state.scriptSearch;
        const only = ONLY.filter(([key]) => state.scriptOnly.includes(key));
        const listed = all.filter(
          (it) =>
            inKind(it, state.scriptKind) &&
            only.every(([, , test]) => test(it)) &&
            (typed === '' ||
              `${it.name} ${it.shown} ${it.file} ${it.about ?? ''} ${it.what} ${it.settings.map((st) => st.label).join(' ')}`
                .toLowerCase()
                .includes(typed)),
        );
        const picked = listed.find((it) => idOf(it) === state.scriptPick) ?? listed[0];
        // In a narrow window the list and the one chosen take turns; the stylesheet reads which.
        parts.scripts.dataset.view = picked ? state.scriptView : 'list';

        parts.scriptKinds.replaceChildren(
          chips(
            'Kind of script',
            KINDS.map(([kind, label]) => [
              kind,
              `${label} ${all.filter((it) => inKind(it, kind)).length}`,
            ]),
            state.scriptKind,
            (kind) => {
              state.scriptKind = kind;
              redraw();
            },
          ),
        );
        parts.scriptOnly.replaceChildren(
          el('span', { class: 'muted' }, 'Only'),
          ...ONLY.map(([key, label, test, tone]) => {
            const on = state.scriptOnly.includes(key);
            const n = all.filter(test).length;
            // A state nothing is in is not offered, unless it is the one being looked for.
            if (n === 0 && !on) return null;
            return el(
              'button',
              {
                type: 'button',
                class: `only-chip ${tone}`.trim(),
                'aria-pressed': String(on),
                onclick: () => (
                  (state.scriptOnly = on
                    ? state.scriptOnly.filter((k) => k !== key)
                    : [...state.scriptOnly, key]),
                  redraw()
                ),
              },
              `${label} ${n}`,
            );
          }).filter(Boolean),
        );

        // The list, under a heading for each kind that opens and shuts: there are hundreds of creatures and a handful of systems.
        const narrowed = typed !== '' || only.length > 0 || state.scriptKind !== 'all';
        const row = (it) =>
          el(
            'button',
            {
              type: 'button',
              class: 'script-row',
              role: 'option',
              'aria-selected': String(it === picked),
              onclick: () => {
                Object.assign(state, {
                  scriptPick: idOf(it),
                  scriptView: 'detail',
                  scriptAllSettings: false,
                  scriptAddress: scriptWords(idOf(it), it.kind),
                });
                showAddress();
                redraw();
                if (it.kind === 'Creature') refresh(true);
              },
            },
            el(
              'span',
              { class: 'script-line' },
              el(
                'span',
                { class: 'script-name' },
                it.name,
                it.shown && it.kind !== 'Spell' && el('span', { class: 'muted' }, ` ${it.shown}`),
              ),
              el(
                'span',
                { class: 'script-tags' },
                !it.game && tag('shard', 'info'),
                it.otherEra && tag('other era'),
                it.mixed && tag('mixed in', 'warn'),
                it.off && !it.otherEra && tag('off'),
                it.changedCount > 0 && tag(`${it.changedCount} changed`, 'warn'),
                errorsOf(it).length > 0 && tag('went wrong', true),
              ),
            ),
            el('span', { class: 'script-about' }, it.about ?? it.what),
          );
        parts.scriptList.replaceChildren(
          ...(listed.length === 0
            ? [
                el(
                  'p',
                  { class: 'empty' },
                  all.length === 0 ? 'No scripts are loaded.' : 'No script matches that.',
                ),
              ]
            : KINDS.slice(1)
                .map(([kind, label]) => [kind, label, listed.filter((it) => it.kind === kind)])
                .filter(([, , rows]) => rows.length > 0)
                .map(([kind, label, rows]) => {
                  // Open if it was opened, or if the list has been narrowed, or if it holds the one being looked at.
                  const open = state.scriptOpen[kind] ?? (narrowed || kind === picked?.kind);
                  return el(
                    'div',
                    { class: 'script-group' },
                    el(
                      'button',
                      {
                        type: 'button',
                        class: 'script-head',
                        'aria-expanded': String(open),
                        onclick: () => ((state.scriptOpen[kind] = !open), redraw()),
                      },
                      el('span', null, label),
                      el('span', { class: 'muted' }, rows.length.toLocaleString()),
                    ),
                    ...(open ? rows.map(row) : []),
                  );
                })),
        );

        const admin = state.role === 'admin';
        const say = (value) =>
          typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value);
        const settingRow = (it, st) => {
          const id = `setting-${st.key}`;
          const save = (value) =>
            act('/api/scripts/setting', { script: it.script, key: st.key, value });
          let control;
          if (st.type === 'boolean')
            control = el('input', {
              id,
              type: 'checkbox',
              checked: st.value === true,
              disabled: !admin,
              onchange: () => save(control.checked),
            });
          else if (st.type === 'choice')
            control = el(
              'select',
              { id, disabled: !admin, onchange: () => save(control.value) },
              ...st.options.map((option) =>
                el('option', { value: option, selected: option === st.value }, option),
              ),
            );
          else if (st.type === 'number')
            control = el('input', {
              id,
              type: 'number',
              value: st.value,
              min: st.min ?? '',
              max: st.max ?? '',
              step: st.step ?? 1,
              disabled: !admin,
              onchange: () => control.value !== '' && save(Number(control.value)),
            });
          else
            control = el('input', {
              id,
              type: 'text',
              value: st.value,
              maxlength: st.maxLength ?? 200,
              disabled: !admin,
              onchange: () => save(control.value),
            });
          const limits =
            st.type === 'number' && (st.min !== undefined || st.max !== undefined)
              ? ` It may be ${st.min !== undefined && st.max !== undefined ? `from ${st.min} to ${st.max}` : st.min !== undefined ? `${st.min} or more` : `${st.max} or less`}.`
              : '';
          return el(
            'div',
            { class: `setting ${st.type}${st.changed ? ' changed' : ''}` },
            el('label', { for: id }, st.label, st.changed && tag('changed', 'warn')),
            el(
              'div',
              { class: 'setting-control' },
              control,
              st.unit && el('span', { class: 'muted' }, st.unit),
            ),
            el('p', { class: 'setting-help' }, st.help ? `${st.help}${limits}` : limits.trim()),
            st.changed &&
              el(
                'p',
                { class: 'setting-help' },
                `The script has it at ${say(st.default)}. `,
                admin &&
                  button(
                    'Put it back',
                    () => act('/api/scripts/setting', { script: it.script, key: st.key }),
                    'link',
                  ),
              ),
          );
        };
        // What a script is and sets up, as a few named facts and not one long sentence.
        const facts = (it) => {
          const acts = (hooks) => hooks.map((hook) => WHEN[hook] ?? hook);
          if (it.off || it.kind === 'Engine' || it.kind === 'Skill') return [];
          if (it.kind === 'System') {
            return [
              [
                'Commands',
                it.commands.map(
                  (c) => `[${c.name}${c.access === 'player' ? '' : ` (${c.access})`}`,
                ),
                true,
              ],
              ['Marks out', it.regions.map((r) => r.name)],
              ['Rules on', (it.rules ?? []).map((rule) => RULES[rule] ?? rule)],
              ['Changes', (it.adjusts ?? []).map((what) => ADJUSTS[what] ?? what)],
              [
                'Reads packets',
                (it.packets ?? []).map(
                  (id) => `0x${id.toString(16).toUpperCase().padStart(2, '0')}`,
                ),
                true,
              ],
              [
                'Is told of',
                [
                  it.events.includes('player.enter') && 'arrivals',
                  it.events.includes('player.leave') && 'departures',
                  it.listens.deaths && 'deaths',
                  it.listens.speech && 'what is said',
                  ...[...new Set(it.events)].filter(
                    (type) => !/^player\.(enter|leave)$/.test(type),
                  ),
                ].filter(Boolean),
              ],
              ['Runs on', it.timers > 0 ? [count(it.timers, 'timer', 'timers')] : []],
              ['Keeps', it.keeps > 0 ? [count(it.keeps, 'record', 'records')] : []],
            ];
          }
          if (it.kind === 'Spell') {
            return [
              ['Words', it.shown ? [it.shown] : []],
              ['Circle', [it.circle]],
              ['Is', [AIMED[it.target] ?? it.target]],
              [
                'Spellbook',
                [
                  it.book === null
                    ? 'not in it: learnt and cast from [spells, or handed out by a script'
                    : it.replaces
                      ? `in place of ${it.replaces}`
                      : `${schoolOf(it.book)}, spell ${it.book}`,
                ],
              ],
              ['Uses', it.reagents],
            ];
          }
          if (it.kind === 'Creature')
            return [
              ['Can', [...(it.traits ?? []), ...it.abilities]],
              ['Acts', acts(it.hooks)],
              ['Leaves', it.loot ? [`${it.loot} kinds of loot`] : []],
            ];
          return [
            [
              'Is',
              [
                it.weapon && 'a weapon',
                it.armour !== null && it.armour !== undefined && 'armour',
                it.everyOne && 'every one with its graphic',
                it.plain && 'a name for the plain item of its graphic',
              ].filter(Boolean),
            ],
            ['Acts', acts(it.hooks)],
          ];
        };
        const detail = (it) => {
          const wrong = errorsOf(it);
          // A creature's settings are asked for when it is the one looked at; until they are here, there is nothing to show.
          const mine =
            it.kind !== 'Creature' || it.off
              ? it.settings
              : scripts.pickedSettings?.script === it.script
                ? scripts.pickedSettings.settings
                : null;
          if (mine === null && state.scriptAsked !== it.script) {
            state.scriptAsked = it.script;
            state.scriptPick = idOf(it);
            setTimeout(() => refresh(true));
          }
          it = { ...it, settings: mine ?? [] };
          const switchOff = () =>
            act(
              '/api/scripts/switch',
              { ref: it.ref, on: false },
              {
                title: `Switch off the ${it.kind.toLowerCase()} ${it.name}?`,
                text: it.game
                  ? "This is one of the game's own scripts. With it off, what it does stops for everyone until it is switched on again."
                  : "What it does stops until it is switched on again. If it stood in for one of the game's own, the game's comes back.",
                ok: 'Switch off',
              },
            );
          const known = facts(it).filter(([, values]) => values.length > 0);
          const altered = it.settings.filter((st) => st.changed);
          // What has been changed comes first; a long list is folded to those and a few more until asked for.
          const ordered = [...altered, ...it.settings.filter((st) => !st.changed)];
          const shown =
            ordered.length > 6 && !state.scriptAllSettings
              ? ordered.slice(0, Math.max(4, altered.length))
              : ordered;
          const canSwitch = it.kind !== 'Engine' && admin;
          const era = scripts.era?.name ?? 'this era';
          // Mixing an era's script into another is offered, and warned about: rules of different eras were not made to go together.
          const mixIn = () =>
            act(
              '/api/scripts/switch',
              { ref: it.ref, on: true },
              {
                title: `Mix in the ${it.kind.toLowerCase()} ${it.name}?`,
                text: `It is written for use ${it.eras}, and the world is in ${era}. Mixed in, it is used beside this era's scripts, and takes the place of any script of its name. Rules from different eras were not made to go together, so try it before players meet it. Switching it off again takes it out.`,
                ok: 'Mix it in',
              },
            );
          const switchLabel = it.otherEra
            ? 'Not in this era'
            : it.mixed
              ? 'Mixed in'
              : it.off
                ? 'Switched off'
                : 'Running';
          const onSwitch = () =>
            it.otherEra
              ? mixIn()
              : it.off
                ? act('/api/scripts/switch', { ref: it.ref, on: true })
                : switchOff();
          // What one from another era says of itself is a whole sentence already; a system's own line is put as what it does.
          const sentence = it.otherEra
            ? it.what
            : `${it.kind === 'System' ? 'It ' : ''}${it.kind === 'System' ? `${it.what[0].toLowerCase()}${it.what.slice(1)}` : `${it.what[0].toUpperCase()}${it.what.slice(1)}`}${it.what.endsWith('.') ? '' : '.'}`;
          return [
            button(
              '‹ All scripts',
              () => ((state.scriptView = 'list'), redraw()),
              'link script-back',
            ),
            el(
              'div',
              { class: 'script-top' },
              el(
                'div',
                null,
                el(
                  'div',
                  { class: 'script-title' },
                  el('h2', null, it.name),
                  tag(it.kind),
                  tag(it.game ? "the game's own" : "this shard's", it.game ? '' : 'info'),
                  it.off && !it.otherEra && tag('switched off', true),
                  it.eras && tag(it.eras, 'info'),
                  it.mixed && tag('mixed in', 'warn'),
                ),
                el('p', { class: 'mono muted' }, it.file),
                it.mixed &&
                  el(
                    'p',
                    { class: 'muted' },
                    `Written for use ${it.eras}, and mixed into ${era} by staff. Switch it off to take it out again.`,
                  ),
              ),
              canSwitch &&
                el(
                  'label',
                  {
                    class: 'switch-line',
                    title: it.otherEra
                      ? 'Switching it on mixes it into this era, after a warning.'
                      : it.off
                        ? 'Switching it on reads the scripts again, and it runs.'
                        : 'Switching it off reads the scripts again without it.',
                  },
                  switchLabel,
                  el('button', {
                    type: 'button',
                    role: 'switch',
                    class: 'switch',
                    'aria-checked': String(!it.off),
                    'aria-label': it.otherEra
                      ? 'Mix this script in'
                      : it.off
                        ? 'Switch this script on'
                        : 'Switch this script off',
                    onclick: onSwitch,
                  }),
                ),
            ),
            wrong.length > 0 &&
              el(
                'div',
                { class: 'script-wrong' },
                el('strong', null, 'It has gone wrong.'),
                table(
                  ['In', 'What', 'When'],
                  wrong
                    .slice(0, 10)
                    .map((e) =>
                      el(
                        'tr',
                        null,
                        el('td', null, e.where),
                        el('td', null, e.message),
                        el('td', null, new Date(e.time).toLocaleTimeString()),
                      ),
                    ),
                  '',
                ),
              ),
            it.shown &&
              it.kind !== 'Spell' &&
              el('p', { class: 'muted' }, `Shown in the game as ${it.shown}`),
            it.about && el('p', null, it.about),
            known.length > 0
              ? el(
                  'dl',
                  { class: 'script-facts' },
                  ...known.flatMap(([name, values, mono]) => [
                    el('dt', null, name),
                    el(
                      'dd',
                      null,
                      ...values.map((value) =>
                        el('span', { class: mono ? 'fact mono' : 'fact' }, value),
                      ),
                    ),
                  ]),
                )
              : el('p', it.about ? { class: 'muted' } : null, sentence),
            !it.off && it.api && scriptControls(it.api),
            !it.off &&
              it.kind !== 'Engine' &&
              el(
                'div',
                { class: 'script-settings-head' },
                el('h3', null, 'Settings'),
                mine !== null &&
                  it.settings.length > 0 &&
                  el(
                    'span',
                    { class: 'muted' },
                    `${it.settings.length}${altered.length > 0 ? `, of which ${altered.length} changed` : ''}`,
                  ),
                admin &&
                  altered.length > 1 &&
                  button(
                    `Put all ${altered.length} back`,
                    async () => {
                      // One at a time, stopping at the first the server will not have.
                      for (const st of altered)
                        if (
                          !(await act('/api/scripts/setting', { script: it.script, key: st.key }))
                        )
                          break;
                    },
                    'link',
                  ),
              ),
            !it.off &&
              it.kind === 'Creature' &&
              mine !== null &&
              el(
                'p',
                { class: 'muted' },
                'Its numbers start as its script has them. A change takes hold at once: those alive are brought into line, and the next is made to the new numbers.',
              ),
            !it.off &&
              it.kind !== 'Engine' &&
              (mine === null
                ? el('p', { class: 'muted' }, 'Fetching its settings.')
                : it.settings.length === 0
                  ? el('p', { class: 'muted' }, 'This script offers no settings.')
                  : el(
                      'div',
                      { class: 'settings-list' },
                      ...shown.map((st) => settingRow(it, st)),
                      shown.length < ordered.length &&
                        button(
                          `Show the other ${ordered.length - shown.length} settings`,
                          () => ((state.scriptAllSettings = true), redraw()),
                          'quiet fold',
                        ),
                    )),
            !it.off &&
              it.settings.length > 0 &&
              !admin &&
              el('p', { class: 'muted' }, 'Settings are changed by admins.'),
          ].filter(Boolean);
        };
        parts.scriptDetail.replaceChildren(
          ...(picked
            ? detail(picked)
            : [
                el(
                  'p',
                  { class: 'empty' },
                  'Choose a script to see what it does and what it offers.',
                ),
              ]),
        );
        const failed = scripts.errors.length;
        // What has gone wrong is said at the top of the page, with a way straight to it.
        const wrongOnes = all.filter((it) => errorsOf(it).length > 0).length;
        parts.scriptAlert.hidden = failed === 0 || state.contentView !== 'scripts';
        parts.scriptAlert.replaceChildren(
          el(
            'span',
            null,
            `${count(failed, 'thing has', 'things have')} gone wrong since the scripts were read${wrongOnes > 0 ? `, in ${count(wrongOnes, 'script', 'scripts')}` : ''}.`,
          ),
          ...(wrongOnes > 0 && !state.scriptOnly.includes('wrong')
            ? [
                button(
                  'Show them',
                  () => (
                    Object.assign(state, { scriptOnly: ['wrong'], scriptKind: 'all' }),
                    redraw()
                  ),
                  'quiet small',
                ),
              ]
            : []),
        );
        parts.scriptsFoot.textContent = `${hostedService() ? `The game's own scripts come with the server${scripts.folder ? ", and the shard's own are in its scripts folder." : '; the shard has no folder for its own.'}` : `${scripts.gameFolder ? `The game's own are read from ${scripts.gameFolder}` : "The game's own scripts are not being read"}${scripts.folder ? `, and the shard's from ${scripts.folder}.` : "; no folder is set for the shard's own."}`} What a file under game/ describes, a shard's script of the same name replaces.${failed > 0 ? ` ${count(failed, 'thing has', 'things have')} gone wrong since the scripts were read; each is listed with its script.` : ''}`;
      }
      const loaded = state.status.content;
      const which = state.contentTab;
      parts.tabs.replaceChildren(
        tabs(
          'Kind of content',
          [
            ['creatures', `Creatures ${loaded.creatures.toLocaleString()}`],
            ['weapons', `Weapons ${loaded.weapons.toLocaleString()}`],
            ['armour', `Armour and shields ${loaded.armor.toLocaleString()}`],
            ['crafts', `Recipes ${(loaded.recipes ?? 0).toLocaleString()}`],
          ],
          which,
          (key) => {
            state.contentTab = key;
            redraw();
          },
        ),
      );
      const LAYERS = {
        1: 'One hand',
        2: 'Held (shield)',
        6: 'Head',
        7: 'Hands',
        10: 'Neck',
        13: 'Chest',
        17: 'Chest',
        19: 'Arms',
        22: 'Over the body',
        4: 'Legs',
        23: 'Legs',
        24: 'Legs',
        5: 'Chest',
        3: 'Feet',
      };
      const behaviour = (k) => {
        if (!k.invulnerable)
          return k.attacksOnSight ? tag('Attacks on sight', true) : tag('Fights back');
        return tag(
          [
            k.sells > 0 && `Sells ${k.sells} things`,
            k.healer && 'raises the dead',
            k.banker && 'keeps the bank',
          ]
            .filter(Boolean)
            .join(', ') || 'Cannot be harmed',
          'good',
        );
      };
      const lists = {
        creatures: () => [
          table(
            [
              'Name to use',
              'Shown as',
              'Behaviour',
              'Hit points',
              'Damage',
              'Between blows',
              'Wrestling',
              'Tactics',
              'Armour',
              'Gold',
              'Taming needed',
            ],
            creatures.map((k) =>
              el(
                'tr',
                null,
                el('td', { class: 'mono' }, k.key),
                el('td', null, el('strong', null, k.name)),
                el('td', null, behaviour(k)),
                el(
                  'td',
                  null,
                  k.hits[0] === k.hits[1] ? k.hits[0] : `${k.hits[0]} to ${k.hits[1]}`,
                ),
                el('td', null, `${k.damage[0]} to ${k.damage[1]}`),
                el('td', null, `${k.swingSeconds} s`),
                el('td', null, k.wrestling),
                el('td', null, k.tactics),
                el('td', null, k.armor),
                el('td', null, k.gold ? `${k.gold[0]} to ${k.gold[1]}` : 'None'),
                el(
                  'td',
                  null,
                  k.taming === null || k.taming === undefined
                    ? 'Cannot be tamed'
                    : k.taming <= 0
                      ? 'None'
                      : k.taming,
                ),
              ),
            ),
            'No creature matches that.',
          ),
          creatures.length,
          total,
        ],
        weapons: () => [
          table(
            [
              'Graphic',
              'Called',
              'Skill',
              'Damage',
              'Speed',
              'Between blows',
              'Strength needed',
              'Shoots',
              'Special moves',
            ],
            weapons.weapons.map((w) =>
              el(
                'tr',
                null,
                el('td', { class: 'mono' }, hex(w.itemId)),
                el(
                  'td',
                  null,
                  w.name ? el('strong', null, w.name) : el('span', { class: 'muted' }, 'Unnamed'),
                  // A weapon only from a later era (the smith's hammer, a tool before Age of Shadows): its numbers are that era's.
                  w.since === 'aos'
                    ? el('div', { class: 'muted' }, 'A weapon from Age of Shadows on')
                    : w.since
                      ? el('div', { class: 'muted' }, `A weapon from ${w.since} on`)
                      : null,
                ),
                el('td', null, w.skill),
                el('td', null, `${w.damage[0]} to ${w.damage[1]}`),
                el('td', null, w.speed),
                el('td', null, `${w.swingSeconds} s`),
                el('td', null, w.strength || 'None'),
                el(
                  'td',
                  null,
                  // A thrown weapon (Stygian Abyss's) uses nothing up and comes back.
                  w.ranged?.thrown
                    ? `Thrown, comes back; ${w.ranged.range - 3} to ${w.ranged.range} tiles by strength`
                    : w.ranged
                      ? `${w.ranged.ammoName || hex(w.ranged.ammo)}, ${w.ranged.range} tiles`
                      : 'No',
                ),
                // The era's own: none before Age of Shadows.
                el('td', null, w.moves ? w.moves.map(moveName).join(', ') : 'None'),
              ),
            ),
            'No weapon matches that.',
          ),
          weapons.weapons.length,
          weapons.total,
        ],
        armour: () => [
          table(
            ['Graphic', 'Called', 'Rating', 'Worn on', 'Meditation'],
            armour.armour.map((a) =>
              el(
                'tr',
                null,
                el('td', { class: 'mono' }, hex(a.itemId)),
                el(
                  'td',
                  null,
                  a.name ? el('strong', null, a.name) : el('span', { class: 'muted' }, 'Unnamed'),
                  a.shield && tag('shield'),
                ),
                el('td', null, a.rating),
                el('td', null, LAYERS[a.layer] ?? (a.layer ? `Layer ${a.layer}` : 'Not known')),
                el(
                  'td',
                  null,
                  a.hindersMeditation === 0
                    ? 'Allowed'
                    : a.hindersMeditation === 0.5
                      ? 'Half hindered'
                      : 'Hindered',
                ),
              ),
            ),
            'No armour matches that.',
          ),
          armour.armour.length,
          armour.total,
        ],
        crafts: () => [
          table(
            [
              'Graphic',
              'Makes',
              'Trade',
              'Listed under',
              'Skill to try',
              'Never fails at',
              'Made of',
            ],
            crafts.recipes.map((r) =>
              el(
                'tr',
                null,
                el(
                  'td',
                  { class: 'mono' },
                  `0x${r.itemId.toString(16).toUpperCase().padStart(4, '0')}`,
                ),
                el('td', null, thumbnail(r.itemId), el('strong', null, r.name)),
                el('td', null, `${r.trade} (${r.skill})`),
                el('td', null, r.group),
                el(
                  'td',
                  null,
                  [
                    Math.max(0, r.least),
                    ...r.alsoSkills.map((also) => `${also.skill} ${also.least}`),
                  ].join(', '),
                ),
                el('td', null, r.most),
                el('td', null, r.needs.map((need) => `${need.amount} ${need.name}`).join(', ')),
              ),
            ),
            'No recipe matches that.',
          ),
          crafts.recipes.length,
          crafts.total,
        ],
      };
      const [list, shown, all] = lists[which]();
      parts.list.replaceChildren(list);
      parts.foot.textContent =
        all > shown
          ? `Showing the first ${shown} of ${all.toLocaleString()}. Type more to narrow it down.`
          : state.search
            ? `${shown.toLocaleString()} match "${state.search}".`
            : '';
    },
  },

  // ---- the first setup: one page at a time, each saved with the panel's own actions ----
  windows: {
    title: 'Windows',
    lede: 'Every window the scripts declare previews of, drawn as the client draws it from its own art; that art and its hues, to choose from; and the effects the scripts name, played as the client plays them.',
    enter: enterWindowsSection,
    fetch: (api) => api('/api/windows'),
    draw: drawWindowsSection,
  },

  onboarding: {
    title: 'Set up the shard',
    enter(root) {
      root.append(
        (parts.steps = el('ol', { class: 'steps', 'aria-label': 'Steps of the setup' })),
        (parts.page = el('div', { class: 'stack' })),
      );
    },
    fetch: (api) => api('/api/onboarding'),
    draw(data) {
      state.onboarding = data;
      const names = [...data.steps.map((key) => ONBOARDING_PAGES[key][0]), 'Finish'];
      const step = Math.min(Math.max(state.onboardStep ?? 0, 0), names.length - 1);
      $('lede').textContent =
        'A few pages to make the shard ready for players. Each can be skipped, and the setup opened again from Settings.';
      parts.steps.replaceChildren(
        ...names.map((name, i) => {
          const key = data.steps[i];
          const done = key && data.state.steps[key];
          return el(
            'li',
            { class: i === step ? 'current' : done ? 'done' : '' },
            button(name, () => {
              state.onboardStep = i;
              state.onboardDrawn = null;
              redraw();
            }),
          );
        }),
      );
      // A page is drawn when it is come to, and then left alone: what is typed into it is not wiped by the refresh.
      if (state.onboardDrawn === step) return;
      state.onboardDrawn = step;
      parts.page.replaceChildren(onboardingPage(step, data));
    },
  },

  // ---- the login service's first setup, on its panel ----
  serviceSetup: {
    title: 'Set up the login service',
    enter(root) {
      root.append(
        (parts.steps = el('ol', { class: 'steps', 'aria-label': 'Steps of the setup' })),
        (parts.page = el('div', { class: 'stack' })),
      );
    },
    fetch: (api) => api('/api/service/onboarding'),
    draw(data) {
      const names = ['Who logs in', 'Add shards', 'Admins', 'Finish'];
      const step = Math.min(Math.max(state.onboardStep ?? 0, 0), names.length - 1);
      $('lede').textContent =
        'A few pages to make the login service ready: who logs in, the shards, and its admins. Each can be skipped, and the setup opened again from the Login service page.';
      parts.steps.replaceChildren(
        ...names.map((name, i) => {
          const key = data.steps[i];
          const done = key && data.state.steps[key];
          return el(
            'li',
            { class: i === step ? 'current' : done ? 'done' : '' },
            button(name, () => {
              state.onboardStep = i;
              state.onboardDrawn = null;
              redraw();
            }),
          );
        }),
      );
      if (state.onboardDrawn !== step) {
        state.onboardDrawn = step;
        parts.page.replaceChildren(serviceSetupPage(step, data));
      }
      // The shards, kept current while the page waits for them: those the service runs from the moment they are
      // made, starting and then joined; and any run by hand, once they join.
      const joined = new Map(data.shards.map((shard) => [shard.name.toLowerCase(), shard]));
      const run = data.managed.available ? data.managed.shards : [];
      const reached = (shard) => (shard ? `${shard.address}:${shard.port}` : '');
      parts.setupShards?.replaceChildren(
        table(
          ['Shard', 'State', 'Era', 'Players reach it at'],
          [
            ...run.map((shard) => {
              const listed = joined.get(shard.name.toLowerCase());
              const [said, kind] = SHARD_STATES[shard.state] ?? [shard.state, ''];
              return el(
                'tr',
                null,
                el('td', null, shard.name),
                el(
                  'td',
                  null,
                  listed ? tag('joined', 'good') : tag(said, kind),
                  shard.state === 'starting' &&
                    !listed &&
                    el(
                      'small',
                      { class: 'muted' },
                      ' its world is being made or read: a minute or so',
                    ),
                ),
                el('td', null, listed?.eraName ?? ''),
                el('td', null, reached(listed)),
              );
            }),
            ...data.shards
              .filter(
                (shard) => !run.some((one) => one.name.toLowerCase() === shard.name.toLowerCase()),
              )
              .map((shard) =>
                el(
                  'tr',
                  null,
                  el('td', null, shard.name),
                  el(
                    'td',
                    null,
                    tag('joined', 'good'),
                    el('small', { class: 'muted' }, ' run by hand'),
                  ),
                  el('td', null, shard.eraName),
                  el('td', null, reached(shard)),
                ),
              ),
          ],
          'None yet.',
        ),
      );
    },
  },

  // ---- the login service's own page, on its panel ----
  service: {
    title: 'Login service',
    lede: 'What every shard shares: who logs in, the shards running, the admins who manage it all, and its settings.',
    enter(root) {
      const head = (title, ...rest) =>
        el('div', { class: 'card-head' }, el('h2', null, title), ...rest);
      const adding = el('input', {
        id: 'service-admin-name',
        placeholder: 'Account name',
        'aria-label': 'Account to make an admin',
        autocomplete: 'off',
      });
      root.append(
        el(
          'div',
          { class: 'split' },
          el(
            'div',
            { class: 'stack grow3' },
            card(null, head('Shards running'), (parts.shards = el('div'))),
            card(
              null,
              head('Shards the service runs'),
              (parts.managed = el('div')),
              (parts.maker = el('div')),
            ),
            card(
              null,
              head('Admins'),
              el(
                'p',
                { class: 'pad muted' },
                "An admin of the login service manages what every shard shares (accounts, bans, the firewall, the API's keys) and is an admin on every shard. Game masters and a shard's own admins are given their roles on that shard's Accounts page.",
              ),
              (parts.admins = el('div')),
              el(
                'form',
                {
                  class: 'row pad',
                  onsubmit: (event) => {
                    event.preventDefault();
                    const account = adding.value.trim();
                    if (!account) return;
                    act('/api/service/admins', { account, admin: true }).then(
                      (done) => done && (adding.value = ''),
                    );
                  },
                },
                adding,
                el('button', { type: 'submit' }, 'Make an admin'),
              ),
            ),
            card(null, head('Its log'), (parts.log = el('div', { class: 'log', tabindex: 0 }))),
          ),
          el(
            'div',
            { class: 'stack grow2' },
            card(
              null,
              head('Settings'),
              (parts.serviceRestart = el('div')),
              (parts.settings = el('div')),
            ),
            card(null, head('Where it listens'), (parts.ports = el('div', { class: 'pad' }))),
            card(
              { class: 'pad' },
              el(
                'p',
                { class: 'muted' },
                hostedService()
                  ? 'The first setup walks through who logs in, adding shards and the admins.'
                  : "The first setup walks through who logs in, adding shards (with the config a shard needs and the shards' secret) and the admins.",
              ),
              el(
                'div',
                { class: 'row' },
                button('Open the setup', () => {
                  state.onboardStep = 0;
                  state.onboardDrawn = null;
                  go('serviceSetup');
                }),
              ),
            ),
          ),
        ),
      );
    },
    fetch: async (api) => ({
      overview: await api('/api/service'),
      log: await api('/api/service/log'),
      managed: await api('/api/service/shards'),
    }),
    draw({ overview, log, managed }) {
      // The shards the service runs, and the form for a new one: drawn once, so what is typed into it stays.
      parts.managed.replaceChildren(managedShards(managed));
      if (!parts.maker.firstChild || state.shardMakerStale) {
        state.shardMakerStale = false;
        parts.maker.replaceChildren(shardMaker(managed));
      }
      $('lede').textContent =
        `${plural(overview.accounts, 'account', 'accounts')} shared by ${plural(overview.shards.length, 'shard', 'shards')} running, and ${plural(overview.firewall, 'firewall entry', 'firewall entries')}.`;
      parts.shards.replaceChildren(
        table(
          ['Shard', 'Era', 'Players', 'Players reach it at'],
          overview.shards.map((shard) =>
            el(
              'tr',
              null,
              el('td', { class: 'nowrap' }, shard.name),
              el('td', { class: 'nowrap' }, shard.eraName),
              el('td', { class: 'nowrap' }, shard.players.toLocaleString()),
              el('td', { class: 'nowrap' }, `${shard.address}:${shard.port}`),
            ),
          ),
          overview.hosted
            ? 'No shard is running. Make one below, or start one of those the service runs.'
            : 'No shard is running. Make one below, or start one with loginService and loginServiceSecret in its config.',
        ),
      );
      parts.admins.replaceChildren(
        table(
          ['Account', ''],
          overview.admins.map((account) =>
            el(
              'tr',
              null,
              el('td', null, account, ' ', account === state.me && tag('you', 'info')),
              el(
                'td',
                { class: 'actions' },
                account !== state.me &&
                  button('Stop being an admin', () =>
                    act(
                      '/api/service/admins',
                      { account, admin: false },
                      {
                        title: `${account} is no longer an admin?`,
                        text: 'They keep any role a shard gives them.',
                        ok: 'Stop being an admin',
                      },
                    ),
                  ),
              ),
            ),
          ),
          'No admins.',
        ),
      );
      // The settings form is drawn once: what is being typed into it is left alone while the page refreshes.
      if (!parts.settings.firstChild) {
        const inputs = new Map();
        const rows = overview.settings.map((spec) => {
          const id = `service-${spec.key}`;
          const value = overview.values[spec.key];
          const input =
            spec.type === 'boolean'
              ? el('input', { id, type: 'checkbox', checked: value === true })
              : el('input', {
                  id,
                  type: spec.type === 'number' ? 'number' : 'text',
                  value: value ?? '',
                  min: spec.type === 'number' ? 0 : undefined,
                });
          inputs.set(spec.key, input);
          return el(
            'div',
            { class: 'setting' },
            el(
              'div',
              { class: 'setting-text' },
              el(
                'div',
                { class: 'setting-name' },
                el('label', { for: id }, spec.label),
                spec.restart && el('span', { class: 'tags' }, tag('after restart')),
              ),
              el('p', { class: 'muted' }, spec.help),
            ),
            el('div', { class: 'setting-control' }, input),
          );
        });
        const read = (spec) => {
          const input = inputs.get(spec.key);
          if (spec.type === 'boolean') return input.checked;
          if (spec.type === 'number') return Number(input.value);
          return input.value.trim();
        };
        parts.settings.replaceChildren(
          el(
            'form',
            {
              class: 'settings',
              onsubmit: async (event) => {
                event.preventDefault();
                const now = (await api('/api/service')).values;
                const changes = {};
                for (const spec of overview.settings)
                  if (read(spec) !== now[spec.key]) changes[spec.key] = read(spec);
                if (Object.keys(changes).length === 0) return notice('Nothing was changed.');
                act('/api/service/settings', { changes });
              },
            },
            ...rows,
            el(
              'p',
              { class: 'pad muted' },
              overview.hosted
                ? 'Each takes effect at once, and is kept.'
                : overview.configFile
                  ? `Each is saved to ${overview.configFile}, and takes effect at once but those marked: they wait for the service to be restarted.`
                  : 'The service was started without a config file, so changes last until it stops.',
            ),
            el('div', { class: 'row pad' }, el('button', { type: 'submit' }, 'Save')),
          ),
        );
      }
      // A setting the service reads as it starts waits for a restart: say so, and offer it where the panel can.
      const waiting = overview.settings
        .filter((spec) => overview.pendingRestart.includes(spec.key))
        .map((spec) => spec.label);
      parts.serviceRestart.replaceChildren(
        ...(waiting.length === 0
          ? []
          : [
              el(
                'div',
                { class: 'pad row' },
                el(
                  'p',
                  { class: 'callout warn' },
                  `${waiting.join(', ')} ${waiting.length === 1 ? 'is' : 'are'} saved and ${waiting.length === 1 ? 'waits' : 'wait'} for the login service to be restarted.${overview.canRestart ? '' : ' Restart it from wherever it was started.'}`,
                ),
                overview.canRestart && button('Restart now', serviceRestart),
              ),
            ]),
      );
      const { ports } = overview;
      parts.ports.replaceChildren(
        el(
          'p',
          null,
          overview.hosted
            ? `Players log in at ${overview.hosted.publicAddress}, port ${overview.hosted.port}: that is what to give them for their client. Your host decides where the service listens.`
            : `Players log in on port ${ports.login}; shards connect on ${ports.service}; this panel is on ${ports.panel ?? 'no port'}, and the API on ${ports.api ?? 'no port (it is off)'}. Ports, the secret and folders are changed in the config file, and read when the service starts.`,
        ),
      );
      parts.log.replaceChildren(
        ...log.entries
          .slice(-200)
          .reverse()
          .map((e) =>
            el(
              'div',
              { class: `line ${e.level}` },
              `${new Date(e.time).toLocaleString([], { hour12: false })}  ${e.level.padEnd(5)}  ${e.message}`,
            ),
          ),
      );
    },
  },

  settings: {
    title: 'Settings',
    enter(root) {
      root.append((parts.form = el('div', { class: 'split' })));
    },
    fetch: async (api) => {
      const [settings, era] = await Promise.all([api('/api/settings'), api('/api/era')]);
      return { ...settings, era };
    },
    draw({
      settings,
      values,
      secretsSet,
      sharesAccounts,
      pendingRestart,
      configFile,
      maps,
      startCities,
      era,
      hosted,
    }) {
      $('lede').textContent = hosted
        ? 'Most changes take effect at once; the rest are marked. Where the shard listens, the address players are sent to and its folders are decided by your host, and are not here.'
        : configFile
          ? `Saved to ${configFile}. Most changes take effect at once; the rest are marked.`
          : 'The server was started without a config file, so changes last only until it stops.';
      const inputs = new Map();
      const control = (spec) => {
        const id = `set-${spec.key}`;
        const value = values[spec.key];
        let input;
        if (spec.type === 'boolean')
          input = el('input', { id, type: 'checkbox', checked: value === true });
        else if (spec.type === 'choice')
          input = el(
            'select',
            { id },
            ...spec.choices.map((choice) =>
              el('option', { value: choice, selected: choice === value }, choice),
            ),
          );
        else if (spec.secret)
          // A secret is never shown: it is set or not, and typing one in replaces it.
          input = el('input', {
            id,
            type: 'password',
            autocomplete: 'off',
            placeholder: secretsSet.includes(spec.key)
              ? 'Set. Type a new one to replace it.'
              : 'Not set',
            maxlength: 260,
          });
        else
          input = el('input', {
            id,
            type: spec.type === 'number' ? 'number' : 'text',
            value: value ?? '',
            min: spec.min,
            max: spec.max,
            maxlength: 260,
          });
        inputs.set(spec.key, input);
        return el(
          'div',
          { class: 'setting' },
          el(
            'div',
            { class: 'setting-text' },
            el(
              'div',
              { class: 'setting-name' },
              el('label', { for: id }, spec.label),
              el(
                'span',
                { class: 'tags' },
                spec.applies === 'restart' &&
                  (pendingRestart.includes(spec.key)
                    ? tag('waiting for restart', 'warn')
                    : tag('after restart')),
                spec.sensitive && tag('asks for your password', 'info'),
                spec.loginService && sharesAccounts && tag('set on the login service', 'warn'),
              ),
            ),
            el('p', { class: 'muted' }, spec.help),
          ),
          el('div', { class: 'setting-control' }, input),
        );
      };
      const read = (spec) => {
        const input = inputs.get(spec.key);
        if (spec.type === 'boolean') return input.checked;
        if (spec.type === 'number') return input.value === '' ? null : Number(input.value);
        return input.value.trim() === '' && spec.optional ? null : input.value.trim();
      };
      const groups = [...new Set(settings.map((s) => s.section))];
      const anchor = (name) => `group-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const jump = (label, id) =>
        button(label, () =>
          document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        );
      const canStop = state.status.canShutDown;
      parts.form.replaceChildren(
        el(
          'nav',
          { class: 'jump', 'aria-label': 'Groups of settings' },
          button('Open the first setup', () => {
            state.onboardStep = 0;
            state.onboardDrawn = null;
            go('onboarding');
          }),
          jump('Era', 'group-era'),
          ...groups.map((group) => jump(group, anchor(group))),
          jump(hosted ? 'Not changed here' : 'Config file only', 'group-config'),
          jump('The server process', 'group-process'),
        ),
        el(
          'form',
          {
            class: 'settings',
            onsubmit: (event) => {
              event.preventDefault();
              const changes = {};
              for (const spec of settings)
                if (read(spec) !== values[spec.key]) changes[spec.key] = read(spec);
              if (Object.keys(changes).length === 0) return notice('Nothing was changed.');
              act('/api/settings/update', { changes });
            },
          },
          eraCard(era),
          ...groups.map((group) =>
            el(
              'fieldset',
              { class: 'card', id: anchor(group) },
              el('legend', null, group),
              ...settings.filter((s) => s.section === group).map(control),
            ),
          ),
          el('p', null, el('button', { type: 'submit' }, 'Save settings')),
          card(
            { id: 'group-config' },
            el(
              'div',
              { class: 'card-head' },
              el('h2', null, hosted ? 'Not changed here' : 'Set in the config file only'),
            ),
            el(
              'dl',
              { class: 'facts' },
              el('dt', null, 'Maps'),
              el('dd', null, maps.join('; ')),
              el('dt', null, 'Starting cities'),
              el('dd', null, startCities.join(', ')),
              el('dt', null, 'Staff roles'),
              el('dd', null, 'Changed in the Accounts section'),
            ),
          ),
          card(
            { id: 'group-process', class: canStop ? 'danger-card' : 'pad' },
            el(
              'div',
              null,
              el('h2', null, 'The server process'),
              el(
                'p',
                { class: 'muted' },
                canStop
                  ? hosted || state.status.runByService
                    ? 'Shutting down disconnects everyone, saves the world and stops the shard. It is started again from the Login service page.'
                    : 'Shutting down disconnects everyone, saves the world and stops the server. Starting it again happens outside this panel.'
                  : 'This server was started in a way that does not let the panel stop it.',
              ),
            ),
            canStop &&
              button(
                'Shut down the server',
                () =>
                  act(
                    '/api/server/shutdown',
                    {},
                    {
                      title: 'Shut down the server?',
                      text:
                        hosted || state.status.runByService
                          ? 'Everyone is disconnected, and the shard stays stopped until it is started again from the Login service page.'
                          : 'Everyone is disconnected and the panel stops answering until the server is started again.',
                      ok: 'Shut down',
                    },
                  ),
                'destroy',
              ),
          ),
        ),
      );
    },
  },

  logs: {
    title: 'Logs',
    enter(root) {
      const text = searchBox('Containing, for example: signed in', state.logText, (typed) => {
        state.logText = typed;
        redraw();
      });
      root.append(
        card(
          null,
          el(
            'div',
            { class: 'card-head' },
            (parts.which = el('div')),
            (parts.levels = el('div', { class: 'grow' })),
            text,
          ),
          (parts.list = el('div')),
          (parts.foot = el('p', { class: 'card-foot' })),
        ),
      );
    },
    fetch: async (api) => ({
      view: state.logView,
      ...(await api(state.logView === 'server' ? '/api/log' : '/api/audit')),
    }),
    draw(data) {
      state.logData = data;
      // An answer about the log that was showing before the other was chosen.
      if (data.view !== state.logView) return;
      const has = (line) => !state.logText || line.toLowerCase().includes(state.logText);
      parts.which.replaceChildren(
        tabs(
          'Which log',
          [
            ['server', 'Server log'],
            ['activity', 'Admin activity'],
          ],
          state.logView,
          (key) => {
            state.logView = key;
            refresh(true);
          },
          'seg',
        ),
      );
      if (state.logView === 'server') {
        $('lede').textContent = hostedService()
          ? `The last ${data.entries.length} entries.`
          : `The last ${data.entries.length} entries. Everything is also written to a file per day in ${data.folder}.`;
        const count = (levels) => data.entries.filter((e) => levels.includes(e.level)).length;
        const levels = {
          all: ['info', 'warn', 'error'],
          warn: ['warn', 'error'],
          error: ['error'],
        };
        parts.levels.replaceChildren(
          chips(
            'Show',
            [
              ['all', 'Everything'],
              ['warn', `Warnings and errors ${count(levels.warn)}`],
              ['error', `Errors only ${count(levels.error)}`],
            ],
            state.logLevel,
            (key) => {
              state.logLevel = key;
              redraw();
            },
          ),
        );
        const shown = data.entries.filter(
          (e) => levels[state.logLevel].includes(e.level) && has(e.message),
        );
        if (shown.length === 0) {
          parts.list.replaceChildren(el('p', { class: 'empty' }, 'Nothing in the log matches.'));
          parts.foot.textContent = '';
          parts.foot.className = 'card-foot';
          return;
        }
        const old = parts.list.querySelector('.log');
        const atEnd = (box) => box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        const follow = !old || atEnd(old);
        const log = el(
          'div',
          { class: 'log', tabindex: 0 },
          ...shown.map((e) =>
            el(
              'div',
              { class: `line ${e.level}` },
              `${new Date(e.time).toLocaleTimeString([], { hour12: false })}  ${e.level.padEnd(5)}  ${e.message}`,
            ),
          ),
        );
        const say = () => {
          parts.foot.className = atEnd(log) ? 'card-foot following' : 'card-foot';
          parts.foot.textContent = atEnd(log)
            ? 'Following new lines.'
            : 'Paused while you read back. Scroll to the end to follow again.';
        };
        log.addEventListener('scroll', say);
        parts.list.replaceChildren(log);
        // Follows new lines only while it is already at the end, so reading back is not interrupted.
        log.scrollTop = follow ? log.scrollHeight : old.scrollTop;
        say();
        return;
      }
      $('lede').textContent =
        'Everything done through this panel, newest first: who, from where, what, and how it went. Passwords are never recorded.';
      parts.levels.replaceChildren();
      const shown = data.entries.filter((e) =>
        has(`${e.admin} ${e.action} ${spell(e.detail)} ${e.outcome}`),
      );
      parts.list.replaceChildren(
        table(
          ['When', 'Admin', 'From', 'Did', 'With', 'Result'],
          shown.map((e) =>
            el(
              'tr',
              null,
              el('td', null, when(e.time)),
              el('td', null, el('strong', null, e.admin)),
              el('td', { class: 'mono' }, e.address),
              el('td', null, e.action),
              el('td', { class: 'detail' }, spell(e.detail)),
              el('td', null, e.ok ? e.outcome : [tag('refused', true), ' ', e.outcome]),
            ),
          ),
          'Nothing matches.',
        ),
      );
      parts.foot.className = 'card-foot';
      parts.foot.textContent =
        shown.length === data.entries.length
          ? plural(shown.length, 'entry', 'entries')
          : `Showing ${shown.length} of ${data.entries.length}.`;
    },
  },

  performance: {
    title: 'Performance',
    lede: "What is taking the server's time, measured as it works.",
    enter(root) {
      root.append(
        card(
          null,
          el('div', { class: 'card-head' }, el('h2', null, 'Now'), (parts.perfTools = el('div'))),
          (parts.perfVitals = el('dl', { class: 'stats pad' })),
          (parts.perfNote = el('p', { class: 'card-foot' })),
        ),
        card(
          null,
          el(
            'div',
            { class: 'card-head' },
            el('h2', null, 'What took the most time'),
            (parts.perfSpan = el('div')),
          ),
          el(
            'p',
            { class: 'pad muted' },
            "Each piece of work by its label, by its own time: what it called is counted to what it called. A script's work is \"system\" and the script's name; packets are the client's, by number; events are their listeners; timers are the engines' own.",
          ),
          (parts.perfTop = el('div')),
        ),
        card(
          null,
          el('div', { class: 'card-head' }, el('h2', null, 'By whose work, over ten minutes')),
          el(
            'p',
            { class: 'pad muted' },
            "A system's own work, and what it counts as its own: a game mode's creatures and things are its system's.",
          ),
          (parts.perfOwners = el('div')),
        ),
        card(
          null,
          el('div', { class: 'card-head' }, el('h2', null, 'Slow work')),
          (parts.perfSlow = el('div')),
        ),
        card(
          null,
          el('div', { class: 'card-head' }, el('h2', null, 'CPU profiles')),
          el(
            'p',
            { class: 'pad muted' },
            "A recording of every function the server ran, measured or not: for what the labels above do not explain. Each is kept in the shard's logs folder, and opens in Chrome's DevTools (Performance, Load profile).",
          ),
          (parts.perfProfiles = el('div', { class: 'perf-profiles' })),
        ),
      );
    },
    fetch: (api) => api('/api/performance'),
    draw(data) {
      state.perfData = data;
      const span = state.perfSpan ?? 'minute';
      const ms = (n) =>
        `${n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString()} ms`;
      const s = data.settings;
      parts.perfVitals.replaceChildren(
        ...stats([
          [
            'Game tick',
            ms(data.tick.lastMs),
            `worst ${ms(data.tick.worstMs)}, meant to take ${data.tick.ms} ms`,
          ],
          ['Ticks missed', data.tick.missed.toLocaleString()],
          ['Last save', ms(data.save.lastMs), `worst ${ms(data.save.worstMs)}`],
          [
            'Event loop late',
            ms(data.eventLoop.p99Ms),
            `99th percentile; worst ${ms(data.eventLoop.maxMs)}, last minute`,
          ],
          ['Slow work seen', data.slow.length.toLocaleString(), 'since the totals were forgotten'],
        ]),
      );
      parts.perfNote.textContent = s.enabled
        ? `Measuring since ${when(data.startedAt)}. Slow: a call of ${s.slowCallMs} ms of its own, a tick of ${s.slowTickMs} ms, the server held ${s.stallMs} ms. Each is written in the log as a warning.`
        : 'Measuring is off: nothing is counted and nothing is logged.';
      const admin = state.role === 'admin';
      parts.perfTools.replaceChildren(
        admin &&
          button('Settings…', async () => {
            const answer = await ask({
              title: 'Measuring',
              text: 'Work that takes longer than these is slow: written in the log as a warning, and announced as an event.',
              fields: [
                {
                  name: 'enabled',
                  label: 'Measure',
                  value: s.enabled ? 'yes' : 'no',
                  options: [
                    { value: 'yes', label: 'Yes' },
                    { value: 'no', label: 'No' },
                  ],
                },
                {
                  name: 'slowCallMs',
                  label: 'A slow call, in ms of its own time',
                  type: 'number',
                  value: s.slowCallMs,
                },
                {
                  name: 'slowTickMs',
                  label: 'A slow tick, in ms',
                  type: 'number',
                  value: s.slowTickMs,
                },
                {
                  name: 'stallMs',
                  label: 'The server held, in ms',
                  type: 'number',
                  value: s.stallMs,
                },
              ],
              ok: 'Save',
            });
            if (answer)
              await act('/api/performance/settings', {
                enabled: answer.enabled === 'yes',
                slowCallMs: Number(answer.slowCallMs),
                slowTickMs: Number(answer.slowTickMs),
                stallMs: Number(answer.stallMs),
              });
          }),
        ' ',
        button('Forget the totals', () =>
          act(
            '/api/performance/reset',
            {},
            {
              title: 'Forget the totals?',
              text: 'Every total and the slow work seen are forgotten, and measuring starts afresh.',
              ok: 'Forget them',
            },
          ),
        ),
      );

      parts.perfSpan.replaceChildren(
        tabs(
          'Over',
          [
            ['minute', 'The last minute'],
            ['tenMinutes', 'Ten minutes'],
            ['sinceStart', 'Since the start'],
          ],
          span,
          (key) => {
            state.perfSpan = key;
            redraw();
          },
          'seg',
        ),
      );
      parts.perfTop.replaceChildren(
        table(
          ['What', 'Calls', 'Own time', 'With what it called', 'Longest', 'Each, on average'],
          data.top[span].map((one) =>
            el(
              'tr',
              null,
              el('td', { class: 'mono' }, one.label),
              el('td', { class: 'nowrap' }, one.calls.toLocaleString()),
              el('td', { class: 'nowrap' }, el('strong', null, ms(one.selfMs))),
              el('td', { class: 'nowrap' }, ms(one.totalMs)),
              el('td', { class: 'nowrap' }, ms(one.maxMs)),
              el('td', { class: 'nowrap' }, ms(one.totalMs / one.calls)),
            ),
          ),
          'Nothing has been measured yet.',
        ),
      );
      parts.perfOwners.replaceChildren(
        table(
          ['Whose', 'Calls', 'Own time'],
          data.owners
            .slice(0, 20)
            .map((one) =>
              el(
                'tr',
                null,
                el('td', { class: 'mono' }, one.owner),
                el('td', { class: 'nowrap' }, one.calls.toLocaleString()),
                el('td', { class: 'nowrap' }, ms(one.selfMs)),
              ),
            ),
          'Nothing has been measured in the last ten minutes.',
        ),
      );
      const kinds = {
        tick: ['slow tick', 'warn'],
        call: ['slow call', 'info'],
        stall: ['held', 'bad'],
      };
      const labelled = (label, after) => [el('span', { class: 'mono' }, label), after];
      parts.perfSlow.replaceChildren(
        table(
          ['When', 'What', 'Took', 'Where the time went', 'Again'],
          data.slow.map((one) =>
            el(
              'tr',
              null,
              el('td', { class: 'nowrap' }, when(one.time)),
              el('td', { class: 'nowrap' }, tag(...kinds[one.kind])),
              el('td', { class: 'nowrap' }, el('strong', null, ms(one.ms))),
              el(
                'td',
                { class: 'detail' },
                one.kind === 'call'
                  ? labelled(one.label, one.about ? ` (${one.about})` : '')
                  : one.within?.length
                    ? one.within.flatMap((part, i) => [
                        i > 0 ? ', ' : '',
                        ...labelled(part.label, ` ${ms(part.ms)}`),
                      ])
                    : el('span', { class: 'muted' }, 'nothing measured: record a CPU profile'),
              ),
              el(
                'td',
                { class: 'nowrap' },
                one.repeats > 0 ? `${one.repeats} more, worst ${ms(one.worstMs)}` : '',
              ),
            ),
          ),
          'Nothing has been slow. Slow work shows here as it happens.',
        ),
      );

      const download = async (name) => {
        const file = await api(`/api/performance/recording?name=${encodeURIComponent(name)}`).catch(
          (problem) => {
            notice(problem.message, true);
            return null;
          },
        );
        if (!file) return;
        const link = el('a', {
          href: URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' })),
          download: name,
        });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      };
      const rows = data.recordings.flatMap((one) => {
        const open = state.perfOpen === one.name;
        const line = el(
          'tr',
          null,
          el('td', null, when(one.time)),
          el('td', null, `${one.seconds} s`),
          el('td', null, `${one.busyPercent}%`),
          el(
            'td',
            { class: 'detail' },
            one.top
              .slice(0, 3)
              .flatMap((fn, i) => [i > 0 ? ', ' : '', ...labelled(fn.function, ` ${fn.percent}%`)]),
          ),
          el(
            'td',
            null,
            button(
              open ? 'Hide' : 'All functions',
              () => {
                state.perfOpen = open ? null : one.name;
                redraw();
              },
              'link',
            ),
            ' ',
            button('Download', () => download(one.name), 'link'),
          ),
        );
        if (!open) return [line];
        return [
          line,
          el(
            'tr',
            null,
            el(
              'td',
              { colspan: 5 },
              table(
                ['Function', 'Where', 'Own time', 'Of the busy time'],
                one.top.map((fn) =>
                  el(
                    'tr',
                    null,
                    el('td', { class: 'mono' }, fn.function),
                    el('td', { class: 'mono muted' }, fn.where),
                    el('td', null, ms(fn.selfMs)),
                    el('td', null, `${fn.percent}%`),
                  ),
                ),
                'Nothing was busy.',
              ),
            ),
          ),
        ];
      });
      const recording = data.recording;
      parts.perfProfiles.replaceChildren(
        el(
          'div',
          { class: 'pad' },
          recording
            ? el(
                'p',
                null,
                tag('recording', 'info'),
                ` For ${recording.seconds} seconds, until ${new Date(recording.endsAt).toLocaleTimeString()}.`,
              )
            : admin
              ? button(
                  'Record a profile…',
                  async () => {
                    const answer = await ask({
                      title: 'Record a CPU profile',
                      text: 'The server is a little slower while it records. Record while what is slow is happening.',
                      fields: [
                        { name: 'seconds', label: 'Seconds, 5 to 120', type: 'number', value: 30 },
                      ],
                      ok: 'Record',
                    });
                    if (answer)
                      await act('/api/performance/record', { seconds: Number(answer.seconds) });
                  },
                  '',
                )
              : el('p', { class: 'muted' }, 'An admin can record one.'),
        ),
        table(
          ['When', 'Length', 'Busy', 'Took the most', ''],
          rows,
          'No profile has been recorded.',
        ),
      );
    },
  },

  api: {
    title: 'API',
    lede: 'Keys and webhooks for outside applications.',
    enter(root) {
      const list = (text) => text.split(/[\s,]+/).filter(Boolean);
      // A key or a signing secret is shown here once, straight after it is made, and nowhere else afterwards.
      const reveal = (label, secret) => {
        const copy = () => {
          const failed = () =>
            notice('It could not be copied from here. Select the text and copy it by hand.', true);
          if (!navigator.clipboard) return failed();
          navigator.clipboard.writeText(secret).then(() => notice('Copied.'), failed);
        };
        parts.secret.replaceChildren(
          el(
            'div',
            null,
            el('strong', null, label),
            el('small', null, 'Copy it now: it is not shown again.'),
          ),
          el('code', { class: 'secret', tabindex: 0 }, secret),
          el(
            'div',
            { class: 'row' },
            button('Copy', copy, ''),
            button('I have copied it', () => (parts.secret.hidden = true)),
          ),
        );
        parts.secret.hidden = false;
        parts.secret.scrollIntoView({ block: 'nearest' });
      };
      root.append(
        (parts.about = el('p', { class: 'callout' })),
        (parts.secret = el('div', { class: 'reveal', role: 'status', hidden: true })),
        el(
          'div',
          { class: 'split' },
          el(
            'div',
            { class: 'stack grow3' },
            card(
              null,
              el('div', { class: 'card-head' }, el('h2', null, 'Keys')),
              (parts.keys = el('div')),
            ),
            card(
              null,
              el('div', { class: 'card-head' }, el('h2', null, 'Webhooks')),
              (parts.hooks = el('div')),
            ),
            card(
              null,
              el(
                'div',
                { class: 'card-head' },
                el('h2', null, 'What has happened lately'),
                el('span', { class: 'muted' }, 'As the event stream and webhooks carry them'),
              ),
              (parts.events = el('div')),
            ),
          ),
          el(
            'div',
            { class: 'stack grow1' },
            tool(
              'Make an API key',
              'One key per application, with only the access it needs. Custom scopes look like players:read or world:write.',
              [
                {
                  name: 'name',
                  label: 'What it is for',
                  placeholder: 'Discord bot',
                  maxlength: 60,
                  forget: true,
                  wide: true,
                },
                {
                  name: 'preset',
                  label: 'Access',
                  options: [
                    ['*:read', 'Read everything'],
                    ['*', 'Read and change everything'],
                    ['* protected', 'Everything, with protected actions'],
                    ['custom', 'Custom scopes'],
                  ],
                  wide: true,
                },
                {
                  name: 'custom',
                  label: 'Custom scopes',
                  placeholder: 'players:read events:read',
                  optional: true,
                  wide: true,
                },
              ],
              'Make key',
              async (values) => {
                const made = await act('/api/keys/create', {
                  name: values.name,
                  scopes: list(values.preset === 'custom' ? values.custom : values.preset),
                });
                if (made) reveal(`The key for "${values.name}"`, made.key);
                return made;
              },
            ),
            tool(
              'Send events to an address',
              'A webhook: each event is posted there as JSON, signed so the receiver can check it came from this server.',
              [
                {
                  name: 'url',
                  label: 'Address',
                  type: 'url',
                  placeholder: 'https://example.com/uo-events',
                  forget: true,
                  wide: true,
                },
                {
                  name: 'types',
                  label: 'Events',
                  value: '*',
                  placeholder: 'player.* mobile.death',
                  wide: true,
                },
              ],
              'Add webhook',
              async (values) => {
                const made = await act('/api/webhooks/create', {
                  url: values.url,
                  types: list(values.types),
                });
                if (made) reveal('The signing secret for that webhook', made.secret);
                return made;
              },
            ),
          ),
        ),
      );
    },
    fetch: async (api) => ({
      keys: await api('/api/keys'),
      hooks: await api('/api/webhooks'),
      events: await api('/api/events/recent'),
    }),
    draw({ keys, hooks, events }) {
      parts.about.textContent = keys.enabled
        ? `Outside applications reach the server at http://${keys.host}:${keys.port}/v1, sending a key as "Authorization: Bearer <key>". GET /v1 describes everything a key can do. Scopes name an area (${keys.areas.join(', ')}) and read or write; "${keys.protectedScope}" allows what this panel asks a password for.${state.service ? " This is the login service's API, for every shard: a request names its shard with ?shard=, and its events and webhooks carry every shard's, each with its shard." : ''}`
        : hostedService()
          ? 'The API is off: your host decides whether this service has one. Keys and webhooks can be prepared here meanwhile. Webhooks work without the API.'
          : state.service
            ? "The API is off. Set apiPort in the login service's config file and restart it to turn it on; keys and webhooks can be prepared here meanwhile. Webhooks work without the API port."
            : 'The API is off. Set an API port in Settings and restart the server to turn it on; keys and webhooks can be prepared here meanwhile. Webhooks work without the API port.';
      // Each list is redrawn only when it changed, so events arriving do not replace a button under the pointer.
      if (changed('keys', keys.keys)) {
        parts.keys.replaceChildren(
          table(
            ['For', 'Starts with', 'Scopes', 'Made', 'Last used', ''],
            keys.keys.map((k) =>
              el(
                'tr',
                null,
                el('td', null, el('strong', null, k.name)),
                el('td', { class: 'mono' }, `${k.prefix}…`),
                el('td', { class: 'mono' }, k.scopes.join(' ')),
                el('td', null, `${new Date(k.created).toLocaleDateString()} by ${k.createdBy}`),
                el('td', null, k.lastUsed ? when(k.lastUsed) : 'Never'),
                el(
                  'td',
                  { class: 'act' },
                  button(
                    'Revoke',
                    () =>
                      act(
                        '/api/keys/revoke',
                        { id: k.id },
                        {
                          title: `Revoke the key for "${k.name}"?`,
                          text: 'Whatever uses it stops working at once.',
                          ok: 'Revoke',
                        },
                      ),
                    'danger',
                  ),
                ),
              ),
            ),
            'No keys yet. Nothing outside the server can use the API until one is made.',
          ),
        );
      }
      if (changed('hooks', hooks.webhooks)) {
        parts.hooks.replaceChildren(
          table(
            ['Address', 'Events', 'Last delivery', ''],
            hooks.webhooks.map((h) =>
              el(
                'tr',
                null,
                el('td', { class: 'mono' }, h.url, !h.enabled && tag('switched off', true)),
                el('td', { class: 'mono' }, h.types.join(' ')),
                el(
                  'td',
                  null,
                  h.lastDelivery ? `${when(h.lastDelivery)}: ${h.lastResult}` : 'None yet',
                ),
                el(
                  'td',
                  { class: 'act' },
                  !h.enabled &&
                    button('Switch on', () => act('/api/webhooks/enable', { id: h.id })),
                  button('Send a test', () => act('/api/webhooks/test', { id: h.id })),
                  button(
                    'Remove',
                    () =>
                      act(
                        '/api/webhooks/delete',
                        { id: h.id },
                        {
                          title: 'Remove this webhook?',
                          text: `Events stop being sent to ${h.url}.`,
                          ok: 'Remove',
                        },
                      ),
                    'danger',
                  ),
                ),
              ),
            ),
            'No webhooks yet.',
          ),
        );
      }
      const newest = events.events.slice(-40).reverse();
      if (
        changed(
          'events',
          newest.map((e) => e.id),
        )
      ) {
        parts.events.replaceChildren(
          ...(newest.length > 0
            ? eventRows(newest)
            : [el('p', { class: 'empty' }, 'Nothing has happened since the server started.')]),
        );
      }
    },
  },

  decorate: {
    title: 'Decorate',
    lede: 'Choose a graphic and a hue by looking, put it in the world, then nudge it into place.',
    enter(root) {
      const check = (label, key, title) => {
        const box = el('input', {
          type: 'checkbox',
          checked: deco[key],
          onchange: () => (
            (deco[key] = box.checked),
            key === 'group' && (deco.run = null),
            rebuildArt(),
            drawDecorate()
          ),
        });
        return el('label', { class: 'check', title }, box, label);
      };
      const number = (key, min, max, label) => {
        const input = el('input', {
          type: 'number',
          min,
          max,
          value: deco[key],
          'aria-label': label,
          oninput: () =>
            (deco[key] = Math.max(min, Math.min(max, Math.round(Number(input.value) || 0)))),
        });
        return input;
      };
      let typing;
      const search = el('input', {
        type: 'search',
        class: 'search wide',
        value: deco.search,
        placeholder: deco.art ? 'Name or number: wall, tree, 0x80' : 'Graphic number: 0x80 or 128',
        'aria-label': 'Find a graphic by name or number',
        oninput: () => {
          clearTimeout(typing);
          typing = setTimeout(() => {
            deco.search = search.value;
            const typed = search.value.trim().toLowerCase();
            // A number goes straight to that graphic; words narrow what is on show.
            if (/^(0x[0-9a-f]+|\d+)$/.test(typed)) {
              const id = Number(typed);
              if (id < 1 || id > 0xffff)
                return notice('Graphics are numbered from 1 to 65535 (0xffff).', true);
              return revealGraphic(id);
            }
            if (typed !== '') deco.run = null;
            rebuildArt();
            drawDecorate();
          }, 250);
        },
      });
      const kinds = ['All', 'Favourites', 'Recent', ...(deco.art?.kinds ?? [])];
      parts.chips = el(
        'div',
        { class: 'chips', role: 'group', 'aria-label': 'Kind of graphic' },
        ...kinds.map((label, i) =>
          el(
            'button',
            {
              type: 'button',
              class: 'chip',
              onclick: () => (
                (deco.chip = i),
                (deco.run = null),
                rebuildArt(),
                (parts.grid.scrollTop = 0),
                drawDecorate()
              ),
            },
            label,
          ),
        ),
      );
      const options = el(
        'div',
        { class: 'row' },
        check(
          'Group look-alikes',
          'group',
          'Graphics next to each other with the same name are shown as one, with how many there are. Click it to see them all.',
        ),
        check(
          'Include unnamed and internal graphics',
          'odd',
          'The game’s files hold thousands of graphics with no name, and invisible markers of its own.',
        ),
      );
      parts.back = button(
        '',
        () => ((deco.run = null), rebuildArt(), drawDecorate(true)),
        'quiet small',
      );
      parts.sizer = el('div', { class: 'art-sizer' });
      parts.grid = el(
        'div',
        { class: 'art-grid', tabindex: 0, 'aria-label': 'Graphics', onscroll: () => drawGrid() },
        parts.sizer,
      );
      parts.hueCanvas = el('canvas', {
        'aria-label': 'Hues. Click one to choose it.',
        onclick: (event) => {
          const box = parts.hueCanvas.getBoundingClientRect();
          const cell = box.width / HUE_COLUMNS;
          const hue =
            Math.floor((event.clientY - box.top) / cell) * HUE_COLUMNS +
            Math.floor((event.clientX - box.left) / cell);
          if (hue >= 0 && hue <= hueCount()) deco.hue = hue;
          drawDecorate();
        },
      });
      parts.hues = el('div', { class: 'hue-grid', hidden: true }, parts.hueCanvas);
      parts.onlyGraphics = [search, parts.chips, options, parts.grid];
      const which = (showing, label) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(deco.showing === showing),
            onclick: () => ((deco.showing = showing), go('decorate')),
          },
          label,
        );

      parts.preview = el('canvas', { class: 'preview', width: 128, height: 128 });
      parts.hueNumber = el('input', {
        type: 'number',
        min: 0,
        max: hueCount(),
        value: deco.hue,
        'aria-label': 'Hue number',
        oninput: () => (
          (deco.hue = Math.max(
            0,
            Math.min(hueCount(), Math.round(Number(parts.hueNumber.value) || 0)),
          )),
          drawDecorate()
        ),
      });
      parts.star = button('Add to favourites', () => {
        const at = deco.favourites.indexOf(deco.graphic);
        if (at >= 0) deco.favourites.splice(at, 1);
        else deco.favourites.unshift(deco.graphic);
        localStorage.setItem('uojs.favourites', JSON.stringify(deco.favourites));
        if (deco.chip === 1) rebuildArt();
        drawDecorate();
      });
      parts.undo = button('', async () => {
        const undo = deco.undo;
        deco.undo = null;
        await undo?.run();
        await refresh(true);
      });
      const thing = (label, onclick, kind = 'quiet') => {
        const made = button(label, onclick, `${kind} small`);
        parts.thingButtons.push(made);
        return made;
      };
      parts.thingButtons = [];
      const nudge = (dx, dy, dz) => () =>
        act('/api/items/move', {
          serial: deco.thing,
          dx: dx * deco.step,
          dy: dy * deco.step,
          dz: dz * deco.step,
        });
      const change = (what) => () => act('/api/items/change', { serial: deco.thing, ...what() });
      parts.lock = thing(
        'Lock in place',
        change(() => ({ fixed: !state.lastData?.item?.fixed })),
      );

      root.append(
        (parts.you = el('p', { class: 'callout' })),
        el(
          'div',
          { class: 'split' },
          card(
            { class: 'grow3' },
            el(
              'div',
              { class: 'card-head' },
              el('h2', null, 'Choose what to place'),
              (parts.count = el('span', { class: 'muted' })),
            ),
            el(
              'div',
              { class: 'deco-pad' },
              el(
                'div',
                { class: 'seg', role: 'tablist', 'aria-label': 'Graphics or hues' },
                which('graphics', 'Graphics'),
                which('hues', 'Hues'),
              ),
              search,
              parts.chips,
              options,
              parts.back,
            ),
            parts.grid,
            parts.hues,
          ),
          el(
            'div',
            { class: 'stack grow2' },
            card(
              { class: 'pad chosen' },
              parts.preview,
              el(
                'div',
                null,
                (parts.name = el('h2')),
                (parts.words = el('p', { class: 'muted' })),
                el(
                  'div',
                  { class: 'row deco-line' },
                  el('label', { class: 'inline' }, 'Hue', parts.hueNumber),
                  (parts.hueName = el('span', { class: 'muted' })),
                ),
                (parts.shades = el('canvas', { class: 'shades', width: 256, height: 12 })),
                parts.star,
              ),
            ),
            card(
              { class: 'pad' },
              el('h2', null, 'Put it in the world'),
              el(
                'div',
                { class: 'row deco-line' },
                check(
                  'Fix it in place as scenery',
                  'fixed',
                  'Scenery cannot be picked up by players and never decays.',
                ),
                check(
                  'Keep placing until I press Escape',
                  'keep',
                  'After each one is placed the game asks for the next spot straight away.',
                ),
              ),
              el(
                'div',
                { class: 'row deco-line' },
                el(
                  'label',
                  { class: 'inline' },
                  'Raise it by',
                  number('raise', -128, 127, 'Raise it by'),
                  'above where it lands',
                ),
              ),
              el(
                'div',
                { class: 'row deco-line' },
                button('Where I click', placeByClick, ''),
                button('At my feet', placeAtFeet),
                button('Fill an area', fillByClicks),
                parts.undo,
              ),
            ),
            card(
              { class: 'pad' },
              el('h2', null, 'Change what is already there'),
              el(
                'div',
                { class: 'row deco-line thing' },
                (parts.thingPicture = el('canvas', {
                  class: 'preview small',
                  width: 48,
                  height: 48,
                })),
                (parts.thing = el('p', { class: 'muted' })),
                button('Pick something', pickThing),
              ),
              el(
                'dl',
                { class: 'deco-rows' },
                el('dt', null, 'Nudge'),
                el(
                  'dd',
                  null,
                  thing('North', nudge(0, -1, 0)),
                  thing('South', nudge(0, 1, 0)),
                  thing('East', nudge(1, 0, 0)),
                  thing('West', nudge(-1, 0, 0)),
                ),
                el('dt', null, 'Height'),
                el(
                  'dd',
                  null,
                  thing('Up', nudge(0, 0, 1)),
                  thing('Down', nudge(0, 0, -1)),
                  el(
                    'label',
                    { class: 'inline' },
                    'each press moves it by',
                    number('step', 1, 32, 'Steps at a time'),
                  ),
                ),
                el('dt', null, 'Change'),
                el(
                  'dd',
                  null,
                  thing('Turn', () =>
                    act('/api/items/decorate', { serial: deco.thing, action: 'turn' }),
                  ),
                  thing(
                    'Use my hue',
                    change(() => ({ hue: deco.hue })),
                  ),
                  thing(
                    'Use my graphic',
                    () => haveGraphic() && change(() => ({ itemId: deco.graphic }))(),
                  ),
                  parts.lock,
                ),
                el('dt', null, 'More'),
                el(
                  'dd',
                  null,
                  thing('Copy', async () => {
                    const session = worldSession();
                    const made = await act('/api/items/copy', { serial: deco.thing });
                    if (!made || session !== worldSession()) return;
                    // The copy is the one now worked on: it lies on the original, and is nudged to where it goes.
                    deco.thing = made.serial;
                    deco.undo = worldUndo(session, 'Undo the copy', '/api/items/delete', {
                      serial: made.serial,
                    });
                    await refresh(true);
                  }),
                  thing('Take its look', () => {
                    const item = state.lastData?.item;
                    if (!item) return;
                    deco.hue = item.hue;
                    deco.search = '';
                    search.value = '';
                    revealGraphic(item.itemId);
                    notice('Its graphic and hue are chosen. Place more like it.');
                  }),
                  button('Properties', () =>
                    deco.thing ? showProps(deco.thing) : notice('Pick something first.', true),
                  ),
                  thing(
                    'Delete',
                    () =>
                      act(
                        '/api/items/delete',
                        { serial: deco.thing },
                        {
                          title: 'Delete this?',
                          text: `${parts.thing.textContent} It cannot be brought back.`,
                          ok: 'Delete',
                        },
                      ),
                    'danger',
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      rebuildArt();
    },
    fetch: async (api) => ({
      you: await api('/api/staff/you'),
      // An item that is gone is simply no longer picked.
      item: deco.thing
        ? await api(`/api/item?serial=${deco.thing}`).catch(otherwise(null, 404))
        : null,
    }),
    draw({ you, item }) {
      parts.you.textContent = you.online
        ? `In the game as ${you.name}, at ${you.x}, ${you.y}. “Where I click” hands them the cursor.`
        : 'No character of this account is in the game. You can choose and browse here; to place by clicking, or at your feet, log one in.';
      if (!item) deco.thing = 0;
      const lying = item?.place?.kind === 'world';
      parts.thing.textContent = !item
        ? 'Nothing picked. Place something, or pick something in the game.'
        : `${item.name ? item.name[0].toUpperCase() + item.name.slice(1) : 'Item'} ${hex(item.itemId)}${lying ? ` at ${item.place.x}, ${item.place.y}, height ${item.place.z}` : ', not lying on the ground'}${item.hue > 0 ? `, hue ${item.hue}` : ''}, ${item.fixed ? 'scenery' : 'loose'}.`;
      drawFit(parts.thingPicture, item ? pictureOf(item.itemId, item.hue, () => redraw()) : null);
      // Only what lies on the ground can be nudged and changed.
      for (const made of parts.thingButtons) made.disabled = !lying;
      parts.lock.textContent = item?.fixed ? 'Make it loose' : 'Lock in place';
      drawDecorate();
    },
  },

  backups: {
    title: 'Backups',
    enter(root) {
      root.append(
        (parts.stats = el('dl', { class: 'stats', 'aria-label': 'Backup schedule' })),
        el(
          'div',
          { class: 'split' },
          card(
            { class: 'grow3' },
            (parts.list = el('div')),
            (parts.foot = el('p', { class: 'card-foot' })),
          ),
          card(
            { class: 'pad howto grow1' },
            el('h2', null, 'Going back to a backup'),
            el(
              'ol',
              null,
              el('li', null, 'Choose "Start from this" beside the backup.'),
              el('li', null, 'Restart the server: it starts from that backup.'),
            ),
            el(
              'p',
              { class: 'muted' },
              'The world as it is when the server stops is kept as a backup of its own first, so going back can be undone too. Nothing is changed while the server runs.',
            ),
          ),
        ),
      );
    },
    fetch: (api) => api('/api/backups'),
    draw({ folder, everyMinutes, keep, backups, restoreAtStart, restoredFrom }) {
      $('lede').textContent =
        `Copies of the world, kept in ${folder}. The schedule and how many are kept are set under Saving in Settings.`;
      const newest = backups.reduce(
        (latest, b) =>
          latest === null || new Date(b.modified) > new Date(latest.modified) ? b : latest,
        null,
      );
      parts.stats.replaceChildren(
        ...stats([
          [
            'Schedule',
            everyMinutes > 0 ? `Every ${everyMinutes} min` : 'Off',
            everyMinutes > 0 ? '' : 'only made by hand',
          ],
          ['Kept', `Newest ${keep}`],
          ['Last backup', newest ? ago(newest.modified) : 'None yet'],
          [
            'On disk',
            backups.length > 0 ? bytes(backups.reduce((sum, b) => sum + b.bytes, 0)) : 'Nothing',
            backups.length > 0 && plural(backups.length, 'file', 'files'),
          ],
        ]),
      );
      const admin = state.role === 'admin';
      const startFrom = (b) =>
        act(
          '/api/backups/restore',
          { backup: b.name },
          {
            title: 'Start the world from this backup?',
            text: `The next time the server starts, the world is as it was in ${b.name}. Everything since is set aside: the world as it is then is kept as a backup first, so this can be undone the same way. Nothing changes until the server is restarted.`,
            ok: 'Start from this',
          },
        );
      const scheduled = backups.filter((b) => !b.kept).length;
      parts.list.replaceChildren(
        ...(restoreAtStart
          ? [
              el(
                'div',
                { class: 'notice warn backup-note', role: 'status' },
                `The world will start from ${restoreAtStart.backup} the next time the server starts, as ${restoreAtStart.by} asked. `,
                admin &&
                  button(
                    'Take it back',
                    () => act('/api/backups/restore', { backup: null }),
                    'link',
                  ),
              ),
            ]
          : []),
        ...(restoredFrom
          ? [
              el(
                'p',
                { class: 'muted backup-note' },
                `This run started from ${restoredFrom.restored}.${restoredFrom.kept ? ` The world as it was is kept as ${restoredFrom.kept}.` : ''}`,
              ),
            ]
          : []),
        table(
          ['File', 'Made', 'Size', 'Kept for', ''],
          backups.map((b) =>
            el(
              'tr',
              null,
              el('td', { class: 'mono' }, b.name),
              el('td', { class: 'nowrap' }, when(b.modified)),
              el('td', { class: 'nowrap' }, bytes(b.bytes)),
              el(
                'td',
                null,
                b.kept ? tag(b.kept, 'info') : el('span', { class: 'muted' }, 'the schedule'),
              ),
              el(
                'td',
                { class: 'row-action' },
                admin
                  ? restoreAtStart?.backup === b.name
                    ? tag('at the next start', 'warn')
                    : button('Start from this', () => startFrom(b), 'quiet small')
                  : '',
              ),
            ),
          ),
          'No backups have been made yet.',
        ),
      );
      parts.foot.textContent =
        scheduled >= keep
          ? 'The oldest scheduled backup is deleted when the next one is made. Those kept for a reason stay until removed by hand.'
          : 'Those kept for a reason, such as before a move to another era, stay until removed by hand.';
    },
  },
};

// ---- spawners: their own page, the editor, spawn groups, many at once, and files -----------------
//
// Every spawner, staff's own and those raised from the game's spawns, listed with what it is doing
// now, filtered by the server (map, place, source, tag, state, kind, words) and paged. One editor
// serves this page, World's list and World's Add a spawner: every part of a spawner, laid out by what
// it answers, with the server's checker saying beside the form what will not do. Changing many at
// once and importing a file are each shown first, and done only when asked again.

/** What a spawner may be doing, in words, with the colour of its tag: good, info, warn, muted or bad. */
const SPAWNER_STATES = [
  ['filling', 'Filling', 'info'],
  ['waiting', 'Waiting to make more', 'info'],
  ['full', 'Full', 'good'],
  ['waiting to be set off', 'Waiting to be set off', 'warn'],
  ['cooling down', 'Cooling down', 'warn'],
  ['held', 'Held by a system', 'warn'],
  ['asleep', 'Asleep, nobody near', 'muted'],
  ['out of hours', 'Out of its hours', 'muted'],
  ['out of season', 'Out of its season', 'muted'],
  ['off', 'Off', 'muted'],
  ['unplaceable', 'Nowhere to place', 'bad'],
  ['cannot make', 'Cannot make what it is told', 'bad'],
  ['nothing to make', 'Nothing to make', 'bad'],
];
const spawnerStateOf = (value) =>
  SPAWNER_STATES.find(([key]) => key === value) ?? [value, value ?? 'Not known', 'muted'];

/** On the map, which is dark in both themes, a spawner's mark by how it stands. */
const SPAWNER_MAP_COLOURS = {
  info: '#e2685a',
  good: '#3fb97a',
  warn: '#f0c56a',
  muted: '#9aa5b4',
  bad: '#c77dff',
};

/** The parts of the Spawners page, each at an address of its own. */
const SPAWNER_TABS = [
  ['list', 'Spawners'],
  ['bulk', 'Change many'],
  ['groups', 'Spawn groups'],
  ['files', 'Import and export'],
];

/** What the Spawners page shows. It outlives leaving the page, so coming back finds it as it was. */
const spawnersPage = {
  tab: 'list',
  filter: { where: 'all', source: '', tag: '', state: '', kind: '', text: '' },
  offset: 0,
  limit: 50,
  /** Spawners by state for the filter (state aside), asked for now and then. */
  counts: null,
  bulk: { action: 'off', preview: null, previewKey: '', asked: null },
  file: { name: '', parsed: null, dryRun: null, asked: null },
};

/** The filter as the server takes it: the map's view as a spot and a range around it. */
function spawnerFilterBody(filter = spawnersPage.filter) {
  const body = {};
  if (filter.where === 'view') {
    const [left, top, right, bottom] = shownArea();
    body.map = state.mapId;
    body.x = Math.round((left + right) / 2);
    body.y = Math.round((top + bottom) / 2);
    body.range = Math.max(1, Math.ceil(Math.max(right - left, bottom - top) / 2));
  } else if (filter.where !== 'all') body.map = Number(filter.where);
  for (const key of ['source', 'tag', 'state', 'kind', 'text'])
    if (filter[key]) body[key] = filter[key];
  return body;
}

function spawnerQuery(filter, extra = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...spawnerFilterBody(filter), ...extra }))
    if (value !== undefined && value !== '') query.set(key, String(value));
  return query.toString();
}

/**
 * How many spawners the filter matches in each state. The server's answer carries them where it
 * counts them itself (`byState`); otherwise each state is asked for, at most twice a minute.
 */
async function spawnerStateCounts(api, listed, filter) {
  const given = listed.byState ?? listed.counts;
  if (given && typeof given === 'object' && !Array.isArray(given)) return { byState: given };
  const key = spawnerQuery(filter);
  const kept = spawnersPage.counts;
  if (kept && kept.key === key && Date.now() - kept.at < 30_000) return kept;
  const byState = Object.fromEntries(
    await Promise.all(
      SPAWNER_STATES.map(async ([value]) => {
        const query = new URLSearchParams(key);
        query.set('state', value);
        query.set('limit', '1');
        const one = await api(`/api/spawners?${query}`);
        return [value, one.total];
      }),
    ),
  );
  return { key, at: Date.now(), byState };
}

/** What a spawner makes, in a few words: its group, its entries, or its one kind. */
function spawnerMakes(s) {
  const spec = s.spec ?? {};
  if (spec.group) return `the group ${spec.group}`;
  const entries = (spec.entries ?? []).filter((entry) => !entry.off);
  if (entries.length === 0) return s.kind;
  const names = [...new Set(entries.map((entry) => entry.name || entry.kind))];
  return names.length <= 3
    ? names.join(', ')
    : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
}

/** How long a spawner waits between makings, in words. */
function spawnerWaits(s) {
  const least = s.spec?.minDelay ?? s.respawnSeconds;
  const most = s.spec?.maxDelay ?? least;
  return least === most ? `every ${duration(least)}` : `${duration(least)} to ${duration(most)}`;
}

// ---- the state of spawners on the live map -------------------------------------------------------

/** How the spawners in the map's view stand, asked for now and then while the map is shown. */
const spawnerStates = { byId: new Map(), area: '', at: 0, asking: false };

function wantSpawnerStates() {
  if ($('map-card').hidden || !may('world')) return;
  // Too far out, there are thousands in view and the marks are too small to tell apart.
  if (mapScale() / MAP_SCALE < 0.25) return;
  const [left, top, right, bottom] = shownArea();
  const area = `${state.mapId}:${[left, top, right, bottom].map((n) => Math.round(n / 32)).join(',')}`;
  if (spawnerStates.asking) return;
  if (area === spawnerStates.area && Date.now() - spawnerStates.at < 10_000) return;
  spawnerStates.asking = true;
  const session = worldSession();
  const query = new URLSearchParams({
    map: String(state.mapId),
    x: String(Math.round((left + right) / 2)),
    y: String(Math.round((top + bottom) / 2)),
    range: String(Math.max(1, Math.ceil(Math.max(right - left, bottom - top) / 2))),
    limit: '500',
  });
  api(`/api/spawners?${query}`)
    .then(({ spawners }) => {
      if (session !== worldSession()) return;
      if (spawnerStates.byId.size > 5000) spawnerStates.byId.clear();
      for (const one of spawners ?? [])
        if (one.status) spawnerStates.byId.set(one.id, one.status.state);
      spawnerStates.area = area;
      drawMap();
    })
    .catch(() => {
      if (session === worldSession()) spawnerStates.area = area;
    })
    .finally(() => {
      if (session !== worldSession()) return;
      spawnerStates.at = Date.now();
      spawnerStates.asking = false;
    });
}

/** A spawner's colour on the map, by how it last stood. */
const spawnerColour = (id) =>
  SPAWNER_MAP_COLOURS[spawnerStateOf(spawnerStates.byId.get(id))[2]] ?? SPAWNER_MAP_COLOURS.info;

/** A spawner's rectangles on the map: lightly filled, edged in its colour. */
function drawSpawnerRects(rects, colour, tile, u) {
  paint.save();
  paint.strokeStyle = colour;
  paint.fillStyle = colour;
  paint.lineWidth = Math.max(1, 1.5 * u);
  paint.setLineDash([5 * u, 3 * u]);
  for (const rect of rects) {
    const [left, top] = toCanvas(rect.x1, rect.y1);
    const [right, bottom] = toCanvas(rect.x2 + 1, rect.y2 + 1);
    if (right < 0 || bottom < 0 || left > canvas.width || top > canvas.height) continue;
    // Too small to see as a rectangle: still a mark of its size.
    const w = Math.max(right - left, 2 * u);
    const h = Math.max(bottom - top, 2 * u);
    paint.globalAlpha = 0.14;
    paint.fillRect(left, top, w, h);
    paint.globalAlpha = 1;
    if (tile >= 1) paint.strokeRect(left, top, w, h);
  }
  paint.restore();
}

let spawnersViewSettling = 0;
let spawnersViewListed = '';
/** When the map stops moving, the Spawners page's list of those in its view follows it. */
function spawnersFollowView() {
  if (state.section !== 'spawners' || spawnersPage.filter.where !== 'view') return;
  clearTimeout(spawnersViewSettling);
  spawnersViewSettling = setTimeout(() => {
    const area = shownArea().join(',');
    if (area === spawnersViewListed) return;
    spawnersViewListed = area;
    spawnersPage.offset = 0;
    void refresh(true);
  }, 400);
}

// ---- small parts of the forms -------------------------------------------------------------------

/** A number typed in a box, or undefined where nothing was; 0x is read as hex. Anything else is passed on for the checker to name. */
function spTypedNumber(input) {
  const text = String(input.value ?? '').trim();
  if (text === '') return undefined;
  const n = /^0x[0-9a-f]+$/i.test(text) ? parseInt(text, 16) : Number(text);
  return Number.isFinite(n) ? n : text;
}
const spTypedWords = (input) => input.value.trim() || undefined;

/** A labelled field, with a line of help under it where there is one. */
const spField = (label, input, help, wide = false) =>
  el(
    'label',
    { class: wide ? 'field wide' : 'field' },
    el('span', null, label),
    input,
    help && el('small', { class: 'muted' }, help),
  );

const spNum = (value, { min, max, step = 1, placeholder, label } = {}) =>
  el('input', {
    type: 'number',
    min,
    max,
    step,
    placeholder,
    'aria-label': label,
    value: value ?? '',
    autocomplete: 'off',
  });

const spText = (value, { most = 200, placeholder, label, list } = {}) =>
  el('input', {
    type: 'text',
    maxlength: most,
    placeholder,
    list,
    'aria-label': label,
    value: value ?? '',
    autocomplete: 'off',
  });

const spCheck = (checked, label) =>
  el(
    'label',
    { class: 'check' },
    el('input', { type: 'checkbox', checked: Boolean(checked) }),
    el('span', null, label),
  );

/** Minutes of the day as a clock says them, and back. */
const spClockWords = (minutes) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const spClockMinutes = (text) => {
  const [h, m] = text.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : undefined;
};

/** Leaves out of a record what was not said. */
const spSaid = (record) =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));

/** A value as JSON with its records' keys in order, to tell whether two are the same. */
const spSorted = (value) =>
  JSON.stringify(value ?? null, (key, inner) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );

/** A choice among a few, as the panel's side-by-side buttons; `onPick` is told the new one. */
function spChoice(label, options, chosen, onPick) {
  const holder = el('div');
  const draw = () =>
    holder.replaceChildren(
      tabs(
        label,
        options,
        chosen,
        (value) => {
          chosen = value;
          draw();
          onPick(value);
        },
        'seg',
      ),
    );
  draw();
  return { node: holder, value: () => chosen };
}

/**
 * A dialog of the spawner tools: a head, a body that scrolls, and a foot with the checker's words
 * beside the buttons, which stays in sight however long the form. Removed from the page when closed.
 */
function spDialog(title, subtitle, okLabel) {
  const problem = el('p', { class: 'error', role: 'alert', hidden: true });
  const ok = el('button', { type: 'submit' }, okLabel);
  const cancel = el('button', { type: 'button', class: 'quiet' }, 'Cancel');
  const body = el('div', { class: 'sp-dialog-body' });
  const titleId = `sp-title-${Math.random().toString(36).slice(2)}`;
  const form = el(
    'form',
    { method: 'dialog', class: 'sp-dialog-form' },
    el(
      'header',
      { class: 'sp-dialog-head' },
      el('h2', { id: titleId }, title),
      subtitle && el('p', { class: 'muted' }, subtitle),
    ),
    body,
    el(
      'footer',
      { class: 'sp-dialog-foot' },
      problem,
      el('div', { class: 'ask-actions' }, cancel, ok),
    ),
  );
  const dialog = el('dialog', { class: 'ask sp-dialog', 'aria-labelledby': titleId }, form);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  const say = (words) => {
    problem.textContent = words ?? '';
    problem.hidden = !words;
  };
  return { dialog, form, body, ok, cancel, say };
}

/** Sends a form's answer: true when done, else the server's words are said in the dialog. */
async function spSend(path, body, say) {
  try {
    say('');
    return await api(path, body);
  } catch (problem) {
    if (problem instanceof SignedOut) {
      void showSignIn();
      return null;
    }
    say(problem.message);
    return null;
  }
}

/** Closes a dialog on Cancel or Escape, asking first when something in it was changed. */
function spCloseWhenAsked({ dialog, cancel }, snapshot) {
  const before = snapshot();
  const leave = async () => {
    if (snapshot() !== before) {
      const sure = await ask({
        title: 'Leave without saving?',
        text: 'What was changed here is not kept.',
        ok: 'Leave',
        danger: true,
      });
      if (!sure) return;
    }
    dialog.close();
  };
  cancel.addEventListener('click', leave);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    void leave();
  });
}

/** Words to suggest in the editors: creature kinds, seasons, spawn groups. */
const spawnerHints = { kinds: null, seasons: null };

async function spawnerSuggestions() {
  const [kinds, seasons, groups] = await Promise.all([
    spawnerHints.kinds ??
      api('/api/creatures/names')
        .then(({ names }) => (spawnerHints.kinds = names))
        .catch(() => []),
    spawnerHints.seasons ??
      api('/api/schedule')
        .then(({ seasons }) => (spawnerHints.seasons = (seasons ?? []).map((one) => one.name)))
        .catch(() => []),
    api('/api/spawn-groups')
      .then(({ groups }) => groups ?? [])
      .catch(() => []),
  ]);
  return { kinds, seasons, groups };
}

const spDatalist = (id, values) =>
  el('datalist', { id }, ...values.map((value) => el('option', { value })));

/** Item kinds to suggest for an item entry, found by name as it is typed. */
function spItemSuggest(input, list) {
  let typing;
  input.addEventListener('input', () => {
    if (input.getAttribute('list') !== list.id) return;
    const typed = input.value.trim();
    if (/^(0x[0-9a-f]+|\d+)$/i.test(typed) || typed.length < 2) return;
    clearTimeout(typing);
    typing = setTimeout(async () => {
      try {
        const { items } = await api(`/api/items/search?q=${encodeURIComponent(typed)}`);
        list.replaceChildren(
          ...items
            .slice(0, 40)
            .map((item) =>
              el('option', { value: `0x${item.itemId.toString(16)}` }, item.name ?? ''),
            ),
        );
      } catch {
        // No suggestions is no harm: a graphic can still be typed.
      }
    }, 250);
  });
}

// ---- what a spawner makes: its entries ------------------------------------------------------------

/**
 * The entries of a spawner or a spawn group, as a table: a row each, with its share of the picks
 * worked out from the weights as they are typed, and More for what is seldom set.
 */
function spawnEntriesEditor(entries, { kindsList, itemsList, staged = false } = {}) {
  const rows = [];
  const tbody = el('tbody');
  const stageHead = el('th', { scope: 'col', class: 'num' }, 'Stage');
  let isStaged = staged;

  const shares = () => {
    const weightOf = (row) => (row.off() ? 0 : (spTypedNumber(row.weight) ?? 1));
    const total = rows.reduce((sum, row) => sum + (Number(weightOf(row)) || 0), 0);
    for (const row of rows) {
      const w = Number(weightOf(row)) || 0;
      row.share.textContent = row.off()
        ? 'off'
        : total > 0
          ? `${Math.round((w / total) * 100)}%`
          : '–';
    }
  };

  const renumber = () => {
    rows.forEach((row, i) => {
      row.number.textContent = String(i + 1);
      const at = `Entry ${i + 1}`;
      row.on.setAttribute('aria-label', `${at}: made`);
      row.kind.setAttribute('aria-label', `${at}: kind`);
      row.item.setAttribute('aria-label', `${at}: an item`);
      row.weight.setAttribute('aria-label', `${at}: weight`);
      row.max.setAttribute('aria-label', `${at}: most at once`);
      row.pack.setAttribute('aria-label', `${at}: pack`);
      row.stage.setAttribute('aria-label', `${at}: stage`);
      row.removeButton.setAttribute('aria-label', `Remove entry ${i + 1}`);
      row.moreButton.setAttribute('aria-label', `More about entry ${i + 1}`);
    });
    empty.hidden = rows.length > 0;
    shares();
  };

  const add = (entry = {}) => {
    const row = {};
    row.number = el('td', { class: 'muted' });
    row.on = el('input', { type: 'checkbox', checked: !entry.off, oninput: shares });
    row.off = () => !row.on.checked;
    row.kind = spText(entry.kind, {
      most: 80,
      placeholder: entry.item ? 'a graphic, as 0x0eed' : 'orc',
      list: entry.item ? itemsList.id : kindsList.id,
    });
    row.kind.required = true;
    spItemSuggest(row.kind, itemsList);
    row.item = el('input', {
      type: 'checkbox',
      checked: Boolean(entry.item),
      oninput: () => {
        row.kind.setAttribute('list', row.item.checked ? itemsList.id : kindsList.id);
        row.kind.placeholder = row.item.checked ? 'a graphic, as 0x0eed' : 'orc';
      },
    });
    row.weight = spNum(entry.weight, { min: 0, max: 1000, step: 'any', placeholder: '1' });
    row.weight.addEventListener('input', shares);
    row.share = el('td', { class: 'num sp-share', 'aria-live': 'polite' });
    row.max = spNum(entry.max, { min: 0, max: 200, placeholder: 'any' });
    row.pack = spNum(entry.pack, { min: 0, max: 100, placeholder: 'none' });
    row.stage = spNum(entry.stage === undefined ? '' : entry.stage + 1, {
      min: 1,
      max: 20,
      placeholder: '1',
    });
    row.stageCell = el('td', { class: 'num' }, row.stage);
    row.hue = spText(entry.hue === undefined ? '' : hex(entry.hue), {
      most: 8,
      placeholder: "its kind's",
      label: 'Hue',
    });
    row.name = spText(entry.name, { most: 80, placeholder: "its kind's" });
    row.title = spText(entry.title, { most: 80, placeholder: 'none' });
    row.args = spText((entry.args ?? []).join(', '), {
      most: 700,
      placeholder: 'none; commas between',
    });
    const hasMore = Boolean(entry.hue !== undefined || entry.name || entry.title || entry.args);
    row.more = el(
      'tr',
      { class: 'sp-more', hidden: !hasMore },
      el(
        'td',
        { colspan: '10' },
        el(
          'div',
          { class: 'fields' },
          spField('Hue', row.hue, 'A number, or hex as 0x21'),
          spField('Name', row.name, null, true),
          spField('Title', row.title, 'Said after its name', true),
          spField('Words for its script', row.args, 'An Eodon tribesman’s tribe, say', true),
        ),
      ),
    );
    row.moreButton = el(
      'button',
      {
        type: 'button',
        class: 'quiet small',
        'aria-expanded': String(hasMore),
        onclick: () => {
          row.more.hidden = !row.more.hidden;
          row.moreButton.setAttribute('aria-expanded', String(!row.more.hidden));
          if (!row.more.hidden) row.hue.focus();
        },
      },
      'More',
    );
    row.removeButton = el(
      'button',
      {
        type: 'button',
        class: 'danger small',
        onclick: () => {
          rows.splice(rows.indexOf(row), 1);
          row.line.remove();
          row.more.remove();
          renumber();
          (rows[0]?.kind ?? addButton).focus();
        },
      },
      'Remove',
    );
    row.line = el(
      'tr',
      null,
      row.number,
      el('td', null, row.on),
      el('td', { class: 'sp-kind' }, row.kind),
      el('td', null, row.item),
      el('td', { class: 'num' }, row.weight),
      row.share,
      el('td', { class: 'num' }, row.max),
      el('td', { class: 'num' }, row.pack),
      row.stageCell,
      el('td', { class: 'act' }, row.moreButton, row.removeButton),
    );
    row.stageCell.hidden = !isStaged;
    row.stage.disabled = !isStaged;
    rows.push(row);
    tbody.append(row.line, row.more);
    renumber();
    return row;
  };

  const empty = el(
    'p',
    { class: 'muted sp-none' },
    'No entries: it makes nothing until one is added.',
  );
  const addButton = el(
    'button',
    { type: 'button', class: 'quiet', onclick: () => add().kind.focus() },
    'Add an entry',
  );
  stageHead.hidden = !isStaged;
  const node = el(
    'div',
    { class: 'sp-table' },
    el(
      'div',
      { class: 'scroll' },
      el(
        'table',
        null,
        el(
          'thead',
          null,
          el(
            'tr',
            null,
            el('th', { scope: 'col' }, '#'),
            el('th', { scope: 'col' }, 'Made'),
            el('th', { scope: 'col' }, 'Kind'),
            el('th', { scope: 'col' }, 'Item'),
            el('th', { scope: 'col', class: 'num' }, 'Weight'),
            el('th', { scope: 'col', class: 'num' }, 'Share'),
            el('th', { scope: 'col', class: 'num' }, 'Most'),
            el('th', { scope: 'col', class: 'num' }, 'Pack'),
            stageHead,
            el('th', { scope: 'col' }, el('span', { class: 'sp-sr-only' }, 'Actions')),
          ),
        ),
        tbody,
      ),
    ),
    empty,
    el('div', { class: 'sp-table-foot' }, addButton),
  );
  for (const entry of entries) add(entry);
  renumber();

  return {
    node,
    count: () => rows.length,
    setStaged(on) {
      isStaged = on;
      stageHead.hidden = !on;
      for (const row of rows) {
        row.stageCell.hidden = !on;
        row.stage.disabled = !on;
      }
    },
    read: () =>
      rows.map((row) => {
        const args = row.args.value
          .split(',')
          .map((word) => word.trim())
          .filter(Boolean);
        const stage = isStaged ? spTypedNumber(row.stage) : undefined;
        return spSaid({
          kind: row.kind.value.trim().toLowerCase(),
          item: row.item.checked || undefined,
          weight: spTypedNumber(row.weight),
          max: spTypedNumber(row.max),
          hue: spTypedNumber(row.hue),
          name: spTypedWords(row.name),
          title: spTypedWords(row.title),
          pack: spTypedNumber(row.pack) || undefined,
          stage: typeof stage === 'number' ? stage - 1 : stage,
          args: args.length > 0 ? args : undefined,
          off: row.off() || undefined,
        });
      }),
    /** Marks the row the checker named, and brings it into sight. */
    mark(i) {
      rows.forEach((row, j) => row.line.classList.toggle('sp-wrong', j === i));
      rows[i]?.line.scrollIntoView({ block: 'center', behavior: 'smooth' });
      rows[i]?.kind.focus();
    },
  };
}

/** A table of rows of numbers to add to and take from: a spawner's stages and its rectangles. */
function spRowsTable(columns, values, { addLabel, blank, rowWord, what }) {
  const rows = [];
  const tbody = el('tbody');
  const empty = el('p', { class: 'muted sp-none' }, `No ${what} yet.`);
  const renumber = () => {
    rows.forEach((row, i) => {
      row.number.textContent = `${rowWord} ${i + 1}`;
      columns.forEach((column, c) =>
        row.inputs[c].setAttribute('aria-label', `${rowWord} ${i + 1}: ${column.label}`),
      );
      row.removeButton.setAttribute('aria-label', `Remove ${rowWord.toLowerCase()} ${i + 1}`);
    });
    empty.hidden = rows.length > 0;
  };
  const add = (value = blank()) => {
    const row = {};
    row.number = el('th', { scope: 'row' });
    row.inputs = columns.map((column) => {
      const given = value[column.key];
      const input = spNum(given === undefined ? '' : column.oneBased ? given + 1 : given, column);
      input.required = column.required === true;
      return input;
    });
    row.removeButton = el(
      'button',
      {
        type: 'button',
        class: 'danger small',
        onclick: () => {
          rows.splice(rows.indexOf(row), 1);
          row.line.remove();
          renumber();
          addButton.focus();
        },
      },
      'Remove',
    );
    row.line = el(
      'tr',
      null,
      row.number,
      ...row.inputs.map((input) => el('td', { class: 'num' }, input)),
      el('td', { class: 'act' }, row.removeButton),
    );
    rows.push(row);
    tbody.append(row.line);
    renumber();
    return row;
  };
  const addButton = el(
    'button',
    { type: 'button', class: 'quiet', onclick: () => add().inputs[0].focus() },
    addLabel,
  );
  const node = el(
    'div',
    { class: 'sp-table' },
    el(
      'div',
      { class: 'scroll' },
      el(
        'table',
        null,
        el(
          'thead',
          null,
          el(
            'tr',
            null,
            el('th', { scope: 'col' }, el('span', { class: 'sp-sr-only' }, rowWord)),
            ...columns.map((column) => el('th', { scope: 'col', class: 'num' }, column.label)),
            el('th', { scope: 'col' }, el('span', { class: 'sp-sr-only' }, 'Actions')),
          ),
        ),
        tbody,
      ),
    ),
    empty,
    el('div', { class: 'sp-table-foot' }, addButton),
  );
  for (const value of values) add(value);
  renumber();
  return {
    node,
    count: () => rows.length,
    read: () =>
      rows.map((row) =>
        spSaid(
          Object.fromEntries(
            columns.map((column, c) => {
              const n = spTypedNumber(row.inputs[c]);
              return [column.key, column.oneBased && typeof n === 'number' ? n - 1 : n];
            }),
          ),
        ),
      ),
    mark(i) {
      rows.forEach((row, j) => row.line.classList.toggle('sp-wrong', j === i));
      rows[i]?.line.scrollIntoView({ block: 'center', behavior: 'smooth' });
      rows[i]?.inputs[0].focus();
    },
  };
}

/** A part of the editor: a heading and what goes under it. */
const spPart = (legend, help, ...children) =>
  el(
    'fieldset',
    { class: 'sp-part' },
    el('legend', null, legend),
    help && el('p', { class: 'muted sp-help' }, help),
    ...children,
  );

// ---- the spawner editor ---------------------------------------------------------------------------

/**
 * Opens the editor for a spawner (a record with its id), or for a new one (`spawner` null, `start`
 * saying what is known: its map, spot, kind, count, range and respawn time). Resolves with the
 * server's answer when it was saved, and null when it was not.
 */
async function openSpawnerEditor(spawner, start = {}) {
  let record = spawner;
  if (typeof spawner?.id === 'number')
    record = await api(`/api/spawner?id=${spawner.id}`).catch(() => spawner);
  const fresh = !record;
  const r = record ?? {
    map: start.map ?? state.mapId,
    x: start.x ?? state.pick?.x ?? '',
    y: start.y ?? state.pick?.y ?? '',
    kind: start.kind ?? '',
    count: start.count ?? 5,
    range: start.range ?? 8,
    respawnSeconds: start.respawnSeconds ?? 60,
  };
  const spec = r.spec ?? {};
  const hints = await spawnerSuggestions();
  const nonce = Math.random().toString(36).slice(2);
  const kindsList = spDatalist(`sp-kinds-${nonce}`, hints.kinds);
  const itemsList = spDatalist(`sp-items-${nonce}`, []);
  const seasonsList = spDatalist(`sp-seasons-${nonce}`, hints.seasons);

  const where = fresh
    ? 'A new spawner.'
    : [
        `At ${r.x}, ${r.y}${r.map ? ` on ${facetName(r.map)}` : ''}.`,
        spec.source && `From ${spec.source === 'world' ? "the game's spawns" : spec.source}.`,
        spec.uid && `File name ${spec.uid}.`,
      ]
        .filter(Boolean)
        .join(' ');
  const shell = spDialog(
    fresh ? 'Add a spawner' : `Edit spawner ${r.id}${spec.name ? `: ${spec.name}` : ''}`,
    where,
    fresh ? 'Add spawner' : 'Save',
  );

  // Name and notes.
  const name = spText(spec.name, { most: 80, placeholder: 'Britain graveyard' });
  const tags = spText((spec.tags ?? []).join(', '), { most: 500, placeholder: 'none' });
  const notes = el('textarea', { rows: 2, maxlength: 2000 }, spec.notes ?? '');
  const off = spCheck(spec.off, 'Off: kept, but makes nothing');

  // What it makes.
  const entries = spawnEntriesEditor(
    spec.entries?.length ? spec.entries : r.kind ? [{ kind: r.kind }] : [{}],
    { kindsList, itemsList, staged: spec.mode === 'stages' },
  );
  const groupPick = el(
    'select',
    { 'aria-label': 'Spawn group' },
    el('option', { value: '' }, hints.groups.length ? 'Choose a group' : 'No groups yet'),
    ...hints.groups.map((group) =>
      el(
        'option',
        { value: group.name, selected: group.name === spec.group },
        `${group.name} (${plural(group.entries.length, 'entry', 'entries')})`,
      ),
    ),
  );
  if (spec.group && !hints.groups.some((group) => group.name === spec.group))
    groupPick.append(el('option', { value: spec.group, selected: true }, spec.group));
  const groupPart = el(
    'div',
    { class: 'fields' },
    spField(
      'Spawn group',
      groupPick,
      'Its entries are the group’s: change the group, and every spawner using it follows.',
      true,
    ),
  );
  const entriesPart = el('div', null, entries.node);
  const makes = spChoice(
    'What it makes',
    [
      ['entries', 'Its own entries'],
      ['group', 'A spawn group'],
    ],
    spec.group ? 'group' : 'entries',
    (value) => showMakes(value),
  );
  const showMakes = (value) => {
    entriesPart.hidden = value !== 'entries';
    groupPart.hidden = value !== 'group';
    groupPick.disabled = value !== 'group';
    for (const input of entriesPart.querySelectorAll('input')) input.disabled = value !== 'entries';
    if (value === 'entries') entries.setStaged(mode.value() === 'stages');
  };

  // How it refills.
  const count = spNum(r.count, { min: 1, max: 200 });
  count.required = true;
  const minDelay = spNum(spec.minDelay, { min: 0, max: 604800, placeholder: 'its respawn' });
  const maxDelay = spNum(spec.maxDelay, { min: 0, max: 604800, placeholder: 'its respawn' });
  const respawn = spNum(r.respawnSeconds, { min: 1, max: 86400 });
  respawn.required = true;
  const perSpawn = spNum(spec.perSpawn, { min: 1, max: 50, placeholder: '1' });
  const stages = spRowsTable(
    [
      { key: 'kills', label: 'Kills to go on', min: 0, max: 10000, required: true },
      {
        key: 'resetMinutes',
        label: 'Begins again after (min)',
        min: 0,
        max: 10080,
        placeholder: 'never',
      },
      {
        key: 'resetTo',
        label: 'Falls back to stage',
        min: 1,
        max: 20,
        placeholder: '1',
        oneBased: true,
      },
    ],
    spec.stages ?? [],
    { addLabel: 'Add a stage', blank: () => ({ kills: 10 }), rowWord: 'Stage', what: 'stages' },
  );
  const MODE_HELP = {
    steady: 'Tops up as they fall: one wait between each.',
    wave: 'Makes them all at once, and again only when all are gone.',
    stages: 'Pack after pack: each entry says its stage, and a stage goes on after so many kills.',
  };
  const modeHelp = el('p', { class: 'muted sp-help' });
  const stagesPart = el('div', null, stages.node);
  const mode = spChoice(
    'How it fills',
    [
      ['steady', 'Steady'],
      ['wave', 'Waves'],
      ['stages', 'Stages'],
    ],
    spec.mode ?? 'steady',
    (value) => showMode(value),
  );
  const showMode = (value) => {
    modeHelp.textContent = MODE_HELP[value];
    stagesPart.hidden = value !== 'stages';
    for (const input of stagesPart.querySelectorAll('input')) input.disabled = value !== 'stages';
    entries.setStaged(value === 'stages');
  };

  // Where.
  const maps = state.status?.maps?.length ? state.status.maps : [{ id: 0, name: 'Felucca' }];
  const mapPick = el(
    'select',
    null,
    ...maps.map((one) =>
      el('option', { value: String(one.id), selected: one.id === r.map }, one.name),
    ),
  );
  const x = spNum(r.x, { min: 0, max: 10000 });
  const y = spNum(r.y, { min: 0, max: 10000 });
  x.required = true;
  y.required = true;
  const z = spNum(r.z, { min: -128, max: 127, placeholder: 'the ground' });
  const range = spNum(r.range, { min: 0, max: 300 });
  range.required = true;
  const rects = spRowsTable(
    [
      { key: 'x1', label: 'West x', min: 0, max: 10000, required: true },
      { key: 'y1', label: 'North y', min: 0, max: 10000, required: true },
      { key: 'x2', label: 'East x', min: 0, max: 10000, required: true },
      { key: 'y2', label: 'South y', min: 0, max: 10000, required: true },
    ],
    spec.rects ?? [],
    {
      addLabel: 'Add a rectangle',
      // A new one starts as the square of its range around its spot.
      blank: () => {
        const [cx, cy, reach] = [spTypedNumber(x), spTypedNumber(y), spTypedNumber(range)].map(
          (n) => (typeof n === 'number' ? n : 0),
        );
        return {
          x1: Math.max(0, cx - reach),
          y1: Math.max(0, cy - reach),
          x2: cx + reach,
          y2: cy + reach,
        };
      },
      rowWord: 'Area',
      what: 'rectangles',
    },
  );
  const rectsPart = el('div', null, rects.node);
  const area = spChoice(
    'Where it places',
    [
      ['range', 'Around its spot'],
      ['rects', 'In rectangles'],
    ],
    spec.rects?.length ? 'rects' : 'range',
    (value) => showArea(value),
  );
  const showArea = (value) => {
    rectsPart.hidden = value !== 'rects';
    for (const input of rectsPart.querySelectorAll('input')) input.disabled = value !== 'rects';
  };
  const zMin = spNum(spec.zMin, { min: -128, max: 127, placeholder: 'any' });
  const zMax = spNum(spec.zMax, { min: -128, max: 127, placeholder: 'any' });
  const surface = el(
    'select',
    null,
    ...[
      ['land', 'Land'],
      ['water', 'Water (sea creatures)'],
      ['both', 'Land and water'],
    ].map(([value, label]) =>
      el('option', { value, selected: (spec.surface ?? 'land') === value }, label),
    ),
  );
  const wander = spNum(spec.wander, { min: 0, max: 300, placeholder: 'its range' });
  const packRange = spNum(spec.packRange, { min: 0, max: 20, placeholder: '2' });

  // When.
  const hoursOn = spCheck(spec.hours, 'Only at certain hours');
  const hoursFrom = el('input', { type: 'time', value: spClockWords(spec.hours?.from ?? 20 * 60) });
  const hoursTo = el('input', { type: 'time', value: spClockWords(spec.hours?.to ?? 6 * 60) });
  const clock = el(
    'select',
    null,
    el('option', { value: 'shard', selected: spec.hours?.clock !== 'game' }, 'The shard’s clock'),
    el('option', { value: 'game', selected: spec.hours?.clock === 'game' }, 'The game’s clock'),
  );
  const hoursPart = el(
    'fieldset',
    { class: 'fields sp-sub' },
    el('legend', { class: 'sp-sr-only' }, 'Its hours'),
    spField('From', hoursFrom),
    spField('To', hoursTo, 'May be past midnight'),
    spField('By', clock, null, true),
  );
  const season = spText(spec.season, { most: 80, placeholder: 'any', list: seasonsList.id });
  const triggerOn = spCheck(spec.trigger, 'Only when someone comes near');
  const trigger = spec.trigger ?? {};
  const triggerRange = spNum(trigger.range ?? 8, { min: 1, max: 30 });
  triggerRange.required = true;
  const cooldown = spNum(trigger.cooldown, { min: 0, max: 604800, placeholder: '0' });
  const anyone = spCheck(trigger.anyone, 'Staff and creatures set it off too');
  const triggerMessage = spText(trigger.message, { placeholder: 'none' });
  const triggerSound = spText(trigger.sound === undefined ? '' : hex(trigger.sound), {
    most: 8,
    placeholder: 'none',
  });
  const triggerPart = el(
    'fieldset',
    { class: 'fields sp-sub' },
    el('legend', { class: 'sp-sr-only' }, 'Its trigger'),
    spField('Within (tiles)', triggerRange),
    spField('Cooldown (s)', cooldown, 'Before it can be set off again'),
    spField('Told to who set it off', triggerMessage, null, true),
    spField('Sound', triggerSound, 'A number, or hex'),
    el('div', { class: 'field wide sp-check-field' }, anyone),
  );
  const durationBox = spNum(spec.duration, { min: 1, max: 604800, placeholder: 'never' });
  const sleepPick = el(
    'select',
    null,
    el('option', { value: 'never', selected: spec.sleep === undefined }, 'Never sleeps'),
    el(
      'option',
      { value: 'near', selected: spec.sleep === true },
      'Sleeps while no player is within 32 tiles',
    ),
    el(
      'option',
      { value: 'tiles', selected: typeof spec.sleep === 'number' },
      'Sleeps while no player is within…',
    ),
  );
  const sleepTiles = spNum(typeof spec.sleep === 'number' ? spec.sleep : 32, { min: 1, max: 64 });
  const sleepTilesField = spField('Tiles', sleepTiles);
  const showSleep = () => {
    sleepTilesField.hidden = sleepPick.value !== 'tiles';
    sleepTiles.disabled = sleepPick.value !== 'tiles';
  };
  sleepPick.addEventListener('change', showSleep);
  const showOptional = () => {
    hoursPart.disabled = !hoursOn.firstChild.checked;
    hoursPart.hidden = !hoursOn.firstChild.checked;
    triggerPart.disabled = !triggerOn.firstChild.checked;
    triggerPart.hidden = !triggerOn.firstChild.checked;
  };
  hoursOn.firstChild.addEventListener('change', showOptional);
  triggerOn.firstChild.addEventListener('change', showOptional);

  // What it says.
  const cue = spec.onSpawn ?? {};
  const cueMessage = spText(cue.message, { placeholder: 'none' });
  const cueSound = spText(cue.sound === undefined ? '' : hex(cue.sound), {
    most: 8,
    placeholder: 'none',
  });
  const cueEffect = spText(cue.effect === undefined ? '' : hex(cue.effect), {
    most: 8,
    placeholder: 'none',
  });

  shell.body.append(
    kindsList,
    itemsList,
    seasonsList,
    spPart(
      'Name and notes',
      null,
      el(
        'div',
        { class: 'fields' },
        spField('Name', name, 'What staff call it', true),
        spField('Tags', tags, 'Commas between: to find it, and to change many at once', true),
      ),
      el('div', { class: 'fields' }, spField('Notes', notes, null, true)),
      el('div', { class: 'sp-check-line' }, off),
    ),
    spPart(
      'What it makes',
      'Each entry is a creature (or, ticked, an item) with its share of the picks among those not yet at their most. Entries of one pack come together.',
      makes.node,
      entriesPart,
      groupPart,
    ),
    spPart(
      'How it refills',
      null,
      el(
        'div',
        { class: 'fields' },
        spField('Keep alive', count, 'The most out at once, of all its entries'),
        spField('At once', perSpawn, 'How many it makes when due'),
        spField('Least wait (s)', minDelay),
        spField('Most wait (s)', maxDelay, 'A random wait between the two'),
        spField('Respawn (s)', respawn, 'The wait when none is said'),
      ),
      mode.node,
      modeHelp,
      stagesPart,
    ),
    spPart(
      'Where',
      null,
      el(
        'div',
        { class: 'fields' },
        spField('Map', mapPick, null, true),
        spField('X', x),
        spField('Y', y),
        spField('Z', z),
        spField('Range (tiles)', range, 'Around its spot'),
      ),
      area.node,
      rectsPart,
      el(
        'div',
        { class: 'fields' },
        spField('Lowest height', zMin, 'One floor of a dungeon of several'),
        spField('Highest height', zMax),
        spField('Surface', surface, null, true),
        spField('Wander (tiles)', wander, 'How far from the spawner they may go'),
        spField('Pack range', packRange, 'How near a pack appears'),
      ),
    ),
    spPart(
      'When',
      'All optional, and they combine: a spawner keeps its hours, its season and its trigger together.',
      el('div', { class: 'sp-check-line' }, hoursOn),
      hoursPart,
      el(
        'div',
        { class: 'fields' },
        spField('Season', season, 'From the schedule', true),
        spField('Lasts (s)', durationBox, 'What it made is taken away after'),
        spField(
          'Sleeping',
          sleepPick,
          'A full spawner nobody is near empties, and fills when someone comes',
          true,
        ),
        sleepTilesField,
      ),
      el('div', { class: 'sp-check-line' }, triggerOn),
      triggerPart,
    ),
    spPart(
      'What it says as it spawns',
      'Over its spot, each time it makes something.',
      el(
        'div',
        { class: 'fields' },
        spField('Message', cueMessage, null, true),
        spField('Sound', cueSound, 'A number, or hex'),
        spField('Effect', cueEffect, 'A graphic, played at the spot'),
      ),
    ),
  );
  showMakes(makes.value());
  showMode(mode.value());
  showArea(area.value());
  showSleep();
  showOptional();

  /** The answer the form gives: the record's fields, and its spec with what it had kept (its file name, where it came from). */
  const read = () => {
    const made = { ...spec };
    const set = (key, value) => {
      if (value === undefined || (Array.isArray(value) && value.length === 0)) delete made[key];
      else made[key] = value;
    };
    set('name', spTypedWords(name));
    set('notes', notes.value.trim() || undefined);
    set(
      'tags',
      tags.value
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean),
    );
    set('off', off.firstChild.checked || undefined);
    const byGroup = makes.value() === 'group';
    const list = byGroup ? [] : entries.read();
    set('group', byGroup ? groupPick.value || undefined : undefined);
    set('mode', mode.value() === 'steady' ? undefined : mode.value());
    // One kind and nothing more said of it is a plain spawner's kind, kept on the record.
    const one =
      !byGroup &&
      list.length === 1 &&
      Object.keys(list[0]).length === 1 &&
      mode.value() !== 'stages';
    set('entries', byGroup || one ? undefined : list);
    set('minDelay', spTypedNumber(minDelay));
    set('maxDelay', spTypedNumber(maxDelay));
    set('perSpawn', spTypedNumber(perSpawn));
    set('stages', mode.value() === 'stages' ? stages.read() : undefined);
    set('rects', area.value() === 'rects' ? rects.read() : undefined);
    set('zMin', spTypedNumber(zMin));
    set('zMax', spTypedNumber(zMax));
    set('surface', surface.value === 'land' ? undefined : surface.value);
    set('wander', spTypedNumber(wander));
    set('packRange', spTypedNumber(packRange));
    set(
      'hours',
      hoursOn.firstChild.checked
        ? spSaid({
            from: spClockMinutes(hoursFrom.value),
            to: spClockMinutes(hoursTo.value),
            clock: clock.value === 'game' ? 'game' : undefined,
          })
        : undefined,
    );
    set('season', spTypedWords(season));
    set(
      'trigger',
      triggerOn.firstChild.checked
        ? spSaid({
            range: spTypedNumber(triggerRange),
            cooldown: spTypedNumber(cooldown),
            anyone: anyone.firstChild.checked || undefined,
            message: spTypedWords(triggerMessage),
            sound: spTypedNumber(triggerSound),
          })
        : undefined,
    );
    set('duration', spTypedNumber(durationBox));
    set(
      'sleep',
      sleepPick.value === 'near'
        ? true
        : sleepPick.value === 'tiles'
          ? spTypedNumber(sleepTiles)
          : undefined,
    );
    const onSpawn = spSaid({
      message: spTypedWords(cueMessage),
      sound: spTypedNumber(cueSound),
      effect: spTypedNumber(cueEffect),
    });
    set('onSpawn', Object.keys(onSpawn).length > 0 ? onSpawn : undefined);
    const firstKind = list.find((entry) => !entry.item && entry.kind)?.kind;
    const body = spSaid({
      map: Number(mapPick.value),
      x: spTypedNumber(x),
      y: spTypedNumber(y),
      z: spTypedNumber(z),
      count: spTypedNumber(count),
      range: spTypedNumber(range),
      respawnSeconds: spTypedNumber(respawn),
      // The record's kind is a summary: its one kind, or its first creature's.
      kind: byGroup ? undefined : firstKind,
    });
    const hasSpec = Object.keys(made).length > 0;
    if (hasSpec) body.spec = made;
    else if (r.spec) body.spec = null;
    return body;
  };

  /** Where the checker names an entry, a stage or an area (or a kind an entry has, in quotes), that row is marked. */
  const markWrong = (words) => {
    const [, what, at] = /^(Entry|Stage|Area) (\d+)/.exec(words ?? '') ?? [];
    const i = Number(at) - 1;
    if (what === 'Entry') entries.mark(i);
    else if (what === 'Stage') stages.mark(i);
    else if (what === 'Area') rects.mark(i);
    else {
      const [, kind] = /"([^"]+)"/.exec(words ?? '') ?? [];
      const named = kind ? entries.read().findIndex((entry) => entry.kind === kind) : -1;
      if (named >= 0) entries.mark(named);
    }
  };

  spCloseWhenAsked(shell, () => JSON.stringify(read()));
  /** For a spawner there already, only what was changed: what is sent the same is not made again. */
  const changes = (body) => {
    const same = (a, b) => spSorted(a) === spSorted(b);
    const sent = { id: r.id };
    for (const key of ['kind', 'count', 'range', 'respawnSeconds', 'z'])
      if (body[key] !== undefined && body[key] !== r[key]) sent[key] = body[key];
    // Moved: its whole place, on its map.
    if (body.map !== r.map || body.x !== r.x || body.y !== r.y)
      Object.assign(sent, { map: body.map, x: body.x, y: body.y });
    if ('spec' in body && !same(body.spec, r.spec ?? null)) sent.spec = body.spec;
    return sent;
  };
  let saved = null;
  return new Promise((resolve) => {
    shell.dialog.addEventListener('close', () => resolve(saved));
    shell.form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const body = fresh ? read() : changes(read());
      if (!fresh && Object.keys(body).length === 1) {
        shell.dialog.close();
        notice('Nothing was changed.');
        return;
      }
      shell.ok.disabled = true;
      shell.ok.setAttribute('aria-busy', 'true');
      const answer = await spSend(
        fresh ? '/api/spawners/create' : '/api/spawners/update',
        body,
        (words) => {
          shell.say(words);
          markWrong(words);
        },
      );
      shell.ok.disabled = false;
      shell.ok.removeAttribute('aria-busy');
      if (!answer) return;
      saved = answer;
      shell.dialog.close();
      notice(
        answer.message ??
          (!fresh
            ? `Spawner ${r.id} saved.`
            : answer.id !== undefined
              ? `Spawner ${answer.id} placed.`
              : 'Spawner placed.'),
      );
      await refresh(true);
    });
    shell.dialog.showModal();
    name.focus();
  });
}

// ---- spawn groups ----------------------------------------------------------------------------------

/** Opens the editor for a spawn group, or a new one (null). */
async function openSpawnGroupEditor(group) {
  const fresh = !group;
  const hints = await spawnerSuggestions();
  const nonce = Math.random().toString(36).slice(2);
  const kindsList = spDatalist(`sp-kinds-${nonce}`, hints.kinds);
  const itemsList = spDatalist(`sp-items-${nonce}`, []);
  const shell = spDialog(
    fresh ? 'New spawn group' : `Spawn group ${group.name}`,
    fresh
      ? 'A named list of what to make, by weight, that any number of spawners can use.'
      : `Used by ${plural(group.usedBy ?? 0, 'spawner', 'spawners')}: each follows what is saved here.`,
    fresh ? 'Make group' : 'Save',
  );
  const name = spText(group?.name, { most: 80, placeholder: 'graveyard undead' });
  name.required = true;
  // A group is known to its spawners by its name, so an existing one keeps it.
  name.readOnly = !fresh;
  const notes = el('textarea', { rows: 2, maxlength: 2000 }, group?.notes ?? '');
  const entries = spawnEntriesEditor(group?.entries?.length ? group.entries : [{}], {
    kindsList,
    itemsList,
  });
  shell.body.append(
    kindsList,
    itemsList,
    spPart(
      'Name and notes',
      null,
      el(
        'div',
        { class: 'fields' },
        spField(
          'Name',
          name,
          fresh ? 'Spawners name it to use it' : 'Kept: spawners use it by this name',
          true,
        ),
      ),
      el('div', { class: 'fields' }, spField('Notes', notes, null, true)),
    ),
    spPart(
      'What it makes',
      'Each entry is a creature (or, ticked, an item) with its share of the picks. A spawner using the group keeps its own count, waits and place.',
      entries.node,
    ),
  );
  const read = () => ({
    name: name.value.trim(),
    notes: notes.value.trim() || undefined,
    entries: entries.read(),
  });
  spCloseWhenAsked(shell, () => JSON.stringify(read()));
  shell.form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const answer = await spSend('/api/spawn-groups/save', spSaid(read()), (words) => {
      shell.say(words);
      const [, at] = /^Entry (\d+)/.exec(words ?? '') ?? [];
      if (at) entries.mark(Number(at) - 1);
    });
    if (!answer) return;
    shell.dialog.close();
    notice(answer.message ?? `Spawn group ${read().name} saved.`);
    await refresh(true);
  });
  shell.dialog.showModal();
  (fresh ? name : notes).focus();
}

/** A group's entries in a few words, with their shares. */
function spGroupMakes(group) {
  const on = (group.entries ?? []).filter((entry) => !entry.off);
  const total = on.reduce((sum, entry) => sum + (entry.weight ?? 1), 0);
  if (on.length === 0) return 'Nothing';
  return on
    .map(
      (entry) =>
        `${entry.name || entry.kind}${on.length > 1 && total > 0 ? ` ${Math.round(((entry.weight ?? 1) / total) * 100)}%` : ''}`,
    )
    .join(', ');
}

function drawSpawnGroups(groups) {
  if (!changed('spGroups', groups)) return;
  parts.spGroups.replaceChildren(
    table(
      ['Group', 'Makes', 'Used by', ''],
      groups.map((group) =>
        el(
          'tr',
          { 'data-key': group.name },
          el(
            'td',
            null,
            el('strong', null, group.name),
            group.notes && el('div', { class: 'muted small' }, group.notes),
          ),
          el('td', null, spGroupMakes(group)),
          el('td', { class: 'nowrap' }, plural(group.usedBy ?? 0, 'spawner', 'spawners')),
          el(
            'td',
            { class: 'act' },
            button('Edit', () => openSpawnGroupEditor(group)),
            button(
              'Remove',
              () =>
                group.usedBy > 0
                  ? notice(
                      `${group.name} cannot be removed: ${plural(group.usedBy, 'spawner uses', 'spawners use')} it. Give them their own entries or another group first.`,
                      true,
                    )
                  : act(
                      '/api/spawn-groups/delete',
                      { name: group.name },
                      {
                        title: `Remove the spawn group ${group.name}?`,
                        text: 'No spawner uses it. It cannot be brought back.',
                        ok: 'Remove',
                      },
                    ),
              'danger',
            ),
          ),
        ),
      ),
      'There are no spawn groups yet. Make one to share a list of what to make among many spawners.',
    ),
  );
}

// ---- before and after, for changing many and for files ---------------------------------------------

/** A record's values by path ("spec.entries"), lists and the like said as JSON. */
function spFlatValues(value, path = '', into = {}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, inner] of Object.entries(value))
      spFlatValues(inner, path ? `${path}.${key}` : key, into);
  } else into[path] = value;
  return into;
}

/** A spawner's fields as the editor names them, for saying what a change changes. */
const SP_FIELD_WORDS = {
  kind: 'Kind',
  count: 'Keep alive',
  map: 'Map',
  x: 'X',
  y: 'Y',
  z: 'Z',
  range: 'Range',
  respawnSeconds: 'Respawn (s)',
  alive: 'Out now',
  name: 'Name',
  notes: 'Notes',
  tags: 'Tags',
  off: 'Off',
  entries: 'Entries',
  group: 'Spawn group',
  minDelay: 'Least wait (s)',
  maxDelay: 'Most wait (s)',
  perSpawn: 'At once',
  mode: 'How it fills',
  stages: 'Stages',
  rects: 'Rectangles',
  zMin: 'Lowest height',
  zMax: 'Highest height',
  surface: 'Surface',
  wander: 'Wander',
  packRange: 'Pack range',
  hours: 'Hours',
  season: 'Season',
  trigger: 'Trigger',
  duration: 'Lasts (s)',
  sleep: 'Sleeping',
  onSpawn: 'Says as it spawns',
  uid: 'File name',
  source: 'Source',
};

/** A field's name in words; one inside another (trigger.range) as both. */
const spFieldWords = (key) =>
  key
    .split('.')
    .map((part, i) => (i === 0 ? (SP_FIELD_WORDS[part] ?? part) : part))
    .join(', ');

const spValueWords = (value) =>
  value === undefined ? 'not said' : typeof value === 'string' ? value : JSON.stringify(value);

/** Two cells: what was, and what would be, as the paths that differ. */
function spChangeCells(before, after) {
  if (before == null)
    return [el('td', { class: 'muted' }, 'Not there yet'), el('td', null, tag('Added', 'good'))];
  if (after == null)
    return [
      el('td', { class: 'detail' }, spSummaryOf(before)),
      el('td', null, tag('Removed', 'bad')),
    ];
  if (typeof before !== 'object' || typeof after !== 'object')
    return [
      el('td', { class: 'detail' }, spValueWords(before)),
      el('td', { class: 'detail' }, spValueWords(after)),
    ];
  const was = spFlatValues(before);
  const now = spFlatValues(after);
  const differ = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
    (key) => JSON.stringify(was[key]) !== JSON.stringify(now[key]),
  );
  if (differ.length === 0)
    return [el('td', { class: 'muted' }, 'The same'), el('td', { class: 'muted' }, 'The same')];
  const lines = (values) =>
    differ.map((key) =>
      el(
        'div',
        null,
        el('span', { class: 'muted' }, `${spFieldWords(key)}: `),
        spValueWords(values[key]),
      ),
    );
  return [
    el('td', { class: 'detail' }, ...lines(was)),
    el('td', { class: 'detail' }, ...lines(now)),
  ];
}

const spSummaryOf = (record) =>
  record && typeof record === 'object'
    ? `${record.count ?? ''} ${record.kind ?? ''}${record.x !== undefined ? ` at ${record.x}, ${record.y}` : ''}`.trim()
    : spValueWords(record);

function spChangesTable(changes, emptyText) {
  return table(
    ['Spawner', 'Before', 'After'],
    (changes ?? []).map((change, i) =>
      el(
        'tr',
        { 'data-key': String(change.id ?? change.uid ?? i) },
        el(
          'td',
          null,
          el(
            'strong',
            null,
            change.name ??
              change.spec?.name ??
              (change.id !== undefined
                ? `Spawner ${change.id}`
                : (change.uid ?? `Number ${i + 1}`)),
          ),
          change.id !== undefined && change.name
            ? el('div', { class: 'muted small' }, `Spawner ${change.id}`)
            : '',
        ),
        ...spChangeCells(change.before, change.after),
      ),
    ),
    emptyText,
  );
}

/** What importing a file does to each spawner: added, changed (and in what) or removed. */
function spImportTable(changes) {
  const WHAT = {
    added: ['Added', 'good'],
    changed: ['Changed', 'info'],
    removed: ['Removed', 'bad'],
  };
  return table(
    ['Spawner', 'What', 'Changed in'],
    changes.map((change, i) => {
      const [words, kind] = WHAT[change.what] ?? [change.what ?? '', ''];
      const id = change.id !== undefined ? `Spawner ${change.id}` : '';
      return el(
        'tr',
        { 'data-key': String(change.uid ?? change.id ?? i) },
        el(
          'td',
          null,
          el('strong', null, change.name ?? (id || change.uid)),
          el(
            'div',
            { class: 'muted small' },
            [change.name ? id : '', change.uid ? `file name ${change.uid}` : '']
              .filter(Boolean)
              .join(', '),
          ),
        ),
        el('td', null, tag(words, kind)),
        el('td', { class: 'detail' }, (change.fields ?? []).map(spFieldWords).join(', ')),
      );
    }),
    '',
  );
}

/** Saves what was made as a file the browser downloads. */
function spDownloadJson(file, name) {
  const link = el('a', {
    href: URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
    ),
    download: name,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

// ---- the page ------------------------------------------------------------------------------------------

function openSpawnersTab(tab) {
  spawnersPage.tab = tab;
  void go('spawners');
}

/** The ways to change many spawners, with what each asks for. */
const SPAWNER_BULK = [
  ['on', 'Switch on', null],
  ['off', 'Switch off', null],
  ['respawn', 'Respawn: empty and fill again', null],
  ['count', 'Scale how many they keep alive', 'factor'],
  ['delay', 'Scale their waits', 'factor'],
  ['swap', 'Swap one kind for another', 'swap'],
  ['tag', 'Add a tag', 'word'],
  ['untag', 'Take a tag off', 'word'],
  ['delete', 'Remove them, and what they made', null],
];

function spawnerBulkPane() {
  const bulk = spawnersPage.bulk;
  const action = el(
    'select',
    null,
    ...SPAWNER_BULK.map(([value, label]) =>
      el('option', { value, selected: value === bulk.action }, label),
    ),
  );
  const factor = spNum(1.5, { min: 0.01, max: 100, step: 'any' });
  const word = spText('', { most: 40, placeholder: 'graveyard' });
  const from = spText('', { most: 80, placeholder: 'orc', list: 'sp-filter-kinds' });
  const to = spText('', { most: 80, placeholder: 'orc captain', list: 'sp-filter-kinds' });
  const factorField = spField(
    'By',
    factor,
    'Two doubles them, a half halves them; rounded, at least one',
  );
  const wordField = spField('Tag', word, null, true);
  const fromField = spField('From', from, null, true);
  const toField = spField('To', to, null, true);
  const forget = () => {
    bulk.preview = null;
    parts.spBulkResult.replaceChildren();
  };
  const showValue = () => {
    bulk.action = action.value;
    const asks = SPAWNER_BULK.find(([value]) => value === action.value)[2];
    factorField.hidden = asks !== 'factor';
    wordField.hidden = asks !== 'word';
    fromField.hidden = asks !== 'swap';
    toField.hidden = asks !== 'swap';
    forget();
  };
  action.addEventListener('change', showValue);
  for (const input of [factor, word, from, to]) input.addEventListener('input', forget);
  const valueOf = () => {
    const asks = SPAWNER_BULK.find(([value]) => value === action.value)[2];
    if (asks === 'factor') return spTypedNumber(factor);
    if (asks === 'word') return word.value.trim();
    if (asks === 'swap')
      return { from: from.value.trim().toLowerCase(), to: to.value.trim().toLowerCase() };
    return undefined;
  };
  const words = () => SPAWNER_BULK.find(([value]) => value === action.value)[1];
  const preview = async () => {
    const asked = spSaid({ filter: spawnerFilterBody(), action: action.value, value: valueOf() });
    try {
      const answer = await api('/api/spawners/bulk', { ...asked, preview: true });
      bulk.preview = answer;
      bulk.asked = asked;
      bulk.previewKey = JSON.stringify(spawnerFilterBody());
      const listed = answer.changes ?? [];
      const danger = action.value === 'delete';
      parts.spBulkResult.replaceChildren(
        el(
          'div',
          { class: 'card-head' },
          el(
            'h3',
            null,
            `${words()}: ${plural(answer.matched ?? 0, 'spawner matches', 'spawners match')}${answer.changed !== undefined ? `, ${answer.changed.toLocaleString()} would change` : ''}`,
          ),
          el('span', { class: 'grow' }),
          answer.matched > 0
            ? button(
                `Apply to ${plural(answer.matched, 'spawner', 'spawners')}`,
                () => apply(),
                danger ? 'destroy' : '',
              )
            : '',
        ),
        listed.length < (answer.matched ?? 0)
          ? el('p', { class: 'sp-pad muted' }, `The first ${listed.length} are shown.`)
          : '',
        spChangesTable(
          listed,
          'Nothing would change: none of those it matches is different after it.',
        ),
      );
      parts.spBulkResult.focus();
    } catch (problem) {
      if (problem instanceof SignedOut) return showSignIn();
      notice(problem.message, true);
    }
  };
  const apply = async () => {
    if (!bulk.asked) return;
    if (
      bulk.asked.action === 'delete' &&
      !(await ask({
        title: `Remove ${plural(bulk.preview.matched, 'spawner', 'spawners')}?`,
        text: 'What they made goes with them. They cannot be brought back, except from a backup or a file.',
        ok: 'Remove',
        danger: true,
      }))
    )
      return;
    const done = await act('/api/spawners/bulk', bulk.asked);
    if (done) {
      forget();
      spawnersPage.counts = null;
    }
  };
  const node = el(
    'div',
    null,
    el(
      'form',
      {
        class: 'sp-pad sp-bulk',
        onsubmit: (event) => {
          event.preventDefault();
          void preview();
        },
      },
      (parts.spBulkSays = el('p', { class: 'muted' })),
      el(
        'div',
        { class: 'fields' },
        spField('What to do', action, null, true),
        factorField,
        wordField,
        fromField,
        toField,
        el('button', { type: 'submit' }, 'Preview'),
      ),
    ),
    (parts.spBulkResult = el('div', { class: 'sp-result', tabindex: '-1' })),
  );
  showValue();
  return node;
}

function spawnerFilesPane() {
  const file = spawnersPage.file;
  const chooser = el('input', { type: 'file', accept: '.json,application/json' });
  const removeMissing = spCheck(false, 'Remove spawners not in the file, of a source or a tag');
  const removeSource = spText('', { most: 40, placeholder: 'staff', list: 'sp-sources' });
  const removeTag = spText('', { most: 40, placeholder: 'none' });
  const removeFields = el(
    'div',
    { class: 'fields', hidden: true },
    spField('Of the source', removeSource, null, true),
    spField('Of the tag', removeTag, null, true),
  );
  removeMissing.firstChild.addEventListener('change', () => {
    removeFields.hidden = !removeMissing.firstChild.checked;
    forget();
  });
  for (const input of [removeSource, removeTag]) input.addEventListener('input', () => forget());
  const result = el('div', { class: 'sp-result', tabindex: '-1' });
  const forget = () => {
    file.dryRun = null;
    result.replaceChildren();
  };
  const asked = () => {
    const body = { file: file.parsed };
    if (removeMissing.firstChild.checked) {
      const missing = spSaid({ source: spTypedWords(removeSource), tag: spTypedWords(removeTag) });
      if (Object.keys(missing).length === 0) return null;
      body.removeMissing = missing;
    }
    return body;
  };
  const count = (value) => (Array.isArray(value) ? value.length : Number(value ?? 0));
  const check = async () => {
    if (!file.parsed) return notice('Choose a file first.', true);
    const body = asked();
    if (!body)
      return notice('Say which source or tag to remove spawners of, or untick removing.', true);
    try {
      const answer = await api('/api/spawners/import', { ...body, dryRun: true });
      file.dryRun = answer;
      file.asked = body;
      const problems = answer.problems ?? [];
      const doing = count(answer.added) + count(answer.changed) + count(answer.removed);
      result.replaceChildren(
        el(
          'div',
          { class: 'card-head' },
          el('h3', null, `What importing ${file.name} would do`),
          el('span', { class: 'grow' }),
          doing > 0
            ? button('Import', () => run(), count(answer.removed) > 0 ? 'destroy' : '')
            : '',
        ),
        el(
          'dl',
          { class: 'stats sp-stats' },
          ...stats([
            ['Added', count(answer.added)],
            ['Changed', count(answer.changed)],
            ['Unchanged', count(answer.unchanged)],
            ['Removed', count(answer.removed)],
            ['Problems', problems.length],
          ]),
        ),
        problems.length > 0
          ? el(
              'div',
              null,
              el('h4', { class: 'sp-pad' }, 'Problems: these are left out'),
              table(
                ['Where', 'Problem'],
                problems.map((one, i) =>
                  el(
                    'tr',
                    { 'data-key': String(i) },
                    el(
                      'td',
                      { class: 'nowrap' },
                      typeof one.at === 'number'
                        ? `Spawner ${one.at + 1} of the file`
                        : String(one.at ?? ''),
                    ),
                    el('td', null, one.problem),
                  ),
                ),
                '',
              ),
            )
          : '',
        (answer.changes ?? []).length > 0 ? el('h4', { class: 'sp-pad' }, 'Changes') : '',
        (answer.changes ?? []).length > 0 ? spImportTable(answer.changes) : '',
        doing === 0
          ? el(
              'p',
              { class: 'empty' },
              'Nothing would change: the shard already has what the file says.',
            )
          : '',
      );
      result.focus();
    } catch (problem) {
      if (problem instanceof SignedOut) return showSignIn();
      notice(problem.message, true);
    }
  };
  const run = async () => {
    if (!file.asked) return;
    const removing = count(file.dryRun?.removed);
    if (
      removing > 0 &&
      !(await ask({
        title: `Import, removing ${plural(removing, 'spawner', 'spawners')}?`,
        text: 'Those not in the file go, with what they made.',
        ok: 'Import',
        danger: true,
      }))
    )
      return;
    const done = await act('/api/spawners/import', file.asked);
    if (done) {
      notice(
        done.message ??
          `Imported ${file.name}: ${count(done.added)} added, ${count(done.changed)} changed, ${count(done.removed)} removed.`,
      );
      forget();
      spawnersPage.counts = null;
    }
  };
  chooser.addEventListener('change', async () => {
    forget();
    file.parsed = null;
    const chosen = chooser.files?.[0];
    if (!chosen) return;
    file.name = chosen.name;
    try {
      const parsed = JSON.parse(await chosen.text());
      if (parsed?.format !== 'uojs-spawners' || !Array.isArray(parsed.spawners))
        return notice(`${chosen.name} is not a spawners file: export one from this page.`, true);
      file.parsed = parsed;
      notice(
        `${chosen.name}: ${plural(parsed.spawners.length, 'spawner', 'spawners')}. Check it to see what importing would do.`,
      );
    } catch {
      notice(`${chosen.name} cannot be read as JSON.`, true);
    }
  });
  const exportFile = async () => {
    try {
      const { file: made } = await api('/api/spawners/export', { filter: spawnerFilterBody() });
      const day = new Date().toISOString().slice(0, 10);
      spDownloadJson(
        made,
        `spawners-${state.status?.serverName?.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'shard'}-${day}.json`,
      );
      notice(`Exported ${plural(made.spawners?.length ?? 0, 'spawner', 'spawners')}.`);
    } catch (problem) {
      if (problem instanceof SignedOut) return showSignIn();
      notice(problem.message, true);
    }
  };
  return el(
    'div',
    null,
    el(
      'div',
      { class: 'sp-pad sp-files' },
      el('h3', null, 'Export'),
      (parts.spExportSays = el('p', { class: 'muted' })),
      button('Download file', exportFile, ''),
      el('h3', null, 'Import'),
      el(
        'p',
        { class: 'muted' },
        'A spawner is matched by its file name: one the shard has is changed, one it has not is added, so importing the same file twice changes nothing. Checking shows what it would do; nothing changes until you import.',
      ),
      el(
        'form',
        {
          onsubmit: (event) => {
            event.preventDefault();
            void check();
          },
        },
        el('div', { class: 'fields' }, spField('File', chooser, null, true)),
        el('div', { class: 'sp-check-line' }, removeMissing),
        removeFields,
        el('div', { class: 'sp-table-foot' }, el('button', { type: 'submit' }, 'Check the file')),
      ),
    ),
    result,
  );
}

/** A spawner's row in the list. */
function spawnerRow(s) {
  const status = s.status ?? {};
  const [, words, kind] = spawnerStateOf(status.state);
  const spec = s.spec ?? {};
  const lines = [
    `${status.alive ?? 0} of ${s.count} out`,
    status.items ? `${status.items} items` : '',
    status.stage !== undefined
      ? `stage ${status.stage + 1}${spec.stages?.[status.stage] ? `, ${status.stageKills ?? 0} of ${spec.stages[status.stage].kills} kills` : ''}`
      : '',
    status.nextIn !== undefined ? `next in ${duration(status.nextIn)}` : '',
    status.coolsIn !== undefined ? `cools in ${duration(status.coolsIn)}` : '',
    status.endsIn !== undefined ? `ends in ${duration(status.endsIn)}` : '',
  ].filter(Boolean);
  return el(
    'tr',
    { 'data-key': String(s.id) },
    el(
      'td',
      null,
      el('strong', null, spec.name || `${s.count} ${spawnerMakes(s)}`),
      el(
        'div',
        { class: 'muted small' },
        `Spawner ${s.id}`,
        spec.name ? `, ${spawnerMakes(s)}` : '',
        spec.source && spec.source !== 'staff'
          ? `, from ${spec.source === 'world' ? "the game's spawns" : spec.source}`
          : '',
      ),
      (spec.tags ?? []).length > 0
        ? el('div', { class: 'tags' }, ...spec.tags.map((one) => tag(one, 'muted')))
        : '',
    ),
    el(
      'td',
      null,
      mapLink(s.x, s.y, s.map),
      el(
        'div',
        { class: 'muted small' },
        spec.rects?.length
          ? plural(spec.rects.length, 'rectangle', 'rectangles')
          : `range ${s.range}`,
      ),
    ),
    el(
      'td',
      { class: 'nowrap' },
      String(s.count),
      el('div', { class: 'muted small' }, spawnerWaits(s)),
    ),
    el(
      'td',
      null,
      el('span', { class: `tag ${kind} sp-state` }, words),
      el('div', { class: 'muted small' }, lines.join(', ')),
      status.problem ? el('div', { class: 'sp-problem small' }, status.problem) : '',
    ),
    el('td', { class: 'num' }, (status.kills ?? 0).toLocaleString()),
    el(
      'td',
      { class: 'act' },
      button('Edit', () => openSpawnerEditor(s)),
      button('Respawn', () => act('/api/spawners/respawn', { id: s.id })),
      button('Go there', () => goToSpot(s.x, s.y, s.map)),
      button(
        'Delete',
        () =>
          act(
            '/api/spawners/delete',
            { id: s.id },
            {
              title: `Delete spawner ${s.id}?`,
              text: `${spec.name ? `${spec.name}: its` : 'Its'} ${spawnerMakes(s)} go with it.`,
              ok: 'Delete',
            },
          ),
        'danger',
      ),
    ),
  );
}

/** The states with how many are in each, as filters: one pressed. */
function drawSpawnerCounts(byState) {
  if (!changed('spCounts', [byState, spawnersPage.filter.state])) return;
  const chosen = spawnersPage.filter.state;
  const total = Object.values(byState ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
  const pick = (value) => {
    spawnersPage.filter.state = value;
    spawnersPage.offset = 0;
    if (parts.spState) parts.spState.value = value;
    void refresh(true);
  };
  const chip = (value, words, kind, n) =>
    el(
      'button',
      {
        type: 'button',
        class: 'chip',
        'aria-pressed': String(value === chosen),
        onclick: () => pick(value),
      },
      kind ? el('span', { class: `sp-dot ${kind}`, 'aria-hidden': 'true' }) : '',
      `${words} `,
      el('strong', null, (n ?? 0).toLocaleString()),
    );
  parts.spCounts.replaceChildren(
    el(
      'div',
      { class: 'chips', role: 'group', 'aria-label': 'Spawners by state' },
      chip('', 'All', '', total),
      ...SPAWNER_STATES.filter(([value]) => byState?.[value] > 0 || value === chosen).map(
        ([value, words, kind]) => chip(value, words, kind, byState?.[value]),
      ),
    ),
  );
}

function spawnerWhereOptions() {
  const maps = state.status?.maps?.length ? state.status.maps : [{ id: 0, name: 'Felucca' }];
  return [
    ['all', 'Everywhere'],
    ...maps.map((one) => [String(one.id), `On ${one.name}`]),
    ['view', 'In the live map’s view'],
  ];
}

// ---- Games: every game mode built on the games library, alike ------------------------------------
//
// Each system that offers the library's `game` read is a game: its gate, its fields and the runs on
// them, the line for a field, the season and staff's bonus events, with the game's own actions to
// act on them. What is the game's alone (Survivors' heat, Siege's renown) stays on its own page.

/** The forms of each game's Set a bonus event, kept between redraws so that what is typed stays. */
const gameEventForms = new Map();

/** One of a game's own actions, by name, done with what it is given (after its confirmation). */
function gameAct(entry, name, body = {}) {
  const action = entry.actions.find((one) => one.name === name);
  if (!action) return undefined;
  return act(
    '/api/scripts/act',
    { system: entry.system, action: name, ...body },
    action.confirm
      ? { title: `${action.label}?`, text: action.confirm, ok: action.label }
      : undefined,
  );
}
const gameHas = (entry, name) => entry.actions.some((one) => one.name === name);
/** Each game's last ground check, kept across redraws: it is asked for, not fetched with the page. */
const gameGround = new Map();
/** A game's key in it: the same game on another shard is another check. */
const groundKey = (system) => `${state.shard ?? ''}:${system}`;

/** The ground check's findings: a line a field, and a few of the tiles at fault. */
function groundFindings(system) {
  const found = gameGround.get(groundKey(system));
  if (!found) return null;
  if (found.error) return el('p', { class: 'error' }, found.error);
  return el(
    'ul',
    { class: 'plain' },
    ...found.fields.map((field) => {
      const where = `Field ${field.field} (${field.width}×${field.height} at ${field.x}, ${field.y})`;
      if (!field.checked)
        return el(
          'li',
          null,
          tag('not known', 'info'),
          ` ${where}: the map's files are not there to read.`,
        );
      if (field.fit) return el('li', null, tag('fit', 'good'), ` ${where}: open, level and clear.`);
      const counts = [
        field.blocked > 0 &&
          plural(field.blocked, 'tile nobody may stand on', 'tiles nobody may stand on'),
        field.uneven > 0 && plural(field.uneven, 'tile off its level', 'tiles off its level'),
        field.fixtures > 0 &&
          plural(
            field.fixtures,
            "tile with the map's own things",
            "tiles with the map's own things",
          ),
        field.houses > 0 && plural(field.houses, 'tile under a house', 'tiles under a house'),
        field.things > 0 &&
          plural(
            field.things,
            'tile with something lying on it',
            'tiles with something lying on it',
          ),
        field.cutOff > 0 &&
          plural(
            field.cutOff,
            'open tile of its layout not reached from the start',
            'open tiles of its layout not reached from the start',
          ),
      ].filter(Boolean);
      return el(
        'li',
        null,
        tag('not fit', 'warn'),
        ` ${where}: ${counts.join(', ')}. `,
        el(
          'span',
          { class: 'muted' },
          field.faults.map((one) => `${one.x}, ${one.y}: ${one.why}`).join('; '),
        ),
      );
    }),
  );
}

async function checkGameGround(entry) {
  try {
    gameGround.set(
      groundKey(entry.system),
      await api(
        `/api/scripts/read?${new URLSearchParams({ system: entry.system, read: 'ground' })}`,
      ),
    );
  } catch (error) {
    gameGround.set(groundKey(entry.system), { error: error.message ?? String(error) });
  }
  refresh(true);
}

/** Each game's layouts as last read (the list, and the one drawn), kept as the ground check is. */
const gameLayouts = new Map();

async function readGameLayouts(entry, values = {}) {
  const key = groundKey(entry.system);
  const had = gameLayouts.get(key) ?? {};
  try {
    const read = await api(
      `/api/scripts/read?${new URLSearchParams({ system: entry.system, read: 'layout', ...values })}`,
    );
    gameLayouts.set(
      key,
      values.name || values.run ? { ...had, drawn: read } : { list: read, drawn: had.drawn },
    );
  } catch (error) {
    gameLayouts.set(key, { ...had, error: error.message ?? String(error) });
  }
  refresh(true);
}

/** The game's layouts: each with its tiles walked and those not reached from the start, and one drawn. */
function layoutFindings(entry) {
  const found = gameLayouts.get(groundKey(entry.system));
  if (!found) return null;
  if (found.error) return el('p', { class: 'error' }, found.error);
  const list = found.list;
  const drawn = found.drawn;
  return el(
    'div',
    null,
    list &&
      el(
        'ul',
        { class: 'plain' },
        ...list.layouts.map((one) =>
          el(
            'li',
            null,
            one.unreachable === 0 ? tag('all reached', 'good') : tag('cut off', 'warn'),
            ` ${one.name}: ${plural(one.walked, 'tile walked', 'tiles walked')}`,
            one.unreachable > 0
              ? `, ${plural(one.unreachable, 'not reached from the start', 'not reached from the start')} (${one.faults
                  .map((f) => `${f.x}, ${f.y}`)
                  .join('; ')}). `
              : '. ',
            button('Draw it', () => readGameLayouts(entry, { name: one.key }), 'quiet small'),
          ),
        ),
        ...list.runs.map((one) =>
          el(
            'li',
            null,
            `Field ${one.field} now${one.name ? ` (${one.name})` : ''}. `,
            button(
              'Draw it',
              () => readGameLayouts(entry, { run: String(one.run) }),
              'quiet small',
            ),
          ),
        ),
      ),
    drawn &&
      el(
        'div',
        null,
        el(
          'p',
          { class: 'muted' },
          `${drawn.name ?? 'The field'}: ${drawn.width}×${drawn.height}, seed ${drawn.seed}, ${plural(drawn.things, 'thing', 'things')} laid on it and ${drawn.rim} round it; the party comes in at ${drawn.start.x}, ${drawn.start.y}.`,
        ),
        el('pre', { class: 'layout-preview' }, drawn.rows.join('\n')),
        el(
          'p',
          { class: 'muted' },
          Object.entries(drawn.key)
            .map(([mark, what]) => `${mark === ' ' ? '(space)' : mark} ${what}`)
            .join(' · '),
        ),
      ),
  );
}

/** Each game's last search for other ground, kept as the ground check is. */
const gameSearch = new Map();

async function findGameGround(entry) {
  try {
    gameSearch.set(
      groundKey(entry.system),
      await api(
        `/api/scripts/read?${new URLSearchParams({ system: entry.system, read: 'find-ground' })}`,
      ),
    );
  } catch (error) {
    gameSearch.set(groundKey(entry.system), { error: error.message ?? String(error) });
  }
  refresh(true);
}

/** What a search for other ground found: each spot's corner, to give the game's fields. */
function groundSearchFindings(system) {
  const found = gameSearch.get(groundKey(system));
  if (!found) return null;
  if (found.error) return el('p', { class: 'error' }, found.error);
  const said = [
    found.spots.length === 0
      ? 'No open ground of this size was found near the fields.'
      : `Open ground for ${plural(found.spots.length, 'field', 'fields')} of this size, nearest the first field first. Give a field these corners in the game's data to move it.`,
    `${plural(found.looked, 'place', 'places')} looked at${found.timedOut ? ', when the search’s time ran out' : ''}.`,
  ].join(' ');
  return el(
    'div',
    null,
    el('p', { class: 'muted' }, said),
    found.spots.length > 0 &&
      el(
        'ul',
        { class: 'plain' },
        ...found.spots.map((spot) =>
          el(
            'li',
            null,
            tag('open', 'good'),
            ` ${spot.x}, ${spot.y} (${spot.width}×${spot.height}), ${plural(spot.away, 'tile', 'tiles')} from the first field.`,
          ),
        ),
      ),
  );
}

/** What a game cost the server: its own work and its creatures' and things'. */
function gameWork(work, system) {
  if (!work) return null;
  const share = (ms, minutes) => ((ms / (minutes * 60_000)) * 100).toFixed(2);
  return el(
    'p',
    { class: 'muted' },
    `Server time: ${work.minuteMs.toLocaleString()} ms in the last minute (${share(work.minuteMs, 1)}% of one core), ${work.tenMinutesMs.toLocaleString()} ms in the last ten (${share(work.tenMinutesMs, 10)}%).`,
    work.top.length > 0
      ? ` Most: ${work.top
          .slice(0, 3)
          .map(
            (one) =>
              `${one.label.replace(`system ${system}, `, '')} (${one.ms.toLocaleString()} ms)`,
          )
          .join(', ')}.`
      : '',
  );
}

/** A game's card on the Games page. */
function gameCard(entry) {
  const game = entry.game;
  const [one, many] = game.run;
  const head = el(
    'div',
    { class: 'card-head' },
    el('h2', { class: 'grow' }, game.title),
    game.gate
      ? tag(`${game.gateName ?? 'Gate'} placed`, 'good')
      : tag(`${game.gateName ?? 'Gate'} not placed`, 'warn'),
    tag(
      `${game.free} of ${plural(game.fields, 'field', 'fields')} free`,
      game.free > 0 ? '' : 'warn',
    ),
  );
  const controls = el(
    'div',
    { class: 'row' },
    game.gate
      ? gameHas(entry, 'remove') && button('Take the gate away', () => gameAct(entry, 'remove'))
      : gameHas(entry, 'place') &&
          button('Place the gate', () => gameAct(entry, 'place'), 'primary'),
    gameHas(entry, 'reset-hall') &&
      game.halls > 0 &&
      button('Empty the Halls', () => gameAct(entry, 'reset-hall'), 'danger'),
    entry.reads.includes('ground') &&
      button(
        gameGround.has(groundKey(entry.system)) ? 'Check the ground again' : 'Check the ground',
        () => checkGameGround(entry),
      ),
    entry.reads.includes('find-ground') &&
      button(
        gameSearch.has(groundKey(entry.system)) ? 'Find other ground again' : 'Find other ground',
        () => findGameGround(entry),
      ),
    entry.reads.includes('layout') &&
      button(
        gameLayouts.has(groundKey(entry.system)) ? 'Show the layouts again' : 'Show the layouts',
        () => readGameLayouts(entry),
      ),
  );
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const runs = table(
    ['Field', 'On it', 'Time', 'Under way', 'Watching', ''],
    game.runs.map((run) =>
      el(
        'tr',
        null,
        el('td', null, String(run.field)),
        el(
          'td',
          null,
          ...run.holders.flatMap((h, i) => [
            i > 0 ? ', ' : '',
            button(h.name, () => openCharacter(h.serial), 'link'),
            h.offline ? el('span', { class: 'muted' }, ' (out of the game)') : '',
          ]),
        ),
        el('td', null, run.left === null ? `for ${clock(run.seconds)}` : `${clock(run.left)} left`),
        el(
          'td',
          null,
          ...Object.values(run.parts ?? {})
            .map((part) => part.line)
            .filter(Boolean)
            .flatMap((line, i) => [i > 0 ? el('br') : '', line]),
        ),
        el('td', null, String(run.watchers)),
        el(
          'td',
          { class: 'actions' },
          gameHas(entry, 'end') &&
            button(
              `End the ${one}`,
              () => gameAct(entry, 'end', { field: run.field }),
              'quiet small',
            ),
        ),
      ),
    ),
    `No ${one} is under way.`,
  );
  // What the game keeps for each account (the library's progression and achievements): its
  // currency, shop and unlocks are the shard's, seen and changed on World's Currencies page.
  const kept = game.about?.progression;
  const goals = game.about?.achievements;
  const keeps =
    (kept || goals) &&
    el(
      'p',
      { class: 'muted game-keeps' },
      [
        kept &&
          `Earns ${kept.currency.title}${kept.shop ? `, spent at ${kept.shop.title}` : ''}${
            kept.unlocks ? `; ${kept.unlocks.title} to open` : ''
          }.`,
        goals &&
          (goals.goals > 0 || goals.titles > 0) &&
          `${plural(goals.goals, 'goal', 'goals')} and ${plural(goals.titles, 'title', 'titles')} earned by what is done.`,
      ]
        .filter(Boolean)
        .join(' '),
      kept && ' ',
      kept &&
        button('Open on the Currencies page', () => openWorldPage('currencies'), 'quiet small'),
    );
  const waiting = [
    game.line.length > 0 &&
      `In line for a field: ${game.line.map((who) => who.name ?? `#${who.serial}`).join(', ')}.`,
    ...game.held.map(
      (held) => `Field ${held.field} is held for ${held.name ?? `#${held.serial}`} to begin on.`,
    ),
  ].filter(Boolean);
  const season = game.season
    ? el(
        'div',
        null,
        el('h3', null, `The season: ${game.season.name}`),
        el(
          'p',
          { class: 'muted' },
          game.season.top.length === 0
            ? `Nobody has any points yet (${game.season.points}). It ends in ${duration(Math.max(0, Math.round(game.season.endsAt - Date.now() / 1000)))}.`
            : `${game.season.top.map((t) => `${t.place}. ${t.name} (${t.points.toLocaleString()})`).join(', ')}. Points are ${game.season.points}; it ends in ${duration(Math.max(0, Math.round(game.season.endsAt - Date.now() / 1000)))}.`,
        ),
        gameHas(entry, 'settle-season') &&
          el(
            'div',
            { class: 'row' },
            button('Settle the season now', () => gameAct(entry, 'settle-season')),
          ),
      )
    : null;
  let events = null;
  if (game.events) {
    const listed = [...game.events.on, ...game.events.coming];
    const schedule = entry.actions.find((a) => a.name === 'schedule-event');
    let form = gameEventForms.get(entry.system);
    if (schedule && !form) {
      form = scriptActionForm(entry.system, schedule);
      gameEventForms.set(entry.system, form);
    }
    events = el(
      'div',
      null,
      el('h3', null, 'Bonus events'),
      listed.length === 0
        ? el('p', { class: 'empty' }, 'None on, and none to come.')
        : el(
            'ul',
            { class: 'plain' },
            ...listed.map((one) =>
              el(
                'li',
                { class: 'row' },
                tag(
                  one.state === 'on' ? 'on now' : 'to come',
                  one.state === 'on' ? 'good' : 'info',
                ),
                el('span', { class: 'grow' }, `${one.words}: ${one.shown} (event ${one.id})`),
                gameHas(entry, 'cancel-event') &&
                  button(
                    one.state === 'on' ? 'End it now' : 'Cancel',
                    () => gameAct(entry, 'cancel-event', { id: one.id }),
                    'quiet small',
                  ),
              ),
            ),
          ),
      form,
    );
  }
  return card(
    { class: 'game-card' },
    head,
    controls,
    keeps,
    groundFindings(entry.system),
    groundSearchFindings(entry.system),
    layoutFindings(entry),
    runs,
    waiting.length > 0 && el('p', null, waiting.join(' ')),
    el(
      'p',
      { class: 'card-foot' },
      [
        `Up to ${game.most} in a party.`,
        game.rejoin !== null
          ? `One who leaves the game mid-${one} may come back to it within ${game.rejoin} seconds.`
          : `One who leaves the game leaves the ${one}.`,
        game.week !== null ? 'Each week has a Hall of its own, beside the Halls of all time.' : '',
        `${many.charAt(0).toUpperCase() + many.slice(1)} are watched from the gate, or with the game's command.`,
      ]
        .filter(Boolean)
        .join(' '),
    ),
    gameWork(game.work, entry.system),
    season,
    events,
  );
}

sections.games = {
  title: 'Games',
  lede: "The shard's game modes: each one's gate, its fields and the runs on them, the line for a field, the season and staff's bonus events.",
  enter(root) {
    root.append((parts.games = el('div', { class: 'games' })));
  },
  fetch: async (api) => {
    const listed =
      (await api('/api/scripts/apis').catch(otherwise({ systems: [] }, 403, 404)))?.systems ?? [];
    const games = listed.filter((one) => one.reads.some((read) => read.name === 'game'));
    return {
      games: await Promise.all(
        games.map(async (one) => ({
          system: one.system,
          actions: one.actions,
          reads: one.reads.map((read) => read.name),
          game: await api(
            `/api/scripts/read?${new URLSearchParams({ system: one.system, read: 'game' })}`,
          ).catch(() => null),
        })),
      ),
    };
  },
  draw({ games }) {
    const shown = games.filter((one) => one.game);
    parts.games.replaceChildren(
      ...(shown.length === 0
        ? [
            card(
              null,
              el(
                'p',
                { class: 'empty' },
                'No game mode is running on this shard. Game modes are script packages built on the games library: Britannian Survivors, Siege of the Keep and Gem Rush are among the sample scripts.',
              ),
            ),
          ]
        : shown.map(gameCard)),
    );
  },
};

sections.spawners = {
  title: 'Spawners',
  lede: 'Every spawner, placed by staff or raised from the game’s spawns: what each makes, where and when, and what it is doing now.',
  enter(root) {
    const page = spawnersPage;
    const filter = page.filter;
    let typing;
    const later = () => {
      clearTimeout(typing);
      typing = setTimeout(() => {
        page.offset = 0;
        void refresh(true);
      }, 300);
    };
    const where = el(
      'select',
      {
        'aria-label': 'Where',
        onchange: () => {
          filter.where = where.value;
          page.offset = 0;
          showMap();
          void refresh(true);
        },
      },
      ...spawnerWhereOptions().map(([value, label]) =>
        el('option', { value, selected: value === filter.where }, label),
      ),
    );
    parts.spWhere = where;
    const box = (key, label, placeholder, list) => {
      const input = spText(filter[key], { most: 80, placeholder, list });
      input.addEventListener('input', () => {
        filter[key] = input.value.trim();
        later();
      });
      return spField(label, input);
    };
    const stateBox = el(
      'select',
      {
        onchange: () => {
          filter.state = stateBox.value;
          page.offset = 0;
          void refresh(true);
        },
      },
      el('option', { value: '' }, 'Any'),
      ...SPAWNER_STATES.map(([value, words]) =>
        el('option', { value, selected: value === filter.state }, words),
      ),
    );
    parts.spState = stateBox;
    const words = searchBox('Name, notes, tags or kinds', filter.text, (text) => {
      filter.text = text;
      later();
    });
    const mapSlot = el('div', { class: 'sp-map' });
    // What the colours of the spawners on the map say.
    const legend = el(
      'ul',
      { class: 'legend sp-legend', 'aria-label': 'Spawners on the map' },
      ...[
        ['info', 'Making more'],
        ['good', 'Full'],
        ['warn', 'Waiting to be set off, cooling down or held'],
        ['muted', 'Off, asleep, or out of its hours or season'],
        ['bad', 'Nowhere to place, or nothing to make'],
      ].map(([kind, words]) =>
        el('li', null, el('span', { class: `mark mark-spawner sp-mark-${kind}` }), words),
      ),
    );
    const showMap = () => {
      legend.hidden = filter.where !== 'view';
      if (filter.where === 'view') {
        placeMap(mapSlot);
        spawnersViewListed = shownArea().join(',');
        drawMap();
      } else if (mapSlot.contains($('map-card'))) {
        $('map-card').hidden = true;
        document.body.append($('map-card'));
      }
      mapSlot.hidden = filter.where !== 'view';
    };
    const clear = () => {
      Object.assign(filter, { where: 'all', source: '', tag: '', state: '', kind: '', text: '' });
      page.offset = 0;
      void go('spawners');
    };
    parts.spPanes = {
      list: card(
        null,
        (parts.spList = el('div')),
        (parts.spFoot = el('div', { class: 'card-foot sp-pager' })),
      ),
      bulk: card(
        null,
        el('div', { class: 'card-head' }, el('h2', null, 'Change many at once')),
        spawnerBulkPane(),
      ),
      groups: card(
        null,
        el(
          'div',
          { class: 'card-head' },
          el('h2', { class: 'grow' }, 'Spawn groups'),
          button('New group', () => openSpawnGroupEditor(null), ''),
        ),
        el(
          'p',
          { class: 'sp-pad muted' },
          'A named list of what to make, by weight, that any number of spawners can use: change the group once, and every spawner using it follows.',
        ),
        (parts.spGroups = el('div')),
      ),
      files: card(
        null,
        el('div', { class: 'card-head' }, el('h2', null, 'Import and export')),
        spawnerFilesPane(),
      ),
    };
    root.append(
      spDatalist('sp-filter-kinds', spawnerHints.kinds ?? []),
      spDatalist('sp-sources', ['staff', 'world']),
      (parts.spTabs = el('div', { class: 'world-nav' })),
      (parts.spFilterCard = card(
        { class: 'sp-filters' },
        el(
          'div',
          { class: 'card-head' },
          el('h2', { class: 'grow' }, 'Which spawners'),
          button('Clear filter', clear, 'link'),
          button('Add a spawner', () => openSpawnerEditor(null), ''),
        ),
        el(
          'div',
          { class: 'sp-pad' },
          el(
            'div',
            { class: 'fields' },
            spField('Where', where, null, true),
            box('source', 'Source', 'staff, world…', 'sp-sources'),
            box('tag', 'Tag', 'any'),
            spField('State', stateBox),
            box('kind', 'Kind', 'any', 'sp-filter-kinds'),
            spField('Words', words, null, true),
          ),
          (parts.spCounts = el('div', { class: 'sp-counts' })),
          legend,
        ),
      )),
      mapSlot,
      ...Object.values(parts.spPanes),
    );
    showMap();
    if (!spawnerHints.kinds)
      spawnerSuggestions()
        .then(({ kinds }) =>
          $('sp-filter-kinds')?.replaceChildren(...kinds.map((value) => el('option', { value }))),
        )
        .catch(() => undefined);
  },
  fetch: async (api) => {
    const { tab, filter, limit: pageSize } = spawnersPage;
    if (tab === 'groups') {
      const { groups } = await api('/api/spawn-groups');
      return { tab, groups: groups ?? [] };
    }
    const limit = tab === 'list' ? pageSize : 1;
    const query = new URLSearchParams(spawnerQuery(filter, { limit }));
    const worldRead =
      filter.where === 'view' ? `/api/world?map=${state.mapId}&systems=0&kept=1` : null;
    let offset = spawnersPage.offset;
    const list = (offset) => {
      query.set('offset', String(offset));
      return api(`/api/spawners?${query}`);
    };
    let listed = await list(offset);
    // Past the end (fewer match than before): the last page instead.
    if (listed.spawners.length === 0 && offset > 0 && listed.total > 0) {
      offset = Math.floor((listed.total - 1) / pageSize) * pageSize;
      listed = await list(offset);
    }
    return {
      world: worldRead ? await api(worldRead) : null,
      tab,
      offset,
      total: listed.total,
      spawners: listed.spawners,
      counts: await spawnerStateCounts(api, listed, { ...filter, state: '' }),
    };
  },
  draw(data) {
    const page = spawnersPage;
    parts.spTabs.replaceChildren(
      tabs('Parts of the spawners page', SPAWNER_TABS, page.tab, openSpawnersTab),
    );
    parts.spFilterCard.hidden = page.tab === 'groups';
    for (const [key, pane] of Object.entries(parts.spPanes)) pane.hidden = key !== page.tab;
    // The maps open follow the era.
    const options = spawnerWhereOptions();
    if (changed('spWhere', options))
      parts.spWhere.replaceChildren(
        ...options.map(([value, label]) =>
          el('option', { value, selected: value === page.filter.where }, label),
        ),
      );
    if (data.tab !== page.tab) return;
    if (data.tab === 'groups') return drawSpawnGroups(data.groups);
    page.offset = data.offset;
    if (data.counts.key !== undefined) page.counts = data.counts;
    for (const one of data.spawners)
      if (one.status) spawnerStates.byId.set(one.id, one.status.state);
    if (data.world) {
      state.world = data.world;
      drawMap();
    }
    drawSpawnerCounts(data.counts.byState);
    const matched = plural(data.total, 'spawner', 'spawners');
    if (page.tab === 'bulk') {
      parts.spBulkSays.textContent = `Over the ${matched} the filter above matches. Preview first: nothing changes until you apply it.`;
      // A preview of another filter is no longer what would be done.
      if (page.bulk.preview && page.bulk.previewKey !== JSON.stringify(spawnerFilterBody())) {
        page.bulk.preview = null;
        page.bulk.asked = null;
        parts.spBulkResult.replaceChildren(
          el(
            'p',
            { class: 'sp-pad muted' },
            'The filter changed: preview again to see what would be done.',
          ),
        );
      }
      return;
    }
    if (page.tab === 'files') {
      parts.spExportSays.textContent = `Downloads the ${matched} the filter above matches as a file: to keep, to put under version control, or to import on another shard.`;
      return;
    }
    if (!changed('spList', [data.spawners, data.total, page.offset])) return;
    const filtering =
      page.filter.where !== 'all' ||
      ['source', 'tag', 'state', 'kind', 'text'].some((key) => page.filter[key]);
    parts.spList.replaceChildren(
      table(
        ['Spawner', 'Where', 'Keeps', 'Now', 'Kills', ''],
        data.spawners.map(spawnerRow),
        !filtering
          ? 'There are no spawners yet. Add one here, or from the map on World.'
          : page.filter.where === 'view'
            ? 'No spawner in the map’s view matches that: move or zoom the map.'
            : 'No spawner matches that.',
      ),
    );
    const first = data.total === 0 ? 0 : page.offset + 1;
    const last = page.offset + data.spawners.length;
    const turn = (by) => {
      page.offset = Math.max(0, page.offset + by);
      void refresh(true).then(() => parts.spList?.scrollIntoView({ block: 'start' }));
    };
    parts.spFoot.replaceChildren(
      el(
        'span',
        { class: 'grow' },
        data.total === 0
          ? ''
          : `${first.toLocaleString()} to ${last.toLocaleString()} of ${data.total.toLocaleString()}`,
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'quiet small',
          disabled: page.offset === 0,
          onclick: () => turn(-page.limit),
        },
        'Previous',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'quiet small',
          disabled: last >= data.total,
          onclick: () => turn(page.limit),
        },
        'Next',
      ),
    );
  },
};

// ---- the spawner tools on World's map -----------------------------------------------------------

/** Under World's Add a spawner: the editor with every choice, and the spawner at the spot picked, to edit. */
function spawnerToolExtras(form) {
  const line = el('div', { class: 'sp-tool-extras' });
  const more = button('More choices…', () => {
    const value = (name) => form.inputs[name]?.value;
    const n = (name) =>
      value(name) === '' || value(name) === undefined ? undefined : Number(value(name));
    return openSpawnerEditor(null, {
      map: state.mapId,
      x: n('x'),
      y: n('y'),
      kind: value('kind')?.trim() || undefined,
      count: n('count'),
      range: n('range'),
      respawnSeconds: n('respawnSeconds'),
    });
  });
  const here = el('p', { class: 'muted sp-here', 'aria-live': 'polite' });
  line.append(more, here);
  parts.spHere = here;
  spawnerPickLine();
  return line;
}

/** Says which spawner stands at the spot picked on the map, with its Edit. */
function spawnerPickLine() {
  const here = parts.spHere;
  if (!here) return;
  const pick = state.pick;
  const spawner =
    pick &&
    state.world.spawners
      .filter(onShownMap)
      .find((one) => Math.abs(one.x - pick.x) <= 1 && Math.abs(one.y - pick.y) <= 1);
  here.replaceChildren(
    ...(spawner
      ? [
          `Spawner ${spawner.id} is here: ${spawner.spec?.name ?? `${spawner.count} ${spawnerMakes(spawner)}`}. `,
          button('Edit it', () => openSpawnerEditor(spawner), 'link'),
        ]
      : []),
  );
}

/**
 * The world's era, and moving it to another: forward only, with a backup kept
 * first that is the way back. An era still being built may be chosen, with
 * what that means said first.
 */
function eraCard({ era, eras, played, history, clientData, maps = [], startCities = [] }) {
  const admin = state.role === 'admin';
  const STATE_TONE = { built: '', 'in development': 'warn', planned: 'muted' };
  /** Whether an era is later than the world's. */
  const later = (key) =>
    key != null &&
    eras.findIndex((it) => it.key === key) > eras.findIndex((it) => it.key === era.key);
  const move = (to) =>
    act(
      '/api/era/change',
      { era: to.key },
      {
        title: `Move the world to ${to.name}?`,
        text: [
          'The world is saved and a backup kept first, which is never pruned: starting from it under Backups is the way back.',
          `Then the scripts are read again for ${to.name}, and players who log in next are shown its content.`,
          played
            ? 'A world moves forward only, so nothing but that backup undoes this.'
            : 'Nobody has played in this world yet, so it may be set to any era that is built or being built.',
          to.state === 'in development' ? to.about : '',
          to.client
            ? `Players need a client from ${to.client} to be shown all of ${to.name}'s content.`
            : '',
          // What the world loses on the way, era by era (High Seas: the factions end).
          ...eras
            .filter(
              (it) =>
                it.ends &&
                later(it.key) &&
                eras.findIndex((one) => one.key === it.key) <=
                  eras.findIndex((one) => one.key === to.key),
            )
            .map((it) => `${it.name}: ${it.ends}`),
          to.clientData
            ? `${to.name} has client data of its own (${to.clientData}): restart the server afterwards to read the maps from it.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        ok: `Move to ${to.name}`,
      },
    );
  return card(
    { id: 'group-era', class: 'pad era-card' },
    el('h2', null, 'Era'),
    el('p', null, `The world is in ${era.name} (${era.year}). ${era.about}`),
    era.client
      ? el(
          'p',
          { class: 'muted' },
          `Its content needs a client from ${era.client}; older clients play, but are not shown all of it.`,
        )
      : '',
    clientData?.folder
      ? el(
          'p',
          { class: 'muted' },
          `Its maps are read from ${hostedService() ? "your service's client files" : clientData.folder}${clientData.givenFor && !hostedService() ? `, the folder given for ${eras.find((it) => it.key === clientData.givenFor)?.name ?? clientData.givenFor}` : ''}${clientData.haven === 'old haven' ? '; Trammel has Haven as it was before New Haven' : clientData.haven === 'new haven' ? '; Trammel has New Haven' : ''}${clientData.magincia === 'old magincia' ? '; Magincia stands as it was before it fell' : clientData.magincia === 'new magincia' ? '; Magincia is New Magincia' : ''}.`,
        )
      : '',
    clientData?.warning ? el('p', { class: 'notice warn' }, `${clientData.warning}.`) : '',
    clientData?.maginciaWarning
      ? el('p', { class: 'notice warn' }, `${clientData.maginciaWarning}.`)
      : '',
    // The maps the era has, and those it has not yet or whose files the client folder lacks.
    maps.length > 0 &&
      el(
        'p',
        { class: 'muted' },
        `Maps: ${maps
          .map((map) =>
            map.open
              ? map.name
              : `${map.name} (${[
                  later(map.since) &&
                    `from ${eras.find((it) => it.key === map.since)?.name ?? map.since}`,
                  map.missing && 'its files are not in the client folder',
                ]
                  .filter(Boolean)
                  .join('; ')})`,
          )
          .join(
            ', ',
          )}. New characters start in ${startCities.map((city) => city.city).join(', ')}${startCities.some((city) => city.city === 'Royal City') ? '; a gargoyle in the Royal City' : ''}.`,
      ),
    table(
      ['Era', 'Released', 'State', ''],
      eras.map((it) =>
        el(
          'tr',
          it.current ? { class: 'current' } : null,
          el('td', null, it.name, it.current && tag("the world's era", 'info')),
          el('td', null, String(it.year)),
          el('td', null, tag(it.state, STATE_TONE[it.state] ?? '')),
          el(
            'td',
            { class: 'row-action' },
            it.canMove && admin
              ? // Quiet on every row: moving the world is done once, after a warning, never the
                // page's main action.
                button(`Move to ${it.name}`, () => move(it), 'quiet small')
              : '',
          ),
        ),
      ),
      '',
    ),
    el(
      'p',
      { class: 'muted' },
      played
        ? 'A world moves forward only. Going back is starting from the backup kept when it moved, under Backups.'
        : 'Nobody has played in this world yet, so it may be set to any era that is built or being built; once it has been played in, it moves forward only.',
    ),
    !admin && el('p', { class: 'muted' }, 'The era is changed by admins.'),
    history.length > 0 && el('h3', null, 'Moves'),
    history.length > 0 &&
      el(
        'ul',
        { class: 'era-moves' },
        ...[...history]
          .reverse()
          .map((step) =>
            el(
              'li',
              null,
              `${when(step.time)}: ${eras.find((it) => it.key === step.from)?.name ?? step.from} to ${eras.find((it) => it.key === step.to)?.name ?? step.to}, by ${step.by}.`,
              step.backup &&
                el(
                  'span',
                  { class: 'muted' },
                  ` Kept as `,
                  el('span', { class: 'mono' }, step.backup),
                  '.',
                ),
            ),
          ),
      ),
  );
}

function openCharacter(serial) {
  // From one character to another (whoever they are fighting), the way back stays where it was.
  if (state.section !== 'character')
    state.cameFrom = state.section in BACK ? state.section : 'accounts';
  state.character = serial;
  state.characterSystem = null;
  return go('character');
}

/** The row of sections scrolls sideways where it does not fit: the open one is brought into it. */
function showOpenSection() {
  const nav = $('nav');
  const open = nav.querySelector('[aria-current="page"]');
  // A page with no tab of its own, such as the shard's setup: the row from its start.
  if (!open) return void (nav.scrollLeft = 0);
  // Clear of the fade at the row's right edge (1.5rem), and of its left edge.
  const fade = 32;
  const shown = nav.getBoundingClientRect();
  const tab = open.getBoundingClientRect();
  if (tab.left < shown.left) nav.scrollLeft -= shown.left - tab.left;
  else if (tab.right > shown.right - fade) nav.scrollLeft += tab.right - (shown.right - fade);
}
// Again as the row's width changes: the window resized, or the page's scrollbar come or gone.
new ResizeObserver(() => showOpenSection()).observe($('nav'));

/** Shows a section. */
async function go(name) {
  activeRefresh?.controller.abort();
  state.section = name;
  const section = sections[name];
  $('title').textContent = section.title;
  $('lede').textContent = section.lede ?? '';
  // A character is shown under the page it was reached from; the service's setup under its page.
  const marked = name === 'character' ? state.cameFrom : name === 'serviceSetup' ? 'service' : name;
  for (const item of document.querySelectorAll('#nav button')) {
    if (item.dataset.section === marked) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  showOpenSection();
  // The map is taken out of the page before the page is rebuilt, and put back by the sections that show it.
  $('map-card').hidden = true;
  document.body.append($('map-card'));
  $('view-overview').hidden = true;
  // Saving the world and backing it up are a shard's, not the login service's own page's.
  const shardHere =
    !state.service ||
    (state.shard && name !== 'service' && name !== 'serviceSetup' && name !== 'api');
  $('save').hidden = !may('server') || !shardHere;
  $('backup').hidden = !may('backups') || !shardHere;
  $('view').hidden = name === 'overview';
  parts = {};
  state.lastData = null;
  lastRefresh = null;
  drawRefreshNote('');
  // A setup's page is drawn afresh in the section built afresh.
  state.onboardDrawn = null;
  $('view').replaceChildren();
  section.enter($('view'));
  window.scrollTo(0, 0);
  showAddress();
  await refresh(true);
}

// ---- the page's address ------------------------------------------------------------
//
// Each page has an address of its own, so it can be bookmarked, shared, reloaded and gone back to:
// /world, /character/1234, /in-game; on a login service's panel the shard comes first, /aos/world,
// and the service's own pages stand alone, /login-service. The server answers any such address
// with the panel.

/** The words a page goes by in its address, where they are not its name in the code. */
const PAGE_WORDS = {
  ingame: 'in-game',
  content: 'scripts',
  props: 'properties',
  service: 'login-service',
  serviceSetup: 'login-service-setup',
  onboarding: 'setup',
};
const PAGE_OF_WORD = Object.fromEntries(Object.entries(PAGE_WORDS).map(([k, v]) => [v, k]));
const pageOfWord = (word) => PAGE_OF_WORD[word] ?? (sections[word] ? word : null);

/** The kinds of script as their address says them. */
const SCRIPT_KIND_WORDS = {
  System: 'systems',
  Spell: 'spells',
  Skill: 'skills',
  Creature: 'creatures',
  Item: 'items',
  Engine: 'engines',
};

/**
 * A script's place in an address, from what the Scripts page knows it by ("…#system:britannian-survivors",
 * "engine:afflictions"): its kind and its name in small words, "systems/britannian-survivors".
 */
function scriptWords(id, kind) {
  const name = id.slice(id.lastIndexOf('#') + 1).replace(/^[a-z]+:/, '');
  const words = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${SCRIPT_KIND_WORDS[kind] ?? 'scripts'}/${words}`;
}

/** The address of the page being shown. */
function addressOf() {
  const page = [PAGE_WORDS[state.section] ?? state.section];
  if (state.section === 'character' && state.character) {
    page.push(String(state.character));
    // One of the shard's systems, on a page of its own.
    if (state.characterSystem) page.push(state.characterSystem);
  }
  // The script open on the Scripts page, as its kind and name.
  if (state.section === 'content' && state.contentView === 'scripts' && state.scriptAddress)
    page.push(...state.scriptAddress.split('/'));
  // World's part, and the system opened among its systems.
  if (state.section === 'world' && state.worldPage && state.worldPage !== 'map') {
    page.push(state.worldPage);
    if (state.worldPage === 'systems' && state.worldSystem) page.push(state.worldSystem);
  }
  // The Spawners page's part: its list stands alone.
  if (state.section === 'spawners' && spawnersPage.tab !== 'list') page.push(spawnersPage.tab);
  const ofService = state.section === 'service' || state.section === 'serviceSetup';
  const shard = state.service && state.shard && !ofService ? [state.shard.toLowerCase()] : [];
  return `/${[...shard, ...page].map(encodeURIComponent).join('/')}`;
}

/** The page an address asks for, or null where it asks for none. */
function readAddress() {
  const words = location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (words.length === 0) return null;
  // A page's word first is a page; anything else first is a shard, with its page after it.
  const shard = pageOfWord(words[0]) ? null : words.shift();
  const name = pageOfWord(words[0] ?? 'overview');
  const number = Number(words[1]);
  return {
    name,
    serial: words[1] && Number.isInteger(number) ? number : null,
    script: name === 'content' && words[2] ? `${words[1]}/${words[2]}` : null,
    system: name === 'character' && words[2] ? words[2] : null,
    worldPage: name === 'world' ? (words[1] ?? 'map') : null,
    worldSystem: name === 'world' && words[1] === 'systems' ? (words[2] ?? null) : null,
    spawnersTab: name === 'spawners' ? (words[1] ?? 'list') : null,
    shard,
  };
}

/** Set while the page shown is one the browser's Back or Forward asked for: that is not a new step. */
let fromHistory = false;
/** Whether the address the panel was opened at has been taken in. */
let addressRead = false;
/** Whether a page has been shown yet: the first takes the place of the address it was opened at. */
let addressShown = false;

function showAddress() {
  const address = addressOf();
  const first = !addressShown;
  addressShown = true;
  if (location.pathname === address) return;
  if (fromHistory || first) history.replaceState(null, '', address);
  else history.pushState(null, '', address);
}

/** Takes in what an address asks for, before the page is shown: the shard, the page, the character. */
function takeAddress(wanted) {
  if (!wanted?.name || !sections[wanted.name]) return false;
  if (wanted.name === 'character') {
    if (!wanted.serial) return false;
    state.character = wanted.serial;
    state.characterSystem = wanted.system;
  }
  if (wanted.name === 'world') {
    state.worldPage = WORLD_PAGES.some(([key]) => key === wanted.worldPage)
      ? wanted.worldPage
      : 'map';
    state.worldSystem = wanted.worldSystem;
  }
  if (wanted.name === 'spawners')
    spawnersPage.tab = SPAWNER_TABS.some(([key]) => key === wanted.spawnersTab)
      ? wanted.spawnersTab
      : 'list';
  if (wanted.name === 'content') {
    // The Scripts page itself, or a script on it: shown when the page has its list.
    state.contentView = 'scripts';
    state.scriptWanted = wanted.script;
    state.scriptAddress = wanted.script;
  }
  state.section = wanted.name;
  return true;
}

window.addEventListener('popstate', () => {
  const wanted = readAddress();
  if (!wanted || $('panel').hidden) return;
  fromHistory = true;
  // Another shard's page: the panel is started afresh on it, at that page.
  if (
    wanted.shard &&
    state.service &&
    wanted.shard.toLowerCase() !== state.shard?.toLowerCase() &&
    state.service.shards.some((shard) => shard.name.toLowerCase() === wanted.shard.toLowerCase())
  ) {
    state.shard = state.service.shards.find(
      (shard) => shard.name.toLowerCase() === wanted.shard.toLowerCase(),
    ).name;
    localStorage.setItem('uojs.shard', state.shard);
    mapChunks.clear();
    state.mapImage = null;
    takeAddress(wanted);
    void start().finally(() => (fromHistory = false));
    return;
  }
  if (!takeAddress(wanted) || !offered(wanted.name)) {
    fromHistory = false;
    return;
  }
  void go(wanted.name).finally(() => (fromHistory = false));
});

for (const item of document.querySelectorAll('#nav button'))
  item.addEventListener('click', () => go(item.dataset.section));

$('ov-search').addEventListener('input', () => {
  state.playerSearch = $('ov-search').value.trim().toLowerCase();
  redraw();
});

// ---- keeping it live ---------------------------------------------------------------

function drawChrome() {
  const s = state.status;
  // The login service's own pages are its, not the shard the switcher has chosen.
  const ofService =
    state.service !== null && (state.section === 'service' || state.section === 'serviceSetup');
  const name = ofService ? 'Login service' : s.serverName;
  document.title = `${name} admin`;
  $('shard-name').textContent = name;
  $('shard-name').hidden = !ofService && state.service !== null && state.service.shards.length > 0;
  $('shard-mark').textContent = name.trim().charAt(0) || 'S';
  $('shard-line').textContent =
    s.noShard || ofService
      ? `${plural(state.service.shards.length, 'shard', 'shards')} running`
      : `${s.players} online, up ${duration(s.uptimeSeconds)}`;
  // What waits for the next restart: settings that only take hold then, and a backup to start from.
  const waiting = [
    s.pendingRestart > 0 &&
      `${s.pendingRestart} ${s.pendingRestart === 1 ? 'setting is' : 'settings are'} saved and waiting for the server to be restarted.`,
    s.restoreAtStart &&
      `The world will start from the backup ${s.restoreAtStart} when the server is next restarted.`,
  ].filter(Boolean);
  $('restart-note').hidden = waiting.length === 0;
  $('restart-note').textContent = waiting.join(' ');
}

let activeRefresh;
let lastRefresh = null;
let refreshMessage = '';
let shardListStale = false;

function drawRefreshNote(message = refreshMessage) {
  refreshMessage = message;
  const text = [message, shardListStale ? 'Could not refresh the shard list.' : '']
    .filter(Boolean)
    .join(' ');
  const note = $('refresh-note');
  if (note.textContent !== text) note.textContent = text;
  note.hidden = !text;
}

function refreshContext() {
  const name = state.section;
  const selection = {
    overview: [state.mapId],
    players: [state.anyoneSearch],
    character: [state.character, state.characterSystem],
    props: [propsPage.serial, propsPage.inside],
    world: [state.mapId, state.worldPage],
    content: [state.search, state.scriptPick],
    logs: [state.logView],
    decorate: [deco.thing],
    spawners: [state.mapId, spawnersPage.tab, spawnersPage.offset, spawnersPage.filter],
  }[name];
  return JSON.stringify([worldSession(), state.shard, name, selection]);
}

async function refresh(redraw = false) {
  if ($('panel').hidden) return;
  const name = state.section;
  const context = refreshContext();
  // Keep a slow poll alive through the next tick, but let a navigation or explicit refresh supersede it.
  if (!redraw && activeRefresh?.context === context) return;
  activeRefresh?.controller.abort();
  const controller = new AbortController();
  const request = { context, controller };
  activeRefresh = request;
  const current = () => activeRefresh === request && context === refreshContext();
  const headers = shardHeaders();
  const read = (path) => api(path, undefined, { headers, signal: controller.signal });
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    // On the login service's panel with no shard chosen there is no shard's status: the service's stands in.
    const status =
      state.service && !state.shard
        ? {
            serverName: 'Login service',
            noShard: true,
            players: 0,
            uptimeSeconds: 0,
            pendingRestart: 0,
            restoreAtStart: null,
            map: { drawable: false },
          }
        : read('/api/status');
    const [shown, data] = await Promise.all([status, sections[name].fetch(read)]);
    if (!current()) return;
    if (name === 'character' && !data) return go(state.cameFrom);
    state.status = shown;
    // The maps open may change with the era: the picker follows, and a map gone is left for Felucca.
    const shownBefore = state.mapId;
    fillFacets();
    if (state.mapId !== shownBefore) {
      mapChunks.clear();
      void loadMap().catch(() => undefined);
      if (!current()) return refresh(true);
    }
    drawChrome();
    const text = JSON.stringify(data);
    if (redraw || state.lastData === null || text !== state.shownText) {
      state.lastData = data;
      $('view-overview').hidden = name !== 'overview';
      sections[name].draw(data);
      state.shownText = text;
    }
    lastRefresh = new Date();
    drawRefreshNote('');
  } catch (problem) {
    if (!current()) return;
    if (problem instanceof SignedOut) return showSignIn();
    // A shard restarting from the panel does not answer for a while: the page says so already.
    if (state.restarting) return;
    drawRefreshNote(
      lastRefresh
        ? `Could not refresh. Showing data last updated at ${lastRefresh.toLocaleTimeString()}.`
        : 'Could not refresh. Waiting for current data.',
    );
  } finally {
    clearTimeout(timeout);
    controller.abort();
    if (activeRefresh === request) activeRefresh = undefined;
  }
}

/**
 * On the login service's panel: the shards this account may work on, in the switcher, and the one chosen,
 * as last chosen in this browser if it is still there.
 */
function chooseShard(service) {
  state.service = service;
  const names = service.shards.map((shard) => shard.name);
  const wanted = (state.shard ?? localStorage.getItem('uojs.shard') ?? '').toLowerCase();
  // An address writes the shard's name in small letters: it is the same shard.
  const previousShard = state.shard;
  state.shard = names.find((name) => name.toLowerCase() === wanted) ?? names[0] ?? null;
  if (previousShard !== state.shard) resetWorldSession();
  if (state.shard) localStorage.setItem('uojs.shard', state.shard);
  const pick = $('shard-switch');
  pick.hidden = names.length === 0;
  pick.replaceChildren(
    ...service.shards.map((shard) =>
      el(
        'option',
        { value: shard.name, selected: shard.name === state.shard },
        `${shard.name}${shard.role === 'gm' && !service.admin ? ' (game master)' : ''}`,
      ),
    ),
  );
}

$('shard-switch').addEventListener('change', () => {
  state.shard = $('shard-switch').value;
  localStorage.setItem('uojs.shard', state.shard);
  // A character is one shard's: on another the page they were reached from is shown.
  if (state.section === 'character') {
    state.section = state.cameFrom;
    state.character = 0;
  }
  // Another shard's world: its map is drawn afresh, and every page asked again.
  mapChunks.clear();
  state.mapImage = null;
  void start();
});

let openedShard;

async function start() {
  const generation = ++panelGeneration;
  const current = () => generation === panelGeneration;
  clearInterval(state.timer);
  clearInterval(state.shardTimer);
  activeRefresh?.controller.abort();
  resetWorldSession();
  $('panel').inert = true;
  $('view').hidden = true;
  $('view-overview').hidden = true;
  $('map-card').hidden = true;
  $('shard-line').textContent = '';
  $('restart-note').hidden = true;
  if ($('ask').open) $('ask').close('cancel');
  state.lastData = null;
  state.status = null;
  lastRefresh = null;
  shardListStale = false;
  drawRefreshNote('');
  // Opened at a page's address (a bookmark, a link, a reload): that shard and that page.
  if (!addressRead) {
    addressRead = true;
    const wanted = readAddress();
    if (wanted?.shard) state.shard = wanted.shard;
    takeAddress(wanted);
  }
  try {
    let session = await api('/api/session');
    if (!current()) return;
    if (session.service) {
      const before = state.shard;
      chooseShard(session.service);
      // Asked again for the shard chosen, where that is another than was asked about.
      if (state.shard !== before) session = await api('/api/session');
    }
    if (!current()) return;
    Object.assign(state, {
      me: session.account,
      role: session.role ?? 'admin',
      areas: session.areas ?? null,
    });
  } catch {
    if (current()) return showSignIn();
    return;
  }
  if (openedShard !== undefined && openedShard !== state.shard) {
    state.players = [];
    state.world = { spawners: [], houses: [], ships: [], creatures: [] };
    state.pick = null;
    $('picked').hidden = true;
    state.mapImage = null;
    mapChunks.clear();
    propsPage.serial = 0;
    propsPage.inside = null;
    propsPage.back = [];
    propsPage.lastOf = 0;
    spawnerStates.byId.clear();
    spawnerStates.area = '';
    spawnersPage.counts = null;
    spawnersPage.bulk.preview = null;
    spawnersPage.bulk.asked = null;
  }
  openedShard = state.shard;
  if (state.tool) {
    const info = await state.tool.info().catch(() => null);
    if (!current()) return;
    state.toolInfo = info;
    await loadArt();
    if (!current()) return;
  }
  $('me').textContent = `Signed in as ${state.me}${
    state.service?.admin ? ', login service admin' : state.role === 'gm' ? ', game master' : ''
  }`;
  $('me-name').textContent = state.me;
  $('me-mark').textContent = String(state.me ?? '').slice(0, 1);
  $('signin').hidden = true;
  // Only what this role can use is on offer; the server refuses the rest whatever the page shows.
  for (const item of document.querySelectorAll('#nav button'))
    item.hidden = !offered(item.dataset.section);
  buildTrends();
  // The page being looked at stays, on another shard, where it is offered there.
  const first = Object.keys(SECTION_AREAS).filter(
    (name) => name !== 'service' && name !== 'serviceSetup' && name !== 'onboarding',
  );
  // An admin of a login service not set up yet is walked through its setup first, before any shard's.
  if (
    offered('serviceSetup') &&
    (state.section !== 'serviceSetup' || state.onboardStep === undefined)
  ) {
    const setup = await api('/api/service/onboarding').catch(() => null);
    if (!current()) return;
    if (setup && !setup.state.done) {
      const next = setup.steps.findIndex((key) => !setup.state.steps[key]);
      state.onboardStep = next < 0 ? setup.steps.length : next;
      state.onboardDrawn = null;
      state.section = 'serviceSetup';
    }
  }
  // An admin of a shard not set up yet is walked through its setup first.
  if (
    offered('onboarding') &&
    (state.section !== 'onboarding' || state.onboardStep === undefined) &&
    state.section !== 'serviceSetup'
  ) {
    const setup = await api('/api/onboarding').catch(() => null);
    if (!current()) return;
    if (setup && !setup.state.done) {
      // At the first page not done yet, or the last.
      const next = setup.steps.findIndex((key) => !setup.state.steps[key]);
      state.onboardStep = next < 0 ? setup.steps.length : next;
      state.onboardDrawn = null;
      state.section = 'onboarding';
    }
  }
  $('panel').hidden = false;
  await go(
    state.section && offered(state.section) && (state.section !== 'character' || state.character)
      ? state.section
      : (first.find(offered) ?? (offered('service') ? 'service' : 'players')),
  );
  if (!current()) return;
  $('panel').inert = false;
  void loadMap().catch(() => undefined);
  state.timer = setInterval(() => refresh(false), REFRESH_MS);
  // On the login service's panel, the shards come and go: the switcher follows them.
  if (state.service) {
    let checkingShards = false;
    state.shardTimer = setInterval(async () => {
      if (checkingShards) return;
      checkingShards = true;
      try {
        const session = await api('/api/session', undefined, {
          signal: AbortSignal.timeout(15_000),
        });
        if (!current()) return;
        shardListStale = false;
        drawRefreshNote();
        if (!session.service) return;
        const had = JSON.stringify(state.service.shards.map((s) => [s.name, s.role]));
        const now = JSON.stringify(session.service.shards.map((s) => [s.name, s.role]));
        // While a shard restarts it leaves the list for a while: the page waits for it instead.
        if (had !== now && !state.restarting) {
          const was = state.shard;
          chooseShard(session.service);
          // The service's own setup stays as it is: the shard's pages are offered once it is finished.
          if (state.shard !== was && state.section !== 'serviceSetup') void start();
        }
      } catch (problem) {
        if (!current()) return;
        if (problem instanceof SignedOut) return void showSignIn();
        shardListStale = true;
        drawRefreshNote();
      } finally {
        checkingShards = false;
      }
    }, 15_000);
  }
}

start();
