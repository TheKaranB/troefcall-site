// Troefcall admin, round 4: game replays and partner stats, crashes and app
// versions, objections, give an item or Plus, families, lists and log
// filters, chat quick messages, seasons and prizes, banner previews.
// Uses helpers from admin.js, admin-live.js and admin-tools.js.
'use strict';

Object.assign(LOG_ACTIONS, {
  objection_upheld: 'Objection: measure kept', objection_lifted: 'Objection: measure lifted',
  give_item: 'Item given', give_plus: 'Plus given', family_renamed: 'Family renamed',
  family_removed: 'Removed from family', chat_preset: 'Quick message', season: 'Season end moved',
});

// ── Cards ───────────────────────────────────────────────────────────────────

const SUITS = { S: ['♠', 'black'], H: ['♥', 'red'], D: ['♦', 'red'], C: ['♣', 'black'] };
function cardEl(code, extra) {
  const suit = String(code).slice(-1).toUpperCase();
  const rank = String(code).slice(0, -1).replace(/^T$/, '10');
  const [sym, color] = SUITS[suit] || ['?', 'black'];
  return h('span', { class: `pcard ${color}${extra ? ' ' + extra : ''}` }, rank, sym);
}
const suitName = (s) => ({ S: 'Spades ♠', H: 'Hearts ♥', D: 'Diamonds ♦', C: 'Clubs ♣' })[String(s || '').toUpperCase()] || s || '?';
const RANK_ORDER = '23456789TJQKA';
function sortCards(cards) {
  return [...cards].sort((a, b) => 'SHDC'.indexOf(a.slice(-1)) - 'SHDC'.indexOf(b.slice(-1))
    || RANK_ORDER.indexOf(b.slice(0, -1).replace('10', 'T')) - RANK_ORDER.indexOf(a.slice(0, -1).replace('10', 'T')));
}

// ── 1. Replay ───────────────────────────────────────────────────────────────

window.openReplay = async function (roomId, focusUser) {
  let g;
  try {
    g = await rpc('admin_ranked_game', { p_room: roomId });
  } catch (e) {
    return alert(errText(e));
  }
  const seatName = (i) => (g.players.find((p) => p.seat === i) || {}).name || (i === undefined ? '?' : `Seat ${i + 1} (computer)`);
  const focusSeat = (g.players.find((p) => p.user_id === focusUser) || {}).seat;
  const team = (i) => (i % 2 === 0 ? 'Team A' : 'Team B');
  const body = h('div', { class: 'replay' },
    h('p', { class: 'muted small' }, `Ranked game of ${when(g.created_at)}. Teams: seats 1 + 3 against 2 + 4.`),
    h('table', {}, h('tbody', {}, [0, 1, 2, 3].map((i) => {
      const p = g.players.find((x) => x.seat === i);
      return h('tr', { class: i === focusSeat ? 'focus' : null },
        h('td', {}, `Seat ${i + 1}`), h('td', {}, team(i)),
        h('td', {}, p ? h('button', { class: 'link', onclick: () => { dlg.close(); openPlayer(p.user_id); } }, p.name) : 'computer'),
        h('td', {}, p && p.won != null ? (p.won ? 'won' : 'lost') : ''),
        h('td', { class: 'num' }, p && p.rp != null ? `${p.rp > 0 ? '+' : ''}${p.rp} RP` : ''));
    }))),
    g.shared_network.length ? h('p', { class: 'warn small' }, 'Same network: ',
      g.shared_network.map((l) => `${l.a} + ${l.b}${l.partners ? ' (teammates!)' : ''}`).join(', ')) : null,
    g.deals.length ? null : h('p', { class: 'muted' }, 'No recorded deals (games before this feature, or older than 90 days, have none).'),
    ...g.deals.map((d) => dealView(d, seatName, focusSeat)));
  const dlg = h('dialog', { class: 'wide' },
    h('div', { class: 'row' }, h('h2', {}, 'Game replay'), h('span', { class: 'spacer' }),
      h('button', { onclick: () => { dlg.close(); dlg.remove(); } }, 'Close')),
    body);
  document.body.append(dlg);
  dlg.showModal();
};

function dealView(d, seatName, focusSeat) {
  const r = d.result || {};
  const winnerTeam = r.winner ?? r.team;
  return h('details', { class: 'deal', open: true },
    h('summary', {}, h('b', {}, `Deal ${d.deal}`), ` · trump ${suitName(d.trump)} · called by ${seatName(d.caller)}`,
      r.reason ? ` · ${r.reason}` : '', winnerTeam != null ? ` · won by ${winnerTeam === 0 ? 'Team A' : 'Team B'}` : '',
      r.points ? ` (${r.points} pt)` : ''),
    h('div', { class: 'hands' }, (d.hands || []).map((cards, i) =>
      h('div', { class: `hand${i === focusSeat ? ' focus' : ''}` },
        h('div', { class: 'small' }, h('b', {}, seatName(i)), i === d.caller ? ' (called trump)' : ''),
        h('div', {}, sortCards(cards || []).map((c) => cardEl(c, String(c).slice(-1) === String(d.trump).toUpperCase() ? 'trump' : '')))))),
    h('div', { class: 'scroll' }, h('table', { class: 'tricks' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), [0, 1, 2, 3].map((i) => h('th', { class: i === focusSeat ? 'focus' : null }, seatName(i))), h('th', {}, 'Won by'))),
      h('tbody', {}, (d.tricks || []).sort((a, b) => a.n - b.n).map((t) => {
        const bySeat = {};
        (t.cards || []).forEach((x, order) => { bySeat[x.s] = { c: x.c, order }; });
        return h('tr', {},
          h('td', {}, t.n),
          [0, 1, 2, 3].map((i) => h('td', { class: i === focusSeat ? 'focus' : null },
            bySeat[i] ? [cardEl(bySeat[i].c, i === t.winner ? 'won' : ''), bySeat[i].order === 0 ? h('span', { class: 'muted small' }, ' led') : null] : '')),
          h('td', {}, seatName(t.winner)));
      })))));
}

// ── Player page additions ───────────────────────────────────────────────────

const baseExtend = window.extendPlayer;
window.extendPlayer = async function (p) {
  await baseExtend(p);
  const box = document.getElementById('player-more');
  if (!box || currentPlayer !== p.id) return;
  const [ps, more] = await Promise.all([
    rpc('admin_partner_stats', { p_user: p.id }).catch(() => null),
    rpc('admin_player_more', { p_user: p.id }).catch(() => null),
  ]);
  if (currentPlayer !== p.id) return;
  if (ps) box.append(partnersCard(ps));
  if (more && more.families.length) {
    box.append(section('Families', h('div', { class: 'row' }, more.families.map((f) =>
      h('button', { class: 'link', onclick: () => openFamily(f.id) }, f.name)))));
  }
  if (isOwner() && more) box.append(giftsCard(p, more));
  box.append(h('div', { class: 'actions' }, h('button', { class: 'link small', onclick: () => logForPlayer(p) }, 'Full admin log for this player →')));
};

function partnersCard(ps) {
  const pct = (w, g) => (g ? Math.round((100 * w) / g) : null);
  const rows = ps.partners.map((x) => {
    const together = pct(x.wins, x.games);
    const apart = pct(x.others_wins, x.others_games);
    const odd = x.games >= 5 && together != null && apart != null && together - apart >= 25;
    return h('tr', { class: odd ? 'flag' : null },
      h('td', {}, h('button', { class: 'link', onclick: () => openPlayer(x.id) }, x.name)),
      h('td', { class: 'num' }, x.games),
      h('td', { class: 'num' }, together == null ? '–' : `${together}%`),
      h('td', { class: 'num' }, apart == null ? '–' : `${apart}% (${x.others_games})`),
      h('td', { class: 'num' }, x.same_network ? h('span', { class: 'warn' }, x.same_network) : 0),
      h('td', {}, odd ? h('span', { class: 'warn small' }, 'wins much more together') : ''));
  });
  return section('Ranked partners (90 days)',
    h('p', { class: 'muted small' }, `${ps.games} ranked games, ${ps.wins} won. A big jump in wins with one partner, together with "same network", is a reason to look at the replays. It is not proof by itself.`),
    rows.length ? h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Partner'), h('th', { class: 'num' }, 'Games together'), h('th', { class: 'num' }, 'Won together'),
        h('th', { class: 'num' }, 'Won with others'), h('th', { class: 'num' }, 'Same network'), h('th', {}, ''))),
      h('tbody', {}, rows))) : h('p', { class: 'muted' }, 'No ranked partners yet.'));
}

let itemsCache = null;
async function shopItems() {
  if (!itemsCache) itemsCache = (await rpc('admin_get_config')).items.map((i) => i.item);
  return itemsCache;
}

function giftsCard(p, more) {
  const gift = more.plus_gift_until && new Date(more.plus_gift_until) > new Date();
  return section('Give',
    h('p', { class: 'muted small' }, 'For compensation, a giveaway or a tester. The player sees it as a gift from Troefcall.'
      + (gift ? ` Given Plus runs until ${when(more.plus_gift_until)}.` : '')),
    h('div', { class: 'actions' },
      h('button', {
        onclick: async () => {
          const items = await shopItems();
          ask(`Give an item to ${p.name}`,
            () => h('div', {}, field('Item', select('item', items.map((i) => [i, itemLabel(i)]), items[0])),
              field('Message', input({ name: 'msg', maxlength: 120, required: true, placeholder: 'e.g. Sorry voor de storing!' }), '(the player reads this)')),
            async (f) => { await rpc('admin_give_item', { p_user: p.id, p_item: f.item.value, p_message: f.msg.value }); openPlayer(p.id); },
            { okText: 'Give' });
        },
      }, 'Give an item…'),
      h('button', {
        onclick: () => ask(`Give Plus to ${p.name}`,
          () => h('div', {}, field('How long', select('days', [[7, '1 week'], [30, '1 month'], [90, '3 months'], [365, '1 year']], 30)),
            field('Message', input({ name: 'msg', maxlength: 200, required: true, placeholder: 'e.g. Bedankt voor het testen!' }), '(the player reads this)'),
            h('p', { class: 'muted small' }, 'Free, nothing is charged. It ends by itself and is separate from a bought subscription.')),
          async (f) => { await rpc('admin_give_plus', { p_user: p.id, p_days: Number(f.days.value), p_message: f.msg.value }); openPlayer(p.id); },
          { okText: 'Give Plus' }),
      }, 'Give Plus…'),
      gift ? h('button', {
        class: 'link small',
        onclick: async () => {
          if (!confirm('End the given Plus now?')) return;
          try { await rpc('admin_end_plus_gift', { p_user: p.id }); openPlayer(p.id); } catch (e) { alert(errText(e)); }
        },
      }, 'End given Plus') : null));
}

// ── 4. Objections (Help tab) ────────────────────────────────────────────────

const baseHelp = window.LIVE_TABS.help;
window.LIVE_TABS.help = async () => {
  await baseHelp();
  // Add objection controls to each open message card that came from a player.
  let rows;
  try { rows = await rpc('admin_feedback', { p_open: !document.querySelector('[data-help="handled"].on'), p_limit: 200 }); } catch (_) { return; }
  const cards = [...$('help-list').querySelectorAll(':scope > .card')];
  rows.forEach((f, i) => { if (cards[i] && f.user_id) cards[i].append(objectionBox(f)); });
};

function objectionBox(f) {
  if (f.objection_outcome) {
    return h('p', { class: 'small' }, chip(f.objection_outcome === 'lifted' ? 'ok' : 'name',
      f.objection_outcome === 'lifted' ? 'Objection: measure lifted' : 'Objection: measure kept'));
  }
  if (!f.objection) {
    return h('div', { class: 'actions' }, h('button', {
      class: 'small',
      onclick: async () => {
        const p = await rpc('admin_player', { p_user: f.user_id });
        const running = (p ? p.measures : []).filter((m) => m.active);
        ask('This is an objection',
          () => h('div', {},
            h('p', {}, 'The player disagrees with a decision. You have 14 days from their message to decide, with reasons.'),
            field('Against which measure', select('sanction',
              [['', running.length ? 'Not sure / all running measures' : 'Another decision (no running measure)'],
                ...running.map((m) => [m.id, `${MEASURES[m.kind] || m.kind} since ${day(m.at)}: ${m.reason}`])], ''))),
          async (form) => {
            await rpc('admin_mark_objection', { p_id: f.id, p_on: true, p_sanction: form.sanction.value ? Number(form.sanction.value) : null });
            window.LIVE_TABS.help();
          }, { okText: 'Mark as objection' });
      },
    }, 'Mark as objection…'));
  }
  const left = Math.ceil((new Date(f.due) - Date.now()) / 864e5);
  const decide = (outcome) => ask(outcome === 'lifted' ? 'Lift the measure' : 'Keep the measure',
    () => h('div', {},
      h('p', {}, outcome === 'lifted'
        ? 'The measure ends now. The player gets your explanation in the app.'
        : 'The measure stays. The player gets your explanation in the app; explain what you looked at and why.'),
      field('Your decision, with reasons', h('textarea', { name: 'answer', rows: 4, minlength: 5, maxlength: 1000, required: true }))),
    async (form) => {
      await rpc('admin_decide_objection', { p_id: f.id, p_outcome: outcome, p_answer: form.answer.value });
      window.LIVE_TABS.help();
    }, { okText: outcome === 'lifted' ? 'Lift and answer' : 'Keep and answer', danger: false });
  return h('div', { class: 'objection' },
    h('p', {}, chip('cheating', 'Objection'), ' ',
      h('b', { class: left <= 3 ? 'warn' : null }, left >= 0 ? `${left} day(s) left to decide` : `${-left} day(s) late`),
      ` (by ${day(f.due)})`),
    h('div', { class: 'actions' },
      h('button', { onclick: () => decide('upheld') }, 'Keep the measure…'),
      h('button', { class: 'primary', onclick: () => decide('lifted') }, 'Lift the measure…'),
      h('button', { class: 'link small', onclick: () => openPlayer(f.user_id) }, 'Open player'),
      h('button', {
        class: 'link small',
        onclick: async () => { await rpc('admin_mark_objection', { p_id: f.id, p_on: false }); window.LIVE_TABS.help(); },
      }, 'Not an objection')));
}

// ── 6. Families, 7. lists (Players tab) ─────────────────────────────────────

for (const b of document.querySelectorAll('[data-pmode]')) {
  b.addEventListener('click', () => {
    const fam = b.dataset.pmode === 'families';
    for (const o of document.querySelectorAll('[data-pmode]')) o.classList.toggle('on', o === b);
    $('family-form').hidden = !fam;
    $('search-form').hidden = fam;
    $('players-list').replaceChildren();
    $('player-detail').replaceChildren();
    $('family-list').replaceChildren();
    if (fam) loadFamilies('');
  });
}
$('family-form').addEventListener('submit', (e) => { e.preventDefault(); loadFamilies(e.target.q.value); });

async function loadFamilies(q) {
  const box = $('family-list');
  let rows;
  try { rows = await rpc('admin_find_families', { p_query: q }); } catch (e) { return box.replaceChildren(h('p', { class: 'msg err' }, errText(e))); }
  box.replaceChildren(rows.length ? h('div', { class: 'card' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Family'), h('th', {}, 'Code'), h('th', { class: 'num' }, 'Members'), h('th', {}, 'Made'))),
    h('tbody', {}, rows.map((f) => h('tr', { class: 'result', onclick: () => openFamily(f.id) },
      h('td', {}, h('b', {}, f.name), f.name_ok ? null : [' ', chip('cheating', 'name fails the filter')]),
      h('td', {}, h('code', {}, f.code)), h('td', { class: 'num' }, f.members), h('td', {}, day(f.created_at)))))))
    : h('p', { class: 'empty' }, 'No families found.'));
}

async function openFamily(id) {
  if (currentTab !== 'players') { currentTab = 'players'; show('players'); }
  let f;
  try { f = await rpc('admin_family', { p_id: id }); } catch (e) { return alert(errText(e)); }
  if (!f) return;
  const box = $('player-detail');
  $('players-list').replaceChildren();
  box.replaceChildren(section(`Family: ${f.name}`,
    h('p', { class: 'muted small' }, `Code ${f.code} · made ${day(f.created_at)} · ${f.messages_30d} chat messages in 30 days`),
    h('table', {}, h('tbody', {}, f.members.map((m) => h('tr', {},
      h('td', {}, h('button', { class: 'link', onclick: () => openPlayer(m.id) }, m.name), m.owner ? ' (made the family)' : ''),
      h('td', { class: 'small muted' }, `joined ${day(m.joined_at)}`),
      h('td', {}, h('button', {
        class: 'link small',
        onclick: () => ask(`Remove ${m.name} from ${f.name}`, () => reasonField(),
          async (form) => { await rpc('admin_remove_from_family', { p_family: f.id, p_user: m.id, p_reason: form.reason.value }); openFamily(f.id); },
          { okText: 'Remove', danger: true }),
      }, 'Remove')))))),
    h('div', { class: 'actions' }, h('button', {
      onclick: () => ask(`Rename ${f.name}`,
        () => h('div', {}, field('New name', input({ name: 'name', minlength: 2, maxlength: 30, required: true })),
          reasonField('(the person who made the family reads this)')),
        async (form) => { await rpc('admin_rename_family', { p_id: f.id, p_name: form.name.value, p_reason: form.reason.value }); openFamily(f.id); }),
    }, 'Rename family…'))));
  window.scrollTo({ top: 0 });
}

const LIST_VALUE = {
  newest: (v) => `joined ${day(new Date(v * 1000).toISOString())}`,
  reported: (v) => `${v} report(s)`, ranked: (v) => `${v} RP`, buyers: (v) => `${v} coins bought`, active: (v) => `${v} matches`,
};
for (const b of document.querySelectorAll('[data-list]')) {
  b.addEventListener('click', async () => {
    document.querySelector('[data-pmode="players"]').click();
    const kind = b.dataset.list;
    let rows;
    try { rows = await rpc('admin_list', { p_kind: kind }); } catch (e) { return $('players-list').replaceChildren(h('p', { class: 'msg err' }, errText(e))); }
    $('players-list').replaceChildren(rows.length ? h('div', { class: 'card' }, h('h3', {}, b.textContent), h('table', {},
      h('tbody', {}, rows.map((p, i) => h('tr', { class: 'result', onclick: () => openPlayer(p.id) },
        h('td', { class: 'num muted' }, i + 1), h('td', {}, h('b', {}, p.name || '–')),
        h('td', { class: 'small' }, p.email || ''), h('td', {}, LIST_VALUE[kind](p.value)),
        h('td', { class: 'small muted' }, `seen ${day(p.last_seen)}`))))))
      : h('p', { class: 'empty' }, 'Nobody yet.'));
  });
}

// ── 7. Log filters ──────────────────────────────────────────────────────────

window.logFilters = () => {
  const f = $('log-filter');
  const v = {
    p_action: f.action.value || null, p_text: f.text.value.trim() || null,
    p_from: f.from.value || null, p_to: f.to.value || null, p_target: f.target.value || null,
  };
  return Object.values(v).some((x) => x) ? v : null;
};
$('log-filter').addEventListener('submit', (e) => { e.preventDefault(); loadLog(true); });
$('log-clear').addEventListener('click', () => {
  $('log-filter').reset();
  $('log-filter').target.value = '';
  $('log-target').hidden = true;
  loadLog(true);
});
function logForPlayer(p) {
  $('log-filter').reset();
  $('log-filter').target.value = p.id;
  $('log-target').textContent = `Player: ${p.name}`;
  $('log-target').hidden = false;
  openTab('log');
}

// ── 2. Crashes and versions (Stats), versions next to the lowest version ────

async function crashesCard() {
  let rows = [];
  try { rows = await rpc('admin_crashes', { p_days: 7 }); } catch (_) {}
  return section('Crashes (last 7 days)',
    rows.length ? h('div', {}, rows.map((c) => h('details', { class: 'crash' },
      h('summary', {}, h('b', {}, `${c.count}×`), ` on ${c.devices} phone(s) · ${(c.versions || []).join(', ')} · ${(c.platforms || []).join(', ')} · last ${when(c.last)}`,
        h('div', { class: 'small' }, h('code', {}, c.error))),
      h('pre', {}, c.stack || '(no stack)'))))
      : h('p', { class: 'muted' }, 'No crashes reported. 🎉'));
}

async function versionsTable() {
  let rows = [];
  try { rows = await rpc('admin_versions'); } catch (_) {}
  const total = {};
  rows.forEach((r) => { total[r.platform] = (total[r.platform] || 0) + r.devices; });
  return rows.length ? h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Platform'), h('th', {}, 'Version'), h('th', { class: 'num' }, 'Phones (7 days)'), h('th', { class: 'num' }, 'Share'))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.platform), h('td', {}, r.version), h('td', { class: 'num' }, r.devices),
      h('td', { class: 'num' }, `${Math.round((100 * r.devices) / total[r.platform])}%`)))))
    : h('p', { class: 'muted' }, 'No app opens in the last 7 days.');
}

// ── 9. Quick messages, 10. seasons and prizes, 11. previews (Settings) ──────

async function presetsCard() {
  let list = [];
  try { list = await rpc('admin_chat_presets'); } catch (_) {}
  const msg = msgLine();
  const row = (p) => {
    const nl = input({ maxlength: 40, value: p ? p.nl : '', 'aria-label': 'Dutch' });
    const en = input({ maxlength: 40, value: p ? p.en : '', 'aria-label': 'English' });
    const pos = input({ type: 'number', min: 0, max: 999, value: p ? p.pos : 99, 'aria-label': 'Order' });
    const hidden = input({ type: 'checkbox', checked: p ? p.hidden : false });
    return h('tr', {}, h('td', {}, nl), h('td', {}, en), h('td', { class: 'num' }, pos),
      h('td', {}, h('label', { class: 'check small' }, hidden, 'hidden')),
      h('td', {}, h('button', {
        class: p ? 'small' : 'small primary',
        onclick: async (e) => {
          if (await attempt(e.target, msg, () => rpc('admin_save_preset', {
            p_code: p ? p.code : null, p_nl: nl.value, p_en: en.value, p_pos: Number(pos.value), p_hidden: hidden.checked }), 'Saved.') && !p) {
            window.LIVE_TABS.settings();
          }
        },
      }, p ? 'Save' : 'Add')));
  };
  return section('Chat quick messages',
    h('p', { class: 'muted small' }, 'The ready-made messages (the only ones in kids mode). Max 40 characters; emoji are fine. Hide instead of delete: old messages keep showing. Apps from build 27 on use this list.'),
    h('div', { class: 'scroll tall' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Dutch'), h('th', {}, 'English'), h('th', { class: 'num' }, 'Order'), h('th', {}, ''), h('th', {}, ''))),
      h('tbody', {}, list.map(row), row(null)))),
    msg);
}

async function seasonCard() {
  let seasons = [];
  try { seasons = await rpc('admin_seasons'); } catch (_) {}
  const cur = seasons.find((s) => s.running);
  const r = ((cfg.settings.ranked || {}).value) || {};
  const t = ((cfg.settings.tournament || {}).value) || {};
  const end = input({ type: 'datetime-local', value: toLocalInput(cur && cur.ends_at) });
  const months = select('months', [1, 2, 3, 4, 6].map((m) => [m, `${m} month${m > 1 ? 's' : ''}`]), r.season_months || 2);
  const TIERS = ['Brons', 'Zilver', 'Goud', 'Smaragd', 'Diamant', 'Troefmeester'];
  const BASE = [10, 20, 35, 50, 75, 100];
  const tiers = BASE.map((b, i) => input({ type: 'number', min: 0, max: 1000, placeholder: String(b), value: r.season_coins ? r.season_coins[i] : '', 'aria-label': TIERS[i] }));
  const PRIZES = [['first', '1st', 100], ['second', '2nd', 60], ['third', '3rd', 40], ['top10', '4th-10th', 20], ['played', 'Played 3+ games', 5]];
  const prizes = PRIZES.map(([k, , b]) => input({ type: 'number', min: 0, max: 1000, placeholder: String(b), value: t[k] ?? '', 'aria-label': k }));
  const m1 = msgLine(), m2 = msgLine(), m3 = msgLine();
  return h('div', {},
    section('Ranked season',
      cur ? h('p', {}, `Season ${cur.id} runs from ${when(cur.starts_at)} to ${when(cur.ends_at)} (${cur.players} players). Rewards are paid by the highest tier reached.`)
        : h('p', { class: 'muted' }, 'No running season.'),
      h('div', { class: 'grid' }, field('This season ends', end), field('Next seasons last', months)),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', onclick: async (e) => {
          if (!end.value) return say(m1, 'Pick an end date.');
          if (!confirm('Move the end of the running season?')) return;
          if (await attempt(e.target, m1, () => rpc('admin_season_end', { p_end: fromLocalInput(end.value) }))) window.LIVE_TABS.settings();
        } }, 'Save season end')), m1,
      h('h3', {}, 'Season rewards (coins)'),
      h('div', { class: 'grid seven' }, tiers.map((b, i) => field(TIERS[i], b))),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: async (e) => {
        const val = { season_months: Number(months.value) };
        if (tiers.some((b) => b.value !== '')) val.season_coins = tiers.map((b, i) => (b.value === '' ? BASE[i] : Number(b.value)));
        if (await attempt(e.target, m2, () => saveSetting('ranked', val))) window.LIVE_TABS.settings();
      } }, 'Save length and rewards')), m2),
    section('Weekend tournament prizes (coins)',
      h('div', { class: 'grid' }, prizes.map((b, i) => field(PRIZES[i][1], b))),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: async (e) => {
        const val = {};
        prizes.forEach((b, i) => { if (b.value !== '') val[PRIZES[i][0]] = Number(b.value); });
        if (await attempt(e.target, m3, () => saveSetting('tournament', Object.keys(val).length ? val : null))) window.LIVE_TABS.settings();
      } }, 'Save prizes')), m3));
}

/** A rough picture of the card in the app, updated while typing. */
function bannerPreview(kind, getText) {
  const ICON = { info: '📣', event: '🎉', warning: '⚠️', boost: '⚡', sale: '🏷️' };
  const box = h('div', { class: 'app-preview' });
  const draw = () => {
    const { text, style } = getText();
    box.replaceChildren(h('div', { class: 'phone' },
      h('div', { class: `banner ${style || kind}` }, h('span', { class: 'icon' }, ICON[style || kind] || '📣'), h('span', {}, text || '…'))));
  };
  draw();
  box.redraw = draw;
  return h('div', {}, h('div', { class: 'muted small' }, 'Preview (roughly how it looks in the app):'), box);
}

function addPreviews() {
  const body = $('settings-body');
  const cardOf = (title) => [...body.querySelectorAll('.card')].find((c) => c.querySelector('h2') && c.querySelector('h2').textContent.startsWith(title));
  const a = cardOf('Announcement');
  if (a) {
    const [nl] = a.querySelectorAll('textarea');
    const style = a.querySelector('select[name=style]');
    const pv = bannerPreview('info', () => ({ text: nl.value, style: style.value }));
    nl.addEventListener('input', () => pv.lastChild.redraw());
    style.addEventListener('change', () => pv.lastChild.redraw());
    a.querySelector('.actions').before(pv);
  }
  const b = cardOf('Coin boost');
  if (b) {
    const f = b.querySelector('select[name=factor]');
    const lbl = b.querySelectorAll('input')[2];
    const until = b.querySelector('input[name=until]');
    const pv = bannerPreview('boost', () => ({
      text: lbl.value || `${f.value}x munten met spelen, tot ${until.value ? day(fromLocalInput(until.value)) : '…'}!` }));
    [f, lbl, until].forEach((x) => x.addEventListener('input', () => pv.lastChild.redraw()));
    b.querySelector('.actions').before(pv);
  }
  const s = cardOf('Sale');
  if (s) {
    const pct = s.querySelector('input[type=number]');
    const lbl = [...s.querySelectorAll('input')].filter((x) => x.maxLength === 60)[0];
    const until = s.querySelector('input[name=until]');
    const pv = bannerPreview('sale', () => ({
      text: lbl.value || `Uitverkoop: ${pct.value}% korting in de winkel, tot ${until.value ? day(fromLocalInput(until.value)) : '…'}.` }));
    [pct, lbl, until].forEach((x) => x.addEventListener('input', () => pv.lastChild.redraw()));
    s.querySelector('.actions').before(pv);
  }
  const v = cardOf('Lowest app version');
  if (v) versionsTable().then((t) => v.querySelector('.actions').before(h('div', {}, h('div', { class: 'muted small' }, 'Versions in use:'), t)));
}

// ── Wire into the tabs ──────────────────────────────────────────────────────

const prevTabs = { ...window.LIVE_TABS };
window.LIVE_TABS = {
  ...prevTabs,
  settings: async () => {
    await prevTabs.settings();
    addPreviews();
    const body = $('settings-body');
    body.append(await presetsCard(), await seasonCard());
  },
  stats: async () => {
    await prevTabs.stats();
    const body = $('stats-body');
    const vt = await versionsTable();
    body.append(await crashesCard(), section('App versions in use', vt));
  },
};
