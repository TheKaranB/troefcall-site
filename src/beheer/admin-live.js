// Troefcall admin: Help inbox, settings, events, sending, statistics.
// Uses the helpers from admin.js (h, rpc, say, when, day, $, chip, errText).
'use strict';

Object.assign(LOG_ACTIONS, {
  config: 'Setting changed', event: 'Event saved', event_deleted: 'Event deleted',
  gift_all: 'Gift for everyone', broadcast: 'Push to everyone',
  help_answered: 'Help answered', help_closed: 'Help closed',
});

// ── Small helpers ───────────────────────────────────────────────────────────

/** ISO time -> value for <input type="datetime-local"> (local time). */
function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

function input(attrs) { return h('input', attrs); }
function field(label, control, hint) {
  return h('label', {}, label, hint ? h('span', { class: 'muted small' }, ' ', hint) : null, control);
}
function select(name, options, value) {
  return h('select', { name }, options.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t)));
}
function section(title, ...kids) {
  return h('div', { class: 'card' }, h('h2', {}, title), ...kids);
}
function msgLine() { return h('p', { class: 'msg', role: 'status' }); }

/** Runs [fn]; shows 'Saved' or the error in [msg]; disables [btn] meanwhile. */
async function attempt(btn, msg, fn, okText = 'Saved.') {
  btn.disabled = true;
  say(msg, '');
  try {
    await fn();
    say(msg, okText, true);
    return true;
  } catch (e) {
    say(msg, errText(e).replace(/^bad_value: /, ''));
    return false;
  } finally {
    btn.disabled = false;
  }
}

const ERR_MORE = { not_admin: 'Not an admin.', needs_2fa: 'Sign in again with your code.' };
Object.assign(ERRORS, ERR_MORE);

const ITEM_KINDS = [
  ['back_', 'Card back'], ['outfit_', 'Outfit'], ['hat_', 'Hat'], ['glasses_', 'Glasses'],
  ['shoes_', 'Shoes'], ['bg_', 'Profile background'], ['cloth_', 'Table cloth'],
  ['emotes_', 'Reaction pack'], ['mascot_', 'Mascot'],
];
function itemLabel(id) {
  for (const [prefix, kind] of ITEM_KINDS) {
    if (id.startsWith(prefix)) return `${kind}: ${id.slice(prefix.length).replace(/_/g, ' ')}`;
  }
  return id;
}
const REWARD_LABELS = {
  deal_won: 'Deal won', match_played: 'Match played', match_won: 'Match won (bonus)',
  trick_won: 'Trick won', kap: 'Kap', baunie: 'Baunie', pass_play_match: 'Match on 1 phone',
  streak_bonus: 'Streak bonus', daily_challenge: 'Daily challenge', mission: 'Daily mission',
  mission_week: 'Weekly mission', puzzle: 'Puzzle', ad_reward: 'Video reward', host_join: 'Host: someone joined',
};
const GOALS = [['', 'Built in'], ['tricks', 'Tricks'], ['winDeal', 'Win deal'], ['kap', 'Kap']];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BUILT_IN_GOAL = { 1: 'tricks', 2: 'winDeal', 3: 'tricks', 4: 'winDeal', 5: 'tricks', 6: 'winDeal', 7: 'kap' };

// ── Help inbox ──────────────────────────────────────────────────────────────

let helpOpen = true;
for (const b of document.querySelectorAll('[data-help]')) {
  b.addEventListener('click', () => {
    helpOpen = b.dataset.help === 'open';
    for (const o of document.querySelectorAll('[data-help]')) o.classList.toggle('on', o === b);
    loadHelp();
  });
}

async function refreshHelpCount() {
  try {
    const n = (await rpc('admin_feedback', { p_open: true, p_limit: 500 })).length;
    $('help-count').textContent = n;
    $('help-count').hidden = !n;
  } catch (_) {}
}

const HELP_KINDS = { bug: 'Bug', idea: 'Idea', question: 'Question', other: 'Other' };

async function loadHelp() {
  const box = $('help-list');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let rows;
  try {
    rows = await rpc('admin_feedback', { p_open: helpOpen, p_limit: 200 });
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  if (helpOpen) {
    $('help-count').textContent = rows.length;
    $('help-count').hidden = !rows.length;
  }
  if (!rows.length) {
    return box.replaceChildren(h('p', { class: 'empty' }, helpOpen ? 'No open messages.' : 'Nothing handled yet.'));
  }
  box.replaceChildren(...rows.map(helpCard));
}

function helpCard(f) {
  const meta = f.meta || {};
  const metaText = ['version', 'platform', 'lang', 'screen']
    .filter((k) => meta[k]).map((k) => `${k} ${meta[k]}`).join(' · ');
  const answer = h('textarea', { rows: 3, maxlength: 1000, placeholder: f.user_id ? 'Your answer (the player reads it in the app)' : 'Sent as a guest: no one to answer' });
  const msg = msgLine();
  const ageDays = Math.floor((Date.now() - new Date(f.at)) / 864e5);
  return h('div', { class: 'card' },
    h('div', { class: 'player-head' },
      chip(f.kind === 'bug' ? 'cheating' : f.kind === 'question' ? 'name' : '', HELP_KINDS[f.kind] || f.kind),
      f.user_id
        ? h('button', { class: 'link', onclick: () => openPlayer(f.user_id) }, f.name || 'player')
        : h('span', { class: 'muted' }, 'guest'),
      h('span', { class: 'muted small' }, when(f.at)),
      helpOpen && ageDays >= 10 ? h('span', { class: 'warn small' }, `${ageDays} days old`) : null),
    h('blockquote', {}, f.message),
    metaText ? h('p', { class: 'muted small' }, metaText) : null,
    helpOpen
      ? h('div', {},
          f.user_id ? answer : null,
          h('div', { class: 'actions' },
            f.user_id ? h('button', {
              class: 'primary',
              onclick: async (e) => {
                if (answer.value.trim().length < 2) return say(msg, 'Write an answer first.');
                if (await attempt(e.target, msg, () => rpc('admin_answer_feedback', { p_id: f.id, p_reply: answer.value }), 'Sent.')) loadHelp();
              },
            }, 'Send answer') : null,
            h('button', {
              onclick: async (e) => {
                if (await attempt(e.target, msg, () => rpc('admin_answer_feedback', { p_id: f.id, p_reply: null }), 'Closed.')) loadHelp();
              },
            }, 'Close without answer')),
          msg)
      : h('div', {},
          f.reply ? h('p', {}, h('b', {}, 'Your answer: '), f.reply) : h('p', { class: 'muted small' }, 'Closed without answer'),
          h('p', { class: 'muted small' }, `handled ${when(f.handled_at)}`)),
  );
}

// ── Settings ────────────────────────────────────────────────────────────────

let cfg = null;

async function loadSettings() {
  const box = $('settings-body');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  try {
    cfg = await rpc('admin_get_config');
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  const S = (k) => (cfg.settings[k] || {}).value;
  box.replaceChildren(
    switchesCard(S('switches') || {}),
    announcementCard(S('announcement')),
    boostCard(S('boost')),
    saleCard(S('sale')),
    pricesCard(),
    rewardsCard(),
    giftCard(S('daily_gift')),
    dailyCard(S('daily') || {}),
    versionCard(S('min_version') || {}),
  );
}

async function saveSetting(key, value) {
  await rpc('admin_set_config', { p_key: key, p_value: value });
}

function savedAt(key) {
  const s = cfg.settings[key];
  return s ? h('p', { class: 'muted small' }, `Set ${when(s.updated_at)}.`) : h('p', { class: 'muted small' }, 'Not set: built-in value.');
}

function windowFields(v, defaultDays) {
  const starts = input({ type: 'datetime-local', name: 'starts', value: toLocalInput(v && v.starts) });
  const until = input({
    type: 'datetime-local', name: 'until', required: true,
    value: toLocalInput((v && v.until) || new Date(Date.now() + defaultDays * 864e5).toISOString()),
  });
  return { starts, until, row: h('div', { class: 'grid' }, field('Starts', starts, '(empty = now)'), field('Ends', until)) };
}

function removeButton(key, msg) {
  return h('button', {
    onclick: async (e) => {
      if (!confirm('Remove this setting? The built-in value comes back.')) return;
      if (await attempt(e.target, msg, () => saveSetting(key, null), 'Removed.')) loadSettings();
    },
  }, 'Remove');
}

function status(v, what) {
  if (!v) return null;
  const now = new Date();
  const running = (!v.starts || new Date(v.starts) <= now) && new Date(v.until) > now;
  const future = v.starts && new Date(v.starts) > now;
  return running ? chip('ok', `${what} running until ${when(v.until)}`)
    : future ? chip('name', `${what} starts ${when(v.starts)}`)
    : chip('', `${what} ended ${when(v.until)}`);
}

function switchesCard(v) {
  const toggles = [
    ['ranked', 'Ranked games'], ['casual', 'Quick match'], ['rooms', 'Private tables (code / invite)'], ['chat', 'Chat and voice chat'],
  ].map(([k, label]) => {
    const box = input({ type: 'checkbox', name: k, checked: v[k] !== false });
    return h('label', { class: 'check' }, box, label);
  });
  const nl = h('textarea', { rows: 2, maxlength: 200 }); nl.value = v.message_nl || '';
  const en = h('textarea', { rows: 2, maxlength: 200 }); en.value = v.message_en || '';
  const msg = msgLine();
  return section('On / off switches',
    h('p', { class: 'muted small' }, 'For outages or maintenance. Players get your message when they try. Playing against the computer always works.'),
    ...toggles,
    h('div', { class: 'grid' }, field('Message (Dutch)', nl), field('Message (English)', en)),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const val = {};
        for (const t of toggles) { const b = t.querySelector('input'); val[b.name] = b.checked; }
        if (nl.value.trim()) val.message_nl = nl.value.trim();
        if (en.value.trim()) val.message_en = en.value.trim();
        const off = Object.entries(val).filter(([k, x]) => x === false).map(([k]) => k);
        if (off.length && !confirm(`Switch off: ${off.join(', ')}? Anyone waiting in that queue is taken out.`)) return;
        if (await attempt(e.target, msg, () => saveSetting('switches', val))) loadSettings();
      },
    }, 'Save switches'), cfg.settings.switches ? removeButton('switches', msg) : null),
    savedAt('switches'), msg);
}

function announcementCard(v) {
  v = v || {};
  const nl = h('textarea', { rows: 2, maxlength: 200, required: true }); nl.value = v.nl || '';
  const en = h('textarea', { rows: 2, maxlength: 200, required: true }); en.value = v.en || '';
  const style = select('style', [['info', 'Info'], ['event', 'Party / event'], ['warning', 'Warning']], v.style || 'info');
  const link = select('link', [['none', 'Nothing'], ['shop', 'Shop'], ['ranked', 'Ranked'], ['daily', 'Daily challenge'], ['pass', 'Season pass']], v.link || 'none');
  const w = windowFields(v.until ? v : null, 7);
  const msg = msgLine();
  return section('Announcement on the home screen',
    status(cfg.settings.announcement && v, 'Shown'),
    h('div', { class: 'grid' }, field('Text (Dutch)', nl), field('Text (English)', en)),
    h('div', { class: 'grid' }, field('Look', style), field('Tapping opens', link)),
    w.row,
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        if (!nl.value.trim() || !en.value.trim()) return say(msg, 'Write both texts.');
        const val = { nl: nl.value.trim(), en: en.value.trim(), style: style.value, link: link.value,
          starts: fromLocalInput(w.starts.value), until: fromLocalInput(w.until.value) };
        if (!val.starts) delete val.starts;
        if (await attempt(e.target, msg, () => saveSetting('announcement', val))) loadSettings();
      },
    }, 'Save announcement'), cfg.settings.announcement ? removeButton('announcement', msg) : null),
    savedAt('announcement'), msg);
}

function boostCard(v) {
  v = v || {};
  const factor = select('factor', [[2, 'Double coins (2x)'], [3, 'Triple coins (3x)']], v.factor || 2);
  const lnl = input({ maxlength: 60, value: v.label_nl || '', placeholder: 'e.g. Dubbele munten dit weekend!' });
  const len = input({ maxlength: 60, value: v.label_en || '', placeholder: 'e.g. Double coins this weekend!' });
  const w = windowFields(v.until ? v : null, 2);
  const msg = msgLine();
  return section('Coin boost',
    h('p', { class: 'muted small' }, 'Multiplies coins from playing (on top of Plus). At most 8 days.'),
    status(cfg.settings.boost && v, 'Boost'),
    field('How much', factor), w.row,
    h('div', { class: 'grid' }, field('Banner (Dutch)', lnl, '(optional)'), field('Banner (English)', len, '(optional)')),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const val = { factor: Number(factor.value), starts: fromLocalInput(w.starts.value), until: fromLocalInput(w.until.value) };
        if (!val.starts) delete val.starts;
        if (lnl.value.trim()) val.label_nl = lnl.value.trim();
        if (len.value.trim()) val.label_en = len.value.trim();
        if (await attempt(e.target, msg, () => saveSetting('boost', val))) loadSettings();
      },
    }, 'Save boost'), cfg.settings.boost ? removeButton('boost', msg) : null),
    savedAt('boost'), msg);
}

function saleCard(v) {
  v = v || {};
  const pct = input({ type: 'number', min: 5, max: 90, step: 5, value: v.pct || 20 });
  const chosen = new Set(v.items || []);
  const all = input({ type: 'checkbox', checked: !chosen.size });
  const list = h('div', { class: 'checks' }, cfg.items.map((i) =>
    h('label', { class: 'check small' }, input({ type: 'checkbox', value: i.item, checked: chosen.has(i.item) }), itemLabel(i.item))));
  const syncAll = () => { list.hidden = all.checked; };
  all.addEventListener('change', syncAll);
  syncAll();
  const lnl = input({ maxlength: 60, value: v.label_nl || '' });
  const len = input({ maxlength: 60, value: v.label_en || '' });
  const w = windowFields(v.until ? v : null, 3);
  const msg = msgLine();
  return section('Sale',
    status(cfg.settings.sale && v, 'Sale'),
    field('Discount (%)', pct), h('label', { class: 'check' }, all, 'Everything in the shop'), list, w.row,
    h('div', { class: 'grid' }, field('Banner (Dutch)', lnl, '(optional)'), field('Banner (English)', len, '(optional)')),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const items = all.checked ? [] : [...list.querySelectorAll('input:checked')].map((b) => b.value);
        if (!all.checked && !items.length) return say(msg, 'Pick items, or tick "Everything".');
        const val = { pct: Number(pct.value), items, starts: fromLocalInput(w.starts.value), until: fromLocalInput(w.until.value) };
        if (!val.starts) delete val.starts;
        if (lnl.value.trim()) val.label_nl = lnl.value.trim();
        if (len.value.trim()) val.label_en = len.value.trim();
        if (await attempt(e.target, msg, () => saveSetting('sale', val))) loadSettings();
      },
    }, 'Save sale'), cfg.settings.sale ? removeButton('sale', msg) : null),
    savedAt('sale'), msg);
}

function pricesCard() {
  const current = (cfg.settings.prices || {}).value || {};
  const inputs = [];
  const rows = cfg.items.map((i) => {
    const box = input({ type: 'number', min: 1, max: 5000, step: 1, value: current[i.item] ?? '', placeholder: String(i.base), 'aria-label': `Price of ${i.item}` });
    box.dataset.item = i.item;
    inputs.push(box);
    return h('tr', {},
      h('td', {}, itemLabel(i.item)),
      h('td', { class: 'num' }, i.base),
      h('td', { class: 'num' }, box),
      h('td', { class: 'num' }, i.now !== i.regular ? `${i.now} (sale)` : i.now));
  });
  const msg = msgLine();
  return section('Shop prices (coins)',
    h('p', { class: 'muted small' }, 'Leave a box empty for the built-in price. The real-money coin packs and Plus are priced in the App Store and Google Play, not here.'),
    h('div', { class: 'scroll tall' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', { class: 'num' }, 'Built in'), h('th', { class: 'num' }, 'Your price'), h('th', { class: 'num' }, 'Now'))),
      h('tbody', {}, rows))),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const val = {};
        for (const b of inputs) {
          if (b.value === '') continue;
          if (Number(b.value) !== Number(b.placeholder)) val[b.dataset.item] = Number(b.value);
        }
        if (await attempt(e.target, msg, () => saveSetting('prices', Object.keys(val).length ? val : null))) loadSettings();
      },
    }, 'Save prices')),
    savedAt('prices'), msg);
}

function rewardsCard() {
  const current = (cfg.settings.rewards || {}).value || {};
  const rows = [];
  const body = cfg.rewards.filter((r) => r.kind !== 'host_join').map((r) => {
    const c = current[r.kind] || {};
    const mk = (k, base, max) => input({ type: 'number', min: k === 'cap' ? 1 : 0, max, step: 1, value: c[k] ?? '', placeholder: String(base), 'aria-label': `${k} for ${r.kind}` });
    const coins = mk('coins', r.base_coins, 100), xp = mk('xp', r.base_xp, 1000), cap = mk('cap', r.base_cap, 1000);
    rows.push({ kind: r.kind, coins, xp, cap, base: r });
    return h('tr', {}, h('td', {}, REWARD_LABELS[r.kind] || r.kind), h('td', { class: 'num' }, coins), h('td', { class: 'num' }, xp), h('td', { class: 'num' }, cap));
  });
  const msg = msgLine();
  return section('Rewards for playing',
    h('p', { class: 'muted small' }, 'Empty = built in (shown faintly). "Per day" is how often a player can get it each day. Plus and a boost multiply the coins.'),
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Reward'), h('th', { class: 'num' }, 'Coins'), h('th', { class: 'num' }, 'XP'), h('th', { class: 'num' }, 'Per day'))),
      h('tbody', {}, body))),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const val = {};
        for (const r of rows) {
          if (r.coins.value === '' && r.xp.value === '' && r.cap.value === '') continue;
          val[r.kind] = {
            coins: r.coins.value === '' ? r.base.base_coins : Number(r.coins.value),
            xp: r.xp.value === '' ? r.base.base_xp : Number(r.xp.value),
            cap: r.cap.value === '' ? r.base.base_cap : Number(r.cap.value),
          };
        }
        if (await attempt(e.target, msg, () => saveSetting('rewards', Object.keys(val).length ? val : null))) loadSettings();
      },
    }, 'Save rewards')),
    savedAt('rewards'), msg);
}

function giftCard(v) {
  const base = cfg.daily_gift_base;
  const boxes = base.map((b, i) => input({ type: 'number', min: 0, max: 100, step: 1, value: v ? v[i] : '', placeholder: String(b), 'aria-label': `Day ${i + 1}` }));
  const msg = msgLine();
  return section('Daily gift calendar',
    h('p', { class: 'muted small' }, 'Coins for day 1 to 7 of the daily gift. Empty = built in.'),
    h('div', { class: 'grid seven' }, boxes.map((b, i) => field(`Day ${i + 1}`, b))),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const empty = boxes.every((b) => b.value === '');
        const val = empty ? null : boxes.map((b, i) => (b.value === '' ? base[i] : Number(b.value)));
        if (await attempt(e.target, msg, () => saveSetting('daily_gift', val))) loadSettings();
      },
    }, 'Save calendar')),
    savedAt('daily_gift'), msg);
}

function dailyCard(v) {
  const sched = v.schedule || {};
  const selects = WEEKDAYS.map((d, i) => {
    const s = select(`d${i + 1}`, GOALS, sched[String(i + 1)] || '');
    s.options[0].textContent = `Default: ${GOALS.find((g) => g[0] === BUILT_IN_GOAL[i + 1])[1].toLowerCase()}`;
    return field(d, s);
  });
  const overrides = Object.entries(v.overrides || {}).sort();
  const list = h('div', {});
  const addRow = (date = '', goal = 'tricks', seed = '') => {
    const row = h('div', { class: 'row override' },
      input({ type: 'date', value: date, 'aria-label': 'Date' }),
      select('goal', GOALS.slice(1), goal),
      input({ type: 'number', min: 1, max: 999999999, value: seed, placeholder: 'Deal number (optional)', 'aria-label': 'Deal number' }),
      h('button', { class: 'link small', onclick: () => row.remove() }, 'Remove'));
    list.append(row);
  };
  overrides.forEach(([d, o]) => addRow(d, o.goal, o.seed ?? ''));
  const msg = msgLine();
  return section('Daily challenge',
    h('p', { class: 'muted small' }, 'Everyone gets the same deal each day. Pick the goal per weekday, or a goal and another deal for a single date (e.g. Christmas). A deal number gives a different deal; leave it empty for the normal one.'),
    h('div', { class: 'grid' }, selects),
    h('h3', {}, 'Special days'), list,
    h('button', { class: 'small', onclick: () => addRow() }, '+ Add a day'),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const schedule = {};
        selects.forEach((f, i) => { const s = f.querySelector('select'); if (s.value) schedule[String(i + 1)] = s.value; });
        const ov = {};
        for (const row of list.children) {
          const [date, goal, seed] = row.querySelectorAll('input, select');
          if (!date.value) continue;
          ov[date.value] = { goal: goal.value };
          if (seed.value) ov[date.value].seed = Number(seed.value);
        }
        const val = {};
        if (Object.keys(schedule).length) val.schedule = schedule;
        if (Object.keys(ov).length) val.overrides = ov;
        if (await attempt(e.target, msg, () => saveSetting('daily', Object.keys(val).length ? val : null))) loadSettings();
      },
    }, 'Save daily challenge')),
    savedAt('daily'), msg);
}

function versionCard(v) {
  const a = input({ value: v.android || '', placeholder: 'e.g. 1.0.25', pattern: '\\d+\\.\\d+\\.\\d+' });
  const i = input({ value: v.ios || '', placeholder: 'e.g. 1.0.25', pattern: '\\d+\\.\\d+\\.\\d+' });
  const msg = msgLine();
  return section('Lowest app version',
    h('p', { class: 'muted small' }, 'Older apps show a screen that asks to update and can\'t be closed. Only use this after the new version is live in the store.'),
    h('div', { class: 'grid' }, field('Android', a), field('iPhone', i)),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        const val = {};
        if (a.value.trim()) val.android = a.value.trim();
        if (i.value.trim()) val.ios = i.value.trim();
        if (Object.keys(val).length && !confirm(`Players on older versions can no longer play until they update. Continue?`)) return;
        if (await attempt(e.target, msg, () => saveSetting('min_version', Object.keys(val).length ? val : null))) loadSettings();
      },
    }, 'Save versions')),
    savedAt('min_version'), msg);
}

// ── Events ──────────────────────────────────────────────────────────────────

const EVENT_KINDS = [['kerst', 'Christmas (kerst)'], ['phagwa', 'Phagwa'], ['ketikoti', 'Keti Koti'], ['divali', 'Divali'], ['srefidensi', 'Srefidensi']];

async function loadEvents() {
  const box = $('events-body');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let rows;
  try {
    rows = await rpc('admin_events');
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  box.replaceChildren(
    eventForm(null),
    section('Events',
      h('p', { class: 'muted small' }, 'During an event, players get a coin gift once and can buy the event card back. The look and texts of each kind are built into the app.'),
      rows.length ? h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Event', 'From', 'Until', 'Gift', 'Gifts taken', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, rows.map((e) => h('tr', {},
          h('td', {}, h('b', {}, e.id), ' ', e.running ? chip('ok', 'running') : null),
          h('td', {}, when(e.starts_at)), h('td', {}, when(e.ends_at)),
          h('td', { class: 'num' }, e.gift_coins), h('td', { class: 'num' }, e.claims),
          h('td', {}, h('button', { class: 'link small', onclick: () => box.replaceChildren(eventForm(e), ...[...box.children].slice(1)) }, 'Edit'),
            !e.claims ? h('button', {
              class: 'link small',
              onclick: async () => {
                if (!confirm(`Delete ${e.id}?`)) return;
                try { await rpc('admin_delete_event', { p_id: e.id }); loadEvents(); } catch (err) { alert(errText(err)); }
              },
            }, 'Delete') : null)))))) : h('p', { class: 'muted' }, 'No events.')),
  );
}

function eventForm(e) {
  const kind = select('kind', EVENT_KINDS, e ? e.kind : 'kerst');
  const year = new Date().getFullYear();
  const id = input({ value: e ? e.id : `kerst_${year + 1}`, disabled: !!e, 'aria-label': 'Event id' });
  kind.addEventListener('change', () => { if (!e) id.value = `${kind.value}_${year + 1}`; });
  const starts = input({ type: 'datetime-local', value: toLocalInput(e && e.starts_at) });
  const ends = input({ type: 'datetime-local', value: toLocalInput(e && e.ends_at) });
  const gift = input({ type: 'number', min: 0, max: 100, value: e ? e.gift_coins : 10 });
  const msg = msgLine();
  return section(e ? `Change ${e.id}` : 'New event',
    h('div', { class: 'grid' }, field('Kind', kind), field('Id', id, '(kind_year)')),
    h('div', { class: 'grid' }, field('Starts', starts), field('Ends', ends), field('Gift (coins)', gift)),
    h('div', { class: 'actions' },
      h('button', {
        class: 'primary',
        onclick: async (ev) => {
          if (!starts.value || !ends.value) return say(msg, 'Pick both dates.');
          if (await attempt(ev.target, msg, () => rpc('admin_save_event', {
            p_id: id.value.trim(), p_kind: kind.value, p_starts: fromLocalInput(starts.value),
            p_ends: fromLocalInput(ends.value), p_gift_coins: Number(gift.value) }))) loadEvents();
        },
      }, 'Save event'),
      e ? h('button', { onclick: () => loadEvents() }, 'Cancel') : null),
    msg);
}

// ── Send: push to everyone, gift for everyone ───────────────────────────────

async function loadSend() {
  const box = $('send-body');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let b;
  try {
    b = await rpc('admin_broadcasts');
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  const tnl = input({ maxlength: 60, placeholder: 'Titel' });
  const bnl = h('textarea', { rows: 2, maxlength: 180, placeholder: 'Tekst' });
  const ten = input({ maxlength: 60, placeholder: 'Title' });
  const ben = h('textarea', { rows: 2, maxlength: 180, placeholder: 'Text' });
  const preview = h('div', { class: 'push-preview' });
  const upd = () => preview.replaceChildren(
    h('div', { class: 'push' }, h('b', {}, tnl.value || 'Titel'), h('span', {}, bnl.value || 'Tekst')),
    h('div', { class: 'push' }, h('b', {}, ten.value || 'Title'), h('span', {}, ben.value || 'Text')));
  for (const x of [tnl, bnl, ten, ben]) x.addEventListener('input', upd);
  upd();
  const pmsg = msgLine();
  const blocked = b.next_allowed && new Date(b.next_allowed) > new Date();

  const coins = input({ type: 'number', min: 1, max: 50, value: 5 });
  const gmsgText = input({ maxlength: 120, placeholder: 'e.g. Sorry voor de storing! / Fijne feestdagen!' });
  const days = select('days', [[7, 'Played in the last 7 days'], [30, 'Played in the last 30 days'], ['', 'Every account']], 30);
  const gmsg = msgLine();

  box.replaceChildren(
    section('Push message to everyone',
      h('p', { class: 'muted small' }, `${b.phones} phones allow notifications (${b.phones_nl} Dutch, ${b.phones_en} English). One push per 12 hours, so nobody turns notifications off.`),
      blocked ? h('p', { class: 'warn small' }, `Next push possible ${when(b.next_allowed)}.`) : null,
      h('div', { class: 'grid' }, field('Title (Dutch)', tnl), field('Title (English)', ten)),
      h('div', { class: 'grid' }, field('Text (Dutch)', bnl), field('Text (English)', ben)),
      h('h3', {}, 'Preview'), preview,
      h('div', { class: 'actions' }, h('button', {
        class: 'primary', disabled: blocked,
        onclick: async (e) => {
          if (!confirm(`Send this to ${b.phones} phones now?`)) return;
          await attempt(e.target, pmsg, async () => {
            const made = await rpc('admin_broadcast', { p_title_nl: tnl.value, p_body_nl: bnl.value, p_title_en: ten.value, p_body_en: ben.value });
            const { data, error } = await sb.functions.invoke('notify', { body: { kind: 'broadcast', id: made.id } });
            if (error) throw new Error('Saved, but sending failed: ' + (error.message || error));
            say(pmsg, `Sent to ${data.sent} phones${data.failed ? `, ${data.failed} no longer exist` : ''}.`, true);
          }, 'Sent.');
          setTimeout(loadSend, 1500);
        },
      }, 'Send push')),
      pmsg,
      b.list.length ? h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ['When', 'Title', 'Sent', 'Failed'].map((t) => h('th', {}, t)))),
        h('tbody', {}, b.list.map((x) => h('tr', {},
          h('td', {}, when(x.created_at)), h('td', {}, x.title_nl),
          h('td', { class: 'num' }, x.started_at ? x.sent : 'not sent'), h('td', { class: 'num' }, x.failed)))))) : null),
    section('Coins for everyone',
      h('p', { class: 'muted small' }, 'For example after an outage or on a holiday. Players see it as a gift from Troefcall with your message. Once a day at most.'),
      h('div', { class: 'grid' }, field('Coins each', coins), field('Who', days)),
      field('Message (players see this)', gmsgText),
      h('div', { class: 'actions' }, h('button', {
        class: 'primary',
        onclick: async (e) => {
          if (!confirm(`Give ${coins.value} coins to every ${days.value ? `player seen in the last ${days.value} days` : 'account'}?`)) return;
          await attempt(e.target, gmsg, async () => {
            const n = await rpc('admin_gift_all', { p_coins: Number(coins.value), p_message: gmsgText.value, p_days: days.value ? Number(days.value) : null });
            say(gmsg, `Given to ${n} players.`, true);
          }, 'Given.');
        },
      }, 'Give coins')),
      gmsg),
  );
}

// ── Stats ───────────────────────────────────────────────────────────────────

let statsDays = 30;
for (const b of document.querySelectorAll('[data-days]')) {
  b.addEventListener('click', () => {
    statsDays = Number(b.dataset.days);
    for (const o of document.querySelectorAll('[data-days]')) o.classList.toggle('on', o === b);
    loadStats();
  });
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  for (const k of kids) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

/** One measure per day as columns, with hover values and a table view. */
function columnChart(title, series, key) {
  const W = 640, H = 150, padL = 32, padB = 22, padT = 8;
  const vals = series.map((d) => d[key]);
  const max = Math.max(1, ...vals);
  // Two gridlines (half and top) on whole numbers: steps of 1, 2, 5, 10, 20…
  const half = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]
    .find((st) => st * 2 >= max) || Math.ceil(max / 2);
  const nice = half * 2;
  const slot = (W - padL) / series.length;
  const bw = Math.min(24, Math.max(2, slot - 2));
  const y = (v) => padT + (H - padT - padB) * (1 - v / nice);
  const tip = h('div', { class: 'tip', hidden: true });
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${title}, per day` });
  for (const g of [0, nice / 2, nice]) {
    chart.append(svg('line', { x1: padL, x2: W, y1: y(g), y2: y(g), class: 'grid-line' }),
      svg('text', { x: padL - 6, y: y(g) + 4, class: 'axis', 'text-anchor': 'end' }, g));
  }
  series.forEach((d, i) => {
    const v = d[key];
    const x = padL + i * slot + (slot - bw) / 2;
    const top = y(v), base = y(0);
    const hgt = Math.max(0, base - top);
    if (hgt > 0) {
      const r = Math.min(4, bw / 2, hgt);
      chart.append(svg('path', {
        class: 'bar',
        d: `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${base}Z`,
      }));
    }
    const hit = svg('rect', { x: padL + i * slot, y: padT, width: slot, height: H - padT - padB, class: 'hit' });
    hit.addEventListener('mouseenter', () => {
      tip.textContent = `${day(d.day)}: ${v}`;
      tip.hidden = false;
      tip.style.left = `${((padL + i * slot + slot / 2) / W) * 100}%`;
    });
    hit.addEventListener('mouseleave', () => { tip.hidden = true; });
    chart.append(hit);
    const last = series.length - 1;
    const every = series.length > 45 ? 14 : 7;
    const weekly = series.length > 20 && i % every === 0 && last - i >= every / 2 + 1;
    if (i === 0 || i === last || (weekly && i > 0)) {
      chart.append(svg('text', { x: padL + i * slot + slot / 2, y: H - 6, class: 'axis', 'text-anchor': 'middle' },
        new Date(d.day).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })));
    }
  });
  const total = vals.reduce((a, b) => a + b, 0);
  const table = h('details', { class: 'table-view' }, h('summary', {}, 'Table'),
    h('table', {}, h('tbody', {}, series.map((d) => h('tr', {}, h('td', {}, day(d.day)), h('td', { class: 'num' }, d[key]))))));
  return h('div', { class: 'card chart-card' },
    h('div', { class: 'row' }, h('h3', {}, title), h('span', { class: 'spacer' }), h('span', { class: 'muted small' }, `total ${total} · last day ${vals[vals.length - 1]}`)),
    h('div', { class: 'chart-wrap' }, chart, tip), table);
}

async function loadStats() {
  const box = $('stats-body');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let s;
  try {
    s = await rpc('admin_stats', { p_days: statsDays });
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  const t = s.totals, r = s.retention;
  const pctText = (n, base) => (base ? `${Math.round((100 * n) / base)}%` : '–');
  box.replaceChildren(
    h('div', { class: 'grid tiles' },
      stat('Accounts', t.accounts), stat('Active 7 days', t.active_7d), stat('Active 30 days', t.active_30d),
      stat('Plus subscribers', t.plus), stat('Kids accounts', t.kids), stat('Phones with push', t.push_phones),
      stat('Coins in wallets', t.coins_in_wallets),
      stat('Back next day', `${pctText(r.d1, r.d1_base)} of ${r.d1_base}`),
      stat('Back after 7 days', `${pctText(r.d7, r.d7_base)} of ${r.d7_base}`)),
    columnChart('Phones that opened the app', s.series, 'devices'),
    columnChart('New accounts', s.series, 'new_accounts'),
    columnChart('Online games started', s.series, 'online_games'),
    columnChart('Ranked games', s.series, 'ranked_games'),
    columnChart('Purchases (real money)', s.series, 'purchases'),
    columnChart('Player reports', s.series, 'reports'),
    h('div', { class: 'card' }, h('h3', {}, `Purchases by product (${s.days} days)`),
      s.products.length ? h('table', {}, h('tbody', {}, s.products.map((p) => h('tr', {}, h('td', {}, p.product), h('td', { class: 'num' }, p.count)))))
        : h('p', { class: 'muted' }, 'None.')),
    h('div', { class: 'card' }, h('h3', {}, 'What players did (last 7 days)'),
      h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Event'), h('th', { class: 'num' }, 'Times'), h('th', { class: 'num' }, 'Phones'))),
        h('tbody', {}, s.events.map((e) => h('tr', {}, h('td', {}, e.name), h('td', { class: 'num' }, e.count), h('td', { class: 'num' }, e.devices))))))),
    h('p', { class: 'muted small' }, 'Phones are counted by the app\'s random install code (usage data is not linked to accounts). "Back next day" counts phones first seen in this period.'),
  );
}

window.LIVE_TABS = {
  help: loadHelp, settings: loadSettings, events: loadEvents, send: loadSend, stats: loadStats,
  reports: refreshHelpCount,
};
