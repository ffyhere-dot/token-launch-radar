// Token Radar dashboard.
//
// The page is fed by data.js, which sets window.RADAR: the ranked board, the
// table of protocols that already trade, the category multiples and the model
// constants. This file only reads that data and renders it; it never invents
// a protocol or a number. The implied value shown for a protocol is
// recomputed here from the snapshot figures, so the detail view always agrees
// with board.json.
//
// Farm plans come from board.json when that file sits beside this page. When
// it cannot be reached (for example the page was opened straight from disk),
// the same seven steps are built here from the row itself, using the same
// capital tiers, hold lengths and category actions.

'use strict';

var DATA = window.RADAR || null;
var root = document.getElementById('board');

/* ------------------------------------------------------------------ */
/* Small value formatting                                              */
/* ------------------------------------------------------------------ */

function esc(value) {
  return String(value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function clampNum(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function shortNum(value) {
  return String(Math.round(value * 100) / 100);
}

function money(value) {
  if (value == null || Number.isNaN(value)) return '—';
  if (value >= 1e9) return '$' + shortNum(value / 1e9) + 'B';
  if (value >= 1e6) return '$' + shortNum(value / 1e6) + 'M';
  if (value >= 1e3) return '$' + shortNum(value / 1e3) + 'K';
  return '$' + Math.round(value).toLocaleString('en-US');
}

function moneyExact(value) {
  if (value == null || Number.isNaN(value)) return '—';
  return '$' + Math.round(value).toLocaleString('en-US');
}

function pct(value) {
  if (value == null || Number.isNaN(value)) return '—';
  return (value > 0 ? '+' : '') + value.toFixed(1) + '%';
}

function ageText(days) {
  if (days == null) return 'Unknown';
  if (days >= 365) return (days / 365).toFixed(1) + ' yrs';
  return days + ' days';
}

function chainText(chains) {
  if (!chains || chains.length === 0) return '—';
  var shown = chains.slice(0, 3).map(function (c) { return esc(c); }).join(', ');
  if (chains.length > 3) shown += ' <span class="sub">+' + (chains.length - 3) + ' more</span>';
  return shown;
}

/* ------------------------------------------------------------------ */
/* The radar-2 model, recomputed in the page                           */
/*                                                                     */
/* The same arithmetic the scorer runs, with the same constants from   */
/* the data: a category multiple, a growth factor from the seven-day    */
/* change, a maturity factor from the days with no token, and a breadth */
/* factor from the chain count. A missing listing date counts as 365    */
/* days; a missing seven-day change counts as no change.               */
/* ------------------------------------------------------------------ */

function modelFactors(row) {
  var p = DATA.model;
  var age = row.age_days == null ? p.unknown_age_days : row.age_days;
  var change = row.change_7d == null ? 0 : row.change_7d;
  var growth = 1 + clampNum(change, p.growth_floor, p.growth_cap) / 100 * p.growth_weight;
  var maturity = p.maturity_floor + Math.min(age, p.maturity_days) / p.maturity_days * p.maturity_range;
  var breadth = 1 + p.breadth_step * Math.min(row.chains.length - 1, p.breadth_cap);
  return { age: age, change: change, growth: growth, maturity: maturity, breadth: breadth, multiple: row.category_multiple };
}

function recompute(row) {
  var f = modelFactors(row);
  return Math.max(1, Math.round(row.tvl_usd * f.multiple * f.growth * f.maturity * f.breadth));
}

function multipleNote(row) {
  var entry = null;
  for (var i = 0; i < DATA.category_multiples.length; i++) {
    if (DATA.category_multiples[i].category === row.category) { entry = DATA.category_multiples[i]; break; }
  }
  if (entry) return 'median of ' + entry.samples + ' listed ' + row.category + ' protocols';
  return 'global median — fewer than ' + DATA.model.min_category_samples + ' listed ' + row.category + ' protocols';
}

/* ------------------------------------------------------------------ */
/* Farm plans                                                          */
/*                                                                     */
/* The capital at stake follows the protocol's size, the hold length   */
/* follows its age, and the two actions follow its category. The exact  */
/* steps for every row live in board.json; these builders only run when */
/* that file cannot be fetched.                                        */
/* ------------------------------------------------------------------ */

var STEP_WALLET = 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. Cost: under $3 of gas for the first transaction. Time: 5 minutes.';
var STEP_WEEKLY = 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote. Cost: about $2 of gas a week. Time: 10 minutes a week.';
var STEP_CLAIM = 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes. Cost: no fee to check, and never pay to claim. Time: 10 minutes.';
var STEP_LOG = 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it. Cost: nothing but the log. Time: 5 minutes.';

function capitalTier(row) {
  if (row.tvl_usd >= 1e9) return 150;
  if (row.tvl_usd >= 1e8) return 100;
  return 50;
}

function holdDays(row) {
  var age = row.age_days == null ? DATA.model.unknown_age_days : row.age_days;
  if (age >= 365) return 30;
  if (age >= 180) return 45;
  return 60;
}

// Each category gets an opening move and a follow-up move. The functions take
// the protocol name, its first chain and an amount, and return the sentence
// without its cost tail; the tail is added by planFor from the tier.
function playbookFor(category) {
  switch (category) {
    case 'Risk Curators':
    case 'Onchain Capital Allocator':
      return [
        function (n, c, a) { return 'Deposit $' + a + ' into a ' + n + ' vault on ' + c + ' and keep the shares.'; },
        function (n, c, a) { return 'Move $' + a + ' between two ' + n + ' vaults on ' + c + ' and keep both receipts.'; }
      ];
    case 'CDP':
    case 'Lending':
    case 'Uncollateralized Lending':
    case 'Collateral Markets':
      return [
        function (n, c, a) { return 'Supply $' + a + ' of USDC to ' + n + ' on ' + c + ' and keep the position open.'; },
        function (n, c, a) { return 'Borrow $' + a + ' against the supply on ' + n + ' and repay it the same week.'; }
      ];
    case 'Dexs':
    case 'Yield':
    case 'Leveraged Farming':
    case 'Yield Aggregator':
    case 'Indexes':
      return [
        function (n, c, a) { return 'Provide $' + a + ' of liquidity to ' + n + '\'s main pool on ' + c + ' and keep the position open.'; },
        function (n, c, a) { return 'Swap $' + a + ' through ' + n + '\'s pool on ' + c + ' and vote on one gauge or proposal.'; }
      ];
    case 'RWA':
      return [
        function (n, c, a) { return 'Mint $' + a + ' of the protocol\'s yield asset on ' + c + ' and hold it.'; },
        function (n, c, a) { return 'Claim the yield the ' + n + ' position earned and compound it back in.'; }
      ];
    case 'Chain':
      return [
        function (n, c, a) { return 'Bridge $' + a + ' of USDC to ' + c + ' and use ' + n + '\'s flagship app there.'; },
        function (n, c, a) { return 'Use a second app on ' + c + ' through ' + n + ' so the chain sees more than one interaction.'; }
      ];
    case 'Payments':
      return [
        function (n, c, a) { return 'Route $' + a + ' through ' + n + ' on ' + c + ' for a payment you would make anyway.'; },
        function (n, c, a) { return 'Set one recurring payment through ' + n + ' on ' + c + ' and let it run twice.'; }
      ];
    case 'Restaking':
    case 'Staking Pool':
      return [
        function (n, c, a) { return 'Stake $' + a + ' of the chain\'s staking asset through ' + n + ' and keep the receipt.'; },
        function (n, c, a) { return 'Delegate the staked position through ' + n + ' to a second validator or operator.'; }
      ];
    case 'Stablecoin Wrapper':
    case 'Dual-Token Stablecoin':
      return [
        function (n, c, a) { return 'Mint or deposit $' + a + ' of the stable asset through ' + n + ' on ' + c + '.'; },
        function (n, c, a) { return 'Redeem $' + a + ' of the stable asset through ' + n + ' and mint it again.'; }
      ];
    case 'Insurance':
      return [
        function (n, c, a) { return 'Buy $' + a + ' of cover from ' + n + ' on ' + c + ' and keep the policy.'; },
        function (n, c, a) { return 'Extend the cover from ' + n + ' on ' + c + ' for a second term.'; }
      ];
    case 'Governance Incentives':
      return [
        function (n, c, a) { return 'Delegate $' + a + ' of voting power through ' + n + ' and vote on one proposal.'; },
        function (n, c, a) { return 'Vote on a second proposal through ' + n + ' and leave a short comment with the vote.'; }
      ];
    case 'Derivatives':
    case 'Interest Rate Derivatives':
      return [
        function (n, c, a) { return 'Deposit $' + a + ' of USDC as margin on ' + n + ' and open one small hedge.'; },
        function (n, c, a) { return 'Close the hedge on ' + n + ' and open a fresh one the next month so the activity is not a single print.'; }
      ];
    case 'Prediction Market':
      return [
        function (n, c, a) { return 'Fund $' + a + ' and place one market position on ' + n + '.'; },
        function (n, c, a) { return 'Settle one market on ' + n + ' and place a second position in another market.'; }
      ];
    default:
      return [
        function (n, c, a) { return 'Deposit $' + a + ' of USDC into ' + n + ' on ' + c + ' and keep the position open.'; },
        function (n, c, a) { return 'Use a second feature of ' + n + ' on ' + c + ', such as a swap, a vote or a claim.'; }
      ];
  }
}

function planFor(row) {
  var capital = capitalTier(row);
  var second = capital === 150 ? 30 : capital === 100 ? 20 : 10;
  var gasOpen = capital === 150 ? 8 : 4;
  var gasAgain = capital === 150 ? 6 : capital === 100 ? 4 : 2;
  var hold = holdDays(row);
  var chain = row.chains && row.chains.length ? row.chains[0] : 'its main chain';
  var play = playbookFor(row.category);
  return [
    STEP_WALLET,
    play[0](row.name, chain, capital) + ' Cost: $' + capital + ' of capital and about $' + gasOpen + ' of gas. Time: 15 minutes to set up.',
    play[1](row.name, chain, second) + ' Cost: about $' + gasAgain + ' of gas. Time: 10 minutes.',
    STEP_WEEKLY,
    'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot. Cost: the $' + capital + ' stays in the position. Time: ' + hold + ' days.',
    STEP_CLAIM,
    STEP_LOG
  ];
}

// The exact plans, fetched once from the board file beside this page. When
// the fetch fails the generated plans above are used instead.
var boardSteps = null;

function loadBoardSteps() {
  fetch('../board.json').then(function (res) {
    if (!res.ok) throw new Error('board file missing');
    return res.json();
  }).then(function (doc) {
    var map = {};
    (doc.rows || []).forEach(function (r) {
      if (r.slug && Array.isArray(r.farm_steps)) map[r.slug] = r.farm_steps;
    });
    boardSteps = map;
    if (state.openSlug) renderDetail();
  }).catch(function () { /* keep the generated plans */ });
}

function stepsFor(row) {
  if (boardSteps && boardSteps[row.slug]) return boardSteps[row.slug];
  return planFor(row);
}

/* ------------------------------------------------------------------ */
/* Page state and the address hash                                     */
/* ------------------------------------------------------------------ */

var state = { q: '', category: '', chain: '', watchlist: false, sort: 'rank', tab: 'pre', openSlug: null };

function readHash() {
  var raw = window.location.hash.replace(/^#/, '');
  var params = new URLSearchParams(raw);
  state.q = params.get('q') || '';
  state.category = params.get('category') || '';
  state.chain = params.get('chain') || '';
  state.openSlug = params.get('p') || null;
}

function writeHash() {
  try {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category) params.set('category', state.category);
    if (state.chain) params.set('chain', state.chain);
    if (state.openSlug) params.set('p', state.openSlug);
    var text = params.toString();
    var url = text ? '#' + text : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', url);
  } catch (e) { /* the address bar is not writable here; the page still works */ }
}

/* ------------------------------------------------------------------ */
/* Building the page shell                                             */
/* ------------------------------------------------------------------ */

var els = {};
var MAX_IMPLIED = 0;

function uniqueSorted(values) {
  var seen = {};
  var out = [];
  values.forEach(function (v) {
    if (v != null && !seen[v]) { seen[v] = true; out.push(v); }
  });
  return out.sort(function (a, b) { return a.localeCompare(b); });
}

function option(value, label) {
  return '<option value="' + esc(value) + '">' + esc(label) + '</option>';
}

function fact(label, value) {
  return '<div class="fact"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
}

function buildShell() {
  var categories = uniqueSorted(DATA.rows.map(function (r) { return r.category; }));
  var chains = uniqueSorted(DATA.rows.reduce(function (all, r) { return all.concat(r.chains); }, []));
  var totalImplied = DATA.rows.reduce(function (sum, r) { return sum + r.implied_value_usd; }, 0);
  var p = DATA.model;
  var formula =
    'implied value = TVL \u00d7 category multiple \u00d7 growth \u00d7 maturity \u00d7 breadth<br>' +
    'growth = 1 + clamp(7-day change, ' + p.growth_floor + '% \u2026 +' + p.growth_cap + '%) \u00d7 ' + p.growth_weight + '<br>' +
    'maturity = ' + p.maturity_floor + ' + min(days with no token, ' + p.maturity_days + ') \u00f7 ' + p.maturity_days + ' \u00d7 ' + p.maturity_range +
    ' (unknown listing date counts as ' + p.unknown_age_days + ' days)<br>' +
    'breadth = 1 + ' + p.breadth_step + ' \u00d7 min(chains \u2212 1, ' + p.breadth_cap + ')';
  var multRows = DATA.category_multiples.map(function (entry) {
    return '<tr><td>' + esc(entry.category) + '</td><td class="num">' + entry.multiple.toFixed(4) + '\u00d7</td><td class="num">' + entry.samples + '</td></tr>';
  }).join('');
  multRows += '<tr><td>Global median</td><td class="num">' + DATA.global_multiple.toFixed(4) + '\u00d7</td><td class="num">\u2014</td></tr>';

  root.innerHTML =
    '<div class="shell">' +
      '<header class="top">' +
        '<div class="brand"><span class="mark"></span><span class="brand-name">Token Radar</span></div>' +
        '<div class="top-meta"><span>Snapshot ' + esc(DATA.as_of) + '</span><span>Floor ' + money(DATA.floor_usd) + '</span><span>Model ' + esc(DATA.model_version) + '</span></div>' +
      '</header>' +
      '<div class="lede"><div>' +
        '<h1>Which protocols are worth the most if they launch a token?</h1>' +
        '<p>Every protocol in the snapshot, priced as if it launched a token tomorrow. The board ranks the ones with no token yet by what that launch would be worth: the market multiple of listed peers in the same category, adjusted for growth, age and reach. The watchlist names are the forty this radar watches closest.</p>' +
      '</div>' +
      '<div class="facts">' +
        fact('Total implied value', money(totalImplied)) +
        fact('Protocols ranked', String(DATA.rows.length)) +
        fact('On the watchlist', String(DATA.watchlist_size)) +
        fact('Already trading', String(DATA.live_size)) +
      '</div></div>' +
      '<div class="controls">' +
        '<div class="field"><label for="f-q">Search</label><input id="f-q" type="search" placeholder="Name, slug or category"></div>' +
        '<div class="field"><label for="f-category">Category</label><select id="f-category">' + option('', 'All categories') + categories.map(function (c) { return option(c, c); }).join('') + '</select></div>' +
        '<div class="field"><label for="f-chain">Chain</label><select id="f-chain">' + option('', 'All chains') + chains.map(function (c) { return option(c, c); }).join('') + '</select></div>' +
        '<label class="check"><input id="f-watchlist" type="checkbox"> Watchlist only</label>' +
        '<div class="field"><label for="f-sort">Sort by</label><select id="f-sort">' +
          option('rank', 'Rank') + option('implied', 'Implied value') + option('tvl', 'TVL') + option('change', '7-day change') + option('age', 'Age') +
        '</select></div>' +
        '<div class="tabs" role="group" aria-label="Token status">' +
          '<button type="button" id="tab-pre" aria-pressed="true">Pre-token</button>' +
          '<button type="button" id="tab-live" aria-pressed="false">Already trading</button>' +
        '</div>' +
        '<span class="count" id="count"></span>' +
      '</div>' +
      '<section class="panel" id="board-panel" aria-label="Ranked board">' +
        '<div class="table-wrap"><table><thead><tr>' +
          '<th>#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
          '<th><button type="button" data-sort="tvl">TVL</button></th>' +
          '<th><button type="button" data-sort="change">7d</button></th>' +
          '<th><button type="button" data-sort="age">Age</button></th>' +
          '<th><button type="button" data-sort="implied">Implied value</button></th>' +
        '</tr></thead><tbody id="rows"></tbody></table></div>' +
        '<div class="empty" id="empty" hidden><h2>No protocols match</h2><p>Loosen the filters to see the board again.</p><button type="button" class="button primary" id="clear-filters">Clear filters</button></div>' +
      '</section>' +
      '<section class="panel" id="live-panel" aria-label="Protocols that already trade" hidden>' +
        '<div class="table-wrap"><table><thead><tr>' +
          '<th>Protocol</th><th>Category</th><th>Chains</th><th>TVL</th><th>Market cap</th><th>Multiple</th><th>7d</th>' +
        '</tr></thead><tbody id="live-rows"></tbody></table></div>' +
      '</section>' +
      '<section class="panel model" aria-label="How the value is priced">' +
        '<h2>How the value is priced</h2>' +
        '<p>A launch is priced the way the market prices its listed peers: take the median market-cap-to-TVL multiple of listed protocols in the same category, then adjust it for how fast the protocol is growing, how long it has gone without a token, and how many chains it runs on.</p>' +
        '<div class="formula">' + formula + '</div>' +
        '<table class="mult-table"><thead><tr><th>Category</th><th>Multiple</th><th>Listed peers</th></tr></thead><tbody>' + multRows + '</tbody></table>' +
        '<p class="sub">Categories with fewer than ' + DATA.model.min_category_samples + ' listed protocols use the global median of ' + DATA.global_multiple.toFixed(4) + '\u00d7.</p>' +
      '</section>' +
      '<section class="panel note" aria-label="Method and caveats">' +
        '<h2>Method and caveats</h2>' +
        '<p>The snapshot is sealed: the ' + DATA.rows.length + ' ranked rows come from the DefiLlama protocols list as of ' + esc(DATA.as_of) + '. Forty of them are the watchlist; the rest are earlier protocols from the same list. ' + DATA.live_size + ' protocols already have a token, so they are set aside in their own table and not ranked \u2014 their market multiples are what prices the rest.</p>' +
        '<p>An implied value is a pricing heuristic, not a prediction. A protocol can stay tokenless, launch on terms nobody expects, or launch and trade far from any multiple. Farm plans are generic starting points: verify every step on the protocol\u2019s own pages, never pay anyone to claim, and never farm with money you cannot afford to lose. Nothing here is financial advice.</p>' +
      '</section>' +
    '</div>' +
    '<dialog class="detail" id="detail"></dialog>';

  els.q = document.getElementById('f-q');
  els.category = document.getElementById('f-category');
  els.chain = document.getElementById('f-chain');
  els.watchlist = document.getElementById('f-watchlist');
  els.sort = document.getElementById('f-sort');
  els.tabPre = document.getElementById('tab-pre');
  els.tabLive = document.getElementById('tab-live');
  els.count = document.getElementById('count');
  els.boardPanel = document.getElementById('board-panel');
  els.livePanel = document.getElementById('live-panel');
  els.rows = document.getElementById('rows');
  els.liveRows = document.getElementById('live-rows');
  els.empty = document.getElementById('empty');
  els.clearFilters = document.getElementById('clear-filters');
  els.detail = document.getElementById('detail');
}

/* ------------------------------------------------------------------ */
/* Filtering, sorting and the two tables                               */
/* ------------------------------------------------------------------ */

function filteredRows() {
  var q = state.q.trim().toLowerCase();
  return DATA.rows.filter(function (r) {
    if (state.watchlist && !r.watchlist) return false;
    if (state.category && r.category !== state.category) return false;
    if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
    if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0 && r.category.toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}

function sortedRows(rows) {
  var list = rows.slice();
  switch (state.sort) {
    case 'implied': return list.sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
    case 'tvl': return list.sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    case 'change': return list.sort(function (a, b) { return (b.change_7d == null ? -Infinity : b.change_7d) - (a.change_7d == null ? -Infinity : a.change_7d); });
    case 'age': return list.sort(function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days); });
    default: return list.sort(function (a, b) { return a.rank - b.rank; });
  }
}

function rowHtml(row) {
  var change = row.change_7d;
  var changeCls = change == null ? '' : change >= 0 ? 'pos' : 'neg';
  var barWidth = Math.max(1, Math.round(row.implied_value_usd / MAX_IMPLIED * 100));
  return '<tr data-slug="' + esc(row.slug) + '" tabindex="0"' + (state.openSlug === row.slug ? ' data-selected="true"' : '') + '>' +
    '<td class="num">' + row.rank + '</td>' +
    '<td><span class="name"><b>' + esc(row.name) + '</b><span class="sub">' + esc(row.slug) + '</span>' +
      (row.watchlist ? '<span class="status">Watchlist</span>' : '') +
    '</span></td>' +
    '<td>' + esc(row.category) + '</td>' +
    '<td>' + chainText(row.chains) + '</td>' +
    '<td class="num">' + money(row.tvl_usd) + '</td>' +
    '<td class="num ' + changeCls + '">' + pct(change) + '</td>' +
    '<td class="num">' + ageText(row.age_days) + '</td>' +
    '<td><span class="implied"><span class="num">' + money(row.implied_value_usd) + '</span><span class="bar"><i style="width:' + barWidth + '%"></i></span></span></td>' +
  '</tr>';
}

function renderBoard() {
  var rows = sortedRows(filteredRows());
  els.rows.innerHTML = rows.map(rowHtml).join('');
  els.empty.hidden = rows.length !== 0;
  els.count.textContent = state.tab === 'live'
    ? DATA.live.length + ' already trading \u2014 not ranked'
    : 'Showing ' + rows.length + ' of ' + DATA.rows.length + ' protocols';
}

function renderLive() {
  var live = DATA.live.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
  els.liveRows.innerHTML = live.map(function (row) {
    var mult = row.mcap_usd != null && row.tvl_usd ? row.mcap_usd / row.tvl_usd : null;
    var change = row.change_7d;
    var changeCls = change == null ? '' : change >= 0 ? 'pos' : 'neg';
    return '<tr data-slug="' + esc(row.slug) + '" data-live="true" tabindex="0">' +
      '<td><span class="name"><b>' + esc(row.name) + '</b><span class="sub">' + esc(row.slug) + '</span><span class="status live">Live</span></span></td>' +
      '<td>' + esc(row.category) + '</td>' +
      '<td>' + chainText(row.chains) + '</td>' +
      '<td class="num">' + money(row.tvl_usd) + '</td>' +
      '<td class="num">' + money(row.mcap_usd) + '</td>' +
      '<td class="num">' + (mult == null ? '\u2014' : '\u00d7' + mult.toFixed(2)) + '</td>' +
      '<td class="num ' + changeCls + '">' + pct(change) + '</td>' +
    '</tr>';
  }).join('');
}

function setTab(tab) {
  state.tab = tab;
  els.tabPre.setAttribute('aria-pressed', tab === 'pre' ? 'true' : 'false');
  els.tabLive.setAttribute('aria-pressed', tab === 'live' ? 'true' : 'false');
  els.boardPanel.hidden = tab !== 'pre';
  els.livePanel.hidden = tab !== 'live';
  renderBoard();
}

/* ------------------------------------------------------------------ */
/* The detail drawer                                                   */
/* ------------------------------------------------------------------ */

function findRow(slug) {
  for (var i = 0; i < DATA.rows.length; i++) {
    if (DATA.rows[i].slug === slug) return { row: DATA.rows[i], live: false };
  }
  for (var j = 0; j < DATA.live.length; j++) {
    if (DATA.live[j].slug === slug) return { row: DATA.live[j], live: true };
  }
  return null;
}

function eqRow(label, value) {
  return '<div><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
}

function stepItems(steps) {
  return steps.map(function (step) {
    var cut = step.indexOf(' Cost:');
    if (cut < 0) return '<li><b>' + esc(step) + '</b></li>';
    return '<li><b>' + esc(step.slice(0, cut)) + '</b><span class="cost">' + esc(step.slice(cut + 1)) + '</span></li>';
  }).join('');
}

function renderDetail() {
  var found = state.openSlug ? findRow(state.openSlug) : null;
  if (!found) return;
  var dialog = els.detail;
  if (found.live) {
    var live = found.row;
    var mult = live.mcap_usd != null && live.tvl_usd ? live.mcap_usd / live.tvl_usd : null;
    dialog.innerHTML =
      '<div class="detail-head"><div>' +
        '<span class="status live">Already trading</span>' +
        '<h2>' + esc(live.name) + '</h2>' +
        '<p class="sub">' + esc(live.category) + ' \u00b7 ' + chainText(live.chains) + '</p>' +
        '<p class="sub">' + esc(live.slug) + '</p>' +
      '</div><button type="button" class="close">Close</button></div>' +
      '<p class="thesis">This protocol already has a token, so it is not ranked on the board. Its market multiple is one of the numbers that prices the pre-token protocols in its category.</p>' +
      '<div class="detail-section"><h3>Token facts</h3><div class="equation">' +
        eqRow('TVL', moneyExact(live.tvl_usd)) +
        eqRow('Market cap', moneyExact(live.mcap_usd)) +
        eqRow('Market multiple (cap \u00f7 TVL)', mult == null ? '\u2014' : '\u00d7' + mult.toFixed(2)) +
        eqRow('7-day change', pct(live.change_7d)) +
      '</div></div>';
    return;
  }
  var row = found.row;
  var f = modelFactors(row);
  var total = recompute(row);
  var growthLabel = row.change_7d == null
    ? 'No 7-day change reported'
    : (row.change_7d > 0 ? '+' : '') + row.change_7d.toFixed(1) + '% in 7 days';
  var maturityLabel = row.age_days == null
    ? 'Listing date unknown \u2014 counted as ' + DATA.model.unknown_age_days + ' days'
    : f.age + ' days with no token';
  dialog.innerHTML =
    '<div class="detail-head"><div>' +
      '<span class="status">Pre-token</span>' +
      '<h2>' + esc(row.name) + '</h2>' +
      '<p class="sub">' + esc(row.category) + ' \u00b7 ' + chainText(row.chains) + '</p>' +
      '<p class="sub">' + esc(row.slug) + (row.watchlist ? ' \u00b7 Watchlist' : '') + '</p>' +
    '</div><button type="button" class="close">Close</button></div>' +
    '<p class="thesis">' + esc(row.thesis) + '</p>' +
    '<div class="detail-section"><h3>Implied value</h3><div class="equation">' +
      eqRow('TVL', moneyExact(row.tvl_usd)) +
      eqRow('Category multiple \u2014 ' + multipleNote(row), f.multiple.toFixed(4) + '\u00d7') +
      eqRow('Growth \u2014 ' + growthLabel, f.growth.toFixed(4) + '\u00d7') +
      eqRow('Maturity \u2014 ' + maturityLabel, f.maturity.toFixed(4) + '\u00d7') +
      eqRow('Breadth \u2014 ' + row.chains.length + (row.chains.length === 1 ? ' chain' : ' chains'), f.breadth.toFixed(4) + '\u00d7') +
      '<div class="total"><span>Implied value</span><b>' + moneyExact(total) + '</b></div>' +
    '</div>' +
    (total === row.implied_value_usd
      ? '<p class="sub">Recomputed in this page from the snapshot figures \u2014 the same number the board carries.</p>'
      : '<p class="sub">Recomputed here as ' + moneyExact(total) + '; the board carries ' + moneyExact(row.implied_value_usd) + '.</p>') +
    '</div>' +
    '<div class="detail-section"><h3>How to farm it</h3><ol class="steps">' + stepItems(stepsFor(row)) + '</ol></div>';
}

function openDetail(slug) {
  var found = findRow(slug);
  if (!found) return;
  state.openSlug = slug;
  if (found.live && state.tab !== 'live') setTab('live');
  renderDetail();
  if (!els.detail.open) els.detail.showModal();
  writeHash();
  renderBoard();
}

function closeDetail() {
  if (els.detail.open) els.detail.close();
}

/* ------------------------------------------------------------------ */
/* Wiring and start                                                    */
/* ------------------------------------------------------------------ */

function syncControls() {
  els.q.value = state.q;
  els.category.value = state.category;
  els.chain.value = state.chain;
  els.watchlist.checked = state.watchlist;
  els.sort.value = state.sort;
}

function wireEvents() {
  els.q.addEventListener('input', function () { state.q = els.q.value; writeHash(); renderBoard(); });
  els.category.addEventListener('change', function () { state.category = els.category.value; writeHash(); renderBoard(); });
  els.chain.addEventListener('change', function () { state.chain = els.chain.value; writeHash(); renderBoard(); });
  els.watchlist.addEventListener('change', function () { state.watchlist = els.watchlist.checked; renderBoard(); });
  els.sort.addEventListener('change', function () { state.sort = els.sort.value; renderBoard(); });
  els.tabPre.addEventListener('click', function () { setTab('pre'); });
  els.tabLive.addEventListener('click', function () { setTab('live'); });
  els.clearFilters.addEventListener('click', function () {
    state.q = ''; state.category = ''; state.chain = ''; state.watchlist = false; state.sort = 'rank';
    syncControls(); writeHash(); renderBoard();
  });
  els.boardPanel.addEventListener('click', function (ev) {
    var sortBtn = ev.target.closest('button[data-sort]');
    if (sortBtn) {
      state.sort = sortBtn.getAttribute('data-sort');
      els.sort.value = state.sort;
      renderBoard();
      return;
    }
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });
  els.rows.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) { ev.preventDefault(); openDetail(tr.getAttribute('data-slug')); }
  });
  els.liveRows.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });
  els.liveRows.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var tr = ev.target.closest('tr[data-slug]');
    if (tr) { ev.preventDefault(); openDetail(tr.getAttribute('data-slug')); }
  });
  els.detail.addEventListener('click', function (ev) {
    if (ev.target.closest('.close')) closeDetail();
  });
  els.detail.addEventListener('close', function () {
    if (state.openSlug) { state.openSlug = null; writeHash(); renderBoard(); }
  });
  window.addEventListener('hashchange', function () {
    readHash();
    syncControls();
    renderBoard();
    if (state.openSlug) openDetail(state.openSlug); else closeDetail();
  });
}

function init() {
  if (!DATA || !Array.isArray(DATA.rows) || DATA.rows.length === 0) {
    root.innerHTML = '<div class="shell"><h1>Token Radar</h1><p>The dashboard data did not load. The data script has to run before this file.</p></div>';
    root.setAttribute('aria-busy', 'false');
    return;
  }
  DATA.rows.forEach(function (r) {
    if (r.implied_value_usd > MAX_IMPLIED) MAX_IMPLIED = r.implied_value_usd;
  });
  readHash();
  buildShell();
  wireEvents();
  syncControls();
  setTab(state.tab);
  renderLive();
  if (state.openSlug) openDetail(state.openSlug);
  root.setAttribute('aria-busy', 'false');
  loadBoardSteps();
}

init();

// Handles for in-page checks: the recompute and the generated plan, so the
// page can be asked to prove its own arithmetic against board.json.
window.RADAR_APP = { recompute: recompute, planFor: planFor, state: state };
