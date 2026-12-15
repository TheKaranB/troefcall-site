// Troefcall admin page. Every power lives in the database (admin_* functions
// check admin + two-factor); this page only shows and asks.
// Player text (names, notes, chat) is always put in the page as text, never
// as HTML: see h().
'use strict';

const SUPABASE_URL = 'https://sjvqehpqdhetocuhhehk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnFlaHBxZGhldG9jdWhoZWhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEyOTA5NTQsImV4cCI6MjEwNjg2Njk1NH0.GQJEtmmEjSs7qUFzMiqDhFSoUYEb_rC7RWf2b2xomeY';

// Came back from a "forgot password" email: after the code step, ask for a
// new password (read before Supabase cleans up the address).
let RECOVERY = /type=recovery/.test(location.hash);

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: window.sessionStorage, // closing the tab signs you out
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true, // the "forgot password" link comes back here
  },
});

// ── Small helpers ───────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

/** h('div', {class: 'x', onclick: fn}, 'text', child) — strings become text. */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const when = (iso) => iso
  ? new Date(iso).toLocaleString('nl-NL', {
      timeZone: 'Europe/Amsterdam', dateStyle: 'short', timeStyle: 'short' })
  : '–';
const day = (iso) => iso
  ? new Date(iso).toLocaleDateString('nl-NL', { timeZone: 'Europe/Amsterdam' })
  : '–';

const REASONS = { cheating: 'Cheating', behaviour: 'Behaviour', name: 'Name', chat: 'Chat message', other: 'Other' };
const MEASURES = {
  warning: 'Warning', mute: 'Chat off', no_ranked: 'No ranked', suspend: 'Suspended',
  ban: 'Banned', lift: 'Lifted', reset_name: 'Name reset',
};
const OUTCOMES = {
  ...MEASURES, no_action: 'No action', message_hidden: 'Message hidden',
  message_shown: 'Message shown again',
};
const LOG_ACTIONS = {
  ...MEASURES, coins: 'Coins', hide_message: 'Hid message', show_message: 'Showed message',
  close_reports: 'Closed reports',
};
const ERRORS = {
  reason_required: 'Write a reason (at least 5 characters).',
  owner_only: 'Only the owner can do this (you are a moderator).',
  nothing_to_lift: 'There is no running measure to lift.',
  bad_amount: 'Amount must be between -10000 and 10000, and not 0.',
  no_player: 'That player no longer exists.',
  no_message: 'That message no longer exists (deleted by the sender or expired).',
  bad_days: 'Pick a valid number of days.',
};

const chip = (cls, text) => h('span', { class: `chip ${cls}` }, text);
const measureChips = (list) => (list || []).map((k) => chip(k, MEASURES[k] || k));

function errText(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  for (const [code, text] of Object.entries(ERRORS)) if (m.includes(code)) return text;
  return m;
}

function say(el, text, ok = false) {
  el.textContent = text || '';
  el.className = 'msg ' + (text ? (ok ? 'ok' : 'err') : '');
}

async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args || {});
  if (error) {
    if (/not_admin|needs_2fa|JWT/i.test(error.message)) {
      route();
    }
    throw error;
  }
  return data;
}

// ── Views and sign-in ───────────────────────────────────────────────────────

const INSIDE = ['reports', 'help', 'players', 'settings', 'events', 'send', 'stats', 'log', 'account'];
const VIEWS = ['login', 'newpass', '2fa', 'denied', ...INSIDE];
function show(view) {
  for (const v of VIEWS) $('view-' + v).hidden = v !== view;
  const inside = INSIDE.includes(view);
  $('tabs').hidden = !inside;
  $('sign-out').hidden = view === 'login';
  for (const b of document.querySelectorAll('#tabs button')) {
    b.classList.toggle('on', b.dataset.tab === view);
  }
}

let factorId = null;

async function route() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return show('login');

  let me;
  try {
    const { data, error } = await sb.rpc('admin_me');
    if (error) throw error;
    me = data;
  } catch (e) {
    await sb.auth.signOut();
    say($('login-msg'), errText(e));
    return show('login');
  }
  if (!me.admin) {
    $('denied-email').textContent = session.user.email;
    $('denied-email2').textContent = session.user.email;
    return show('denied');
  }
  if (me.aal !== 'aal2') return startTwoFactor();
  if (RECOVERY) return show('newpass');
  // Moderators don't see the owner's tabs (the database refuses anyway).
  window.ADMIN_ROLE = me.role || 'owner';
  for (const t of ['settings', 'events', 'send']) {
    const b = document.querySelector(`#tabs [data-tab="${t}"]`);
    if (b) b.hidden = window.ADMIN_ROLE !== 'owner';
  }
  if (window.ADMIN_ROLE !== 'owner' && ['settings', 'events', 'send'].includes(currentTab)) currentTab = 'reports';
  openTab(currentTab);
}

async function startTwoFactor() {
  show('2fa');
  say($('code-msg'), '');
  $('code-form').reset();
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) return say($('code-msg'), errText(error));
  const verified = (data.totp || []).find((f) => f.status === 'verified');
  if (verified) {
    factorId = verified.id;
    $('enroll').hidden = true;
  } else {
    // Clear half-finished set-ups, then start a fresh one.
    for (const f of data.all || []) {
      if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
    }
    const res = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Troefcall admin' });
    if (res.error) return say($('code-msg'), errText(res.error));
    factorId = res.data.id;
    $('qr').src = res.data.totp.qr_code;
    $('secret').textContent = res.data.totp.secret;
    $('enroll').hidden = false;
  }
  $('code-form').code.focus();
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  say($('login-msg'), '');
  const { error } = await sb.auth.signInWithPassword({
    email: f.email.value.trim(), password: f.password.value });
  if (error) return say($('login-msg'), errText(error));
  f.reset();
  route();
});

$('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  say($('login-msg'), '');
  const { data, error } = await sb.auth.signUp({
    email: f.email.value.trim(), password: f.password.value });
  if (error) return say($('login-msg'), errText(error));
  f.reset();
  if (!data.session) {
    return say($('login-msg'), 'Login created. Confirm your email, then sign in.', true);
  }
  route();
});

$('code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = e.target.code.value.trim();
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return say($('code-msg'), 'That code is not right. Try the newest one.');
  route();
});

$('forgot').addEventListener('click', async () => {
  const email = $('login-form').email.value.trim();
  if (!email) return say($('login-msg'), 'Type your email above first.');
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname });
  say($('login-msg'), error ? errText(error)
    : 'If that is an admin login, an email with a link is on its way. The link brings you back here.', !error);
});

$('newpass-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.updateUser({ password: e.target.password.value });
  if (error) return say($('newpass-msg'), errText(error));
  RECOVERY = false;
  e.target.reset();
  openTab(currentTab);
});

$('sign-out').addEventListener('click', async () => {
  await sb.auth.signOut();
  show('login');
});
$('denied-retry').addEventListener('click', route);

let currentTab = 'reports';
for (const b of document.querySelectorAll('#tabs button')) {
  b.addEventListener('click', () => openTab(b.dataset.tab));
}

function openTab(tab) {
  currentTab = tab;
  show(tab);
  if (tab === 'reports') loadReports();
  if (tab === 'log') loadLog(true);
  if (tab === 'players') {
    refreshOpenCount();
    $('search-form').q.focus();
  }
  // The other tabs live in admin-live.js.
  if (window.LIVE_TABS && window.LIVE_TABS[tab]) window.LIVE_TABS[tab]();
}

// ── Reports ─────────────────────────────────────────────────────────────────

let reportFilter = 'open';
for (const b of document.querySelectorAll('[data-filter]')) {
  b.addEventListener('click', () => {
    reportFilter = b.dataset.filter;
    for (const o of document.querySelectorAll('[data-filter]')) o.classList.toggle('on', o === b);
    loadReports();
  });
}
$('reports-refresh').addEventListener('click', () => loadReports());

function setOpenCount(n) {
  $('open-count').textContent = n;
  $('open-count').hidden = !n;
}
async function refreshOpenCount() {
  try { setOpenCount((await rpc('admin_reports', { p_open: true, p_limit: 500 })).length); } catch (_) {}
}

async function loadReports() {
  const list = $('reports-list');
  list.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let rows;
  try {
    rows = await rpc('admin_reports', { p_open: reportFilter === 'open', p_limit: 300 });
  } catch (e) {
    return list.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  if (reportFilter === 'open') setOpenCount(rows.length);
  if (!rows.length) {
    return list.replaceChildren(h('p', { class: 'empty' },
      reportFilter === 'open' ? 'No open reports. 🎉' : 'Nothing handled yet.'));
  }
  if (reportFilter === 'handled') return list.replaceChildren(handledTable(rows));

  // One card per reported player, in the order the server gave (cheating first).
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.reported)) groups.set(r.reported, []);
    groups.get(r.reported).push(r);
  }
  list.replaceChildren(...[...groups.values()].map(reportGroup));
}

function reportGroup(reports) {
  const first = reports[0];
  const boxes = [];
  const card = h('div', { class: 'card' },
    h('div', { class: 'player-head' },
      h('h3', {}, first.reported_name),
      measureChips(first.measures),
      h('span', { class: 'muted small' },
        `${reports.length} open report${reports.length === 1 ? '' : 's'}`),
      h('span', { class: 'spacer' }),
      h('button', { class: 'link small', onclick: () => openPlayer(first.reported) }, 'Open player')),
    reports.map((r) => {
      const box = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Include this report' });
      box.dataset.id = r.id;
      boxes.push(box);
      return reportRow(r, box);
    }),
  );
  const selected = () => boxes.filter((b) => b.checked).map((b) => Number(b.dataset.id));
  card.append(h('div', { class: 'actions' },
    h('button', { class: 'primary', onclick: () => openAct(first.reported, first.reported_name, selected()) },
      'Take a measure…'),
    h('button', {
      onclick: async (e) => {
        const ids = selected();
        if (!ids.length) return;
        e.target.disabled = true;
        try {
          await rpc('admin_close_reports', { p_ids: ids, p_outcome: 'no_action' });
          loadReports();
        } catch (err) {
          e.target.disabled = false;
          alert(errText(err));
        }
      },
    }, 'Close selected, no action'),
  ));
  return card;
}

function reportRow(r, box) {
  const body = h('div', {},
    h('div', { class: 'row' },
      chip(r.reason, REASONS[r.reason] || r.reason),
      r.ranked ? chip('', 'Ranked game') : null,
      h('span', { class: 'meta' }, when(r.at)),
    ),
    h('div', { class: 'meta' },
      'Reported by ', h('b', {}, r.reporter_name),
      ` (made ${r.reporter_reports_30d} report${r.reporter_reports_30d === 1 ? '' : 's'} in 30 days)`,
      r.reporters_30d > 1 ? ` · ${r.reporters_30d} different players reported this in 30 days` : ''),
  );
  if (r.reason === 'chat') {
    const state = r.message_gone ? 'deleted' : r.message_hidden ? 'hidden' : 'visible';
    body.append(h('blockquote', {}, r.note || ''),
      h('div', { class: 'row' },
        h('span', { class: 'meta' }, `Message is ${state} in the chat.`),
        !r.message_gone && !r.message_hidden
          ? h('button', { class: 'small', onclick: () => openHide(r) }, 'Hide message') : null,
        !r.message_gone && r.message_hidden
          ? h('button', { class: 'small', onclick: () => showMessage(r) }, 'Show again') : null));
  } else if (r.note) {
    body.append(h('blockquote', {}, r.note));
  }
  if ((r.shared_network || []).length) {
    body.append(h('div', { class: 'warn small' },
      'Same network at this table: ',
      r.shared_network.map((l) => `${l.a} + ${l.b}${l.partners ? ' (teammates)' : ''}`).join(', ')));
  }
  if (r.ranked && r.room_id && window.openReplay) {
    body.append(h('button', { class: 'small', onclick: () => window.openReplay(r.room_id, r.reported) }, 'Replay this game'));
  }
  return h('div', { class: 'report' }, box, body);
}

function handledTable(rows) {
  return h('div', { class: 'card' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Handled', 'Reason', 'About', 'By', 'Note', 'Outcome'].map((t) => h('th', {}, t)))),
    h('tbody', {}, rows.map((r) => h('tr', {},
      h('td', {}, when(r.handled_at || r.at)),
      h('td', {}, chip(r.reason, REASONS[r.reason] || r.reason)),
      h('td', {}, h('button', { class: 'link', onclick: () => openPlayer(r.reported) }, r.reported_name)),
      h('td', {}, r.reporter_name),
      h('td', { class: 'small' }, r.note || ''),
      h('td', {}, OUTCOMES[r.outcome] || r.outcome || '–'),
    ))),
  ));
}

// Hide / show a chat message.
let hideReport = null;
function openHide(r) {
  hideReport = r;
  $('hide-form').reset();
  $('hide-text').textContent = r.note || '';
  say($('hide-msg'), '');
  $('hide-dialog').showModal();
}
$('hide-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.submitter && e.submitter.value === 'cancel') return $('hide-dialog').close();
  try {
    await rpc('admin_hide_message', {
      p_msg: hideReport.message_id, p_hide: true,
      p_reason: e.target.reason.value, p_reports: [hideReport.id] });
    $('hide-dialog').close();
    loadReports();
  } catch (err) {
    say($('hide-msg'), errText(err));
  }
});
async function showMessage(r) {
  if (!confirm('Show this message in the chat again?')) return;
  try {
    await rpc('admin_hide_message', { p_msg: r.message_id, p_hide: false, p_reason: '', p_reports: [] });
    loadReports();
  } catch (err) {
    alert(errText(err));
  }
}

// ── Taking a measure ────────────────────────────────────────────────────────

let actTarget = null;
function openAct(userId, name, reportIds, preset) {
  actTarget = { userId, reportIds: reportIds || [] };
  const f = $('act-form');
  f.reset();
  if (preset) f.action.value = preset;
  $('act-name').textContent = name;
  $('act-reports').textContent = actTarget.reportIds.length
    ? `Closes ${actTarget.reportIds.length} report${actTarget.reportIds.length === 1 ? '' : 's'}.` : '';
  say($('act-msg'), '');
  syncActForm();
  $('act-dialog').showModal();
}
function syncActForm() {
  const a = $('act-form').action.value;
  $('act-days-row').hidden = !['mute', 'no_ranked', 'suspend'].includes(a);
  $('act-rule-row').hidden = a === 'lift';
  const b = $('act-submit');
  b.textContent = a === 'lift' ? 'Lift' : 'Apply';
  b.className = ['ban', 'suspend'].includes(a) ? 'danger' : 'primary';
}
$('act-form').action.addEventListener('change', syncActForm);
$('act-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.submitter && e.submitter.value === 'cancel') return $('act-dialog').close();
  const f = e.target;
  const action = f.action.value;
  if (action === 'ban' && !confirm('Ban this player from online play and chat until you lift it?')) return;
  try {
    await rpc('admin_act', {
      p_user: actTarget.userId,
      p_action: action,
      p_reason: f.reason.value,
      p_days: ['mute', 'no_ranked', 'suspend'].includes(action) ? Number(f.days.value) : null,
      p_rule: f.rule.value,
      p_reports: actTarget.reportIds,
    });
    $('act-dialog').close();
    if (currentTab === 'reports') loadReports();
    if (currentPlayer === actTarget.userId) openPlayer(actTarget.userId);
  } catch (err) {
    say($('act-msg'), errText(err));
  }
});

// ── Players ─────────────────────────────────────────────────────────────────

$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = e.target.q.value.trim();
  const list = $('players-list');
  $('player-detail').replaceChildren();
  currentPlayer = null;
  if (q.length < 2) return list.replaceChildren(h('p', { class: 'muted' }, 'Type at least 2 characters.'));
  let rows;
  try {
    rows = await rpc('admin_find_players', { p_query: q });
  } catch (err) {
    return list.replaceChildren(h('p', { class: 'msg err' }, errText(err)));
  }
  if (rows.length === 1) {
    list.replaceChildren();
    return openPlayer(rows[0].id);
  }
  list.replaceChildren(rows.length
    ? h('div', { class: 'card' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Name', 'Email', 'Level', 'Coins', 'Last seen', ''].map((t, i) =>
          h('th', { class: i === 2 || i === 3 ? 'num' : null }, t)))),
        h('tbody', {}, rows.map((p) => h('tr', { class: 'result', onclick: () => openPlayer(p.id) },
          h('td', {}, h('b', {}, p.name || '–'), ' ', p.kid ? chip('', 'Kids mode') : null),
          h('td', { class: 'small' }, p.email || '–'),
          h('td', { class: 'num' }, p.level ?? '–'),
          h('td', { class: 'num' }, p.coins ?? 0),
          h('td', { class: 'small' }, day(p.last_seen)),
          h('td', {}, measureChips(p.measures),
            p.open_reports ? chip('cheating', `${p.open_reports} open`) : null),
        )))))
    : h('p', { class: 'empty' }, 'No players found.'));
});

let currentPlayer = null;

async function openPlayer(id) {
  if (currentTab !== 'players') {
    currentTab = 'players';
    show('players');
    $('players-list').replaceChildren();
  }
  currentPlayer = id;
  const box = $('player-detail');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  let p;
  try {
    p = await rpc('admin_player', { p_user: id });
  } catch (err) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(err)));
  }
  if (!p) return box.replaceChildren(h('p', { class: 'empty' }, 'This player no longer exists.'));
  window.scrollTo({ top: 0 });

  const active = p.measures.filter((m) => m.active);
  const section = (title, content) => h('div', { class: 'card' }, h('h3', {}, title), content);
  // A heading starting with '#' is a number column (right-aligned).
  const table = (heads, rows, empty) => rows.length
    ? h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, heads.map((t) => t.startsWith('#')
          ? h('th', { class: 'num' }, t.slice(1)) : h('th', {}, t)))),
        h('tbody', {}, rows)))
    : h('p', { class: 'muted' }, empty);

  box.replaceChildren(
    h('div', { class: 'card' },
      h('div', { class: 'player-head' },
        h('h2', {}, p.name || '–'),
        measureChips(active.map((m) => m.kind)),
        p.kid ? chip('', 'Kids mode') : null,
        p.plus_until && new Date(p.plus_until) > new Date() ? chip('ok', 'Plus') : null),
      h('p', { class: 'muted small' },
        `${p.email || 'no email'} · signed in with ${p.provider || '?'} · joined ${day(p.created_at)}`
        + ` · last seen ${when(p.last_seen)}`, h('br'), 'id: ', h('code', {}, p.id)),
      h('div', { class: 'grid' },
        stat('Coins', p.coins), stat('Level', p.level), stat('Matches', `${p.total_wins} won / ${p.total_matches}`),
        stat('Items owned', p.owned), stat('Reports made (30 d)', p.reports_made_30d),
        stat('Blocked by', `${p.blocked_by} player${p.blocked_by === 1 ? '' : 's'}`)),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', onclick: () => openAct(p.id, p.name, []) }, 'Take a measure…'),
        active.length ? h('button', { onclick: () => openAct(p.id, p.name, [], 'lift') }, 'Lift measures…') : null,
        h('button', { onclick: () => openCoins(p) }, 'Give or take coins…')),
    ),
    section('Measures', table(['Measure', 'From', 'Until', 'Reason', ''],
      p.measures.map((m) => h('tr', {},
        h('td', {}, chip(m.kind, MEASURES[m.kind] || m.kind)),
        h('td', {}, when(m.at)),
        h('td', {}, m.lifted_at ? `lifted ${when(m.lifted_at)}` : m.until ? when(m.until) : 'until lifted'),
        h('td', { class: 'small' }, m.reason),
        h('td', {}, m.active ? chip('cheating', 'running') : chip('ok', 'over')))),
      'No measures.')),
    section('Reports about this player', table(['When', 'Reason', 'By', 'Note', 'Outcome'],
      p.reports_against.map((r) => h('tr', {},
        h('td', {}, when(r.at)),
        h('td', {}, chip(r.reason, REASONS[r.reason] || r.reason)),
        h('td', {}, r.reporter_name),
        h('td', { class: 'small' }, r.note || ''),
        h('td', {}, r.handled ? (OUTCOMES[r.outcome] || r.outcome || 'handled') : chip('cheating', 'open')))),
      'No reports.')),
    section('Same network in ranked (last 90 days)', h('div', {},
      h('p', { class: 'muted small' },
        `${p.ranked_games_90d} ranked game(s) logged. Players below sat at the same table from the same network.`),
      table(['Player', '#Games together', '#As teammates'],
        p.same_network.map((s) => h('tr', {},
          h('td', {}, h('button', { class: 'link', onclick: () => openPlayer(s.id) }, s.name)),
          h('td', { class: 'num' }, s.games),
          h('td', { class: 'num' + (s.as_partner ? ' warn' : '') }, s.as_partner))),
        'Nobody.'))),
    section('Purchases', table(['When', 'Product', '#Coins'],
      p.purchases.map((g) => h('tr', {},
        h('td', {}, when(g.at)), h('td', {}, g.product), h('td', { class: 'num' }, g.coins))),
      'No purchases.')),
    h('div', { id: 'player-more' }),
    section('Notices sent to the player', table(['When', 'Kind', 'Seen'],
      p.notices.map((n) => h('tr', {},
        h('td', {}, when(n.at)), h('td', {}, n.kind), h('td', {}, n.seen_at ? when(n.seen_at) : 'not yet'))),
      'None.')),
    section('Admin log for this player', logTable(p.log, false)),
  );
  // Ranked games, account tools (admin-tools.js).
  if (window.extendPlayer) window.extendPlayer(p);
}

function stat(label, value) {
  return h('div', { class: 'stat' }, h('span', { class: 'muted small' }, label), h('b', {}, value ?? '–'));
}

// Coins.
let coinsTarget = null;
function openCoins(p) {
  coinsTarget = p;
  $('coins-form').reset();
  $('coins-name').textContent = p.name;
  $('coins-now').textContent = p.coins;
  say($('coins-msg'), '');
  $('coins-dialog').showModal();
}
$('coins-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.submitter && e.submitter.value === 'cancel') return $('coins-dialog').close();
  const f = e.target;
  try {
    await rpc('admin_coins', {
      p_user: coinsTarget.id, p_delta: Number(f.amount.value),
      p_reason: f.reason.value, p_notify: f.notify.checked });
    $('coins-dialog').close();
    openPlayer(coinsTarget.id);
  } catch (err) {
    say($('coins-msg'), errText(err));
  }
});

// ── Log ─────────────────────────────────────────────────────────────────────

let logOldest = null;

function logDetail(l) {
  const d = l.detail || {};
  const bits = [];
  if (d.days) bits.push(`${d.days} days`);
  if (l.action === 'coins') bits.push(`${d.before} → ${d.after}${d.notified === false ? ' (not told)' : ''}`);
  if (d.reports && d.reports.length) bits.push(`${d.reports.length} report(s)`);
  if (d.old) bits.push(`"${d.old}" → "${d.new}"`);
  if (l.action === 'config') bits.push(`${d.key}${d.after == null ? ' removed (built in again)' : ''}`);
  if (l.action === 'gift_all') bits.push(`${d.coins} coins to ${d.players} players`);
  if (l.action === 'event' || l.action === 'event_deleted') bits.push(d.id);
  return bits.join(' · ');
}

function logTable(rows, withTarget = true) {
  if (!rows.length) return h('p', { class: 'muted' }, 'Nothing yet.');
  return h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ['When', withTarget ? 'Player' : null, 'Action', 'Reason', 'Details', withTarget ? 'By' : null]
      .filter((t) => t !== null).map((t) => h('th', {}, t)))),
    h('tbody', {}, rows.map((l) => h('tr', {},
      h('td', {}, when(l.at)),
      withTarget ? h('td', {}, l.target
        ? h('button', { class: 'link', onclick: () => openPlayer(l.target) }, l.target_name || 'player')
        : (l.target_name || '–')) : null,
      h('td', {}, LOG_ACTIONS[l.action] || l.action,
        withTarget && l.action === 'config' && window.restoreSetting
          ? h('div', {}, h('button', { class: 'link small', onclick: () => window.restoreSetting(l) }, 'Restore old value'))
          : null),
      h('td', { class: 'small' }, l.reason || ''),
      h('td', { class: 'small' }, logDetail(l)),
      withTarget ? h('td', { class: 'small' }, l.admin) : null,
    )))));
}

async function loadLog(fresh) {
  const box = $('log-list');
  if (fresh) {
    logOldest = null;
    box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  }
  let rows;
  try {
    // Filters (admin-round4.js adds the bar); none = the plain log.
    const f = window.logFilters ? window.logFilters() : null;
    rows = f
      ? await rpc('admin_log_search', { ...f, p_before: logOldest })
      : await rpc('admin_log', { p_before: logOldest, p_limit: 100 });
  } catch (err) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(err)));
  }
  if (fresh) box.replaceChildren(h('div', { class: 'card' }, logTable(rows)));
  else box.firstChild.append(logTable(rows));
  if (rows.length) logOldest = rows[rows.length - 1].id;
  $('log-more').hidden = rows.length < 100;
}
$('log-more').addEventListener('click', () => loadLog(false));

// ── Start ───────────────────────────────────────────────────────────────────

sb.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') RECOVERY = true;
  if (event === 'SIGNED_OUT') show('login');
});
route();
