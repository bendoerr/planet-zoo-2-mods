// Best strands: how far breeding can raise a species' Size (the game shows
// it as Vitality) and Longevity. Pure, no game imports (Node tests).
//
// A young takes one whole strand per gene from each parent (kincore.js
// predictOffspring). Size and Longevity count the good letters (A, B) on
// both strands, so a young's expected Size and Longevity are always its
// parents' average: pairing alone can't raise them, only stacking the best
// strands can. Fertility and Immunity count the loci where the young's two
// strands differ, so they are not passed on as scores.
//
//   strand value  its good letters, 0..6
//   best          the species' highest strand value per gene, over the
//                 animals present that are not past breeding (juveniles
//                 included)
//   copies        an animal's strands at that value: 0, 1 or 2
//   carrier       an animal not past breeding with at least one copy
//   ceiling       (2 x best Size + 2 x best Longevity + 12 + 12) / 48: the
//                 best young the strands present allow
//
// From parents with c1 and c2 copies a young gets two copies with chance
// c1/2 x c2/2. Mutation (1% per letter, to a random other letter) is left
// out. The "Push the ceiling" goal (kinprogtune.js) breeds for the most
// young that are 100% in all four genes (perfectState below; kinprogramme.js
// pairs for them, Thin out and Auto mode keep the animals they need).
import { Sex, geneStrands, offspringTwelfths, ownGrades, strandGood } from './kincore.js';
import { speciesId } from './speciesnamecore.js';

export const STRAND_GENES = Object.freeze(['S', 'L']);
// the game's names for the two genes (Size is Vitality in game)
export const STRAND_LABEL = Object.freeze({ S: 'V', L: 'L' });
export const STRAND_NAME = Object.freeze({ S: 'Vitality', L: 'Longevity' });

// The species' fertility ages: the game's (info), else the kin snapshot's.
function withAges(model, species, info) {
    if (info && info.fertilityAges) return info;
    const facts = model && model.speciesFacts && model.speciesFacts[species];
    if (!facts || facts.maturity == null) return info || {};
    return Object.assign({}, info, { fertilityAges: { maturity: facts.maturity, infertility: facts.infertility } });
}

// Too old, or an infertile adult that is not merely young: its strands can
// no longer reach a young. Contraception can be lifted, so it does not count.
export function pastBreeding(a, info = {}) {
    if (!a) return true;
    const st = a.fert && a.fert.state;
    if (st === 'old' || st === 'sterile') return true;
    if (a.infertile && !a.juv && st !== 'young' && st !== 'juvenile') return true;
    const b = info.fertilityAges;
    return !!(b && typeof a.age === 'number' && b.infertility != null && b.infertility < 900 && a.age >= b.infertility);
}

// One species' strands:
// { species, best: { S, L } (0..6, null: no gene data), ceiling (0..1 or
//   null), copies: Map(id -> { S, L } (0..2, null: no data)), carriers:
//   { S: [animal], L: [animal] }, sole: { S, L } (the only carrier or null),
//   past: Set(id) (past breeding), mean (the herd's own gene average 0..1,
//   null: no gene data), iStrands: [{ id, s }] (Immunity strands) }
// Copies are counted for every animal present; only those not past
// breeding set the best, are carriers and count for the mean and iStrands.
export function speciesStrands(model, species, info = {}) {
    const out = { species, best: { S: null, L: null }, ceiling: null, copies: new Map(), carriers: { S: [], L: [] }, sole: { S: null, L: null }, past: new Set(), mean: null, iStrands: [] };
    if (!model || !model.animals || !species) return out;
    const ix = withAges(model, species, info);
    const all = Array.from(model.animals.values()).filter(a => a.species === species && !a.exhibit && a.alive !== false);
    const vals = new Map();
    let sum = 0, n = 0;
    for (const a of all) {
        const v = { S: strandGood(a.genes, 'S'), L: strandGood(a.genes, 'L') };
        vals.set(a.id, v);
        if (pastBreeding(a, ix)) {
            out.past.add(a.id);
            continue;
        }
        for (const k of STRAND_GENES) if (v[k]) out.best[k] = Math.max(out.best[k] == null ? 0 : out.best[k], v[k][0], v[k][1]);
        const g = Object.values(ownGrades(a.genes));
        if (g.length) {
            sum += g.reduce((x, y) => x + y, 0) / g.length;
            n++;
        }
        const im = geneStrands(a.genes, 'I');
        if (im) for (const s of im) out.iStrands.push({ id: a.id, s });
    }
    out.mean = n ? sum / n : null;
    for (const a of all) {
        const v = vals.get(a.id);
        const c = {};
        for (const k of STRAND_GENES) c[k] = v[k] && out.best[k] != null ? (v[k][0] >= out.best[k] ? 1 : 0) + (v[k][1] >= out.best[k] ? 1 : 0) : null;
        out.copies.set(a.id, c);
        if (out.past.has(a.id)) continue;
        for (const k of STRAND_GENES) if (c[k] > 0) out.carriers[k].push(a);
    }
    for (const k of STRAND_GENES) out.sole[k] = out.carriers[k].length === 1 ? out.carriers[k][0] : null;
    if (out.best.S != null && out.best.L != null) out.ceiling = (2 * out.best.S + 2 * out.best.L + 24) / 48;
    return out;
}

// The copies that can still reach a young: none past breeding. { S, L } or null.
export function usefulCopies(stats, a) {
    const c = stats && a ? stats.copies.get(a.id) : null;
    if (!c) return null;
    return stats.past.has(a.id) ? { S: 0, L: 0 } : c;
}

// "V2 L1" ('' without gene data).
export function copiesText(c) {
    if (!c) return '';
    return STRAND_GENES.filter(k => c[k] != null).map(k => `${STRAND_LABEL[k]}${c[k]}`).join(' ');
}

// "Ceiling 87% · best V 5/6 (3 carry) · L 4/6 (only Fola)" ('' without gene
// data). The percentage is rounded down, as the game shows genes.
export function ceilingText(stats) {
    if (!stats || stats.ceiling == null) return '';
    const part = k => {
        const n = stats.carriers[k].length;
        const who = stats.sole[k] ? `only ${stats.sole[k].name || 'one'}` : `${n} carry`;
        return `${STRAND_LABEL[k]} ${stats.best[k]}/6 (${who})`;
    };
    return `Ceiling ${Math.floor(stats.ceiling * 100 + 1e-9)}% · best ${part('S')} · ${part('L')}`;
}

// x has at least y's copies of each best strand and more of one.
export function outclasses(x, y) {
    if (!x || !y || STRAND_GENES.some(k => x[k] == null || y[k] == null)) return false;
    return STRAND_GENES.every(k => x[k] >= y[k]) && STRAND_GENES.some(k => x[k] > y[k]);
}

// The Immunity its young would have with the herd (0..1, null without
// data): how far its two Immunity strands differ, locus by locus, from the
// other animals' strands (stats.iStrands), on average. Immunity is not passed
// on as a score; strands unlike the herd's are what keep the young immune.
export function youngImmunity(stats, a) {
    const own = a ? geneStrands(a.genes, 'I') : null;
    if (!own || !stats || !stats.iStrands) return null;
    let sum = 0, n = 0;
    for (const s of own) {
        for (const o of stats.iStrands) {
            if (o.id === a.id) continue;
            let d = 0;
            for (let i = 0; i < 6; i++) if (s[i] !== o.s[i]) d++;
            sum += d / 6;
            n++;
        }
    }
    return n ? sum / n : null;
}

// What an animal passes on (0..1, null without gene data): the young it
// would have with a partner like itself on its better Size and Longevity
// strands (2 x the better strand / 12 each), its own Fertility grade
// (conception uses it), and the Immunity of its young with the herd
// (youngImmunity; without stats, its own Immunity grade). Not its own
// average. (Without Immunity, Thin out let the herd's Immunity fall to
// 54-72% in a simulation of the owner's herds, 2026-10-21.)
export function breedingValue(a, stats = null) {
    const g = a && a.genes;
    const parts = [];
    for (const k of STRAND_GENES) {
        const v = strandGood(g, k);
        if (v) parts.push(2 * Math.max(v[0], v[1]) / 12);
    }
    const own = ownGrades(g);
    if (typeof own.fertility === 'number') parts.push(own.fertility);
    const im = stats ? youngImmunity(stats, a) : null;
    if (im != null) parts.push(im);
    else if (typeof own.immunity === 'number') parts.push(own.immunity);
    return parts.length ? parts.reduce((s, v) => s + v, 0) / parts.length : null;
}

// The carriers that must stay, from `animals` (the ones in habitats): per
// best strand the last two, one of each sex where possible (like Thin out's
// keepBest), the most copies first, then both strands, then breeding now.
// -> Map(id -> reason)
export function carrierKeepers(stats, animals, breedsNow = () => true) {
    const out = new Map();
    if (!stats) return out;
    for (const k of STRAND_GENES) {
        if (stats.best[k] == null) continue;
        const list = (animals || []).filter(a => !stats.past.has(a.id) && (stats.copies.get(a.id) || {})[k] > 0);
        const total = a => {
            const c = stats.copies.get(a.id);
            return (c.S || 0) + (c.L || 0);
        };
        list.sort((x, y) => stats.copies.get(y.id)[k] - stats.copies.get(x.id)[k] || total(y) - total(x)
            || (breedsNow(y) ? 1 : 0) - (breedsNow(x) ? 1 : 0) || (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0));
        const male = list.find(a => a.sex === Sex.Male);
        const female = list.find(a => a.sex === Sex.Female);
        const pick = male && female ? [male, female] : list.slice(0, 2);
        const why = `carries the best ${STRAND_NAME[k]} strand (${stats.best[k]}/6)`;
        for (const a of pick) if (!out.has(a.id)) out.set(a.id, why);
    }
    return out;
}

// Whether `a` is the last carrier of a best strand among `staying` (the
// animals in habitats that stay; `a` itself left out): what the game's most
// per sex may not send away, so the strand stays in the zoo. -> the reason,
// or ''.
export function lastCarrier(stats, a, staying) {
    if (!stats || stats.past.has(a.id)) return '';
    const mine = stats.copies.get(a.id) || {};
    for (const k of STRAND_GENES) {
        if (stats.best[k] == null || !(mine[k] > 0)) continue;
        const other = staying.some(b => b.id !== a.id && !stats.past.has(b.id) && (stats.copies.get(b.id) || {})[k] > 0);
        if (!other) return `the last carrier of the best ${STRAND_NAME[k]} strand (${stats.best[k]}/6)`;
    }
    return '';
}

// ------------------------------------------- the most 100% young
//
// The Breeding goal "Push the ceiling" (the owner, 2026-11-30): near the top
// what sells is a young that is 100% in all four genes, far above a 90% one,
// so the goal is the most such young, not the best average young. Per gene a
// pair has 4 equally likely strand combinations and the genes are drawn
// independently (565 trios of the owner's saves), so the chance of a 100%
// young is the product over the genes of (combinations at 100%) / 4:
// Vitality and Longevity need two 6/6 strands, Fertility and Immunity two
// strands that differ at all six loci. Mutation spoils about 1 in 5 of them
// (1 letter in 100), the same for every pair, so it is left out.
//
// Per species (perfectState):
//   ready    a pair can have a 100% young: the pair value adds its chance
//            (kinprogramme.js perfectWeight) and the best pairs stay
//   blocked  no pair can, but the herd has 6/6 Vitality and Longevity
//            strands: the needed-strands guard holds the animal a gene
//            depends on with a mate, until a young of theirs carries it
//   never    the herd's best Vitality or Longevity strand is below 6/6: only
//            a bought animal helps (the guard holds it once it is here)

export const PERFECT_GENES = Object.freeze(['size', 'longevity', 'fertility', 'immunity']);
export const PERFECT_NAME = Object.freeze({ size: 'Vitality', longevity: 'Longevity', fertility: 'Fertility', immunity: 'Immunity' });
const PERFECT_KEY = Object.freeze({ size: 'S', longevity: 'L', fertility: 'F', immunity: 'I' });

// Per gene, how many of the pair's 4 strand combinations give a 100% young
// (0..4): { size, longevity, fertility, immunity }, or null without data for
// all four.
export function perfectWays(m, f) {
    const per = offspringTwelfths(m && m.genes, f && f.genes);
    if (!per) return null;
    const out = {};
    for (const g of PERFECT_GENES) {
        if (!per[g]) return null;
        out[g] = per[g].filter(v => v === 12).length;
    }
    return out;
}

// The chance (0..1) that the pair's young is 100% in all four genes, or null
// without gene data.
export function perfectChance(m, f) {
    const w = perfectWays(m, f);
    return w ? PERFECT_GENES.reduce((p, g) => p * w[g] / 4, 1) : null;
}

// "1 in 8" ('none' for 0).
export function chanceText(p) {
    return p > 0 ? `1 in ${Math.round(1 / p)}` : 'none';
}

// The young's expected four-gene average (0..1; 0.5 without data), as
// kinprogramme.js youngQuality: it breaks ties.
function expectedYoung(m, f) {
    const per = offspringTwelfths(m && m.genes, f && f.genes);
    const genes = per ? Object.values(per) : [];
    if (!genes.length) return 0.5;
    return genes.reduce((s, v) => s + v.reduce((x, y) => x + y, 0) / 48, 0) / genes.length;
}

// Whether a present young of `a` (alive, not past breeding) already carries
// the strand it is held for: a 6/6 strand (Vitality, Longevity) or one of
// its own two strands (Fertility, Immunity).
function carriedOn(a, gene, others, past) {
    if (!others) return false;
    const k = PERFECT_KEY[gene];
    const mine = geneStrands(a.genes, k);
    const id = String(a.guid || a.id);
    return others.some(y => {
        if (y === a || (past && past.has(y.id)) || !(y.par || []).map(String).includes(id)) return false;
        if (gene === 'size' || gene === 'longevity') {
            const v = strandGood(y.genes, k);
            return !!v && Math.max(v[0], v[1]) >= 6;
        }
        const s = geneStrands(y.genes, k);
        return !!(s && mine) && s.some(x => mine.some(m => m.join('') === x.join('')));
    });
}

// One species' state for the goal. breeders: the animals that may breed now
// (kinprogramme.js perfectStateOf: the programme's breeders); related(m, f):
// the kin rule forbids the pair; stats: speciesStrands (the herd's best
// strands, juveniles included); others: the species' animals present (the
// held animals' young). -> {
//   state: 'ready' | 'blocked' | 'never' | null (no pair with gene data),
//   pairs: allowed pairs with gene data, ready: pairs with a chance,
//   best: { m, f, p } (the best chance, ties by the expected young) | null,
//   blocks: { gene: pairs with no 100% combination in it },
//   keep: Map(id -> why): never sent away (the best pairs; the held ones),
//   hold: [{ m, f, gene, why }]: placed together (the needed-strands guard) }
// The guard, per gene, at most one pair, an animal in at most one, and only
// for an animal with breeders of its own sex beside it (the only male of a
// herd breeds anyway):
//   - a door: one animal of a sex is in every pair with a 100% combination
//     in the gene (a bought one, say): it is held with its best mate there;
//   - a first carrier: no pair has one, and one or two breeders carry a 6/6
//     Vitality or Longevity strand: one is held with its best mate (one with
//     the other gene's 6/6 strand first), so its young carry it.
// The best mate: the most genes with a 100% combination, then the expected
// young. A hold ends once a young of the held animal carries the strand.
export function perfectState(breeders, related = null, stats = null, others = null) {
    const out = { state: null, pairs: 0, ready: 0, best: null, blocks: {}, keep: new Map(), hold: [] };
    for (const g of PERFECT_GENES) out.blocks[g] = 0;
    const list = (breeders || []).filter(Boolean);
    const pairs = [];
    for (const m of list.filter(a => a.sex === Sex.Male)) {
        for (const f of list.filter(a => a.sex === Sex.Female)) {
            if (related && related(m, f)) continue;
            const ways = perfectWays(m, f);
            if (!ways) continue;
            const p = PERFECT_GENES.reduce((x, g) => x * ways[g] / 4, 1);
            pairs.push({ m, f, ways, p, open: PERFECT_GENES.filter(g => ways[g] > 0).length, young: expectedYoung(m, f) });
            for (const g of PERFECT_GENES) if (!ways[g]) out.blocks[g]++;
        }
    }
    out.pairs = pairs.length;
    if (!pairs.length) return out;
    const top = Math.max(...pairs.map(x => x.p));
    out.ready = pairs.filter(x => x.p > 0).length;
    const byMate = (x, y) => y.open - x.open || y.p - x.p || y.young - x.young;
    if (top > 0) {
        out.state = 'ready';
        const best = pairs.filter(x => x.p >= top - 1e-12).sort((x, y) => y.young - x.young);
        out.best = { m: best[0].m, f: best[0].f, p: top };
        for (const x of best) {
            const why = `the best pair for a 100% young (${x.m.name || 'a male'} × ${x.f.name || 'a female'}, ${chanceText(top)})`;
            for (const a of [x.m, x.f]) if (!out.keep.has(a.id)) out.keep.set(a.id, why);
        }
        return out;
    }
    const b = stats && stats.best;
    out.state = b && ((b.S != null && b.S < 6) || (b.L != null && b.L < 6)) ? 'never' : 'blocked';
    const used = new Set();
    const free = x => !used.has(x.m.id) && !used.has(x.f.id);
    const rivals = a => list.filter(b => b !== a && b.sex === a.sex).length > 0;
    const holdPair = (x, gene, why) => {
        out.hold.push({ m: x.m, f: x.f, gene, why });
        for (const a of [x.m, x.f]) {
            used.add(a.id);
            out.keep.set(a.id, why);
        }
    };
    for (const g of PERFECT_GENES) {
        const open = pairs.filter(x => x.ways[g] > 0);
        if (open.length) {
            for (const side of ['m', 'f']) {
                const door = open[0][side];
                if (open.some(x => x[side] !== door) || used.has(door.id) || !rivals(door) || carriedOn(door, g, others, stats && stats.past)) continue;
                const mate = open.filter(free).sort(byMate)[0];
                if (mate) holdPair(mate, g, `held: the only ${side === 'm' ? 'male' : 'female'} whose young can be 100% in ${PERFECT_NAME[g]}`);
                break;
            }
            continue;
        }
        if (g !== 'size' && g !== 'longevity') continue;
        const k = PERFECT_KEY[g], other = g === 'size' ? 'L' : 'S';
        const six = (a, key) => {
            const v = strandGood(a.genes, key);
            return !!v && Math.max(v[0], v[1]) >= 6;
        };
        const carriers = list.filter(a => six(a, k));
        if (!carriers.length || carriers.length > 2 || !carriers.some(rivals)) continue;
        const carrierOf = x => (carriers.includes(x.m) && rivals(x.m) ? x.m : carriers.includes(x.f) && rivals(x.f) ? x.f : null);
        const cand = pairs.filter(x => free(x) && carrierOf(x) && !carriedOn(carrierOf(x), g, others, stats && stats.past));
        const partner = x => (carrierOf(x) === x.m ? x.f : x.m);
        const mate = cand.sort((x, y) => six(partner(y), other) - six(partner(x), other) || byMate(x, y))[0];
        if (mate) holdPair(mate, g, `held: brings the 6/6 ${PERFECT_NAME[g]} strand the pairs lack`);
    }
    return out;
}

// The state as plain data (for plans, logs and the windows): names, not
// animals. bestStrands: { S, L } (speciesStrands best) or null.
export function perfectSummary(st, bestStrands = null) {
    if (!st || !st.state) return null;
    const nm = a => (a && (a.name || `Animal ${a.id}`)) || '';
    return {
        state: st.state, pairs: st.pairs, ready: st.ready, blocks: Object.assign({}, st.blocks),
        best: st.best ? { m: st.best.m.id, f: st.best.f.id, mName: nm(st.best.m), fName: nm(st.best.f), p: st.best.p } : null,
        hold: st.hold.map(x => ({ m: x.m.id, f: x.f.id, mName: nm(x.m), fName: nm(x.f), gene: x.gene, why: x.why })),
        keep: Array.from(st.keep, ([id, why]) => ({ id, why })),
        bestStrands: bestStrands ? { S: bestStrands.S, L: bestStrands.L } : null,
    };
}

// One line for the Breeding window and the Auto panel ('' without data).
export function perfectText(s) {
    if (!s || !s.state) return '';
    if (s.state === 'ready') {
        const b = s.best;
        return `Best chance of a 100% young: ${chanceText(b.p)} (${b.mName} × ${b.fName}). ${s.ready} of ${s.pairs} pairs have a chance; Push the ceiling pairs for it and keeps the best pair.`;
    }
    let text;
    if (s.state === 'never') {
        const low = STRAND_GENES.filter(k => s.bestStrands && s.bestStrands[k] != null && s.bestStrands[k] < 6)
            .map(k => `${STRAND_NAME[k]} strand is ${s.bestStrands[k]}/6`);
        text = `No pair can have a 100% young: the herd's best ${low.join(' and its best ')}. Only a bought animal with a 6/6 strand changes that.`;
    }
    else {
        const worst = PERFECT_GENES.filter(g => s.blocks[g] > 0).sort((x, y) => s.blocks[y] - s.blocks[x]);
        const all = worst.filter(g => s.blocks[g] >= s.pairs);
        text = all.length
            ? `No pair can have a 100% young yet: ${all.map(g => PERFECT_NAME[g]).join(' and ')} rule${all.length > 1 ? '' : 's'} out all ${s.pairs} pairs.`
            : `No pair can have a 100% young yet (${worst.slice(0, 2).map(g => `${PERFECT_NAME[g]} rules out ${s.blocks[g]} of ${s.pairs}`).join(', ')}).`;
    }
    const holds = s.hold.map(x => `${x.mName} × ${x.fName} (${x.why.replace(/^held: /, '')})`);
    return holds.length ? `${text} Held together: ${holds.join('; ')}.` : text;
}

// ------------------------------------------------- the strand bonus
//
// Auto mode's pair value adds the young's expected copies of the herd's best
// Size and Longevity strands (kinprogramme.js strandBonus: "optimal haploid
// value" for strands that don't recombine), per gene only while that strand
// is rare: the bonus costs Fertility and Immunity, so once the strand is
// common the expected young decide again.

// The bonus's strands, per gene: the herd's best strand while its copies
// are at most `gate` of the herd's strands, else null. The herd as in
// herdBest: the animals in a habitat (not waiting at the trade centre, not
// stored) that are not past breeding, juveniles included. -> { best: { S,
// L } (0..6 or null), share: { S, L } (0..1 or null), n }
export function strandTargets(model, species, info = {}, gate = 0.5) {
    const out = { best: { S: null, L: null }, share: { S: null, L: null }, n: 0 };
    if (!model || !model.animals || !species) return out;
    const ix = withAges(model, species, info);
    const vals = [];
    for (const a of model.animals.values()) {
        if (a.species !== species || a.exhibit || a.alive === false || a.stored || !a.hab || a.lt === 'trade' || pastBreeding(a, ix)) continue;
        vals.push({ S: strandGood(a.genes, 'S'), L: strandGood(a.genes, 'L') });
    }
    out.n = vals.length;
    for (const k of STRAND_GENES) {
        const has = vals.filter(v => v[k]);
        if (!has.length) continue;
        const best = Math.max(...has.map(v => Math.max(v[k][0], v[k][1])));
        const copies = has.reduce((s, v) => s + (v[k][0] >= best ? 1 : 0) + (v[k][1] >= best ? 1 : 0), 0);
        out.share[k] = copies / (2 * has.length);
        if (out.share[k] <= gate + 1e-9) out.best[k] = best;
    }
    return out;
}

// The young's expected copies of the strands in `best` ({ S, L }, null:
// left out): each parent passes one of its two strands, so a parent with c
// copies gives one with chance c / 2. Summed over the genes (0..4).
export function youngCopies(m, f, best) {
    let sum = 0;
    for (const k of STRAND_GENES) {
        if (!best || best[k] == null) continue;
        for (const p of [m, f]) {
            const v = p && strandGood(p.genes, k);
            if (v) sum += ((v[0] >= best[k] ? 1 : 0) + (v[1] >= best[k] ? 1 : 0)) / 2;
        }
    }
    return sum;
}

// ----------------------------------------- better strands elsewhere
//
// Animals outside the herd (on the market, in Animal Storage, waiting at the
// trade centre) that carry a better Size or Longevity strand than any animal
// in the herd's habitats: the only way to raise its ceiling (the developer,
// 2026-10-28: no wild dog had a Longevity strand above 5/6, and the market
// shows only the grades). strandmark.js keeps the herd's best for the hub,
// where the park is not loaded; badges.js and kinboard.js show the marks.

// The herd's best strands per species: the animals in a habitat (not
// waiting at the trade centre, not stored) that are not past breeding,
// juveniles included. -> Map(species id -> { S, L, n }) (0..6; species
// without gene data left out).
export function herdBest(model) {
    const out = new Map();
    if (!model || !model.animals) return out;
    const ages = new Map();
    for (const a of model.animals.values()) {
        if (!a.species || a.exhibit || a.alive === false || a.stored || !a.hab || a.lt === 'trade') continue;
        if (!ages.has(a.species)) ages.set(a.species, withAges(model, a.species, {}));
        if (pastBreeding(a, ages.get(a.species))) continue;
        const s = strandGood(a.genes, 'S'), l = strandGood(a.genes, 'L');
        if (!s || !l) continue;
        const key = speciesId(a.species);
        const b = out.get(key) || { S: 0, L: 0, n: 0 };
        b.S = Math.max(b.S, s[0], s[1]);
        b.L = Math.max(b.L, l[0], l[1]);
        b.n++;
        out.set(key, b);
    }
    return out;
}

// A gene's two strands as good letters (A, B) each, from the game's
// genetic identity: six loci, each written as strand A's letter then strand
// B's ("[STRING_LITERAL:Value=|AC|]": GenealogyPopup.getAnimalToleranceBarData
// writes tGenes[i] .. tGenes[i + 6]). -> [a, b] (0..6), or null when a locus
// is missing or unknown ('?').
export function strandsFromLoci(loci) {
    if (!Array.isArray(loci) || loci.length !== 6) return null;
    let a = 0, b = 0;
    for (const raw of loci) {
        const s = String(raw == null ? '' : raw);
        const m = /\|([A-Za-z])([A-Za-z])\|/.exec(s) || /^\s*([A-Za-z])([A-Za-z])\s*$/.exec(s);
        if (!m) return null;
        if (/[AB]/.test(m[1].toUpperCase())) a++;
        if (/[AB]/.test(m[2].toUpperCase())) b++;
    }
    return [a, b];
}

// An animal's best strands against the herd's (best: { S, L }), per gene:
// { value, exact, beats, best }. From its strands ([a, b]) when known: its
// better strand. Else from its grade alone (0..1, as the game shows it):
// t twelfths of good letters on both strands mean the better strand has at
// least ceil(t / 2) (not exact; it may be more). beats: better for sure.
// own: { S, L } strands or null; grades: { S, L } or null.
export function strandEdge(own, grades, best) {
    const out = {};
    for (const k of STRAND_GENES) {
        const b = best ? best[k] : null;
        if (typeof b !== 'number') continue;
        const s = own && own[k];
        if (s) {
            const v = Math.max(s[0], s[1]);
            out[k] = { value: v, exact: true, beats: v > b, best: b };
            continue;
        }
        const g = grades ? grades[k] : null;
        if (typeof g !== 'number' || !isFinite(g)) continue;
        const v = Math.ceil(Math.round(Math.max(0, Math.min(1, g)) * 12) / 2);
        out[k] = { value: v, exact: false, beats: v > b, best: b };
    }
    return out;
}

// "L6", "V6 L5+" (+: at least, from the grade alone); '' when it beats none.
// labels: per gene (the market badge's "V" is its value: Vit, Long there).
export function strandEdgeText(edge, labels = STRAND_LABEL) {
    return STRAND_GENES.filter(k => edge && edge[k] && edge[k].beats).map(k => `${labels[k]}${edge[k].value}${edge[k].exact ? '' : '+'}`).join(' ');
}

// The same in words, for a tooltip ('' when it beats none). where: the
// herd's zoo, or ''.
export function strandEdgeWords(edge, where = '') {
    const parts = STRAND_GENES.filter(k => edge && edge[k] && edge[k].beats).map(k => {
        const e = edge[k];
        return `a ${STRAND_NAME[k]} strand of ${e.exact ? '' : 'at least '}${e.value}/6 (your best: ${e.best}/6)`;
    });
    if (!parts.length) return '';
    return `Better than any in your herd${where ? ` at ${where}` : ''}: ${parts.join(' and ')}.`;
}

// The herd's best for the hub (prefs.js, at most maxChars of it):
// 'Dog_AfricanWild:65,Lion:54' (Size then Longevity), the species with
// the most animals first when it has to be cut.
export function encodeHerdBest(best, maxChars = 1500) {
    const list = Array.from(best || [], ([sp, b]) => ({ sp: speciesId(sp), b })).filter(x => x.sp && /^[A-Za-z0-9_]+$/.test(x.sp))
        .sort((x, y) => y.b.n - x.b.n || (x.sp < y.sp ? -1 : 1));
    const out = [];
    let len = 0;
    for (const { sp, b } of list) {
        const item = `${sp}:${b.S}${b.L}`;
        if (len + item.length + 1 > maxChars) break;
        out.push(item);
        len += item.length + 1;
    }
    return out.sort().join(',');
}

// -> Map(species id -> { S, L })
export function decodeHerdBest(text) {
    const out = new Map();
    for (const item of String(text || '').split(',')) {
        const m = /^([A-Za-z0-9_]+):([0-6])([0-6])$/.exec(item);
        if (m) out.set(m[1], { S: Number(m[2]), L: Number(m[3]) });
    }
    return out;
}
