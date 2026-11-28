// Token Radar dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, the filters, a per-protocol detail panel with the model's own
// breakdown and the farm plan, the Live token view, and a model sandbox that re-ranks the
// board under different constants. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var DEFAULTS = { growthWeight: 0.4, maturityFloor: 0.6, chainStep: 0.03, multipleScale: 1 };
  var state = {
    q: '', category: 'all', chain: 'all', watchlistOnly: false, tab: 'pre-token',
    sort: 'implied', dir: -1, selected: null,
    sandbox: { growthWeight: 0.4, maturityFloor: 0.6, chainStep: 0.03, multipleScale: 1 }
  };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return n === null || n === undefined ? 'n/a' : n.toFixed(3) + 'x'; }

  // The model in one function, so the sandbox re-ranks with the same arithmetic main.ts used.
  function impliedOf(row, c) {
    var growth = Math.min(100, Math.max(-50, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * c.growthWeight;
    var age = row.age_days === null || row.age_days === undefined ? 365 : row.age_days;
    var maturity = c.maturityFloor + (Math.min(Math.max(age, 0), 1095) / 1095) * 0.4;
    var chainMult = 1 + Math.min(Math.max((row.chains || []).length - 1, 0), 4) * c.chainStep;
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * c.multipleScale * growthMult * maturity * chainMult));
  }
  function sandboxActive() {
    var s = state.sandbox;
    return s.growthWeight !== DEFAULTS.growthWeight || s.maturityFloor !== DEFAULTS.maturityFloor ||
      s.chainStep !== DEFAULTS.chainStep || s.multipleScale !== DEFAULTS.multipleScale;
  }
  // Rows with a sandbox value attached and re-ranked, when the sandbox has moved.
  function sandboxRows() {
    if (!sandboxActive()) return null;
    var list = DATA.rows.map(function (r) {
      return { row: r, value: impliedOf(r, state.sandbox) };
    });
    list.sort(function (a, b) { return b.value - a.value || (a.row.slug < b.row.slug ? -1 : 1); });
    var rankOf = {};
    list.forEach(function (x, i) { rankOf[x.row.slug] = i + 1; });
    return { rankOf: rankOf, valueOf: (function () {
      var m = {};
      list.forEach(function (x) { m[x.row.slug] = x.value; });
      return m;
    })() };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watchlist') === '1') state.watchlistOnly = true;
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('sort')) state.sort = params.get('sort');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var sb = sandboxRows();
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.category_multiple; bv = b.category_multiple; }
      else if (sb) { av = sb.valueOf[a.slug]; bv = sb.valueOf[b.slug]; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version })),
        el('span', null, 'Floor ', el('b', { text: '$' + Math.round(DATA.floor_usd / 1e6) + 'M TVL' }))
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', null,
          'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) +
          'M of TVL and no token on record. The early radar adds ', el('b', { text: String(DATA.early_size) }),
          ' pre-token protocols below that floor, by TVL. Implied value is the model\u2019s claim, not a promise and not a price.')
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var wl = el('input', { type: 'checkbox', id: 'watchlist', checked: state.watchlistOnly ? 'checked' : null, 'aria-label': 'Watchlist only' });
    wl.addEventListener('change', function () { state.watchlistOnly = wl.checked; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var shown = state.tab === 'pre-token' ? filteredRows().length : DATA.live.length;
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('label', { class: 'check', for: 'watchlist' }, wl, 'Watchlist only'),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count' }, el('b', { text: String(shown) }), state.tab === 'pre-token' ? ' rows shown' : ' live-token protocols')
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } writeHash(); render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25bc' : ' \u25b2' }) : null
      )
    );
  }

  function boardTable() {
    var sb = sandboxRows();
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; writeHash(); render(); } })
      ));
    }
    var max = sb ? list[0] ? sb.valueOf[list[0].slug] : 1 : (list[0] ? list[0].implied_value_usd : 1);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var shownRank = sb ? sb.rankOf[r.slug] : r.rank;
      var shownValue = sb ? sb.valueOf[r.slug] : r.implied_value_usd;
      var delta = sb ? r.rank - shownRank : 0;
      var rankCell = sb
        ? el('td', { class: 'num' }, String(shownRank), delta !== 0 ? el('span', { class: delta > 0 ? 'delta-up' : 'delta-down', text: delta > 0 ? ' +' + delta : ' ' + delta }) : null)
        : el('td', { class: 'num', text: String(r.rank) });
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        rankCell,
        el('td', null, el('div', { class: 'name' },
          el('div', null, el('b', { text: r.name }), r.watchlist ? el('span', { class: 'badge', text: 'WATCHLIST' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.category_multiple) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((shownValue / (max || 1)) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(shownValue) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: sb ? 'Sandbox re-ranking: the board re-sorted under your constants. Select a row for its model and farm plan.' : 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Cat. multiple'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var learned = DATA.learned;
    var multRows = learned.by_category.slice().sort(function (a, b) { return b.sample - a.sample || (a.category < b.category ? -1 : 1); });
    var slider = function (key, label, min, max, step, fmt) {
      var input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(state.sandbox[key]), 'aria-label': label });
      var val = el('b', { text: fmt(state.sandbox[key]) });
      input.addEventListener('input', function () { state.sandbox[key] = parseFloat(input.value); val.textContent = fmt(state.sandbox[key]); render(); });
      return el('div', { class: 'slider' }, el('label', null, el('span', { text: label }), val), input);
    };
    var reset = el('button', { class: 'button', type: 'button', text: 'Reset constants', onclick: function () { state.sandbox = { growthWeight: 0.4, maturityFloor: 0.6, chainStep: 0.03, multipleScale: 1 }; render(); } });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every protocol. The category multiple is learned from this snapshot, not chosen by hand: the median market-cap-to-TVL ratio of the token-bearing protocols in the category. A category with fewer than ' + m.min_category_sample + ' such protocols, or none at all, uses the median over all ' + learned.global_sample + ' of them (' + fmtMult(learned.global_multiple) + '). Ratios of zero are left out: a token that records no market cap teaches nothing.' }),
      el('div', { class: 'formula', text: 'implied = round( tvl_usd x multiple(category) x (1 + clamp(change_7d, -50, 100) / 100 x 0.4) x (0.6 + min(age_days, 1095) / 1095 x 0.4) x (1 + min(chains - 1, 4) x 0.03) )' }),
      el('div', { class: 'kv' },
        el('div', null, el('span', { text: 'Growth weight' }), el('b', { text: String(m.growth_weight) })),
        el('div', null, el('span', { text: 'Growth clamp' }), el('b', { text: m.growth_floor + '% to +' + m.growth_cap + '%' })),
        el('div', null, el('span', { text: 'Maturity floor / range' }), el('b', { text: m.maturity_floor + ' / +' + m.maturity_range })),
        el('div', null, el('span', { text: 'Maturity window' }), el('b', { text: m.maturity_days + ' days' })),
        el('div', null, el('span', { text: 'Unknown age' }), el('b', { text: m.unknown_age_days + ' days' })),
        el('div', null, el('span', { text: 'Per extra chain' }), el('b', { text: '+' + (m.chain_step * 100) + '% (max ' + m.chain_max_extra + ')' }))
      ),
      el('h3', { text: 'Category multiples learned from the snapshot' }),
      el('div', { class: 'mult-table' },
        el('table', null,
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Sample' }), el('th', { scope: 'col', text: 'Multiple' }), el('th', { scope: 'col', text: 'Basis' }))),
          el('tbody', null, multRows.map(function (x) {
            return el('tr', null,
              el('td', { text: x.category === '' ? '(no category)' : x.category }),
              el('td', { class: 'num', text: String(x.sample) }),
              el('td', { class: 'num', text: fmtMult(x.multiple) }),
              el('td', { class: 'sub', text: x.fallback ? 'global median' : 'category median' })
            );
          }))
        )
      ),
      el('h3', { text: 'Model sandbox — change a constant, watch the board re-rank' }),
      el('div', { class: 'sandbox' },
        slider('growthWeight', 'Growth weight', 0, 0.8, 0.05, function (v) { return v.toFixed(2); }),
        slider('maturityFloor', 'Maturity floor', 0.4, 0.9, 0.05, function (v) { return v.toFixed(2); }),
        slider('chainStep', 'Per extra chain', 0, 0.06, 0.005, function (v) { return '+' + (v * 100).toFixed(1) + '%'; }),
        slider('multipleScale', 'Multiple scale', 0.5, 2, 0.1, function (v) { return v.toFixed(1) + 'x'; }),
        el('div', { class: 'sandbox-note' }, el('span', { class: 'sub', text: sandboxActive() ? 'Sandbox on: ranks and values above are recomputed live; the delta beside each rank is its move from the board.' : 'Move a slider to re-rank the board under your own constants. The board itself is unchanged.' }), ' ', reset)
      ),
      el('p', { class: 'sub', text: 'Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses 365 days. TVL, seven-day growth and the chain list all come from the snapshot. No protocol name is special-cased anywhere.' })
    );
  }

  var panel = el('aside', { class: 'detail', id: 'detail', hidden: 'hidden', 'aria-label': 'Protocol detail' });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var sb = sandboxRows();
    var sbValue = sb ? sb.valueOf[slug] : null;
    panel.textContent = '';
    panel.removeAttribute('hidden');
    panel.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? '  ·  watchlist' : '') }),
        el('h2', { text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { closeDetail(); } })
    ));
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value — the model, opened up' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple (' + (row.category || 'no category') + ')' }), el('b', { class: 'num', text: fmtMult(row.category_multiple) })),
        el('div', null, el('span', { text: 'Sample behind the multiple' }), el('b', { class: 'num', text: row.category_sample + (row.category_fallback ? ' (global median)' : ' protocols') })),
        el('div', null, el('span', { text: 'Base value (TVL x multiple)' }), el('b', { class: 'num', text: fmtUsd(row.base_value_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Chain multiplier (' + (row.chains || []).length + ' chains)' }), el('b', { class: 'num', text: String(row.chain_multiplier) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        sbValue !== null ? el('div', null, el('span', { text: 'Sandbox value' }), el('b', { class: 'num', text: fmtUsd(sbValue) })) : null
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. Base x growth x maturity x chains, rounded to the nearest dollar; the multipliers above are shown rounded to four decimals. This is an estimate, not a price.' })
    ));
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
  }
  function closeDetail() {
    state.selected = null;
    panel.setAttribute('hidden', 'hidden');
    writeHash();
    render();
  }

  function footer() {
    return el('footer', { class: 'foot' },
      el('p', { text: 'Source: ' + DATA.source + '. A protocol on this board records no token in the snapshot; that is not proof it has none. Implied value is the entry\u2019s own claim, never the market\u2019s. Do not pay to claim anything: a real airdrop never asks for a fee.' })
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!panel.isConnected) app.appendChild(panel);
    if (state.selected) openDetail(state.selected);
    else panel.setAttribute('hidden', 'hidden');
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hasAttribute('hidden')) closeDetail();
  });
})();
