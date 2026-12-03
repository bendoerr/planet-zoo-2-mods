// Score badges on market and storage rows.
//
// Rows are recycled by the game's Repeater and re-rendered by preact, which
// drops foreign DOM children. So badges are (re)applied from two places:
// preact's afterUpdate hook (same tick as the game's render, so no flicker)
// and a slow interval for freshly mounted rows.
//
// The game updates its rows' components all the time: on the Market about
// 250 to 270 updates a game frame for 9 or 10 rows, in game (BEAST sessions
// S12-S14), and afterUpdate runs after every one. Working a badge out reads
// 21 DataStore values, the row's strands and the market pick (about 0.1 ms
// in game), so doing it on every update cost about 30 ms a game frame for
// the same answer. Now a
// row is worked out only when its animal changes:
//  - every update: once the row has been looked at this frame, only a check
//    that its badge is still on the row (one DOM read; components are mapped
//    to their row, so no DOM walk either) and a clock read. In game that was
//    2.25 ms a game frame with a context walk and another DOM read on every
//    call (BEAST S13), about 1.2 ms without them (S14);
//  - the first update of a row in a frame: its identity (IDENTITY: 5
//    values). A new animal in the row, or a new context (a recycled row),
//    works it out again. That first update comes from the data that
//    changed, so it sees the new animal;
//  - every 500 ms: every row on screen looked at again (rows mounted
//    without an update; the page's best value, taken from the rows);
//  - every 10 s, and when the picks or the herd's strands change: every row
//    worked out again (an animal's age and maturity aren't in its identity).
// Measured in a browser on the game's own Market page with every row updated
// as the game does (BEAST S12 follow-up): see the fork's skill, ui-gameface.
import { options } from '/js/common/lib/preact.js';
import { breederScore, geneScore, isBestValueCandidate, relevantGenes, scoreTier, valueIndex } from '/js/mods/pz2qol/scores.js';
import { GENES, geneBars, h } from '/js/mods/pz2qol/ui.js';
import { contextKey, get, MARKET_LIST_KEY, readAnimal, STORAGE_LIST_KEY } from '/js/mods/pz2qol/game.js';
import { reportError } from '/js/mods/pz2qol/errors.js';
import { herdVersion, rowEdge } from '/js/mods/pz2qol/strandmark.js';
import { strandEdgeText, strandEdgeWords } from '/js/mods/pz2qol/kinstrands.js';
import { logPage, onPicksChanged, picksOn, rowPick } from '/js/mods/pz2qol/marketpicks.js';

const ROW_SELECTOR = '.MarketAnimalListItem_root';
// what tells one animal in a row from another (a market row's id is a page
// slot, not the animal); the rest of the badge follows from the animal
const IDENTITY = ['name', 'species', 'auctionPrice', 'auctionIsConservationCredits'];
const IDENTITY_GENE = ['genetics', 'longevity'];
const REFRESH_MS = 500;
const REWORK_EVERY = 20;    // refreshes (10 s) between working every row out again

let marketDimBelow = 0;
let enabled = true;
let failures = 0;
let cachedBestId = null;
// bumped when something every badge depends on changes: rows worked out
// before it are worked out again when next looked at
let generation = 0;
let lastHerd = -1;
let refreshes = 0;
// row element -> { ctx, ctxKey, gen, ident, frame, a, screen, g, b, v,
// strand, pick, cand, key, out, el }
const rows = new WeakMap();
// "frames": from the first look until the next animation frame
let frameNo = 0;
let frameOpen = false;

export function setMarketDimBelow(score) {
    marketDimBelow = score;
    refreshBadges();
}

export function getMarketDimBelow() {
    return marketDimBelow;
}

export function setBadgesEnabled(on) {
    enabled = on;
    if (!on) {
        document.querySelectorAll('.PZ2QoL_badge, .PZ2QoL_dim').forEach(e => e.parentNode && e.parentNode.removeChild(e));
    }
    refreshBadges();
}

// Finds the DataStore context a row DOM element was rendered for.
function rowContext(rowEl) {
    for (let node = rowEl, depth = 0; node && depth < 5; node = node.parentNode, depth++) {
        let c = node._component;
        while (c) {
            const ctx = c.props && c.props.context;
            if (Array.isArray(ctx)) {
                return ctx;
            }
            c = c._component;
        }
    }
    return null;
}

function screenOf(key) {
    if (key.startsWith(MARKET_LIST_KEY + '/')) return 'market';
    if (key.startsWith(STORAGE_LIST_KEY + '/')) return 'storage';
    return null;
}

function fmt(v) {
    return v == null ? '–' : String(v);
}

// Badges live inside the row's ListItem element, which the game's CSS
// already makes position: relative. Never change the row root's own
// styles: the game's Repeater positions rows itself, and touching them
// breaks the list layout (rows wrap into a grid).
function badgeHost(rowEl) {
    return rowEl.querySelector('.MarketAnimalListItem_listRoot');
}

function badgeFor(host) {
    let badge = null;
    let dim = null;
    for (const child of host.childNodes) {
        if (child.className == 'PZ2QoL_dim') dim = child;
        else if (child.className && child.className.indexOf && child.className.indexOf('PZ2QoL_badge') == 0) badge = child;
    }
    return { badge, dim };
}

function clearHost(host) {
    const { badge, dim } = badgeFor(host);
    if (badge) host.removeChild(badge);
    if (dim) host.removeChild(dim);
}

const FRAME_MAX_MS = 100;   // a "frame" also ends after this long (animation frames can stall)
const clock = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
let frameAt = 0;
let framePending = false;

function endFrame() {
    framePending = false;
    frameOpen = false;
}

function thisFrame() {
    const now = clock();
    if (!frameOpen || now - frameAt > FRAME_MAX_MS) {
        frameOpen = true;
        frameAt = now;
        frameNo++;
        if (!framePending) {
            framePending = true;
            try {
                requestAnimationFrame(endFrame);
            }
            catch (e) {
                framePending = false;
                frameOpen = false;
            }
        }
    }
    return frameNo;
}

function identity(ctx) {
    let s = '';
    for (const f of IDENTITY) s += `${get(ctx, f)}|`;
    return s + get(ctx.concat(IDENTITY_GENE), 'value');
}

// Everything the badge shows, worked out from the row: the expensive part.
function workOut(ctx, screen) {
    const a = readAnimal(ctx);
    const g = geneScore(a);
    const b = breederScore(a);
    const v = screen == 'market' ? valueIndex(a) : null;
    // a better Vitality or Longevity strand than the herd's (strandmark.js)
    let strand = null;
    try {
        const r = rowEdge(ctx, a);
        // (the badge's own V is the value for money)
        const text = r ? strandEdgeText(r.edge, { S: 'Vit', L: 'Long' }) : '';
        if (text) strand = { text, words: strandEdgeWords(r.edge, r.zoo) };
    }
    catch (e) {
        // no mark; the badge as before
    }
    // a market pick (experimental, off by default; marketpicks.js)
    let p = null;
    let pick = null;
    if (screen == 'market') {
        try {
            p = rowPick(ctx, a);
            if (p && p.pick) pick = p;
        }
        catch (e) {
            // no pick; the badge as before
        }
    }
    const key = [screen, g, b, v, strand ? strand.text : '', pick ? `${pick.text}|${pick.why}` : '', ...GENES.map(x => a.genes[x.id])].join('|');
    return { a, screen, g, b, v, strand, pick, key, cand: screen == 'market' && isBestValueCandidate(a), out: { a, screen, p }, el: null };
}

// Puts the row's badge (and dim) on its host as the data says. Only builds
// elements when what the badge shows has changed.
function showRow(host, r) {
    let { badge, dim } = badgeFor(host);
    const isBest = r.screen == 'market' && cachedBestId != undefined && r.a.id == cachedBestId;
    const key = isBest ? `${r.key}|best` : r.key;
    if (!badge || badge.__key != key) {
        let fresh = r.el && r.el.__key == key ? r.el : null;
        if (!fresh) {
            fresh = buildBadge(r.a, r.screen, r.g, r.b, r.v, isBest, r.strand, r.pick);
            fresh.__key = key;
        }
        if (badge) host.replaceChild(fresh, badge);
        else host.appendChild(fresh);
        badge = fresh;
    }
    r.el = badge;
    const shouldDim = r.screen == 'market' && marketDimBelow > 0 && (r.g == null || r.g < marketDimBelow);
    if (shouldDim && !dim) {
        dim = document.createElement('div');
        dim.className = 'PZ2QoL_dim';
        host.appendChild(dim);
    }
    else if (!shouldDim && dim) {
        host.removeChild(dim);
    }
}

// A row's badge: from the cache while its animal is the same, looked at
// (IDENTITY) at most once a frame. force: work it out again regardless.
// look: the 500 ms pass, which never takes the fast path (so a stalled
// animation frame can't leave a row unlooked).
function updateRow(rowEl, force, look) {
    const r0 = rows.get(rowEl);
    // Looked at this frame and its badge still in place: nothing to do. Most
    // calls end here (the game updates a row's parts about 25 times a game
    // frame, 250 calls a game frame on the Market, BEAST S13), so this reads one DOM
    // property and the clock, and nothing else (no context walk). The clock
    // ends a "frame" after FRAME_MAX_MS even if animation frames stall (a
    // hidden page): without it a row would stay unlooked (seen in the
    // harness). A row recycled to another animal later in the same frame
    // shows it at its next look (its next update in a later frame, or the
    // 500 ms pass).
    if (!force && !look && r0 !== undefined && r0.frame === frameNo && frameOpen && r0.gen === generation && enabled
        && r0.el !== null && r0.el.parentNode === r0.host && clock() - frameAt <= FRAME_MAX_MS) {
        return r0;
    }
    const host = badgeHost(rowEl);
    if (!host) return null;
    const ctx = enabled ? rowContext(rowEl) : null;
    let r = r0;
    // the same context array as last time: no string work
    const ctxKey = r && ctx && r.ctx === ctx ? r.ctxKey : (ctx ? contextKey(ctx) : '');
    const screen = ctx ? screenOf(ctxKey) : null;
    if (!screen) {
        clearHost(host);
        rows.delete(rowEl);
        return null;
    }
    const frame = thisFrame();
    const same = r && r.ctxKey === ctxKey && r.gen === generation;
    if (force || !same || r.frame !== frame) {
        const ident = identity(ctx);
        if (force || !same || r.ident !== ident) {
            r = workOut(ctx, screen);
            r.ctxKey = ctxKey;
            r.gen = generation;
            r.ident = ident;
            rows.set(rowEl, r);
        }
        r.frame = frame;
    }
    r.ctx = ctx;
    r.host = host;
    showRow(host, r);
    return r;
}

// strand: { text ('Long6', 'Vit6 Long5+'), words } when it carries a better strand
// than the herd's, else null; pick: a market pick (marketpicks.js rowPick) or null
function buildBadge(a, screen, g, b, v, isBest, strand = null, pick = null) {
    const tips = [`Gene score ${fmt(g)} (average of ${relevantGenes(a).join(', ') || 'no genes'})`, `Breeder score ${fmt(b)} (fertility-weighted)`];
    if (v != null) tips.push(`Value ${v}: gene score per ${a.isCC ? '100 CC' : '1,000 cash'}`);
    if (isBest) tips.push('Best value on this page');
    if (strand) tips.push(strand.words);
    if (pick) tips.push(pick.words);
    return h(`div.PZ2QoL_badge.${scoreTier(g) == 'none' ? 'tier_none' : 'tier_' + scoreTier(g)}.${screen}${isBest ? '.best' : ''}${strand ? '.strand' : ''}${pick ? '.pick' : ''}`, { title: tips.join(String.fromCharCode(10)) },
        h('div.PZ2QoL_badgeScore', { text: fmt(g) }),
        geneBars(a.genes, relevantGenes(a)),
        h('div.PZ2QoL_badgeStat', null, h('span.PZ2QoL_badgeKey', { text: 'B' }), h('span', { text: fmt(b) })),
        v != null && h('div.PZ2QoL_badgeStat.value', null, h('span.PZ2QoL_badgeKey', { text: 'V' }), h('span', { text: String(v) })),
        strand && h('div.PZ2QoL_badgeStrand', { text: `▲${strand.text}` }),
        isBest && h('div.PZ2QoL_badgeStar', { text: '★' }),
        pick && h('div.PZ2QoL_badgePick', { text: pick.text }),
        pick && h('div.PZ2QoL_badgePickWhy', { text: pick.why }));
}

// The page's best value for money, from what the rows have worked out.
function bestValueId(list) {
    let best = null;
    let bestValue = -1;
    for (const r of list) {
        if (r.screen != 'market' || !r.cand) continue;
        if (r.v > bestValue) {
            bestValue = r.v;
            best = r.a.id;
        }
    }
    return best;
}

export function refreshBadges() {
    try {
        refreshes++;
        const herd = herdVersion();
        if (herd !== lastHerd || refreshes % REWORK_EVERY == 0) {
            lastHerd = herd;
            generation++;
        }
        const seen = [];
        for (const rowEl of document.querySelectorAll(ROW_SELECTOR)) {
            const r = updateRow(rowEl, false, true);
            if (r) seen.push([rowEl, r]);
        }
        // the page's best value, and the dim (its setting may have changed)
        cachedBestId = bestValueId(seen.map(x => x[1]));
        for (const [rowEl, r] of seen) {
            const host = badgeHost(rowEl);
            if (host) showRow(host, r);
        }
        const market = seen.filter(x => x[1].screen == 'market').map(x => x[1].out);
        if (market.length && picksOn()) logPage(market);
        failures = 0;
    }
    catch (e) {
        if (++failures == 3) {
            reportError('ui', 'Score badges failed repeatedly and were turned off', e);
            enabled = false;
        }
    }
}

// Rows affected by a component update: rows inside it, or the row that
// contains it (e.g. when only the row's ListItem re-rendered). A component
// inside a row is remembered with its element, so its next updates find the
// row without walking the DOM.
const rowOfComponent = new WeakMap(); // component -> { base, list: [row element] }
const NO_ROWS = [];
function rowsUnder(component) {
    if (!component) return NO_ROWS;
    // a component seen before, with the same element: no DOM reads
    const base = component.base;
    const known = rowOfComponent.get(component);
    if (known !== undefined && known.base === base) return known.list;
    if (!base || !base.querySelectorAll) return NO_ROWS;
    for (let n = base, i = 0; n && i < 8; n = n.parentNode, i++) {
        if (n.classList && n.classList.contains('MarketAnimalListItem_root')) {
            const list = [n];
            rowOfComponent.set(component, { base, list });
            return list;
        }
    }
    // a leaf (no child elements) can't hold rows: remembered, so its next
    // updates cost nothing. These are mostly the gene icons deep inside the
    // rows (Icon_root IconBadge_icon, more than 8 levels down), which update
    // with the rest of their row; 28 of an update's 76 calls in the harness.
    if (base.childElementCount === 0) {
        rowOfComponent.set(component, { base, list: NO_ROWS });
        return NO_ROWS;
    }
    return base.querySelectorAll(ROW_SELECTOR);
}

export function installBadges() {
    const previous = options.afterUpdate;
    options.afterUpdate = function (component, ...rest) {
        if (previous) previous.call(this, component, ...rest);
        if (!enabled) return;
        try {
            const list = rowsUnder(component);
            for (let i = 0; i < list.length; i++) {
                updateRow(list[i], false, false);
            }
        }
        catch (e) {
            // the interval pass reports persistent failures
        }
    };
    // the picks switched on or off, or their mode changed: every row again
    onPicksChanged(() => {
        generation++;
        refreshBadges();
    });
    setInterval(refreshBadges, REFRESH_MS);
}
