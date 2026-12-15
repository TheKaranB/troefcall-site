// Troefcall admin: player tools (ranked undo, rename, objection, export,
// delete), the Account tab (authenticators, admins), filter words, test
// push, revenue and restoring a setting from the log.
// Uses helpers from admin.js and admin-live.js.
'use strict';

Object.assign(LOG_ACTIONS, {
  ranked_undo: 'Ranked undone', rename: 'Renamed', objection_on: 'Fair-play objection',
  objection_off: 'Objection removed', export: 'Data exported', delete_account: 'Account deleted',
  word_added: 'Filter word added', word_removed: 'Filter word removed', push_test: 'Test push',
  admins: 'Admins changed',
});
Object.assign(MEASURES, { rename: 'Renamed', ranked_undone: 'Ranked undone' });

const isOwner = () => window.ADMIN_ROLE !== 'moderator';
const RC_PROJECT = 'projc48b7c38';

// ── A small dialog for "why?" (and other questions) ─────────────────────────

/**
 * Asks with a form in a dialog. [build] returns the form fields; [run] gets
 * the form and does the work (throw to show an error). Resolves true when
 * done.
 */
function ask(title, build, run, { okText = 'Apply', danger = false, note } = {}) {
  return new Promise((resolve) => {
    const msg = msgLine();
    const ok = h('button', { class: danger ? 'danger' : 'primary', type: 'submit' }, okText);
    const form = h('form', {},
      h('h2', {}, title),
      note ? h('p', { class: 'muted small' }, note) : null,
      build(),
      msg,
      h('div', { class: 'row end' },
        h('button', { type: 'button', onclick: () => { dlg.close(); resolve(false); } }, 'Cancel'),
        ok));
    const dlg = h('dialog', {}, form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      ok.disabled = true;
      say(msg, '');
      try {
        await run(form);
        dlg.close();
        dlg.remove();
        resolve(true);
      } catch (err) {
        say(msg, errText(err).replace(/^bad_value: /, ''));
      } finally {
        ok.disabled = false;
      }
    });
    dlg.addEventListener('cancel', () => resolve(false));
    document.body.append(dlg);
    dlg.showModal();
  });
}

function reasonField(hint = '(the player reads this)') {
  return field('Reason', h('textarea', { name: 'reason', rows: 3, minlength: 5, maxlength: 500, required: true }), hint);
}

// ── Player page ─────────────────────────────────────────────────────────────

window.extendPlayer = async function (p) {
  const box = document.getElementById('player-more');
  if (!box) return;
  let m;
  try {
    m = await rpc('admin_player_more', { p_user: p.id });
  } catch (e) {
    return box.replaceChildren(h('p', { class: 'msg err' }, errText(e)));
  }
  if (currentPlayer !== p.id) return;
  box.replaceChildren(accountCard(p, m), rankedCard(p, m));
};

function accountCard(p, m) {
  const objection = input({ type: 'checkbox', checked: m.objection });
  objection.addEventListener('change', async () => {
    try {
      await rpc('admin_set_objection', { p_user: p.id, p_on: objection.checked });
    } catch (e) {
      objection.checked = !objection.checked;
      alert(errText(e));
    }
  });
  const s = m.sign_in || {};
  return section('Account',
    h('p', { class: 'muted small' },
      `Signs in with ${s.provider || '?'} · last sign-in ${when(s.last_sign_in_at)}`
      + (s.email_confirmed ? '' : ' · email not confirmed')),
    h('label', { class: 'check' }, objection,
      'Objected to fair-play logging (privacy policy): no network codes are kept for this player'),
    h('div', { class: 'actions' },
      h('button', { onclick: () => renamePlayer(p) }, 'Pick a new name…'),
      h('a', { class: 'button-link', href: `https://app.revenuecat.com/projects/${RC_PROJECT}/customers/${encodeURIComponent(p.id)}`,
        target: '_blank', rel: 'noopener noreferrer' }, 'Open in RevenueCat ↗'),
      isOwner() ? h('button', { onclick: (e) => exportPlayer(p, e.target) }, 'Export data (GDPR)') : null,
      isOwner() && !m.is_admin ? h('button', { class: 'danger', onclick: () => deletePlayer(p) }, 'Delete account…') : null),
  );
}

function renamePlayer(p) {
  return ask(`New name for ${p.name}`,
    () => h('div', {},
      field('New name', input({ name: 'name', minlength: 2, maxlength: 30, required: true })),
      reasonField()),
    async (f) => {
      await rpc('admin_rename', { p_user: p.id, p_name: f.name.value, p_reason: f.reason.value });
      openPlayer(p.id);
    });
}

async function exportPlayer(p, btn) {
  btn.disabled = true;
  try {
    const data = await rpc('admin_export_player', { p_user: p.id });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = h('a', {
      href: URL.createObjectURL(blob),
      download: `troefcall-data-${(p.name || 'player').replace(/[^a-z0-9]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.json`,
    });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) {
    alert(errText(e));
  } finally {
    btn.disabled = false;
  }
}

function deleteEmail(name, reason) {
  const nl = `Hallo ${name},\n\nWe hebben je Troefcall-account verwijderd.\n\nWaarom: ${reason}\n\n`
    + 'Dit besluit is genomen door een mens, volgens regel 7 van de gebruiksvoorwaarden. '
    + 'Ben je het er niet mee eens? Antwoord op deze e-mail; we kijken er binnen 14 dagen naar. '
    + 'Je kunt ook naar de rechter.\n\nGroet,\nTroefcall';
  const en = `Hello ${name},\n\nWe have deleted your Troefcall account.\n\nWhy: ${reason}\n\n`
    + 'This decision was made by a person, under rule 7 of the terms of use. '
    + 'Disagree? Reply to this email; we look at it within 14 days. You can also go to court.\n\nRegards,\nTroefcall';
  return `${nl}\n\n---\n\n${en}`;
}

function deletePlayer(p) {
  return ask(`Delete the account of ${p.name}`,
    () => h('div', {},
      h('p', {}, 'Everything is removed: progress, coins, purchases history, friends, chat, rank. '
        + 'Their RevenueCat record is removed first. This cannot be undone.'),
      field('Why', select('mode', [['request', 'The player asked for it (e.g. by email)'], ['measure', 'As a measure (terms rule 7)']], 'request')),
      reasonField('(for a measure the player gets it by email from you)'),
      field(`Type the name to confirm: ${p.name}`, input({ name: 'confirm', required: true, autocomplete: 'off' }))),
    async (f) => {
      if (f.confirm.value.trim() !== (p.name || '').trim()) throw new Error('The name does not match.');
      const { data, error } = await sb.functions.invoke('admin', { body: { action: 'forget', user_id: p.id } });
      if (error || (data && data.error && data.error !== 'not_configured')) {
        throw new Error('RevenueCat could not be cleared, nothing was deleted. Try again later.');
      }
      const res = await rpc('admin_delete_account', { p_user: p.id, p_mode: f.mode.value, p_reason: f.reason.value });
      $('player-detail').replaceChildren(h('div', { class: 'card' },
        h('h2', {}, `${res.name || 'The account'} is deleted`),
        f.mode.value === 'measure'
          ? h('div', {},
              h('p', {}, 'Send them the reason (the law asks for it). Their app can no longer show it.'),
              h('p', {}, h('a', {
                class: 'button-link',
                href: `mailto:${encodeURIComponent(res.email || '')}?subject=${encodeURIComponent('Je Troefcall-account / Your Troefcall account')}`
                  + `&body=${encodeURIComponent(deleteEmail(res.name || '', f.reason.value))}`,
              }, `Write the email to ${res.email || '(no email)'}`)))
          : h('p', { class: 'muted' }, 'If they asked by email, reply that it is done.')));
    },
    { okText: 'Delete account', danger: true });
}

function rankedCard(p, m) {
  const r = m.ranked;
  const boxes = [];
  const rows = m.games.map((g) => {
    const b = input({ type: 'checkbox', disabled: g.voided, 'aria-label': 'Select game' });
    b.dataset.id = g.id;
    if (!g.voided) boxes.push(b);
    return h('tr', { class: g.voided ? 'voided' : null },
      h('td', {}, b),
      h('td', {}, when(g.at)),
      h('td', {}, g.won ? 'won' : 'lost', g.left_early ? ' (left early)' : ''),
      h('td', { class: 'num' }, g.humans),
      h('td', { class: 'num' }, `${g.rp_before} → ${g.rp_after}`),
      h('td', {}, g.shared_network ? h('span', { class: 'warn small' }, 'same network') : null,
        g.voided ? chip('', 'undone') : null,
        g.room_id && window.openReplay
          ? h('button', { class: 'link small', onclick: () => window.openReplay(g.room_id, p.id) }, 'Replay') : null));
  });
  const tournament = m.tournament.filter((t) => t.prize === null);
  const undo = (season) => ask(season ? 'Reset the whole ranked season' : 'Undo the selected games',
    () => h('div', {},
      h('p', {}, season
        ? 'Rank points, wins and games of this season go back to zero; they play placement games again.'
        : `${boxes.filter((b) => b.checked).length} game(s): their rank points are taken back.`),
      h('label', { class: 'check' }, input({ type: 'checkbox', name: 'tournament', checked: tournament.length > 0 }),
        `Also take them off the weekend tournament${tournament.length ? ` (${tournament[0].points} points now)` : ''}`),
      reasonField(),
      h('p', { class: 'muted small' }, 'Tip: add the "No ranked games" measure too, so they can\'t climb back right away.')),
    async (f) => {
      await rpc('admin_undo_ranked', {
        p_user: p.id, p_reason: f.reason.value,
        p_games: season ? [] : boxes.filter((b) => b.checked).map((b) => Number(b.dataset.id)),
        p_season: season, p_tournament: f.tournament.checked, p_reports: [],
      });
      openPlayer(p.id);
    }, { okText: season ? 'Reset season' : 'Undo games', danger: season });

  return section(`Ranked, season ${m.season}`,
    r ? h('p', {}, `${r.rp} RP (peak ${r.peak_rp}), ${r.wins} won of ${r.matches}`
          + (r.placement_left ? `, ${r.placement_left} placement game(s) left` : '') + `, hidden rating ${r.mmr}.`)
      : h('p', { class: 'muted' }, 'No ranked games this season.'),
    rows.length ? h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'When'), h('th', {}, 'Result'),
        h('th', { class: 'num' }, 'Humans'), h('th', { class: 'num' }, 'RP'), h('th', {}, ''))),
      h('tbody', {}, rows))) : null,
    tournament.length ? h('p', { class: 'muted small' }, `Weekend tournament now: ${tournament[0].points} points in ${tournament[0].matches} games.`) : null,
    r || tournament.length ? h('div', { class: 'actions' },
      rows.length ? h('button', {
        onclick: () => (boxes.some((b) => b.checked) ? undo(false) : alert('Tick the games to undo first.')),
      }, 'Undo selected games…') : null,
      h('button', { class: 'danger', onclick: () => undo(true) }, 'Reset whole season…')) : null,
  );
}

// ── Account tab ─────────────────────────────────────────────────────────────

async function loadAccount() {
  const box = $('account-body');
  box.replaceChildren(h('p', { class: 'empty' }, 'Loading…'));
  const { data, error } = await sb.auth.mfa.listFactors();
  const { data: { session } } = await sb.auth.getSession();
  const factors = error ? [] : (data.totp || []).filter((f) => f.status === 'verified');
  const msg = msgLine();
  const cards = [
    section('Your authenticators',
      h('p', { class: 'muted small' }, `Signed in as ${session ? session.user.email : '?'}. Add a second authenticator (another phone, or a password manager on your laptop), so losing one phone doesn't lock you out.`),
      h('table', {}, h('tbody', {}, factors.map((f) => h('tr', {},
        h('td', {}, h('b', {}, f.friendly_name || 'Authenticator')),
        h('td', { class: 'small muted' }, `added ${when(f.created_at)}`),
        h('td', {}, factors.length > 1 ? h('button', {
          class: 'link small',
          onclick: async () => {
            if (!confirm(`Remove "${f.friendly_name}"? Its codes stop working.`)) return;
            const res = await sb.auth.mfa.unenroll({ factorId: f.id });
            if (res.error) return say(msg, errText(res.error));
            loadAccount();
          },
        }, 'Remove') : h('span', { class: 'muted small' }, 'your only one')))))),
      h('div', { class: 'actions' }, h('button', { class: 'primary', onclick: () => addAuthenticator(factors) }, 'Add an authenticator…')),
      msg,
      h('details', {}, h('summary', { class: 'small' }, 'Lost every authenticator?'),
        h('p', { class: 'small' }, 'Someone with access to the Supabase dashboard runs this in the SQL editor; then you sign in and scan a new code:'),
        h('pre', {}, h('code', {}, "DELETE FROM auth.mfa_factors\nWHERE user_id = (SELECT id FROM auth.users\n                 WHERE email = '<your admin email>');")),
        h('p', { class: 'small muted' }, 'The same steps are in docs/admin-recovery.md in the app repository.'))),
  ];
  if (isOwner()) cards.push(await adminsCard());
  box.replaceChildren(...cards);
}

function addAuthenticator(existing) {
  let factorId = null;
  return ask('Add an authenticator',
    () => {
      const name = input({ name: 'fname', required: true, maxlength: 40, value: existing.length ? 'Laptop' : 'Phone' });
      const qr = h('img', { width: 200, height: 200, alt: 'QR code', class: 'qr', hidden: true });
      const secret = h('code', {});
      const code = input({ name: 'code', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'one-time-code', disabled: true });
      const start = h('button', {
        type: 'button',
        onclick: async () => {
          if (existing.some((f) => f.friendly_name === name.value.trim())) return alert('Pick a different name.');
          const res = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: name.value.trim() });
          if (res.error) return alert(errText(res.error));
          factorId = res.data.id;
          qr.src = res.data.totp.qr_code;
          qr.hidden = false;
          secret.textContent = res.data.totp.secret;
          code.disabled = false;
          code.focus();
          start.disabled = true;
        },
      }, 'Show QR code');
      return h('div', {}, field('Name (e.g. "Laptop")', name), start, qr,
        h('p', { class: 'muted small' }, 'Key: ', secret), field('6-digit code from the new authenticator', code));
    },
    async (f) => {
      if (!factorId) throw new Error('Press "Show QR code" first.');
      const res = await sb.auth.mfa.challengeAndVerify({ factorId, code: f.code.value.trim() });
      if (res.error) throw new Error('That code is not right. Try the newest one.');
      loadAccount();
    }, { okText: 'Add' });
}

async function adminsCard() {
  let list = [];
  try { list = await rpc('admin_admins'); } catch (_) {}
  const email = input({ type: 'email', placeholder: 'their email', required: true });
  const role = select('role', [['moderator', 'Moderator (reports, Help, measures)'], ['owner', 'Owner (everything)']], 'moderator');
  const msg = msgLine();
  return section('Admins',
    h('p', { class: 'muted small' }, 'Someone new first creates a login on this page ("First time?"), then you add them here. A moderator cannot change settings, send pushes, give coins, export or delete accounts.'),
    h('table', {}, h('tbody', {}, list.map((a) => h('tr', {},
      h('td', {}, a.email, a.me ? ' (you)' : ''),
      h('td', {}, chip(a.role === 'owner' ? 'ok' : 'name', a.role)),
      h('td', {}, a.me ? null : h('button', {
        class: 'link small',
        onclick: async () => {
          if (!confirm(`Remove admin rights of ${a.email}?`)) return;
          try { await rpc('admin_remove_admin', { p_user: a.user_id }); loadAccount(); } catch (e) { say(msg, errText(e)); }
        },
      }, 'Remove')))))),
    h('div', { class: 'grid' }, field('Email', email), field('Role', role)),
    h('div', { class: 'actions' }, h('button', {
      class: 'primary',
      onclick: async (e) => {
        if (await attempt(e.target, msg, () => rpc('admin_set_admin', { p_email: email.value, p_role: role.value }), 'Added.')) loadAccount();
      },
    }, 'Add admin')),
    msg);
}

// ── Settings: filter words ──────────────────────────────────────────────────

async function wordsCard() {
  let words = [];
  try { words = await rpc('admin_words'); } catch (_) {}
  const word = input({ maxlength: 30, placeholder: 'word (letters only)' });
  const whole = input({ type: 'checkbox' });
  const msg = msgLine();
  const hits = h('div', {});
  return section('Name and chat filter: extra words',
    h('p', { class: 'muted small' }, 'Names with these words are refused, and in chat they become stars. A built-in list of common swear words always applies. "Whole word only" for short words that are also part of normal words.'),
    words.length ? h('div', { class: 'row' }, words.map((w) => h('span', { class: 'chip' }, w.word, w.whole ? ' (whole)' : '', ' ',
      h('button', {
        class: 'link small', 'aria-label': `Remove ${w.word}`,
        onclick: async () => { try { await rpc('admin_remove_word', { p_word: w.word }); loadSettings(); } catch (e) { say(msg, errText(e)); } },
      }, '×')))) : h('p', { class: 'muted small' }, 'No extra words yet.'),
    h('div', { class: 'row' }, word, h('label', { class: 'check small' }, whole, 'Whole word only'),
      h('button', {
        class: 'primary',
        onclick: async (e) => {
          let found = [];
          if (await attempt(e.target, msg, async () => {
            found = await rpc('admin_add_word', { p_word: word.value, p_whole: whole.checked });
          }, 'Added.')) {
            word.value = '';
            hits.replaceChildren(found.length
              ? h('div', {}, h('p', { class: 'warn small' }, 'These players now have a name the filter refuses (it is not changed by itself):'),
                  h('div', { class: 'row' }, found.map((pl) => h('button', { class: 'link small', onclick: () => openPlayer(pl.id) }, pl.name))))
              : h('p', { class: 'muted small' }, 'No current names contain it.'));
          }
        },
      }, 'Add word')),
    hits, msg);
}

// ── Send: test push ─────────────────────────────────────────────────────────

function testPushCard() {
  const email = input({ type: 'email', placeholder: 'the email of your player account' });
  const lang = select('lang', [['nl', 'Dutch text'], ['en', 'English text']], 'nl');
  const msg = msgLine();
  return section('Test push to one account',
    h('p', { class: 'muted small' }, 'Sends the text above to one player account only (for example your own), to check how it looks. Up to 10 an hour.'),
    h('div', { class: 'grid' }, field('Account email', email), field('Which text', lang)),
    h('div', { class: 'actions' }, h('button', {
      onclick: async (e) => {
        const body = $('send-body');
        const t = body.querySelector(lang.value === 'nl' ? '[placeholder="Titel"]' : '[placeholder="Title"]');
        const b = body.querySelector(lang.value === 'nl' ? '[placeholder="Tekst"]' : '[placeholder="Text"]');
        if (!t.value.trim() || !b.value.trim()) return say(msg, 'Fill in the title and text above first.');
        await attempt(e.target, msg, async () => {
          const { data, error } = await sb.functions.invoke('notify', {
            body: { kind: 'push_test', email: email.value.trim(), title: t.value.trim(), body: b.value.trim() } });
          if (error) {
            let detail = '';
            try { detail = (await error.context.json()).error; } catch (_) {}
            throw new Error(detail || error.message);
          }
          if (!data.phones) throw new Error('That account has no phone with notifications on.');
          say(msg, `Sent to ${data.sent} of ${data.phones} phone(s).`, true);
        }, 'Sent.');
      },
    }, 'Send test')),
    msg);
}

// ── Stats: revenue ──────────────────────────────────────────────────────────

async function revenueCard() {
  const card = section('Revenue (RevenueCat)', h('p', { class: 'muted small' }, 'Loading…'));
  const { data, error } = await sb.functions.invoke('admin', { body: { action: 'revenue' } });
  const body = card.lastChild;
  if (error || !data || data.error) {
    const why = data && data.error === 'no_permission'
      ? 'The RevenueCat key may not read figures yet. In RevenueCat: Project settings > API keys > the v2 key > tick "Charts metrics: overview read", then reload.'
      : data && data.error === 'not_configured' ? 'No RevenueCat key is set for this.' : 'RevenueCat did not answer.';
    body.replaceChildren(h('p', { class: 'muted small' }, why));
    return card;
  }
  body.replaceChildren(h('div', { class: 'grid tiles' }, data.metrics.map((m) =>
    stat(`${m.name}${m.period ? ` (${m.period})` : ''}`, m.unit === '$' ? `$${Number(m.value).toLocaleString('nl-NL')}` : Number(m.value).toLocaleString('nl-NL')))));
  return card;
}

// ── Log: restore an old setting ─────────────────────────────────────────────

window.restoreSetting = async function (l) {
  const d = l.detail || {};
  const what = d.before == null ? 'remove this setting (back to the built-in value)' : 'put back the value from before this change';
  if (!confirm(`${d.key}: ${what}?`)) return;
  try {
    await rpc('admin_set_config', { p_key: d.key, p_value: d.before ?? null });
    loadLog(true);
  } catch (e) {
    alert(errText(e));
  }
};

// ── Wire into the tabs ──────────────────────────────────────────────────────

const baseTabs = { ...window.LIVE_TABS };
window.LIVE_TABS = {
  ...baseTabs,
  account: loadAccount,
  settings: async () => {
    await baseTabs.settings();
    $('settings-body').append(await wordsCard());
  },
  send: async () => {
    await baseTabs.send();
    const first = $('send-body').firstChild;
    if (first) first.after(testPushCard());
  },
  stats: async () => {
    await baseTabs.stats();
    if (isOwner()) $('stats-body').prepend(await revenueCard());
  },
};
