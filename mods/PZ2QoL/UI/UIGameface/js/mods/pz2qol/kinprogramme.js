// Breeding programme: the best layout of one species' breeders across its
// habitats, for genetics. Pure, no game imports (Node tests).
//
// Objective (higher is better), summed over the habitats:
//   + each breeding pair's value: expected young (the mean of the predicted
//     fertility, immunity, size and longevity, by the game's own gene
//     formula) x the chance of conception (the game's own probability, by
//     fertility grade) x how long the pair can breed (fertile years left of
//     the one that ages out first; old or infertile animals are not
//     breeders). With the goal 'ceiling' the young plus perfectWeight x the
//     chance of a 100% young (kinstrands.js perfectChance; what sells near
//     the top, the owner 2026-11-30), and a held pair of the needed-strands
//     guard (kinstrands.js perfectState) gets holdBonus, so it is placed
//     together. With the strand bonus (strandBonus,
//     Auto mode) the young plus its expected copies of the herd's best Size
//     and Longevity strands while they are rare (kinstrands.js strandTargets)
//   - relatives living together: a related, fertile male-female pair in one
//     habitat is a heavy penalty, so the search removes it
//   - adults over the habitat's room, breeders over the group make-up
//   + a little per distinct family line (room to swap partners later)
// minus the cost of the moves: each moved animal, joining an established
// group, separating monogamous mates (they mourn).
//
// Monogamous mates living together pair only with each other, as the game
// lets them (groupPairs); a breeder whose monogamous mate does not breed
// pairs with no one while they share a habitat.
//
// Group make-up (groupRule): m males with f females. 1:1 pairs, 1:3 a male
// with three females, 1:any a harem (one breeding male per habitat), any:1
// one breeding female per habitat, or mixed groups (every female with her
// best unrelated male). First found: the player's choice for the species,
// packs where only the leader male and the leader female mate (below), the
// game's most of each sex per habitat (its mixed-group limits), a harem
// where only the leader male mates (info.leaderMale), one breeding female per
// habitat where only the leader female mates (info.leaderFemale; she counts
// once, with one male), the game's own social groups for
// the species, the mating system. In a habitat each male breeds with up to
// f/m females (each female with up to m/f males) and the pairs are the best
// possible set (maxWeightPairs, exact). Breeders beyond what the other sex
// needs (1:3 with 4 females: 2 males) or over the game's most per sex are a
// penalty, so the surplus moves on, and open places draw breeders in from
// the trade centre and from other habitats' surplus.
//
// Packs (rule.pack): where the game lets only the leader male and the leader
// female mate (both leader flags: African wild dog, grey wolf, small-clawed
// otter, Eurasian beaver, siamang, golden lion tamarin) a habitat has one
// breeding pair, its leaders: per sex the leader now (the game's alpha flag)
// while it stays, else the eldest adult of that sex there (the game promotes
// the eldest, Social_LeadershipRules; packLeaders). Only that pair scores,
// and only it counts as related; the other adults are pack members that take
// room. So a strong animal that does not lead breeds nothing, and the search
// moves it where it leads, with the ones that would lead instead moved out
// (installLeaders). Non-breeding adults stay (no make-up places to fill); an
// old one that would lead blocks its pack (Auto mode sends it away first,
// kinautocore.js leaderBlockers). Until 2026-10-28 a pack counted as 1:1
// pairs: Cradle #2's four wild dog packs of 5 to 9 were planned as many
// pairs, while the eldest led them and their young would average 55-68 in a
// herd averaging 69.
//
// Habitat room (adults of this species) comes from the species' social
// maximum and the habitat's space (the game's rule: space for the first
// animal and for each one more, habitatCapacity). The young living there
// keep their places (2026-10-28; until then they did not count, the
// developer 2026-10-19). Young waiting at the trade centre go back to a
// habitat (option youngBack): their mother's, else their father's, else
// the one with the most room. The programme never sends a juvenile to the
// trade centre.
//
// Non-breeding adults (contraception, infertile, too old) don't breed, but
// they fill the make-up's places (option spareOut, on by default; developer
// 2026-10-19: a 1:1 Eurasian lynx habitat kept a contracepted second male
// for ever). The search places the breeders as if those places were free;
// then each habitat keeps only as many non-breeders of each sex as the
// make-up still has room for (contraception first, then the best genes)
// and sends the rest to the trade centre (keepSpares). A pregnant, pinned or
// away animal, and any with a mixed make-up, stays and counts as before.
//
// Breeders waiting at the trade centre (bought, or sent there) count as
// breeders with no group: the search may bring them into a habitat
// (option useTradeCentre, on by default).
//
// Pregnant breeders are pinned where they are (she can't be sold and has to
// give birth first): they still count in their group and can anchor it (the
// search brings partners to her), but no step ever moves one. Each pregnant
// female gets contraception advice (contraceptionAdvice, below).
//
// Search (solveLayout), the same answer every time for the same zoo:
//   - few breeders (up to exactLimit layouts): every layout is scored, the
//     best wins (ties: fewer moves);
//   - more: local search from the current layout (move one breeder, swap
//     two, move a male and a female together into a habitat) and each sex
//     placed at once given the other (reassign: an exact assignment of the
//     plentiful sex to the habitats' room and partners); then rounds of a
//     kick (one or two breeders of the scarce sex, often a group's head,
//     moved at random and the rest placed again around them) or a ruin and
//     recreate (the breeders of one or two habitats, or a few at random,
//     taken out and put back where they do the most good, a male and a
//     female as a new group). Simulated annealing decides whether to keep
//     each round, and the best layout seen is kept. A seeded random source,
//     an evaluation budget, and a time cap as a safety net.
// One line for the detailed log: the make-up, its limits and each group
// (`kin prog_*_done`: the room and targets the plan was made with).
export function programmeLogData(r) {
    if (!r || !r.rule) return {};
    const rule = r.rule;
    return {
        makeup: ratioKey(rule), source: rule.source, system: rule.system, maxM: rule.maxMales, maxF: rule.maxFemales,
        groups: (r.groups || []).map(g => `${g.hab}:${g.males}m${g.females}f/${g.capacity == null ? '-' : g.capacity}+${g.staying || 0}`).join(' '),
        moves: r.moves ? r.moves.length : 0, score: Math.round(r.score * 1000) / 1000,
    };
}

// The deep engine (opts.engine 'deep', solveDeep below) runs the same steps
// from many starts after the Classic plan, with exact repairs; the player
// picks how many starts and how long (the board's Optimiser options).
// Then every move the result does not need is undone (an equal layout with
// fewer moves wins). A habitat's score is cached by who lives there, and a
// step only scores again the habitats it changes. Checked against every
// layout on small zoos and against long runs on big ones
// (tests/kinprogramme.test.mjs).
import { predictOffspring, Sex, fertileNow, ownGrades, relationWord } from './kincore.js';
import { TRADE, normalizeAssignments, assignedHabitatsOf, habitatAllowedFor } from './kinboardcore.js';
import { perfectChance, perfectState, perfectSummary, speciesStrands, strandTargets, youngCopies } from './kinstrands.js';

export const PROGRAMME_DEFAULTS = Object.freeze({
    // the breeding goal (kinprogtune.js "Breeding goal"): 'average' pairs for
    // the best expected young, 'ceiling' for the most 100% young
    goal: 'average',
    // 'ceiling': a 100% young is worth this much expected young (0..1 units):
    // a pair's young + perfectWeight x its chance of a 100% young. 2: in a
    // simulation of the owner's gazelles (12 paired seeds, 25 years,
    // 2026-11-30) 0.5, 1, 2 and 10 all gave 2-2.6x the 100% young of 6efe7e8;
    // 2 the most expected ones with the smallest dip in the herd's average
    perfectWeight: 2,
    // 'ceiling': a pair held by the needed-strands guard, over its value
    // (below the room and make-up penalties, so it never breaks them)
    holdBonus: 1,
    // the strand bonus (Auto mode; kinprogtune.js "Strand bonus"): a pair's
    // young + this x the young's expected copies of the herd's best Size and
    // Longevity strands / 4, per gene only while its copies are at most
    // strandGate of the herd's strands (kinstrands.js strandTargets). 0: off
    strandBonus: 0,
    strandGate: 0.5,
    // who counts as related (relatedBy): 'pedigree' | 'genes', and the young's
    // expected Fertility and Immunity a 'genes' pair of close kin must reach
    kinRule: 'pedigree',
    kinFloor: 0.5,
    moveCost: 0.04,          // per moved animal, in pair-value units (0..1)
    bondBreakCost: 0.15,     // separating two monogamous mates (mourning)
    outsiderCost: 0.02,      // joining a habitat that already has this species
    relatedPenalty: 2,       // per related fertile pair living together
    // Room and make-up are hard limits in practice: each penalty is well
    // above the best pair's value (0..1) and the line bonus, so no layout
    // gains by going over (2026-10-18: 1 let a third Sumatran tiger in once
    // Best genetics had no move cost).
    overCapacityPenalty: 2,  // per adult over capacity
    structurePenalty: 2,     // per breeder over the group make-up or the game's most per sex
    lineBonus: 0.01,         // per distinct family line in a habitat (future flexibility; not in packs)
    // packs: an animal sent to the trade centre, over the move's cost: more
    // than joining another pack, so one that must make way for new leaders
    // stays in the zoo where a pack can take it (2026-10-28: with moves free,
    // Cradle #2's young wild dogs went to the trade centre); one with under
    // packKeepYears of breeding left the other way round (a third of it to
    // join another pack: it goes while it can be traded, as Thin out's
    // retireYears)
    packLeaveCost: 0.03,
    packKeepYears: 1.5,
    // packs (Auto mode; off: bondBreakCost, flat): a broken bond costs the
    // litters the mourning mate loses, mournWeight x the pair value of the
    // pack it leads in the plan per year of mourning (info.mourningSeasons,
    // else 4 seasons); nothing when it won't lead. Who mourns: 'both' (the
    // one that moves too; the game's rule is not known, and the simulator
    // kept its litters either way), or 'stayer' (the mate left behind, or
    // when both leave, the one moved second: Auto mode moves the one that
    // leads first; lost as many litters as before if movers mourn too).
    // interbirth: a pack whose leader female has
    // young under this many years old skips a year of that anyway (an
    // African wild dog mother never litters two summers running, the saves
    // 16 of 16), so one year less is lost. 0: off (the simulator lost more
    // litters with it: 3.3 against 1.1 in 15 years, 2026-10-28)
    packMourn: false,
    mourner: 'both',
    mournWeight: 0.5,
    interbirth: 0,
    maxEvaluations: 600000,  // search budget: layout changes scored (about 0.4 s for 100 breeders)
    timeBudgetMs: 1500,      // safety net: stop searching after this long
    exactLimit: 20000,       // score every layout when there are no more than this many
    defaultCapacity: 8,
    useTradeCentre: true,    // breeders waiting at the trade centre may join a group
    spareOut: true,          // non-breeding adults over the make-up go to the trade centre
    youngBack: true,         // young waiting at the trade centre go back to a habitat
    ratio: 'auto',           // the player's group make-up (RATIO_CHOICES); 'auto': the game's
    seed: 0,                 // mixed into the zoo's own seed (tests)
    // the engine: 'classic' (one search, a few seconds) or 'deep' (many
    // starts and exact repairs, as long as the player allows)
    engine: 'classic',
    starts: 12,              // deep: searched starts (after the Classic plan, start 0)
    effort: 1,               // deep: rounds per start, times the classic search's
    patience: 0,             // deep: stop after this many rounds (of 4 starts) without a better plan (0: never)
    repair: 'light',         // deep: exact repairs, 'off' | 'light' | 'strong'
    warm: null,              // deep: the Classic plan's moves [{id, to}] (start 0)
    resume: null,            // deep: { round, base: [{id, to}] } from a stopped run (Continue)
    classic: { maxEvaluations: 3000000, timeBudgetMs: 6000 }, // deep: start 0 when no warm plan
    wallLimitMs: Infinity,   // deep: wall-clock limit
    stop: null,              // deep: () => true ends the search (the best so far is kept)
    onStart: null,           // deep: ({ done, planned, bestStart, total, ms }) after each start
    // Auto mode only (kinautocore.js; unset: the same plan as before): ids of
    // breeders that count where they are but never move (hands off, moved
    // by the player, sent away by Auto), like a pregnant one
    pinIds: null,
    // Auto mode only: breeders it moved lately that may move once more when
    // that gains cooledCost each (kinautocore.js AUTO_LIMITS.waiveGain), never
    // back to a habitat they left lately: Map(id -> [habitat ids]) or
    // { id: [...] }
    cooled: null,
    cooledCost: 0.1,
});

// "Fewer moves <-> Best genetics": the optimiser's cost per moved animal
// (and for joining an established group: the default unless given). Best
// genetics counts no move cost at all (developer, 2026-10-18); a move that
// gains nothing is still undone at the end. The board's slider and Auto
// mode's setting.
export const PROGRAMME_STEPS = Object.freeze([
    Object.freeze({ label: 'Fewest moves', cost: 0.15 }),
    Object.freeze({ label: 'Fewer moves', cost: 0.08 }),
    Object.freeze({ label: 'Balanced', cost: 0.04 }),
    Object.freeze({ label: 'Best genetics', cost: 0, outsider: 0 }),
]);
export const PROGRAMME_DEFAULT_STEP = 3; // Best genetics (developer, 2026-10-18)

const MATING = new Set(['monogamy', 'polygyny', 'polyandry', 'mixed']);
const EPS = 1e-9;
const AWAY = 'away';

function fertGrade(a) {
    const g = a.genes && a.genes.F;
    if (typeof g !== 'string') return null;
    const s = g.length === 12 ? g.split('') : g.split('.');
    if (s.length !== 12) return null;
    let d = 0;
    for (let i = 0; i < 6; i++) if (s[i] !== s[i + 6]) d++;
    return d; // 0..6, the game's fertility grade x 6
}

// The animal's age limits and state decide whether it breeds.
export function isBreeder(a, info = {}) {
    if (!a || a.exhibit || a.juv || a.alive === false) return false;
    if (a.contra) return false;
    if (a.infertile) return false;              // sterile (contraception handled above)
    const st = a.fert && a.fert.state;
    if (st === 'old' || st === 'young' || st === 'sterile') return false;
    const bounds = info.fertilityAges;
    if (bounds && typeof a.age === 'number') {
        if (bounds.maturity != null && a.age < bounds.maturity) return false;
        if (bounds.infertility != null && bounds.infertility < 900 && a.age >= bounds.infertility) return false;
    }
    return a.sex === Sex.Male || a.sex === Sex.Female || a.sex === Sex.Unisex;
}

// Conception chance for a pair: the game's own table by fertility grades
// (info.conception[fM][fF], 0..1), else a fertility-based estimate.
export function conceptionChance(m, f, info = {}) {
    const fm = fertGrade(m), ff = fertGrade(f);
    const t = info.conception;
    if (t && fm != null && ff != null && t[fm] && typeof t[fm][ff] === 'number') return t[fm][ff];
    if (fm == null || ff == null) return 0.5;
    return Math.max(0.05, Math.min(1, (fm + ff) / 12));
}

// Fertile years left (null: unknown or for life): the snapshot's
// fertility, else the species' fertility ages from the game.
export function fertileYearsLeft(a, info = {}) {
    if (a.fert && a.fert.yearsLeft != null) return a.fert.yearsLeft;
    const b = info.fertilityAges;
    if (b && typeof a.age === 'number' && b.infertility != null && b.infertility < 900) return Math.max(0, b.infertility - a.age);
    return null;
}

// How long a pair can breed, as a weight 0.25..1: full when both have at
// least `horizon` fertile years left (a third of the species' fertile span,
// at least 2 years), less as the first of them ages out.
export function longevityWeight(m, f, info = {}) {
    const left = [fertileYearsLeft(m, info), fertileYearsLeft(f, info)].filter(v => v != null);
    if (!left.length) return 1;
    const b = info.fertilityAges;
    const span = b && b.infertility != null && b.infertility < 900 && b.maturity != null ? b.infertility - b.maturity : null;
    const horizon = Math.max(2, span != null ? span / 3 : 3);
    return Math.max(0.25, Math.min(1, Math.min(...left) / horizon));
}

// Expected young genetics (0..1): mean of the predicted means.
export function youngQuality(m, f) {
    const pred = predictOffspring(m.genes, f.genes);
    if (!pred) return 0.5;
    const vals = ['fertility', 'immunity', 'size', 'longevity'].map(k => pred[k] && pred[k].mean).filter(v => typeof v === 'number');
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0.5;
}

// ---------------------------------------------------------- group make-up

// What the player can pick per species ('auto': the game's facts).
// '1:*' one male with any number of females (a harem), '*:1' the reverse.
export const RATIO_CHOICES = Object.freeze(['auto', '1:1', '1:2', '1:3', '1:4', '1:5', '1:*', '2:1', '3:1', '*:1', 'mixed']);

// '1:3' -> { m: 1, f: 3 }, '1:*' -> { m: 1, f: Infinity }, 'mixed' ->
// 'mixed'; anything else (or 'auto') -> null. One side is always 1.
export function parseRatio(s) {
    const t = String(s == null ? '' : s).trim();
    if (t === 'mixed') return 'mixed';
    const x = /^(\d+|\*):(\d+|\*)$/.exec(t);
    if (!x) return null;
    const n = v => (v === '*' ? Infinity : parseInt(v, 10));
    const m = n(x[1]), f = n(x[2]);
    if (!(m >= 1) || !(f >= 1) || (m !== 1 && f !== 1)) return null;
    return { m, f };
}

// Counts of males and females -> the nearest 1:k or k:1.
export function reduceRatio(males, females) {
    if (!(males > 0) || !(females > 0)) return null;
    if (females >= males) return { m: 1, f: Math.max(1, Math.round(females / males)) };
    return { m: Math.max(1, Math.round(males / females)), f: 1 };
}

// '1:3', '1:*', 'mixed'...: a rule's make-up in RATIO_CHOICES words.
export function ratioKey(rule) {
    if (!rule || rule.m == null) return 'mixed';
    const w = v => (v === Infinity ? '*' : String(v));
    return `${w(rule.m)}:${w(rule.f)}`;
}

const harem = r => !!r && r.m === 1 && r.f > 1;
const reverseHarem = r => !!r && r.f === 1 && r.m > 1;
// a make-up that agrees with the mating system
function fitsSystem(r, system) {
    if (system === 'monogamy') return r.m === 1 && r.f === 1;
    if (system === 'polygyny') return harem(r);
    if (system === 'polyandry') return reverseHarem(r);
    return true;
}
const SYSTEM_RATIO = {
    monogamy: { m: 1, f: 1 },
    polygyny: { m: 1, f: Infinity },
    polyandry: { m: Infinity, f: 1 },
};
const GROUP_ORDER = ['mixed', 'mixedLarge', 'pair'];

// The game's own most adults per sex (Requirements_GroupComposition): in a
// mixed group (info.sexMax: gameMales, gameFemales) and in a one-sex
// (bachelor) group (info.bachelorMax: bachelorMales, bachelorFemales). Apart
// from the make-up the programme aims for; Thin out holds to them
// (kincull.js sexLimit). Only the ones the game gave.
function gameLimits(info, caps) {
    const o = {};
    const b = info && info.bachelorMax && typeof info.bachelorMax === 'object' ? info.bachelorMax : {};
    if (caps.male > 0) o.gameMales = Math.floor(caps.male);
    if (caps.female > 0) o.gameFemales = Math.floor(caps.female);
    if (b.male > 0) o.bachelorMales = Math.floor(b.male);
    if (b.female > 0) o.bachelorFemales = Math.floor(b.female);
    return o;
}

// How the species' breeders form groups:
//   m, f                 m males with f females (null: mixed groups)
//   maxMales, maxFemales the game's most breeders of a sex per habitat (or null)
//   pack                 one breeding pair per habitat, its leaders (the game
//                        lets only the leader male and female mate)
//   source               'yours' (the player's choice), 'leaders' (a pack: the
//                        game's mating rules), 'game' (the game's most
//                        per sex), 'groups' (the game's social groups for the
//                        species), 'mating' (the mating system; 'mixed' for
//                        Polygyandry, where both sexes take several mates),
//                        'none' (no mating system the mod could read)
//   system               the mating system ('mixed' when unknown)
//   solitary             the game's groups are all of one sex (male alone,
//                        female alone, bachelor groups): a solitary species
// info.sexMax = { male, female } and info.groups = [{ kind, m, f }] come
// from the game (Kin.SpeciesInfo); choice is a RATIO_CHOICES entry.
export function groupRule(info = {}, choice = 'auto') {
    const known = MATING.has(info && info.mating);
    const system = known ? info.mating : 'mixed';
    const caps = info && info.sexMax && typeof info.sexMax === 'object' ? info.sexMax : {};
    const allGroups = (info && Array.isArray(info.groups) ? info.groups : []).filter(g => g && typeof g === 'object');
    const solitary = allGroups.length > 0 && allGroups.every(g => !(g.m > 0 && g.f > 0));
    // without the game's most per sex: at most the group size less one (the
    // other sex must fit too); a group of 2 (tigers) is one male and one female
    const social = info && info.social && info.social.max >= 2 ? Math.floor(info.social.max) : null;
    const derived = social != null ? social - 1 : null;
    const out = (r, source) => Object.assign({
        m: r ? r.m : null,
        f: r ? r.f : null,
        maxMales: caps.male > 0 ? Math.floor(caps.male) : derived,
        maxFemales: caps.female > 0 ? Math.floor(caps.female) : derived,
        source,
        system,
        solitary,
    // the game's own limit of one adult male per mixed group (Thin out sends
    // a second one away even with room, kincull.js)
    }, caps.male > 0 && Math.floor(caps.male) === 1 ? { oneMale: true } : {}, gameLimits(info, caps));
    const mine = parseRatio(choice);
    if (mine) return out(mine === 'mixed' ? null : mine, 'yours');
    // only the leader male and the leader female mate (the monogamous pack
    // species): one breeding pair per habitat, its leaders (packLeaders)
    if (info && info.leaderMale === true && info.leaderFemale === true) return Object.assign(out({ m: 1, f: 1 }, 'leaders'), { pack: true });
    // only the group's leader male mates (the game's mating rules,
    // info.leaderMale; Plains zebra): a harem, one breeding male per habitat,
    // whatever the per-sex limits allow (they still cap the males)
    if (info && info.leaderMale === true && system !== 'monogamy' && system !== 'polyandry') return out({ m: 1, f: Infinity }, 'game');
    // only the leader female mates (meerkat, spotted hyena): one breeding
    // female per habitat, with one male for her (partnersPer, overStructure)
    if (info && info.leaderFemale === true && system !== 'monogamy' && system !== 'polygyny') return out({ m: Infinity, f: 1 }, 'game');
    const fromCaps = reduceRatio(caps.male, caps.female);
    if (fromCaps && fitsSystem(fromCaps, system)) return out(fromCaps, 'game');
    const groups = allGroups.filter(g => g.m > 0 && g.f > 0);
    const rank = g => {
        const i = GROUP_ORDER.indexOf(g.kind);
        return i < 0 ? GROUP_ORDER.length : i;
    };
    for (const g of groups.slice().sort((x, y) => rank(x) - rank(y))) {
        const r = reduceRatio(g.m, g.f);
        if (r && fitsSystem(r, system)) return out(r, 'groups');
    }
    if (SYSTEM_RATIO[system]) return out(SYSTEM_RATIO[system], 'mating');
    // Polygyandry (both sexes take several mates; the Zoopedia's
    // "Promiscuous", e.g. tigers and bears): mixed groups, as the game says
    if (known) return out(null, 'mating');
    return out(null, 'none');
}

// The game's social group kinds (Kin.SpeciesInfo `groups[].kind`) in words.
export const GROUP_KIND_WORDS = Object.freeze({
    mixed: 'mixed group', mixedLarge: 'large mixed group', pair: 'breeding pair', maleBachelor: 'male group',
    femaleBachelor: 'female group', maleSolitary: 'male alone', femaleSolitary: 'female alone',
});

// Why the make-up is not known (groupRule source 'none'), with what the game
// did give: its mating rule as it came when the mod could not read it
// (info.matingRaw), and its groups, which then have no group with both sexes
// (all one sex: a solitary species; or none at all).
export function unknownMakeupText(info = {}) {
    const groups = (info && Array.isArray(info.groups) ? info.groups : []).filter(g => g && typeof g === 'object');
    const raw = info && info.matingRaw != null && String(info.matingRaw) !== '' ? String(info.matingRaw) : null;
    const rule = raw ? `The game's mating rule came as "${raw}", which the mod can't read` : 'The game gave no mating rule';
    const solitary = groups.length > 0 && groups.every(g => !(g.m > 0 && g.f > 0));
    let about;
    if (!groups.length) about = 'and no group make-up';
    else {
        const list = groups.map(g => `${GROUP_KIND_WORDS[g.kind] || g.kind || 'group'}: ${g.m || 0} ♂ ${g.f || 0} ♀`).join(', ');
        about = solitary ? `and its groups are all of one sex (${list}), as for a solitary species` : `and its groups (${list}) don't say`;
    }
    const max = info && info.social && info.social.max > 0 ? `, up to ${info.social.max} adults per habitat` : '';
    return `${rule}, ${about}. Mixed groups are assumed: each female with her best unrelated male${max}. `
        + 'If you know how it breeds, choose the make-up with the arrows (kept for this zoo).';
}

// The auto make-up when the game's group rules (its animal database:
// mixed-group limits, leader-only mating; Kin.SpeciesInfo) were not read:
// why, and where the make-up came from instead. '' when they were read or
// the player chose the make-up.
const MAKEUP_FROM = { leaders: "the game's mating rules", game: "the game's per-sex limits", groups: "the game's social groups", mating: 'the mating system', none: 'a guess (mixed groups)' };
export function makeupDbNote(info = {}, rule = null) {
    if (!info || !info.dbStatus || (rule && rule.source === 'yours')) return '';
    const from = (rule && MAKEUP_FROM[rule.source]) || "the game's other data";
    return `The game's group rules could not be read (${info.dbStatus}), so the auto make-up comes from ${from}. `
        + 'If it is wrong (two males together where the game allows one), choose it with the arrows.';
}

// Partners per animal: a male breeds with up to `male` females, a female
// with one male (her best). A female has one litter a cycle however many
// males she lives with, so under a reverse harem (k:1, *:1) the extra males
// add no young (they counted as more breeding pairs until 2026-10-22: one
// meerkat female drew 7 males in).
function partnersPer(rule) {
    if (!rule || rule.m == null) return { male: Infinity, female: 1 }; // mixed: each female her best male
    return { male: rule.m === 1 ? rule.f : 1, female: 1 };
}

// Breeding males a reverse harem allows per breeding female: k for k:1, one
// for *:1 (only the leader female breeds; one male for her is enough).
function malesPerFemale(r) {
    return r.m === Infinity ? 1 : r.m;
}

// The breeders a habitat with room for `room` adults asks for under the
// make-up: { males, females }, the most pairs (ties: fewer of the scarce
// sex), within the game's most per sex. null for mixed groups.
export function groupTarget(rule, room) {
    if (!rule || rule.m == null || !(room >= 1)) return null;
    room = Math.floor(room);
    // a pack: its leader pair (the other adults are pack members)
    if (rule.pack) return { males: room >= 2 ? 1 : 0, females: 1 };
    // one breeding female per habitat (*:1): her and one male
    if (rule.m === Infinity && rule.f === 1) return { males: room >= 2 && (rule.maxMales ?? 1) >= 1 ? 1 : 0, females: 1 };
    const scarceIsMale = rule.m === 1;
    const k = scarceIsMale ? rule.f : rule.m;               // partners of one scarce-sex animal
    const capScarce = (scarceIsMale ? rule.maxMales : rule.maxFemales) ?? Infinity;
    const capOther = (scarceIsMale ? rule.maxFemales : rule.maxMales) ?? Infinity;
    let best = null;
    for (let s = 1; s <= Math.min(room, capScarce); s++) {
        const o = Math.min(room - s, s * k, capOther);
        if (!best || o > best.o) best = { s, o };
    }
    if (!best) return null;
    return scarceIsMale ? { males: best.s, females: best.o } : { males: best.o, females: best.s };
}

// ---------------------------------------------------------- best pairs

// Hungarian method (shortest augmenting paths): n rows <= m columns, cost
// n x m (flat), the lowest total. -> column of each row.
function hungarian(n, m, cost) {
    const u = new Float64Array(n + 1), v = new Float64Array(m + 1);
    const p = new Int32Array(m + 1), way = new Int32Array(m + 1);
    const minv = new Float64Array(m + 1), used = new Uint8Array(m + 1);
    for (let i = 1; i <= n; i++) {
        p[0] = i;
        let j0 = 0;
        minv.fill(Infinity);
        used.fill(0);
        do {
            used[j0] = 1;
            const i0 = p[j0];
            let delta = Infinity, j1 = 0;
            const row = (i0 - 1) * m;
            for (let j = 1; j <= m; j++) {
                if (used[j]) continue;
                const cur = cost[row + j - 1] - u[i0] - v[j];
                if (cur < minv[j]) {
                    minv[j] = cur;
                    way[j] = j0;
                }
                if (minv[j] < delta) {
                    delta = minv[j];
                    j1 = j;
                }
            }
            for (let j = 0; j <= m; j++) {
                if (used[j]) {
                    u[p[j]] += delta;
                    v[j] -= delta;
                }
                else minv[j] -= delta;
            }
            j0 = j1;
        } while (p[j0] !== 0);
        do {
            const j1 = way[j0];
            p[j0] = p[j1];
            j0 = j1;
        } while (j0);
    }
    const match = new Int32Array(n).fill(-1);
    for (let j = 1; j <= m; j++) if (p[j]) match[p[j] - 1] = j - 1;
    return match;
}

// The best set of pairs: each male with up to perMale females, each female
// with up to perFemale males, the most total value (only pairs worth more
// than 0). Exact: when one side may take any number of partners, each
// animal of the other side simply takes its best; otherwise the Hungarian
// method on copies of the animals that take several partners.
// value(m, f) -> number. Returns [[value, male, female], ...].
export function maxWeightPairs(males, females, value, perMale = 1, perFemale = 1) {
    const out = [];
    const M = males.length, F = females.length;
    if (!M || !F) return out;
    const w = new Float64Array(M * F);
    let any = false;
    for (let i = 0; i < M; i++) {
        for (let j = 0; j < F; j++) {
            const v = males[i] === females[j] ? 0 : value(males[i], females[j]);
            if (v > 0) {
                w[i * F + j] = v;
                any = true;
            }
        }
    }
    if (!any) return out;
    if (perMale >= F && perFemale === 1) {
        // each female with her best male
        for (let j = 0; j < F; j++) {
            let bi = -1;
            for (let i = 0; i < M; i++) if (w[i * F + j] > 0 && (bi < 0 || w[i * F + j] > w[bi * F + j])) bi = i;
            if (bi >= 0) out.push([w[bi * F + j], males[bi], females[j]]);
        }
        return out;
    }
    if (perFemale >= M && perMale === 1) {
        for (let i = 0; i < M; i++) {
            let bj = -1;
            for (let j = 0; j < F; j++) if (w[i * F + j] > 0 && (bj < 0 || w[i * F + j] > w[i * F + bj])) bj = j;
            if (bj >= 0) out.push([w[i * F + bj], males[i], females[bj]]);
        }
        return out;
    }
    const rows = [], cols = [];
    for (let i = 0; i < M; i++) for (let c = 0; c < Math.min(perMale, F); c++) rows.push(i);
    for (let j = 0; j < F; j++) for (let c = 0; c < Math.min(perFemale, M); c++) cols.push(j);
    const flip = rows.length > cols.length;
    const n = flip ? cols.length : rows.length, m = flip ? rows.length : cols.length;
    const cost = new Float64Array(n * m);
    for (let a = 0; a < n; a++) {
        for (let b = 0; b < m; b++) {
            const r = flip ? rows[b] : rows[a], c = flip ? cols[a] : cols[b];
            cost[a * m + b] = -w[r * F + c];
        }
    }
    const match = hungarian(n, m, cost);
    for (let a = 0; a < n; a++) {
        const b = match[a];
        if (b < 0) continue;
        const r = flip ? rows[b] : rows[a], c = flip ? cols[a] : cols[b];
        const v = w[r * F + c];
        if (v > 0) out.push([v, males[r], females[c]]);
    }
    return out;
}

// ------------------------------------------------------------------ setup

// Who counts as related (option kinRule, the tuning's "Who counts as
// related"): 'pedigree' (the default) the game's own rule (parent and young,
// siblings) and any kinship at or above the Kin settings' close kin;
// 'genes' the game's own rule always, other close kin only when their young's
// expected Fertility or Immunity is under `floor`. The game's inbred young
// lose nothing beyond what their strands predict (checked on 562 of the
// owner's parent/young trios, 2026-10-21), so the strands decide.
export function relatedBy(model, a, b, rule = 'pedigree', floor = 0.5) {
    if (!a.guid || !b.guid) return false;
    const rel = model.ped.relation(a.guid, b.guid);
    if (!rel) return false;
    if (rel.game) return true;
    if (rel.kinship < model.closeKinship - 1e-9) return false;
    if (rule !== 'genes') return true;
    const p = predictOffspring(a.genes, b.genes);
    // without gene data the family tree decides
    if (!p || !p.fertility || !p.immunity) return true;
    return p.fertility.mean < floor - 1e-9 || p.immunity.mean < floor - 1e-9;
}

function relatedPair(model, a, b, opts = null) {
    return relatedBy(model, a, b, opts ? opts.kinRule : 'pedigree', opts && opts.kinFloor != null ? opts.kinFloor : 0.5);
}

// The species' animals present (not exhibits, not dead).
function speciesAnimals(model, species) {
    return Array.from(model.animals.values()).filter(a => a.species === species && !a.exhibit && a.alive !== false);
}

// The species' fertility ages from the kin snapshot when the game was not asked.
function withFertilityAges(model, species, info) {
    const facts = model.speciesFacts && model.speciesFacts[species];
    if (info.fertilityAges || !facts || facts.maturity == null) return info;
    return Object.assign({}, info, { fertilityAges: { maturity: facts.maturity, infertility: facts.infertility } });
}

const canMoveAnimal = a => !a.moving && (a.lt === 'habitat' || a.lt === 'trade' || (!a.lt && !!a.hab));
const waitsAtTrade = a => a.lt === 'trade' && !a.hab;

// The programme's breeders. An animal away for a while (vet, quarantine,
// transit) breeds in its assigned habitat: a breeder there, pinned (it can't
// be moved now); one waiting at the trade centre only with useTradeCentre.
function programmeBreeders(all, info, opts) {
    return all.filter(a => isBreeder(a, info) && (canMoveAnimal(a) || (a.away && a.hab)) && (opts.useTradeCentre || !waitsAtTrade(a)));
}

// The species' state for the Breeding goal 'ceiling' (kinstrands.js
// perfectState) over the programme's breeders, related by the programme's
// kin rule; with the herd's best strands (bestStrands, for the texts).
function perfectOf(model, species, info, opts, breeders, all) {
    const stats = speciesStrands(model, species, info);
    const st = perfectState(breeders, (m, f) => relatedPair(model, m, f, opts), stats, all);
    st.bestStrands = stats.best;
    return st;
}

// The same for Thin out and Auto mode (kincull.js, kinautocore.js), over the
// breeders the programme would take. options: the programme's (kinRule,
// kinFloor, useTradeCentre). -> perfectState or null.
export function perfectStateOf(model, species, info = {}, options = {}) {
    if (!model || !model.animals || !species) return null;
    const opts = Object.assign({}, PROGRAMME_DEFAULTS, options);
    const ix = withFertilityAges(model, species, info || {});
    const all = speciesAnimals(model, species);
    return perfectOf(model, species, ix, opts, programmeBreeders(all, ix, opts), all);
}

function lineOf(a) {
    return a.par && a.par.length ? a.par.slice().sort().join('+') : 'f:' + a.id;
}

// capacity in adults of this species, per habitat. The young living there
// keep their places: young pile on top of a full habitat otherwise (a
// flamingo flock past the game's water need, 2026-10-27). youngFree: their
// places count as free (the same whether or not one was just born:
// problemSig).
export function habitatCapacity(info, habId, fallback, youngFree = false) {
    const h = info.habitats && info.habitats[habId];
    const social = info.social && info.social.max > 0 ? info.social.max : null;
    let space = null;
    if (h && h.available) {
        const young = (info.young && info.young.get(String(habId))) || 0;
        space = roomByRule(h, info.space, young);
        if (space == null) {
            // the estimate: the requirement per animal, less the young here
            const perAdult = info.spacePerAdult || {};
            for (const k of Object.keys(perAdult)) {
                const need = perAdult[k];
                const have = h.available[k];
                if (!(need > 0) || typeof have !== 'number') continue;
                const n = Math.floor(have / need) - young;
                space = space == null ? n : Math.min(space, n);
            }
        }
        if (space != null && youngFree) space += young;
    }
    let cap = social != null && space != null ? Math.min(social, space) : (social != null ? social : space);
    if (cap == null) cap = fallback;
    return Math.max(0, cap);
}

// Adults the habitat's space holds by the game's own rule (rule: per area
// type { base, per }, the space for the first animal and for each one more;
// animals.fdb Requirements_HabitatSpace), or null when it can't tell. Only
// the area types the game requires here count (no flight space for an open
// habitat). The room left is (available - the game's requirement now) / per,
// on top of the adults the game counts now; so the young keep their places
// if the game counts them, and don't if it doesn't. An empty habitat: the
// first animal needs the base.
function roomByRule(h, rule, young) {
    if (!rule || !h.required || typeof h.adults !== 'number') return null;
    let room = null;
    for (const [k, need] of Object.entries(h.required)) {
        const r = rule[k];
        const have = h.available[k];
        if (!(need > 0) || !r || !(r.per > 0) || typeof have !== 'number') continue;
        const n = h.adults > 0 || young > 0 ? h.adults + Math.floor((have - need) / r.per + 1e-9)
            : (have + 1e-9 >= r.base ? 1 + Math.floor((have - r.base) / r.per + 1e-9) : 0);
        room = room == null ? n : Math.min(room, n);
    }
    return room;
}

// Space one adult needs, per area type: the game's requirement for the
// current population divided by that population, averaged over habitats.
// young (habitat -> juveniles living there): the requirement covers them
// too, so they share it; the adults' room then leaves them out.
export function estimateSpacePerAdult(info, young = null) {
    const sums = {}, counts = {};
    for (const [hab, h] of Object.entries(info.habitats || {})) {
        if (!h.required || !(h.adults > 0)) continue;
        const pop = h.adults + ((young && young.get(String(hab))) || 0);
        for (const [k, v] of Object.entries(h.required)) {
            if (!(v > 0)) continue;
            sums[k] = (sums[k] || 0) + v / pop;
            counts[k] = (counts[k] || 0) + 1;
        }
    }
    const out = {};
    for (const k of Object.keys(sums)) out[k] = sums[k] / counts[k];
    return out;
}

const isMaleSide = s => s === Sex.Male || s === Sex.Unisex;
const isFemaleSide = s => s === Sex.Female || s === Sex.Unisex;

const wallClock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function hashSeed(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
}

// mulberry32: a small seeded random source (the same plan every time)
function randomSource(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Evaluations and time (opts.clock: the async runner's searching time).
function makeBudget(opts) {
    const clock = typeof opts.clock === 'function' ? opts.clock : wallClock;
    const t0 = clock();
    let checked = 0;
    const b = {
        evals: 0,
        limit: opts.maxEvaluations,
        timedOut: false,
        ms: () => clock() - t0,
        out() {
            if (b.evals >= b.limit) return true;
            if (b.evals - checked >= 200) {
                checked = b.evals;
                if (clock() - t0 > opts.timeBudgetMs) b.timedOut = true;
                // the player's Stop (deep search)
                if (typeof opts.stop === 'function' && opts.stop()) b.timedOut = b.stopped = true;
            }
            return b.timedOut;
        },
    };
    return b;
}

// The search's view of the species: breeders by index, places by index
// (the habitats, the breeders' own habitats, the trade centre).
function makeContext(model, info, opts, breeders, all, habitats, home, spares = []) {
    const n = breeders.length;
    const placeKeys = habitats.slice();
    for (const a of breeders) if (!placeKeys.includes(home.get(a.id))) placeKeys.push(home.get(a.id));
    if (!placeKeys.includes(TRADE)) placeKeys.push(TRADE);
    const P = placeKeys.length;
    const placeOf = new Map(placeKeys.map((k, i) => [k, i]));
    const trade = placeOf.get(TRADE);
    const groupPlace = placeKeys.map(k => k !== TRADE && k !== AWAY);
    const allowed = new Set(habitats);
    const fixedAdults = new Map();
    // the staying adults' sexes per habitat (the make-up's places they take)
    const fixedSex = new Map();
    const spareSet = new Set(spares);
    for (const a of all) {
        if (breeders.includes(a) || spareSet.has(a) || a.juv || !a.hab) continue;
        fixedAdults.set(a.hab, (fixedAdults.get(a.hab) || 0) + 1);
        const s = fixedSex.get(a.hab) || { m: 0, f: 0 };
        if (a.sex === Sex.Male) s.m++;
        else if (a.sex === Sex.Female) s.f++;
        fixedSex.set(a.hab, s);
    }
    const capacity = new Map();
    for (const k of placeKeys) if (k !== TRADE && k !== AWAY) capacity.set(k, habitatCapacity(info, k, opts.defaultCapacity));
    const established = new Set(all.filter(a => a.hab && !a.juv).map(a => a.hab));
    const rule = groupRule(info, opts.ratio);
    const per = partnersPer(rule);
    const ctx = {
        model, info, opts, rule, per, n, P, placeKeys, placeOf, trade, groupPlace,
        B: breeders,
        sex: breeders.map(a => a.sex),
        line: breeders.map(lineOf),
        home: Int32Array.from(breeders.map(a => placeOf.get(home.get(a.id)))),
        fixed: placeKeys.map(k => fixedAdults.get(k) || 0),
        cap: placeKeys.map(k => (capacity.has(k) ? capacity.get(k) : null)),
        estab: placeKeys.map(k => established.has(k)),
        capacity, fixedAdults, fixedSex, spares,
        memo: new Map(),
        pairMemo: new Map(),
        pvCache: new Float64Array(n * n).fill(NaN),
        // random words for the score cache's keys (32 + 21 bits)
        zA: new Uint32Array(n), zB: new Uint32Array(n), zpA: new Uint32Array(P), zpB: new Uint32Array(P),
        all: Array.from({ length: n }, (_, i) => i),
        // packs (packLeaders): each breeder's age and the game's leader flag
        age: Float64Array.from(breeders.map(a => (typeof a.age === 'number' ? a.age : 0))),
        alpha: Uint8Array.from(breeders.map(a => (a.alpha ? 1 : 0))),
        // packs: worth keeping in the zoo (moveCost's packLeaveCost): breeding
        // years ahead, not near the end (then it goes while it can be traded)
        packKeep: Uint8Array.from(breeders.map(a => {
            const left = fertileYearsLeft(a, info);
            return left == null || left >= opts.packKeepYears ? 1 : 0;
        })),
        packFixed: null,
    };
    if (rule.pack) {
        // per place and sex, the staying adults that can't breed: whether
        // one of them leads now, and the eldest one's age
        ctx.packFixed = placeKeys.map(() => ({ m: { n: 0, alpha: false, eldest: -Infinity }, f: { n: 0, alpha: false, eldest: -Infinity } }));
        for (const a of all) {
            if (breeders.includes(a) || spareSet.has(a) || a.juv || !a.hab || !placeOf.has(a.hab)) continue;
            const s = a.sex === Sex.Male ? 'm' : a.sex === Sex.Female ? 'f' : null;
            if (!s) continue;
            const x = ctx.packFixed[placeOf.get(a.hab)][s];
            x.n++;
            if (a.alpha) x.alpha = true;
            if (typeof a.age === 'number' && a.age > x.eldest) x.eldest = a.age;
        }
    }
    const zr = randomSource(hashSeed(`z|${n}|${P}`));
    for (let i = 0; i < n; i++) {
        ctx.zA[i] = Math.floor(zr() * 4294967296);
        ctx.zB[i] = Math.floor(zr() * 2097152);
    }
    for (let q = 0; q < P; q++) {
        ctx.zpA[q] = Math.floor(zr() * 4294967296);
        ctx.zpB[q] = Math.floor(zr() * 2097152);
    }
    ctx.maleSide = ctx.all.filter(i => isMaleSide(ctx.sex[i]));
    ctx.femaleSide = ctx.all.filter(i => isFemaleSide(ctx.sex[i]));
    ctx.allowedPlace = placeKeys.map(k => allowed.has(k));
    ctx.groupPlaces = placeKeys.map((k, p) => p).filter(p => groupPlace[p] && allowed.has(placeKeys[p]));
    // where each breeder may go: the allowed habitats, the trade centre, home
    // pregnant breeders stay where they are (pinned): home is their only place
    // pregnant, or away from its habitat for now (vet, quarantine): stays
    // (and the animals Auto mode must leave where they are, opts.pinIds)
    const pinIds = opts.pinIds instanceof Set ? opts.pinIds : new Set(Array.isArray(opts.pinIds) ? opts.pinIds.map(String) : []);
    ctx.pinned = Uint8Array.from(breeders.map(a => (a.preg || a.away || pinIds.has(a.id) ? 1 : 0)));
    // moved by Auto mode lately (opts.cooled): a move costs cooledCost more,
    // and never back to where it came from
    const cooled = opts.cooled instanceof Map ? opts.cooled : new Map(Object.entries(opts.cooled || {}));
    ctx.cooled = Uint8Array.from(breeders.map(a => (cooled.has(a.id) ? 1 : 0)));
    ctx.noBack = breeders.map((a, i) => {
        const s = new Set();
        for (const h of cooled.get(a.id) || []) if (placeOf.has(String(h)) && placeOf.get(String(h)) !== ctx.home[i]) s.add(placeOf.get(String(h)));
        return s.size ? s : null;
    });
    ctx.targetsOf = ctx.all.map(i => {
        if (ctx.pinned[i]) return [ctx.home[i]];
        const t = new Set(ctx.groupPlaces);
        t.add(trade);
        if (ctx.noBack[i]) for (const p of ctx.noBack[i]) t.delete(p);
        t.add(ctx.home[i]);
        return Array.from(t).sort((x, y) => x - y);
    });
    ctx.canGo = (i, p) => p === ctx.home[i] || (!ctx.pinned[i] && !(ctx.noBack[i] && ctx.noBack[i].has(p)) && (p === trade || (groupPlace[p] && allowed.has(placeKeys[p]))));
    // the pair's value, male m with female f (indices): -1 = related
    // + the strand bonus (opts.strandTargets from prepare: the rare best strands)
    const sb = opts.strandTargets ? opts.strandBonus / 4 : 0;
    // 'ceiling' (opts.perfect from prepare): + the chance of a 100% young,
    // and the needed-strands guard's held pairs
    const perfectOn = opts.goal === 'ceiling' && !!opts.perfect;
    const pw = perfectOn ? opts.perfectWeight : 0;
    const held = new Set(perfectOn ? opts.perfect.hold.map(x => `${x.m.id}|${x.f.id}`) : []);
    ctx.pv = (m, f) => {
        const k = m * n + f;
        let v = ctx.pvCache[k];
        if (v !== v) {
            const a = breeders[m], b = breeders[f];
            v = relatedPair(model, a, b, opts) ? -1
                : (youngQuality(a, b) + (sb && sb * youngCopies(a, b, opts.strandTargets.best)) + (pw && pw * (perfectChance(a, b) || 0)))
                    * conceptionChance(a, b, info) * longevityWeight(a, b, info)
                    + (held.size && held.has(`${a.id}|${b.id}`) ? opts.holdBonus : 0);
            ctx.pvCache[k] = v;
        }
        return v;
    };
    ctx.compatible = (i, j) => i !== j && ((isMaleSide(ctx.sex[i]) && isFemaleSide(ctx.sex[j])) || (isFemaleSide(ctx.sex[i]) && isMaleSide(ctx.sex[j])));
    // either order: the male (or the first) as the father
    ctx.pvAny = (i, j) => (isMaleSide(ctx.sex[i]) && isFemaleSide(ctx.sex[j]) ? ctx.pv(i, j) : ctx.pv(j, i));
    // monogamous bonds between current mates: { a, b (breeder index or -1),
    // ext (the other's place, or -1) }. Only these matter: while the two live
    // together the game pairs each with no one else (IconLock), and parting
    // them costs mourning. Other species list mates too, but have neither
    // (animals.fdb: MourningSeasons is 0 for every species without single
    // mates). Monogamous: the bond pass saw the bond (either side), or the
    // species' mating system is monogamy.
    const byId = new Map(breeders.map((a, i) => [a.id, i]));
    const allIds = new Map(all.map(a => [a.id, a]));
    const monoSpecies = info && info.mating === 'monogamy';
    ctx.bonds = [];
    ctx.bondsOf = ctx.all.map(() => []);
    // each breeder's monogamous mate: a breeder (index) or a non-breeder's place
    ctx.monoMate = new Int32Array(n).fill(-1);
    ctx.monoExt = new Int32Array(n).fill(-1);
    const seen = new Set();
    breeders.forEach((a, i) => {
        for (const mateId of a.mates || []) {
            const mate = allIds.get(mateId);
            if (!mate) continue;
            if (!(monoSpecies || (a.bond && a.bond.mate === mateId) || (mate.bond && mate.bond.mate === a.id))) continue;
            const key = a.id < mateId ? a.id + '|' + mateId : mateId + '|' + a.id;
            if (seen.has(key)) continue;
            seen.add(key);
            const j = byId.has(mateId) ? byId.get(mateId) : -1;
            const extKey = j < 0 ? home.get(mateId) : null;
            const bond = { a: i, b: j, ext: j < 0 && placeOf.has(extKey) ? placeOf.get(extKey) : -1 };
            ctx.bonds.push(bond);
            ctx.bondsOf[i].push(ctx.bonds.length - 1);
            if (j >= 0) ctx.bondsOf[j].push(ctx.bonds.length - 1);
            // one mate each (the first found)
            if (ctx.monoMate[i] >= 0 || ctx.monoExt[i] >= 0 || (j >= 0 && (ctx.monoMate[j] >= 0 || ctx.monoExt[j] >= 0))) continue;
            if (j >= 0) {
                ctx.monoMate[i] = j;
                ctx.monoMate[j] = i;
            }
            else ctx.monoExt[i] = bond.ext;
        }
    });
    ctx.hasMono = ctx.bonds.length > 0;
    // packs (opts.packMourn): a broken bond costs the mourning mate's litters
    // (bondCost), per year of mourning
    ctx.packMourn = !!(rule.pack && opts.packMourn && ctx.hasMono);
    const seasons = info && typeof info.mourningSeasons === 'number' && info.mourningSeasons >= 0 ? info.mourningSeasons : 4;
    ctx.mournYears = seasons / 4;
    ctx.mournFactor = opts.mournWeight * ctx.mournYears;
    // females with young under opts.interbirth years: they skip the next
    // breeding season anyway (bondCost)
    ctx.interbirth = new Uint8Array(n);
    if (ctx.packMourn && opts.interbirth > 0) {
        const byKey = new Map();
        breeders.forEach((a, i) => {
            if (a.sex !== Sex.Female) return;
            byKey.set(String(a.guid || a.id), i);
            byKey.set(String(a.id), i);
        });
        for (const y of all) {
            if (typeof y.age !== 'number' || y.age >= opts.interbirth) continue;
            for (const p of y.par || []) if (byKey.has(String(p))) ctx.interbirth[byKey.get(String(p))] = 1;
        }
    }
    return ctx;
}

// ------------------------------------------------------------- evaluation

// The breeding pairs of one habitat's (place p) breeders (indices), under the
// make-up. Monogamous mates living together pair with each other only (a
// related couple breeds nothing worth counting, but still takes both out);
// a breeder whose monogamous mate lives there and does not breed (old,
// contracepted) pairs with no one. The rest are matched freely.
function groupPairs(ctx, list, p) {
    if (!ctx.hasMono) return freePairs(ctx, list);
    const here = new Set(list);
    const out = [], free = [];
    const done = new Set();
    for (const i of list) {
        if (done.has(i)) continue;
        const j = ctx.monoMate[i];
        if (j >= 0 && here.has(j)) {
            done.add(i);
            done.add(j);
            const v = ctx.compatible(i, j) ? ctx.pvAny(i, j) : 0;
            if (v > 0) out.push(isMaleSide(ctx.sex[i]) && isFemaleSide(ctx.sex[j]) ? [v, i, j] : [v, j, i]);
        }
        else if (j < 0 && ctx.monoExt[i] >= 0 && ctx.monoExt[i] === p) done.add(i);
        else free.push(i);
    }
    return free.length < 2 ? out : out.concat(freePairs(ctx, free));
}

// The best pairs among breeders free to choose (maxWeightPairs). A unisex
// animal is on both sides: two of them make one couple (the lower index as
// the father), and it keeps its number of partners over both roles.
function freePairs(ctx, list) {
    const males = [], females = [];
    let unisex = false;
    for (const i of list) {
        if (isMaleSide(ctx.sex[i])) males.push(i);
        if (isFemaleSide(ctx.sex[i])) females.push(i);
        if (ctx.sex[i] === Sex.Unisex) unisex = true;
    }
    if (!unisex) return maxWeightPairs(males, females, ctx.pv, ctx.per.male, ctx.per.female);
    const U = Sex.Unisex;
    const value = (m, f) => (ctx.sex[m] === U && ctx.sex[f] === U && m > f ? 0 : ctx.pv(m, f));
    const pairs = maxWeightPairs(males, females, value, ctx.per.male, ctx.per.female);
    // a unisex animal used as father and as mother: keep its best pairs only
    const most = ctx.per.male === 1 && ctx.per.female === 1 ? 1 : Infinity;
    if (most === Infinity) return pairs;
    const used = new Map();
    return pairs.sort((x, y) => y[0] - x[0]).filter(([, m, f]) => {
        if (ctx.sex[m] !== U && ctx.sex[f] !== U) return true;
        if ((used.get(m) || 0) >= most || (used.get(f) || 0) >= most) return false;
        used.set(m, (used.get(m) || 0) + 1);
        used.set(f, (used.get(f) || 0) + 1);
        return true;
    });
}

function relatedCount(ctx, list) {
    let n = 0;
    for (let x = 0; x < list.length; x++) {
        for (let y = x + 1; y < list.length; y++) {
            const i = list[x], j = list[y];
            if (ctx.compatible(i, j) && ctx.pvAny(i, j) < 0) n++;
        }
    }
    return n;
}

// Breeders over the make-up: males beyond what the females need (1:3 with
// 4 females: 2; a reverse harem: k per female, one under *:1), or beyond the
// game's most per sex; the same for females.
function overStructure(ctx, nm, nf) {
    const r = ctx.rule;
    let allowM = Infinity, allowF = Infinity;
    if (harem(r)) allowM = Math.max(1, Math.ceil(nf / r.f));
    else if (reverseHarem(r)) {
        allowF = Math.max(1, Math.ceil(nm / r.m));
        allowM = Math.max(1, nf * malesPerFemale(r));
    }
    if (r.maxMales != null) allowM = Math.min(allowM, r.maxMales);
    if (r.maxFemales != null) allowF = Math.min(allowF, r.maxFemales);
    return Math.max(0, nm - allowM) + Math.max(0, nf - allowF);
}

// A pack's leaders (rule.pack), as the game has them: per sex the leader
// now (the alpha flag) while it stays at home, else the eldest adult of that
// sex there. Ages come to a tenth of a year, so animals of the same age
// (littermates) may each be the one promoted: all of them are returned
// (lower id first). A staying adult that can't breed leads when it is the
// leader now or among the eldest. -> { m: [...], f: [...] }: breeders'
// indices, -1 for such a non-breeder (then that pack breeds nothing), [-2]
// for nobody.
function packLeaders(ctx, p, list) {
    const fx = ctx.packFixed[p];
    const lead = (sex, f) => {
        if (f.alpha) return [-1];
        let top = -Infinity;
        for (const i of list) {
            if (ctx.sex[i] !== sex) continue;
            if (ctx.alpha[i] && ctx.home[i] === p) return [i];
            if (ctx.age[i] > top) top = ctx.age[i];
        }
        if (f.n && f.eldest > top + EPS) return [-1];
        const out = list.filter(i => ctx.sex[i] === sex && ctx.age[i] > top - EPS).sort((x, y) => (String(ctx.B[x].id) < String(ctx.B[y].id) ? -1 : 1));
        if (f.n && f.eldest > top - EPS) out.push(-1);
        return out.length ? out : [-2];
    };
    return { m: lead(Sex.Male, fx.m), f: lead(Sex.Female, fx.f) };
}

// The breeders that may lead a pack (packLeaders, both sexes).
const leadersIn = L => L.m.concat(L.f).filter(i => i >= 0);

// The leader of one sex among a habitat's animals, as packLeaders sees it:
// its leader now (alpha), else its eldest grown animal (equal ages: the
// lower id). null: none of that sex. Thin out and Auto mode (kincull.js,
// kinautocore.js).
export function packLeaderOf(group, sex) {
    let best = null;
    for (const a of group || []) {
        if (!a || a.juv || a.sex !== sex) continue;
        if (a.alpha) return a;
        const age = typeof a.age === 'number' ? a.age : 0;
        const bAge = best && typeof best.age === 'number' ? best.age : 0;
        if (!best || age > bAge + EPS || (age > bAge - EPS && String(a.id) < String(best.id))) best = a;
    }
    return best;
}

// The pairs that breed in one place's breeders: a pack's leader pair (a
// related one with value -1; with animals of the same age that may lead, the
// worst of the pairs they could make), or the best pairs under the make-up.
// -> [[value, male, female]]
function breedingPairs(ctx, list, p) {
    if (!ctx.rule.pack) return groupPairs(ctx, list, p);
    const L = packLeaders(ctx, p, list);
    let worst = null;
    for (const m of L.m) {
        for (const f of L.f) {
            // a leader that can't breed, or none: nothing
            const v = m >= 0 && f >= 0 ? ctx.pv(m, f) : 0;
            if (!worst || v < worst[0]) worst = [v, m, f];
        }
    }
    return worst && worst[1] >= 0 && worst[2] >= 0 ? [worst] : [];
}

// Score of one place's breeders (indices); cached by who is there.
function placeScore(ctx, p, list) {
    if (!ctx.groupPlace[p] || !list.length) return 0;
    // key: the place and who is there, as two xor-hashes in one number
    let ha = ctx.zpA[p], hb = ctx.zpB[p];
    for (const i of list) {
        ha ^= ctx.zA[i];
        hb ^= ctx.zB[i];
    }
    const key = hb * 4294967296 + (ha >>> 0);
    const hit = ctx.memo.get(key);
    if (hit !== undefined) return hit;
    const P = ctx.opts;
    let value = 0, penalty = 0;
    if (ctx.rule.pack) {
        // a pack: its leaders only (the others don't mate, so they are not
        // related pairs either)
        for (const [v] of breedingPairs(ctx, list, p)) {
            if (v < 0) penalty += P.relatedPenalty;
            else value += v;
        }
    }
    else {
        penalty = relatedCount(ctx, list) * P.relatedPenalty;
        for (const pr of groupPairs(ctx, list, p)) value += pr[0];
    }
    let nm = 0, nf = 0;
    for (const i of list) {
        if (ctx.sex[i] === Sex.Male) nm++;
        else if (ctx.sex[i] === Sex.Female) nf++;
    }
    penalty += overStructure(ctx, nm, nf) * P.structurePenalty;
    const adults = list.length + ctx.fixed[p];
    const cap = ctx.cap[p];
    if (cap != null && adults > cap) penalty += (adults - cap) * P.overCapacityPenalty;
    // (a pack's other members never mate: their lines are no choice of
    // mates, and moving them for it is churn)
    if (!ctx.rule.pack) {
        const lines = new Set();
        for (const i of list) lines.add(ctx.line[i]);
        value += lines.size * P.lineBonus;
    }
    const s = value - penalty;
    if (ctx.memo.size > 200000) ctx.memo.clear();
    ctx.memo.set(key, s);
    return s;
}

function moveCost(ctx, i, p) {
    if (p === ctx.home[i]) return 0;
    return ctx.opts.moveCost + (ctx.groupPlace[p] && ctx.estab[p] ? ctx.opts.outsiderCost : 0)
        + (ctx.rule.pack ? (ctx.packKeep[i] ? (p === ctx.trade ? ctx.opts.packLeaveCost : 0) : (ctx.groupPlace[p] ? ctx.opts.packLeaveCost / 3 : 0)) : 0)
        + (ctx.cooled[i] ? ctx.opts.cooledCost : 0);
}

// a bond is broken when one of the two moved and they live apart
function bondBroken(ctx, b, at) {
    const bond = ctx.bonds[b];
    const pa = at(bond.a);
    if (bond.b < 0) return pa !== ctx.home[bond.a] && pa !== bond.ext;
    const pb = at(bond.b);
    return (pa !== ctx.home[bond.a] || pb !== ctx.home[bond.b]) && pa !== pb;
}

// A pack's breeding pair (breedingPairs) at place p with these breeders,
// cached by who is there as placeScore is: [value, male, female] or null.
function packPair(ctx, p, list) {
    let ha = ctx.zpA[p], hb = ctx.zpB[p];
    for (const i of list) {
        ha ^= ctx.zA[i];
        hb ^= ctx.zB[i];
    }
    const key = hb * 4294967296 + (ha >>> 0);
    let pair = ctx.pairMemo.get(key);
    if (pair === undefined) {
        pair = breedingPairs(ctx, list, p)[0] || null;
        if (ctx.pairMemo.size > 200000) ctx.pairMemo.clear();
        ctx.pairMemo.set(key, pair);
    }
    return pair;
}

// What a broken bond costs: bondBreakCost, or in a pack (ctx.packMourn) the
// litters the mate that mourns loses while it leads a pack in the plan (its
// pair's value x mournFactor; nothing when it retires, goes to the trade
// centre or does not lead). A pack's bond is its leader pair's, and
// leadership stays behind: either of the two moving ends it, even both to
// the same habitat. at(i): breeder i's place; membersOf(p): who is there.
// So when a leader pair must change, the one that keeps breeding moves and
// the one left behind mourns.
function bondCost(ctx, b, at, membersOf) {
    if (!ctx.packMourn) return bondBroken(ctx, b, at) ? ctx.opts.bondBreakCost : 0;
    const bond = ctx.bonds[b];
    const loss = i => {
        if (i < 0) return 0;
        const p = at(i);
        if (!ctx.groupPlace[p]) return 0;
        const pair = packPair(ctx, p, membersOf(p));
        if (!pair || !(pair[0] > 0) || (pair[1] !== i && pair[2] !== i)) return 0;
        // the female skips the next season anyway: a year less lost
        return ctx.interbirth[pair[2]] ? pair[0] * Math.max(0, ctx.mournYears - 1) / (ctx.mournYears || 1) : pair[0];
    };
    const movedA = at(bond.a) !== ctx.home[bond.a];
    const movedB = bond.b >= 0 && at(bond.b) !== ctx.home[bond.b];
    if (!movedA && !movedB) return 0;
    let v;
    if (ctx.opts.mourner === 'both') v = loss(bond.a) + loss(bond.b);
    else if (movedA && movedB) {
        // both leave: the one moved second mourns. Auto mode moves the one
        // that leads first (kinautocore.js waitForMates); two leaders: either
        const la = loss(bond.a), lb = loss(bond.b);
        v = la > 0 && lb > 0 ? (la + lb) / 2 : 0;
    }
    else v = movedA ? loss(bond.b) : loss(bond.a);
    return v * ctx.mournFactor;
}

function makeState(ctx, place) {
    const members = ctx.placeKeys.map(() => []);
    for (let i = 0; i < ctx.n; i++) members[place[i]].push(i);
    const hs = new Float64Array(ctx.P);
    let total = 0;
    for (let p = 0; p < ctx.P; p++) {
        hs[p] = placeScore(ctx, p, members[p]);
        total += hs[p];
    }
    for (let i = 0; i < ctx.n; i++) total -= moveCost(ctx, i, place[i]);
    const at = i => place[i];
    const membersOf = p => members[p];
    // (packMourn: each bond's cost, as it changes with its packs)
    const bc = new Float64Array(ctx.bonds.length);
    for (let b = 0; b < ctx.bonds.length; b++) {
        bc[b] = bondCost(ctx, b, at, membersOf);
        total -= bc[b];
    }
    return { place, members, hs, total, bc };
}

function restore(ctx, st, place) {
    Object.assign(st, makeState(ctx, Int32Array.from(place)));
}

// The change in score if breeders move: changes = [[i, place], ...].
function evaluate(ctx, st, changes) {
    ctx.budget.evals++;
    const moved = new Map();
    for (const [i, q] of changes) {
        if (st.place[i] === q) continue;
        // a pinned (pregnant) breeder never leaves home
        if (ctx.pinned[i] && q !== ctx.home[i]) return null;
        moved.set(i, q);
    }
    if (!moved.size) return null;
    const lists = new Map();
    for (const [i, q] of moved) {
        const p = st.place[i];
        if (!lists.has(p)) lists.set(p, st.members[p].slice());
        if (!lists.has(q)) lists.set(q, st.members[q].slice());
    }
    for (const [i, q] of moved) {
        const lp = lists.get(st.place[i]);
        lp.splice(lp.indexOf(i), 1);
        lists.get(q).push(i);
    }
    let d = 0;
    const scores = new Map();
    for (const [p, list] of lists) {
        const s = placeScore(ctx, p, list);
        scores.set(p, s);
        d += s - st.hs[p];
    }
    for (const [i, q] of moved) d -= moveCost(ctx, i, q) - moveCost(ctx, i, st.place[i]);
    if (ctx.packMourn) {
        // a mourning mate's loss also changes with who joins or leaves its
        // pack: every bond of a breeder in a changed place
        const after = i => (moved.has(i) ? moved.get(i) : st.place[i]);
        const membersAfter = p => (lists.has(p) ? lists.get(p) : st.members[p]);
        const bc = new Map();
        for (const [p, list] of lists) {
            for (const group of [list, st.members[p]]) {
                for (let k = 0; k < group.length; k++) {
                    const of = ctx.bondsOf[group[k]];
                    for (let x = 0; x < of.length; x++) {
                        const b = of[x];
                        if (bc.has(b)) continue;
                        const c = bondCost(ctx, b, after, membersAfter);
                        bc.set(b, c);
                        d -= c - st.bc[b];
                    }
                }
            }
        }
        return { d, moved, lists, scores, bc };
    }
    else if (ctx.bonds.length) {
        const after = i => (moved.has(i) ? moved.get(i) : st.place[i]);
        const before = i => st.place[i];
        const seen = new Set();
        for (const i of moved.keys()) {
            for (const b of ctx.bondsOf[i]) {
                if (seen.has(b)) continue;
                seen.add(b);
                d -= ctx.opts.bondBreakCost * (bondBroken(ctx, b, after) - bondBroken(ctx, b, before));
            }
        }
    }
    return { d, moved, lists, scores };
}

function apply(st, ev) {
    if (!ev) return;
    for (const [i, q] of ev.moved) st.place[i] = q;
    for (const [p, list] of ev.lists) {
        st.members[p] = list;
        st.hs[p] = ev.scores.get(p);
    }
    if (ev.bc) for (const [b, c] of ev.bc) st.bc[b] = c;
    st.total += ev.d;
}

// ----------------------------------------------------------------- search
//
// The search steps are generators: they yield now and then (a progress
// fraction) so the page can run them in short slices (planProgrammeAsync)
// and the game's UI never stalls; planProgramme runs them in one go.

// Every layout (few breeders): the best score, then the fewest moves.
function* exhaustive(ctx, st, count) {
    let best = { total: st.total, moves: 0, place: Int32Array.from(st.place) };
    let leaves = 0;
    function* rec(k, moves) {
        if (k === ctx.n) {
            if (st.total > best.total + EPS || (st.total > best.total - EPS && moves < best.moves)) {
                best = { total: st.total, moves, place: Int32Array.from(st.place) };
            }
            if ((++leaves & 1023) === 0) yield leaves / count;
            return;
        }
        for (const q of ctx.targetsOf[k]) {
            const from = st.place[k];
            const mv = moves + (q !== ctx.home[k] ? 1 : 0);
            if (q === from) {
                yield* rec(k + 1, mv);
                continue;
            }
            apply(st, evaluate(ctx, st, [[k, q]]));
            yield* rec(k + 1, mv);
            apply(st, evaluate(ctx, st, [[k, from]]));
        }
    }
    yield* rec(0, 0);
    return best.place;
}

function layoutCount(ctx, limit) {
    let n = 1;
    for (const t of ctx.targetsOf) {
        n *= t.length;
        if (n > limit) return Infinity;
    }
    return n;
}

const progress = ctx => (ctx.progressOf ? ctx.progressOf() : Math.min(0.99, ctx.budget.evals / ctx.budget.limit));

// Improve until no step helps: move one breeder (to its best place), swap
// two in different places, move a male and a female together into a
// habitat. Cheaper steps first. `only`: move only these breeders.
function* localSearch(ctx, st, { swaps = true, pairs = true, only = null } = {}) {
    const B = ctx.budget;
    const order = only || ctx.all;
    let improved = true;
    while (improved && !B.out()) {
        improved = false;
        for (const i of order) {
            let best = null;
            for (const q of ctx.targetsOf[i]) {
                if (q === st.place[i]) continue;
                const ev = evaluate(ctx, st, [[i, q]]);
                if (ev && ev.d > EPS && (!best || ev.d > best.d)) best = ev;
            }
            if (best) {
                apply(st, best);
                improved = true;
            }
            if (B.out()) return;
        }
        yield progress(ctx);
        if (improved || !swaps) continue;
        for (let x = 0; x < order.length && !B.out(); x++) {
            for (let y = x + 1; y < order.length; y++) {
                const i = order[x], j = order[y];
                const p = st.place[i], q = st.place[j];
                if (p === q || !ctx.canGo(i, q) || !ctx.canGo(j, p)) continue;
                const ev = evaluate(ctx, st, [[i, q], [j, p]]);
                if (ev && ev.d > EPS) {
                    apply(st, ev);
                    improved = true;
                }
            }
            if ((x & 7) === 7) yield progress(ctx);
        }
        if (improved || !pairs) continue;
        let best = null;
        for (const m of ctx.maleSide) {
            if (B.out()) break;
            for (const f of ctx.femaleSide) {
                if (m === f || ctx.pv(m, f) <= 0) continue;
                for (const q of ctx.groupPlaces) {
                    // one of them there already: a single move (above)
                    if (st.place[m] === q || st.place[f] === q) continue;
                    const ev = evaluate(ctx, st, [[m, q], [f, q]]);
                    if (ev && ev.d > EPS && (!best || ev.d > best.d)) best = ev;
                }
            }
            yield progress(ctx);
        }
        if (best) {
            apply(st, best);
            improved = true;
        }
        if (improved || !ctx.rule.pack) continue;
        const ev = installLeaders(ctx, st);
        if (ev) {
            apply(st, ev);
            improved = true;
        }
        yield progress(ctx);
    }
}

// Packs: the best pairs tried as a habitat's leaders (installLeaders).
const PACK_PAIRS = 40;

// The changes that make male m and female f the leaders of habitat q (a
// pack): both move in, and every animal of their sex there that would lead
// instead (the leader now, or one at least as old) moves to where the new
// leader came from when that is a habitat, else to the trade centre. null
// when a staying animal that can't breed (or a pinned one) would still lead.
function installChanges(ctx, st, m, f, q) {
    if (!ctx.canGo(m, q) || !ctx.canGo(f, q)) return null;
    const changes = [];
    if (st.place[m] !== q) changes.push([m, q]);
    if (st.place[f] !== q) changes.push([f, q]);
    for (const [lead, fx] of [[m, ctx.packFixed[q].m], [f, ctx.packFixed[q].f]]) {
        if (fx.alpha) return null;
        // the leader now, staying: nobody else leads
        if (ctx.alpha[lead] && ctx.home[lead] === q) continue;
        if (fx.n && fx.eldest > ctx.age[lead] - EPS) return null;
        const from = st.place[lead];
        for (const i of st.members[q]) {
            if (i === lead || ctx.sex[i] !== ctx.sex[lead]) continue;
            if (!(ctx.alpha[i] && ctx.home[i] === q) && ctx.age[i] < ctx.age[lead] - EPS) continue;
            if (ctx.pinned[i]) return null;
            changes.push([i, from !== q && ctx.groupPlace[from] && ctx.canGo(i, from) ? from : ctx.trade]);
        }
    }
    return changes.length ? changes : null;
}

// The best pairs (PACK_PAIRS, by value) made a habitat's leaders at once: the
// best such change that gains, or null. Single moves can't do it: the one
// that would lead instead must leave in the same step.
function installLeaders(ctx, st) {
    const pairs = [];
    for (const m of ctx.maleSide) {
        for (const f of ctx.femaleSide) {
            if (m === f) continue;
            const v = ctx.pv(m, f);
            if (v > 0) pairs.push([v, m, f]);
        }
    }
    pairs.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
    let best = null;
    for (const [, m, f] of pairs.slice(0, PACK_PAIRS)) {
        if (ctx.budget.out()) break;
        for (const q of ctx.groupPlaces) {
            const changes = installChanges(ctx, st, m, f, q);
            const ev = changes && evaluate(ctx, st, changes);
            if (ev && ev.d > EPS && (!best || ev.d > best.d)) best = ev;
        }
    }
    return best;
}

// A pack's kick: one of the best pairs made the leaders of a habitat at
// random, gain or not. -> the breeders it moved.
function packKick(ctx, st, rnd) {
    const pairs = [];
    for (const m of ctx.maleSide) for (const f of ctx.femaleSide) if (m !== f && ctx.pv(m, f) > 0) pairs.push([ctx.pv(m, f), m, f]);
    if (!pairs.length || !ctx.groupPlaces.length) return [];
    pairs.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
    const [, m, f] = pairs[Math.floor(rnd() * Math.min(PACK_PAIRS, pairs.length))];
    const q = ctx.groupPlaces[Math.floor(rnd() * ctx.groupPlaces.length)];
    const changes = installChanges(ctx, st, m, f, q);
    const ev = changes && evaluate(ctx, st, changes);
    if (!ev) return [];
    apply(st, ev);
    return Array.from(ev.moved.keys());
}

function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = list[i];
        list[i] = list[j];
        list[j] = t;
    }
    return list;
}

// Take some breeders out (to the trade centre) and put them back one at a
// time, each where it does the most good; a male and a female still out
// may go in together (a new group). -> the breeders that were taken out.
function ruinRecreate(ctx, st, rnd) {
    const n = ctx.n;
    const pick = list => list[Math.floor(rnd() * list.length)];
    const out = new Set();
    const groups = ctx.groupPlaces.filter(p => st.members[p].length);
    const r = rnd();
    if (r < 0.4 && groups.length) {
        // the breeders of one or two habitats
        const first = pick(groups);
        for (const i of st.members[first]) out.add(i);
        if (groups.length > 1 && rnd() < 0.5) {
            const second = pick(groups);
            if (second !== first) for (const i of st.members[second]) out.add(i);
        }
    }
    else if (r < 0.7) {
        // a few at random
        const k = 2 + Math.floor(rnd() * Math.max(1, Math.min(8, Math.ceil(n / 3))));
        for (let t = 0; t < k; t++) out.add(Math.floor(rnd() * n));
    }
    else {
        // one breeder's group, and rivals of its sex from elsewhere
        const i = Math.floor(rnd() * n);
        for (const j of st.members[st.place[i]]) out.add(j);
        const rivals = ctx.all.filter(j => ctx.sex[j] === ctx.sex[i] && st.place[j] !== st.place[i]);
        for (let t = 0; t < 3 && rivals.length; t++) out.add(pick(rivals));
    }
    // breeders waiting without a group join in now and then
    const waiting = st.members[ctx.trade];
    if (waiting.length && rnd() < 0.5) for (let t = 0; t < 2; t++) out.add(pick(waiting));
    let list = shuffle(Array.from(out).filter(i => !ctx.pinned[i]), rnd);
    const most = Math.max(6, Math.ceil(n * 0.4));
    if (list.length > most) list = list.slice(0, most);
    const ev = evaluate(ctx, st, list.map(i => [i, ctx.trade]));
    if (ev) apply(st, ev);
    for (const _ of placeBack(ctx, st, list)) { /* run to the end */ }
    return list;
}

// Put breeders back one at a time, each where it does the most good; a
// male and a female still out may go in together (a new group). Yields
// now and then (the deep search's rebuilds put back every breeder).
function* placeBack(ctx, st, list) {
    const left = new Set(list);
    let placed = 0;
    for (const i of list) {
        if (!left.has(i)) continue;
        left.delete(i);
        let best = null, partner = -1;
        for (const q of ctx.targetsOf[i]) {
            if (q === st.place[i]) continue;
            const e = evaluate(ctx, st, [[i, q]]);
            if (e && (!best || e.d > best.d)) best = e;
        }
        const partners = Array.from(left).filter(j => ctx.compatible(i, j) && ctx.pvAny(i, j) > 0)
            .sort((x, y) => ctx.pvAny(i, y) - ctx.pvAny(i, x)).slice(0, 2);
        for (const j of partners) {
            for (const q of ctx.groupPlaces) {
                if (!ctx.canGo(i, q) || !ctx.canGo(j, q)) continue;
                const e = evaluate(ctx, st, [[i, q], [j, q]]);
                if (e && (!best || e.d > best.d)) {
                    best = e;
                    partner = j;
                }
            }
        }
        if (best && best.d > EPS) {
            apply(st, best);
            if (partner >= 0 && best.moved.has(partner)) left.delete(partner);
        }
        if ((++placed & 7) === 0) yield progress(ctx);
    }
}

// The sexes the search places all at once (reassign): the plentiful one
// (females under a harem or mixed groups, males under any:1), both for 1:1.
function plentifulSides(ctx) {
    const r = ctx.rule;
    if (reverseHarem(r)) return ['M'];
    if (r && r.m === 1 && r.f === 1) return ['F', 'M'];
    return ['F'];
}

// Every breeder of one sex placed at once, the best way given where the
// other sex is: an assignment (Hungarian method) of those breeders to the
// places in each habitat (its room) and, where partners are limited (1:1,
// 1:3), to their partners' free places. A place is worth the pair's value,
// less the relatives living there and the move. The make-up's penalties and
// bonds are left to the exact score: the result is a proposal, scored and
// kept only if the zoo is better. side: 'F' or 'M'. -> evaluate() or null.
function reassign(ctx, st, side) {
    // pinned (pregnant) breeders stay: they are partners, never movers
    const movers = ctx.all.filter(i => ctx.sex[i] === (side === 'F' ? Sex.Female : Sex.Male) && !ctx.pinned[i]);
    if (!movers.length) return null;
    const isMover = new Uint8Array(ctx.n);
    for (const i of movers) isMover[i] = 1;
    const perPartner = side === 'F' ? ctx.per.male : ctx.per.female;
    const partnerSide = side === 'F' ? isMaleSide : isFemaleSide;
    const capSide = side === 'F' ? ctx.rule.maxFemales : ctx.rule.maxMales;
    const pvOf = (x, i) => (side === 'F' ? ctx.pv(x, i) : ctx.pv(i, x));
    const cols = [];      // { p, x (partner or -1), own (one mover only, or -1) }
    for (const p of ctx.groupPlaces) {
        const stay = st.members[p].filter(i => !isMover[i]);
        const partners = stay.filter(i => partnerSide(ctx.sex[i]));
        let room = ctx.cap[p] == null ? movers.length : ctx.cap[p] - ctx.fixed[p] - stay.length;
        if (capSide != null) room = Math.min(room, capSide);
        room = Math.min(room, movers.length);
        if (room <= 0) continue;
        if (perPartner >= movers.length) {
            for (let k = 0; k < room; k++) cols.push({ p, x: -2, own: -1, partners });
        }
        else {
            let used = 0;
            for (const x of partners) for (let k = 0; k < perPartner && used < room; k++, used++) cols.push({ p, x, own: -1, partners });
            for (; used < room; used++) cols.push({ p, x: -1, own: -1, partners });
        }
    }
    // the places outside any group (the trade centre, a home elsewhere), and
    // a home outside the allowed habitats: one each, for that breeder only
    for (const i of movers) {
        for (const q of ctx.targetsOf[i]) {
            if (!ctx.groupPlace[q]) cols.push({ p: q, x: -1, own: i, partners: [] });
            else if (!ctx.allowedPlace[q]) cols.push({ p: q, x: -2, own: i, partners: st.members[q].filter(y => !isMover[y] && partnerSide(ctx.sex[y])) });
        }
    }
    const n = movers.length, m = cols.length;
    if (m < n) return null;
    const P = ctx.opts;
    const cost = new Float64Array(n * m);
    const related = new Map();
    for (let a = 0; a < n; a++) {
        const i = movers[a];
        for (let b = 0; b < m; b++) {
            const c = cols[b];
            if ((c.own >= 0 && c.own !== i) || !ctx.canGo(i, c.p)) {
                cost[a * m + b] = 1e6;
                continue;
            }
            let v = -moveCost(ctx, i, c.p);
            if (ctx.groupPlace[c.p]) {
                const key = i * ctx.P + c.p;
                let rel = related.get(key);
                if (rel === undefined) {
                    rel = 0;
                    for (const y of st.members[c.p]) if (!isMover[y] && ctx.compatible(i, y) && ctx.pvAny(i, y) < 0) rel++;
                    related.set(key, rel);
                }
                v -= rel * P.relatedPenalty;
                if (c.x >= 0) v += Math.max(0, pvOf(c.x, i));
                else if (c.x === -2) {
                    let best = 0;
                    for (const x of c.partners) best = Math.max(best, pvOf(x, i));
                    v += best;
                }
            }
            cost[a * m + b] = -v;
        }
    }
    const match = hungarian(n, m, cost);
    ctx.budget.evals += Math.ceil(n * m / 4);
    const changes = [];
    for (let a = 0; a < n; a++) {
        const b = match[a];
        if (b < 0 || cost[a * m + b] >= 1e5) return null;
        if (cols[b].p !== st.place[movers[a]]) changes.push([movers[a], cols[b].p]);
    }
    return changes.length ? evaluate(ctx, st, changes) : null;
}

// The scarce sex placed at once, given where the plentiful sex is: each
// habitat takes as many as the make-up allows for its plentiful breeders
// (a harem: one male), each worth the pairs it would make there (its best
// partners up to its number of partners), less relatives and the move. A
// proposal like reassign(), kept only if the zoo scores better.
function reassignScarce(ctx, st, side) {
    const r = ctx.rule;
    if (!r || r.m == null || (r.m === 1 && r.f === 1)) return null;
    const movers = ctx.all.filter(i => ctx.sex[i] === (side === 'M' ? Sex.Male : Sex.Female) && !ctx.pinned[i]);
    if (!movers.length) return null;
    const isMover = new Uint8Array(ctx.n);
    for (const i of movers) isMover[i] = 1;
    const k = side === 'M' ? ctx.per.male : ctx.per.female;           // partners of one scarce animal
    const ratioOther = side === 'M' ? r.f : r.m;
    const capSide = side === 'M' ? r.maxMales : r.maxFemales;
    const plentiful = side === 'M' ? isFemaleSide : isMaleSide;
    const pvOf = (i, x) => (side === 'M' ? ctx.pv(i, x) : ctx.pv(x, i));
    const cols = [];
    for (const p of ctx.groupPlaces) {
        const stay = st.members[p].filter(i => !isMover[i]);
        const partners = stay.filter(i => plentiful(ctx.sex[i]));
        let slots = Math.max(1, Math.ceil(partners.length / ratioOther));
        if (capSide != null) slots = Math.min(slots, capSide);
        if (ctx.cap[p] != null) slots = Math.min(slots, ctx.cap[p] - ctx.fixed[p] - stay.length);
        for (let t = 0; t < Math.min(slots, movers.length); t++) cols.push({ p, partners });
    }
    for (const i of movers) {
        for (const q of ctx.targetsOf[i]) {
            if (!ctx.groupPlace[q]) cols.push({ p: q, own: i, partners: [] });
            else if (!ctx.allowedPlace[q]) cols.push({ p: q, own: i, partners: st.members[q].filter(y => !isMover[y] && plentiful(ctx.sex[y])) });
        }
    }
    const n = movers.length, m = cols.length;
    if (m < n) return null;
    const P = ctx.opts;
    const cost = new Float64Array(n * m);
    const worth = new Map();
    for (let a = 0; a < n; a++) {
        const i = movers[a];
        for (let b = 0; b < m; b++) {
            const c = cols[b];
            if ((c.own != null && c.own !== i) || !ctx.canGo(i, c.p)) {
                cost[a * m + b] = 1e6;
                continue;
            }
            let v = -moveCost(ctx, i, c.p);
            if (ctx.groupPlace[c.p]) {
                const key = i * ctx.P + c.p;
                let w = worth.get(key);
                if (w === undefined) {
                    let rel = 0;
                    const vals = [];
                    for (const y of st.members[c.p]) {
                        if (isMover[y] || !ctx.compatible(i, y)) continue;
                        if (ctx.pvAny(i, y) < 0) rel++;
                        else if (plentiful(ctx.sex[y])) vals.push(Math.max(0, pvOf(i, y)));
                    }
                    vals.sort((x, y) => y - x);
                    w = -rel * P.relatedPenalty;
                    for (let t = 0; t < Math.min(k, vals.length); t++) w += vals[t];
                    worth.set(key, w);
                }
                v += w;
            }
            cost[a * m + b] = -v;
        }
    }
    const match = hungarian(n, m, cost);
    ctx.budget.evals += Math.ceil(n * m / 4);
    const changes = [];
    for (let a = 0; a < n; a++) {
        const b = match[a];
        if (b < 0 || cost[a * m + b] >= 1e5) return null;
        if (cols[b].p !== st.place[movers[a]]) changes.push([movers[a], cols[b].p]);
    }
    return changes.length ? evaluate(ctx, st, changes) : null;
}

// Place each sex at once (the plentiful one, then the scarce one) until
// that no longer helps.
function intensify(ctx, st, rounds = 6) {
    // (a pack has one breeding pair: no sex to place around the other)
    if (ctx.rule.pack) return false;
    let any = false;
    const sides = plentifulSides(ctx);
    const scarce = sides.length === 1 ? (sides[0] === 'F' ? 'M' : 'F') : null;
    for (let round = 0; round < rounds; round++) {
        let improved = false;
        for (const side of sides) {
            const ev = reassign(ctx, st, side);
            if (ev && ev.d > EPS) {
                apply(st, ev);
                improved = any = true;
            }
        }
        if (scarce) {
            const ev = reassignScarce(ctx, st, scarce);
            if (ev && ev.d > EPS) {
                apply(st, ev);
                improved = any = true;
            }
        }
        if (!improved) break;
    }
    return any;
}

// A kick: move one or two breeders of the scarce sex (or anyone, now and
// then) somewhere at random, then place the plentiful sex again around
// them; in packs half the time new leaders for a habitat (packKick). -> the
// breeders the kick moved.
function kick(ctx, st, rnd) {
    if (ctx.rule.pack && rnd() < 0.5) {
        const moved = packKick(ctx, st, rnd);
        if (moved.length) return moved;
    }
    const side = plentifulSides(ctx)[0];
    const scarce = ctx.all.filter(i => ctx.sex[i] !== (side === 'F' ? Sex.Female : Sex.Male));
    const pool = scarce.length && rnd() < 0.8 ? scarce : ctx.all;
    // the heads of groups (the pool's breeders in a habitat) and the others
    const heads = pool.filter(i => ctx.groupPlace[st.place[i]]);
    const moved = [];
    const k = 1 + (rnd() < 0.4 ? 1 : 0);
    for (let t = 0; t < k; t++) {
        const i = heads.length && rnd() < 0.7 ? heads[Math.floor(rnd() * heads.length)] : pool[Math.floor(rnd() * pool.length)];
        if (rnd() < 0.5) {
            const others = pool.filter(j => st.place[j] !== st.place[i]);
            if (!others.length) continue;
            const j = others[Math.floor(rnd() * others.length)];
            const p = st.place[i], q = st.place[j];
            if (p !== q && ctx.canGo(i, q) && ctx.canGo(j, p)) {
                apply(st, evaluate(ctx, st, [[i, q], [j, p]]));
                moved.push(i, j);
            }
        }
        else {
            const tg = ctx.targetsOf[i];
            const q = tg[Math.floor(rnd() * tg.length)];
            if (q !== st.place[i]) {
                apply(st, evaluate(ctx, st, [[i, q]]));
                moved.push(i);
            }
        }
    }
    intensify(ctx, st, 2);
    return moved;
}

// The best layout found: { place (Int32Array of place indices), exact
// (every layout was scored) }. Few breeders: every layout. More: local
// search and both sexes placed at once, then rounds of a kick (80%: one or
// two breeders of the scarce sex moved, the rest placed again around them)
// or a ruin and recreate (20%), each settled by local search and kept or
// not by simulated annealing; the best layout seen wins, polished at the
// end.
function* solveLayout(ctx) {
    const st = makeState(ctx, Int32Array.from(ctx.home));
    const count = layoutCount(ctx, ctx.opts.exactLimit);
    if (count <= ctx.opts.exactLimit) return { place: yield* exhaustive(ctx, st, count), exact: true };
    const B = ctx.budget;
    const rnd = ctx.rnd;
    yield* localSearch(ctx, st);
    if (intensify(ctx, st)) yield* localSearch(ctx, st);
    yield progress(ctx);
    const best = { total: st.total, place: Int32Array.from(st.place) };
    const rounds = Math.min(6000, 300 + 40 * ctx.n);
    const stopAt = Math.floor(B.limit * 0.85);
    const T0 = 0.03, T1 = 0.001;
    const cool = Math.pow(T1 / T0, 1 / rounds);
    let T = T0;
    for (let it = 0; it < rounds && B.evals < stopAt && !B.out(); it++) {
        const snap = Int32Array.from(st.place);
        const before = st.total;
        const list = rnd() < 0.8 ? kick(ctx, st, rnd) : ruinRecreate(ctx, st, rnd);
        // settle: the breeders moved and the groups they joined
        const touched = new Set(list);
        for (const i of list) for (const j of st.members[st.place[i]]) touched.add(j);
        yield* localSearch(ctx, st, { swaps: false, pairs: false, only: Array.from(touched) });
        const d = st.total - before;
        if (d > -EPS || rnd() < Math.exp(d / T)) {
            if (st.total > best.total + EPS) {
                best.total = st.total;
                best.place = Int32Array.from(st.place);
            }
        }
        else restore(ctx, st, snap);
        T *= cool;
        yield progress(ctx);
    }
    restore(ctx, st, best.place);
    intensify(ctx, st);
    yield* localSearch(ctx, st);
    return { place: Int32Array.from(st.place), exact: false };
}

// ------------------------------------------------------------ deep search
//
// The deep engine (opts.engine 'deep'): start 0 is the Classic plan; then
// `starts` more searches, in rounds of four. Each start rebuilds part or all
// of the best layout of the rounds before it and runs the classic search's
// steps for `effort` times its rounds, with exact repairs (the breeders of
// two or three habitats placed again in every possible way). A round's
// starts depend only on the layout it began with, so they could run side by
// side, and a stopped search continues where it stopped with the same
// result. Never worse than Classic: its plan is the first best. Measured
// against an exact solver (MILP, 2026-10-18): Classic is 2.6 % short on
// average for 70-100 breeders (up to 14 %), 30 s of deep search 0.6 %
// (docs/RESEARCH-breeding-optimisation.md).

const DEEP_ROUND = 4;
const REPAIR = { off: null, light: { habitats: 2, limit: 2000 }, strong: { habitats: 3, limit: 20000 } };

// Every way of placing a few breeders among a few places (the repair's
// core): a depth-first walk that keeps the best. -> true if it improved.
function* exactPlace(ctx, st, movers, placesOf) {
    const n = movers.length;
    const startTotal = st.total;
    let best = { total: st.total, place: movers.map(i => st.place[i]) };
    let leaves = 0;
    function* rec(k) {
        if (ctx.budget.out()) return;
        if (k === n) {
            if (st.total > best.total + EPS) best = { total: st.total, place: movers.map(i => st.place[i]) };
            if ((++leaves & 1023) === 0) yield progress(ctx);
            return;
        }
        const i = movers[k];
        for (const q of placesOf[k]) {
            const from = st.place[i];
            if (q === from) {
                yield* rec(k + 1);
                continue;
            }
            const ev = evaluate(ctx, st, [[i, q]]);
            if (!ev) continue;
            apply(st, ev);
            yield* rec(k + 1);
            apply(st, evaluate(ctx, st, [[i, from]]));
        }
    }
    yield* rec(0);
    if (best.total > startTotal + EPS) {
        const ev = evaluate(ctx, st, movers.map((i, k) => [i, best.place[k]]));
        if (ev) apply(st, ev);
        return true;
    }
    return false;
}

// The exact repair: the breeders of a few habitats (half the time, plus an
// empty habitat to found a group in) and up to two from the trade centre
// placed again in every possible way among those places, the trade centre
// and their homes, within the strength's layout limit (the breeders with
// the most choices are left where they are until it fits).
function* repairExact(ctx, st, rnd) {
    const R = REPAIR[ctx.opts.repair];
    if (!R) return false;
    const used = ctx.groupPlaces.filter(p => st.members[p].length);
    if (!used.length) return false;
    shuffle(used, rnd);
    const chosen = used.slice(0, Math.min(used.length, R.habitats));
    const empty = ctx.groupPlaces.filter(p => !st.members[p].length);
    if (empty.length && rnd() < 0.5) chosen.push(empty[Math.floor(rnd() * empty.length)]);
    const places = new Set(chosen);
    places.add(ctx.trade);
    let movers = [];
    for (const p of chosen) movers.push(...st.members[p]);
    const waiting = st.members[ctx.trade];
    for (let t = 0; t < 2 && waiting.length; t++) movers.push(waiting[Math.floor(rnd() * waiting.length)]);
    movers = shuffle(Array.from(new Set(movers)), rnd);
    const opts = movers.map(i => ctx.targetsOf[i].filter(q => places.has(q) || q === ctx.home[i] || q === st.place[i]));
    let count = opts.reduce((c, o) => c * o.length, 1);
    while (count > R.limit && movers.length > 1) {
        let k = 0;
        for (let t = 1; t < movers.length; t++) if (opts[t].length > opts[k].length) k = t;
        count /= opts[k].length;
        movers.splice(k, 1);
        opts.splice(k, 1);
    }
    if (count <= 1) return false;
    ctx.budget.evals++;
    return yield* exactPlace(ctx, st, movers, opts);
}

// A start built afresh: a share of the breeders (all: frac 1) taken out
// and put back one at a time where they do the most good.
function* rebuild(ctx, st, rnd, frac) {
    const free = ctx.all.filter(i => ctx.targetsOf[i].length > 1);
    if (!free.length) return;
    const list = shuffle(free, rnd).slice(0, Math.max(1, Math.round(free.length * frac)));
    const ev = evaluate(ctx, st, list.map(i => [i, ctx.trade]));
    if (ev) apply(st, ev);
    yield* placeBack(ctx, st, list);
}

// One start: a settle, then rounds of a kick, a ruin and recreate or an
// exact repair, kept or not by simulated annealing (cooling over the
// start's rounds). -> the start's best { total, place }.
function* deepStart(ctx, st, rnd, rounds) {
    const B = ctx.budget;
    yield* localSearch(ctx, st);
    if (intensify(ctx, st)) yield* localSearch(ctx, st);
    const best = { total: st.total, place: Int32Array.from(st.place) };
    const T0 = 0.03, T1 = 0.001;
    const cool = Math.pow(T1 / T0, 1 / Math.max(1, rounds));
    const repair = !!REPAIR[ctx.opts.repair];
    let T = T0;
    for (let it = 0; it < rounds && !B.out(); it++) {
        const snap = Int32Array.from(st.place);
        const before = st.total;
        const r = rnd();
        let list = [];
        if (repair && r < 0.1) yield* repairExact(ctx, st, rnd);
        else list = r < 0.8 ? kick(ctx, st, rnd) : ruinRecreate(ctx, st, rnd);
        const touched = new Set(list);
        for (const i of list) for (const j of st.members[st.place[i]]) touched.add(j);
        if (touched.size) yield* localSearch(ctx, st, { swaps: false, pairs: false, only: Array.from(touched) });
        const d = st.total - before;
        if (d > -EPS || rnd() < Math.exp(d / T)) {
            if (st.total > best.total + EPS) {
                best.total = st.total;
                best.place = Int32Array.from(st.place);
            }
        }
        else restore(ctx, st, snap);
        T *= cool;
        if ((it & 3) === 3) yield progress(ctx);
    }
    restore(ctx, st, best.place);
    intensify(ctx, st);
    yield* localSearch(ctx, st);
    if (st.total > best.total + EPS) {
        best.total = st.total;
        best.place = Int32Array.from(st.place);
    }
    return best;
}

// Moves [{id, to}] -> a layout (from home): moves of animals that are not
// breeders here, to unknown places or to places they may not go, are left
// out (a plan from an older scan, a breeder now pinned).
function layoutFromMoves(ctx, moves) {
    const place = Int32Array.from(ctx.home);
    const index = new Map(ctx.B.map((a, i) => [String(a.id), i]));
    for (const m of moves || []) {
        const i = index.get(String(m.id));
        const p = ctx.placeOf.get(m.to);
        if (i != null && p != null && ctx.canGo(i, p)) place[i] = p;
    }
    return place;
}

const movesOf = (ctx, place) => ctx.B.map((a, i) => (place[i] === ctx.home[i] ? null : { id: a.id, to: ctx.placeKeys[place[i]] })).filter(Boolean);

// The deep engine. -> { place, exact, starts (searched), bestStart,
// stopped ('time' | 'stop' | null), resume ({ round, base } to continue,
// or null when it finished), msPerStart }.
function* solveDeep(ctx) {
    const O = ctx.opts;
    const st = makeState(ctx, Int32Array.from(ctx.home));
    const count = layoutCount(ctx, O.exactLimit);
    if (count <= O.exactLimit) return { place: yield* exhaustive(ctx, st, count), exact: true, starts: 0, bestStart: 0 };
    const wall = makeBudget({ maxEvaluations: Infinity, timeBudgetMs: O.wallLimitMs > 0 ? O.wallLimitMs : Infinity, clock: wallClock, stop: O.stop });
    const K = Math.max(1, Math.floor(O.starts));
    const roundsOfStarts = Math.ceil(K / DEEP_ROUND);
    let round = 0, base;
    if (O.resume && Array.isArray(O.resume.base) && O.resume.round >= 0) {
        round = Math.min(roundsOfStarts, Math.floor(O.resume.round));
        base = layoutFromMoves(ctx, O.resume.base);
    }
    else if (Array.isArray(O.warm)) base = layoutFromMoves(ctx, O.warm);
    else {
        // start 0: the Classic search, with the board's budget
        ctx.budget = makeBudget(Object.assign({}, O, O.classic, { stop: null }));
        base = (yield* solveLayout(ctx)).place;
    }
    ctx.budget = wall;
    restore(ctx, st, base);
    // shown: the best seen (the plan); best: the best at the start of the round
    let best = { total: st.total, place: Int32Array.from(base) };
    let shown = best, bestStart = 0, done = round * DEEP_ROUND, quiet = 0;
    if (O.resume && Array.isArray(O.resume.base)) {
        // Continue: the plan shown when it stopped stays the plan unless a
        // start beats it; the quiet rounds count on (Stop early)
        quiet = Math.max(0, Math.floor(O.resume.quiet || 0));
        bestStart = Math.max(0, Math.floor(O.resume.bestStart || 0));
        if (Array.isArray(O.resume.shown)) {
            restore(ctx, st, layoutFromMoves(ctx, O.resume.shown));
            if (st.total > shown.total + EPS) shown = { total: st.total, place: Int32Array.from(st.place) };
            restore(ctx, st, base);
        }
    }
    const steps = Math.max(50, Math.round(Math.min(6000, 300 + 40 * ctx.n) * Math.max(0.1, O.effort)));
    const time = Number.isFinite(O.wallLimitMs) && O.wallLimitMs > 0 ? O.wallLimitMs : null;
    ctx.progressOf = () => Math.min(0.99, Math.max(done / K, time ? wall.ms() / time : 0));
    let stopped = null, resume = null;
    for (; round < roundsOfStarts; round++) {
        const roundBase = best;
        let roundBest = roundBase;
        for (let k = 0; k < DEEP_ROUND; k++) {
            const s = round * DEEP_ROUND + k + 1;
            if (s > K) break;
            if (wall.out()) break;
            const rnd = randomSource(hashSeed(`${ctx.seedKey}|start ${s}`));
            restore(ctx, st, roundBase.place);
            yield* rebuild(ctx, st, rnd, s % 2 ? 0.25 + 0.25 * rnd() : 1);
            const r = yield* deepStart(ctx, st, rnd, steps);
            if (wall.out()) {
                // cut short: keep what it found for the plan, not for Continue
                if (r.total > shown.total + EPS) shown = { total: r.total, place: Int32Array.from(r.place) };
                break;
            }
            done++;
            if (r.total > roundBest.total + EPS) roundBest = { total: r.total, place: Int32Array.from(r.place), s };
            if (r.total > shown.total + EPS) {
                shown = { total: r.total, place: Int32Array.from(r.place) };
                bestStart = s;
            }
            // the page's progress text (start 5 of 32, best at 3)
            if (typeof O.onStart === 'function') {
                try {
                    O.onStart({ done, planned: K, bestStart, total: shown.total, ms: wall.ms() });
                }
                catch (e) {
                    // the page's business
                }
            }
            yield progress(ctx);
        }
        if (wall.out()) {
            stopped = wall.stopped ? 'stop' : 'time';
            resume = { round, base: movesOf(ctx, roundBase.place), shown: movesOf(ctx, shown.place), quiet, bestStart };
            break;
        }
        quiet = roundBest === roundBase ? quiet + 1 : 0;
        best = roundBest;
        if (O.patience > 0 && quiet >= O.patience) break;
    }
    // a last polish of exact repairs on the best layout
    restore(ctx, st, shown.place);
    if (!stopped && REPAIR[O.repair]) {
        const rnd = randomSource(hashSeed(`${ctx.seedKey}|polish`));
        let calm = 0;
        for (let t = 0; t < 4 * ctx.groupPlaces.length && calm < ctx.groupPlaces.length && !wall.out(); t++) {
            if (yield* repairExact(ctx, st, rnd)) {
                calm = 0;
                yield* localSearch(ctx, st);
            }
            else calm++;
        }
        intensify(ctx, st);
        yield* localSearch(ctx, st);
    }
    const place = st.total > shown.total + EPS ? Int32Array.from(st.place) : shown.place;
    return { place, exact: false, starts: done, bestStart, stopped, resume, msPerStart: done ? Math.round(wall.ms() / Math.max(1, done - (O.resume ? O.resume.round * DEEP_ROUND : 0))) : null };
}

// Undo every move the layout does not need: alone, then two at a time.
function prune(ctx, place) {
    const st = makeState(ctx, Int32Array.from(place));
    let again = true;
    while (again) {
        again = false;
        for (let i = 0; i < ctx.n; i++) {
            if (st.place[i] === ctx.home[i]) continue;
            const ev = evaluate(ctx, st, [[i, ctx.home[i]]]);
            if (ev && ev.d >= -EPS) {
                apply(st, ev);
                again = true;
            }
        }
        if (again) continue;
        const moved = ctx.all.filter(i => st.place[i] !== ctx.home[i]);
        for (let x = 0; x < moved.length && !again; x++) {
            for (let y = x + 1; y < moved.length; y++) {
                const i = moved[x], j = moved[y];
                const ev = evaluate(ctx, st, [[i, ctx.home[i]], [j, ctx.home[j]]]);
                if (ev && ev.d >= -EPS) {
                    apply(st, ev);
                    again = true;
                    break;
                }
            }
        }
    }
    return st.place;
}

// Which non-breeding adults (ctx.spares) stay: per habitat and sex, the
// make-up's places (groupTarget for the habitat's room) left after the
// breeders the plan puts there and the adults that stay anyway, and never
// over the room. Contracepted animals first (they can breed again), then the
// best own genes. -> { kept, leave }
function keepSpares(ctx, place) {
    const kept = [], leave = [];
    if (!ctx.spares || !ctx.spares.length) return { kept, leave };
    const byHab = new Map();
    for (const a of ctx.spares) {
        if (!byHab.has(a.hab)) byHab.set(a.hab, []);
        byHab.get(a.hab).push(a);
    }
    for (const [hab, list] of byHab) {
        const cap = ctx.capacity.has(hab) ? ctx.capacity.get(hab) : null;
        const target = cap == null ? null : groupTarget(ctx.rule, cap);
        if (!target || !ctx.placeOf.has(hab)) {
            kept.push(...list);
            continue;
        }
        const p = ctx.placeOf.get(hab);
        let nm = 0, nf = 0, n = 0;
        for (let i = 0; i < ctx.n; i++) {
            if (place[i] !== p) continue;
            n++;
            if (ctx.sex[i] === Sex.Male) nm++;
            else if (ctx.sex[i] === Sex.Female) nf++;
        }
        const fs = ctx.fixedSex.get(hab) || { m: 0, f: 0 };
        let room = cap - n - (ctx.fixedAdults.get(hab) || 0);
        const order = (x, y) => (y.contra ? 1 : 0) - (x.contra ? 1 : 0) || ownGeneScore(y) - ownGeneScore(x) || (String(x.id) < String(y.id) ? -1 : 1);
        for (const [sex, places] of [[Sex.Male, target.males - nm - fs.m], [Sex.Female, target.females - nf - fs.f]]) {
            let slots = Math.max(0, places);
            for (const a of list.filter(x => x.sex === sex).sort(order)) {
                if (slots > 0 && room > 0) {
                    kept.push(a);
                    slots--;
                    room--;
                }
                else leave.push(a);
            }
        }
    }
    return { kept, leave };
}

// ---------------------------------------------------------------- planner

// The search's setup for one species (planProgramme, scoreLayout).
function prepare(model, species, info, destinations, assignments, options) {
    const opts = Object.assign({}, PROGRAMME_DEFAULTS, options);
    if (!model || !species) return null;
    info = withFertilityAges(model, species, info || {});
    const all = speciesAnimals(model, species);
    const canMoveA = canMoveAnimal;
    const inTrade = waitsAtTrade;
    const breeders = programmeBreeders(all, info, opts);
    const tradeWaiting = all.filter(a => inTrade(a) && isBreeder(a, info) && canMoveA(a)).length;
    const home = new Map(all.map(a => [a.id, a.hab || (a.lt === 'trade' ? TRADE : AWAY)]));
    // non-breeding adults that may leave if the make-up has no place for them
    // (a pack has no such places: they stay as its members)
    const pinSet = new Set(Array.isArray(opts.pinIds) ? opts.pinIds.map(String) : opts.pinIds instanceof Set ? Array.from(opts.pinIds, String) : []);
    const ruleNow = groupRule(info, opts.ratio);
    const spares = opts.spareOut === false || !ruleNow || ruleNow.m == null || ruleNow.pack ? [] : all.filter(a => a.hab && !a.juv && !breeders.includes(a)
        && canMoveA(a) && a.lt !== 'trade' && !a.preg && !a.away && !pinSet.has(String(a.id))
        && (a.sex === Sex.Male || a.sex === Sex.Female));
    // where the species may live
    const assign = normalizeAssignments(assignments);
    const mine = assignedHabitatsOf(assign, species);
    const ok = destinations && destinations.bySpecies && destinations.bySpecies[species];
    let habitats;
    if (mine.length) habitats = mine.filter(h => !ok || !ok[h] || ok[h].ok);
    else {
        const set = new Set(all.filter(a => a.hab).map(a => a.hab));
        if (ok) for (const [h, d] of Object.entries(ok)) if (d.ok) set.add(h);
        habitats = Array.from(set).filter(h => habitatAllowedFor(assign, h, species));
    }
    // breeders already in a habitat outside the allowed list stay allowed there
    const allowed = new Set(habitats);
    for (const a of breeders) if (a.hab && !allowed.has(a.hab) && !mine.length) allowed.add(a.hab);
    habitats = Array.from(allowed);
    const infoX = Object.assign({}, info);
    const young = youngByHabitat(all);
    if (!infoX.spacePerAdult) infoX.spacePerAdult = estimateSpacePerAdult(info, young);
    if (!infoX.young) infoX.young = young;
    // 'ceiling': the species' state for the most 100% young (the pair
    // values, the held pairs; kinstrands.js perfectState)
    if (opts.goal === 'ceiling') opts.perfect = perfectOf(model, species, info, opts, breeders, all);
    // the strand bonus: the herd's best strands that are still rare
    if (opts.strandBonus > 0) {
        const t = strandTargets(model, species, info, opts.strandGate);
        if (t.best.S != null || t.best.L != null) opts.strandTargets = t;
    }
    const ctx = makeContext(model, infoX, opts, breeders, all, habitats, home, spares.filter(a => habitats.includes(a.hab)));
    // the deep engine has its own budgets (solveDeep)
    ctx.budget = makeBudget(opts);
    ctx.seedKey = `${species}|${breeders.map(a => a.id).join(',')}|${opts.seed}`;
    ctx.rnd = randomSource(hashSeed(ctx.seedKey));
    return { ctx, opts, breeders, habitats, tradeWaiting, all };
}

// A kept plan (a deep search) with the young moves of the fresh plan:
// young that arrived at the trade centre since are taken home too.
export function withFreshYoung(r, fresh) {
    if (!r || !fresh || r === fresh) return r;
    const young = (fresh.moves || []).filter(m => m.young);
    const ids = new Set(young.map(m => String(m.id)));
    const keep = (r.moves || []).filter(m => !m.young && !ids.has(String(m.id)));
    return Object.assign({}, r, { moves: keep.concat(young) });
}

// habitat -> juveniles of the species living there (not the ones waiting at the trade centre)
export function youngByHabitat(all) {
    const out = new Map();
    for (const a of all || []) if (a && a.juv && a.hab && a.lt !== 'trade') out.set(String(a.hab), (out.get(String(a.hab)) || 0) + 1);
    return out;
}

// Young waiting at the trade centre back to a habitat: the mother's (where
// the plan puts her), else the father's, else the allowed habitat with the
// most room for adults. endOf(animal) -> its habitat after the plan.
export function youngBackMoves(model, all, habitats, endOf, roomOf = () => 0) {
    const allowed = new Set((habitats || []).map(String));
    if (!allowed.size) return [];
    const byGuid = new Map();
    for (const a of model && model.animals ? model.animals.values() : []) if (a.guid) byGuid.set(String(a.guid), a);
    const parentHab = (a, sex) => {
        for (const g of a.par || []) {
            const p = byGuid.get(String(g));
            if (!p || p.sex !== sex) continue;
            const h = endOf(p);
            if (h && allowed.has(String(h))) return String(h);
        }
        return null;
    };
    const roomiest = Array.from(allowed).sort((x, y) => roomOf(y) - roomOf(x) || (x < y ? -1 : 1))[0];
    const out = [];
    for (const a of all || []) {
        if (!a || !a.juv || a.moving || a.lt !== 'trade') continue;
        const mum = parentHab(a, Sex.Female);
        const dad = mum ? null : parentHab(a, Sex.Male);
        // its own habitat (it waits there with one assigned), else the roomiest
        const own = a.hab && allowed.has(String(a.hab)) ? String(a.hab) : null;
        const to = mum || dad || own || roomiest;
        out.push({ id: a.id, to, fromTrade: true, young: true, reason: mum ? "young: back to its mother's habitat" : dad ? "young: back to its father's habitat" : own ? 'young: back to its habitat' : 'young: back to a habitat' });
    }
    return out;
}

// The objective of the current layout with `moves` ([{id, to}]) applied
// (tests, benchmarks). Same arguments as planProgramme.
export function scoreLayout(model, species, info = {}, destinations = null, { assignments = null, options = {} } = {}, moves = []) {
    const prep = prepare(model, species, info, destinations, assignments, options);
    if (!prep) return null;
    const { ctx } = prep;
    const place = Int32Array.from(ctx.home);
    const index = new Map(ctx.B.map((a, i) => [a.id, i]));
    for (const m of moves) {
        const i = index.get(m.id);
        if (i == null) continue;
        if (!ctx.placeOf.has(m.to)) return null;
        place[i] = ctx.placeOf.get(m.to);
    }
    return makeState(ctx, place).total;
}

function* programmeSteps(model, species, info, destinations, assignments, options) {
    const prep = prepare(model, species, info, destinations, assignments, options);
    if (!prep) return null;
    const { ctx, opts, breeders, habitats, tradeWaiting, all } = prep;
    const start = Int32Array.from(ctx.home);
    const deep = opts.engine === 'deep';
    const solved = breeders.length ? yield* (deep ? solveDeep(ctx) : solveLayout(ctx)) : { place: start, exact: true };
    const place = prune(ctx, solved.place);
    // the non-breeders the make-up keeps; the rest leave
    const { kept, leave } = keepSpares(ctx, place);
    // the reported numbers scored afresh (the cache's keys are hashes):
    // before, every non-breeder in its habitat; after, the ones kept
    const baseFixed = ctx.fixed.slice();
    const withSpares = list => {
        const f = baseFixed.slice();
        for (const a of list) if (ctx.placeOf.has(a.hab)) f[ctx.placeOf.get(a.hab)]++;
        return f;
    };
    ctx.memo.clear();
    ctx.fixed = withSpares(ctx.spares);
    const startState = makeState(ctx, start);
    ctx.memo.clear();
    ctx.fixed = withSpares(kept);
    for (const a of kept) ctx.fixedAdults.set(a.hab, (ctx.fixedAdults.get(a.hab) || 0) + 1);
    const finalState = makeState(ctx, Int32Array.from(place));
    // packs: who leads before and after (the reasons say so)
    const leadersOf = s => {
        const out = new Set();
        if (!ctx.rule.pack) return out;
        for (let p = 0; p < ctx.P; p++) {
            if (ctx.groupPlace[p]) for (const i of leadersIn(packLeaders(ctx, p, s.members[p]))) out.add(i);
        }
        return out;
    };
    const ledBefore = leadersOf(startState), ledAfter = leadersOf(finalState);
    const packReason = (i, to, fromTrade) => {
        if (to !== TRADE && ledAfter.has(i)) return fromTrade ? 'from the trade centre to lead a pack (only the leaders breed)' : 'to lead a pack (only the leaders breed)';
        const elsewhere = to === TRADE ? '' : ', so it joins another';
        if (ledBefore.has(i)) return `it led its pack: a better pair leads now (only the leaders breed)${elsewhere}`;
        const h = ctx.home[i];
        const would = ctx.groupPlace[h] ? leadersIn(packLeaders(ctx, h, finalState.members[h].concat([i]))) : [];
        return would.includes(i) ? `it would lead its pack (the eldest leads): a better pair leads instead${elsewhere}` : null;
    };
    // the plan: every breeder that ends up somewhere else
    const moves = [];
    breeders.forEach((a, i) => {
        if (place[i] === ctx.home[i]) return;
        const to = ctx.placeKeys[place[i]];
        const fromTrade = ctx.home[i] === ctx.trade;
        const reason = (ctx.rule.pack && packReason(i, to, fromTrade))
            || (to === TRADE ? 'no place in a breeding group' : fromTrade ? 'from the trade centre into a breeding group' : 'breeding programme');
        moves.push({ id: a.id, to, fromTrade, reason });
    });
    for (const a of leave) {
        moves.push({ id: a.id, to: TRADE, fromTrade: false, spare: true, reason: a.contra ? 'over the group make-up (on contraception)' : 'over the group make-up (not breeding)' });
    }
    // youth is left alone: never a juvenile to the trade centre (whatever the
    // model passed in calls an adult), and the young waiting there go home
    for (let k = moves.length - 1; k >= 0; k--) {
        const a = model.animals.get(String(moves[k].id));
        if (a && a.juv && moves[k].to === TRADE) moves.splice(k, 1);
    }
    if (opts.youngBack !== false) {
        const index = new Map(breeders.map((a, i) => [a.id, i]));
        const endOf = a => {
            const i = index.get(a.id);
            const k = i == null ? a.hab : ctx.placeKeys[place[i]];
            return k === TRADE || k === AWAY ? null : k;
        };
        const roomOf = hab => {
            const p = ctx.placeOf.get(hab);
            const cap = ctx.capacity.get(hab);
            if (p == null || cap == null) return 0;
            let n = ctx.fixedAdults.get(hab) || 0;
            for (let i = 0; i < ctx.n; i++) if (place[i] === p) n++;
            return cap - n;
        };
        moves.push(...youngBackMoves(model, all, habitats, endOf, roomOf));
    }
    // the breeding goal it planned for, only when it is not the default
    // (Auto mode's runtime test checks the tuning reached it)
    // (and with 'ceiling' the species' state, kinstrands.js perfectSummary;
    // with the strand bonus, the strands it counted: { lambda, best, share })
    const strands = opts.strandTargets ? { strandBonus: { lambda: opts.strandBonus, best: opts.strandTargets.best, share: opts.strandTargets.share } } : {};
    const perfect = opts.goal === 'ceiling' && opts.perfect ? { perfect: perfectSummary(opts.perfect, opts.perfect.bestStrands) } : {};
    return Object.assign(opts.goal === 'ceiling' ? { goal: 'ceiling' } : {}, perfect, strands, {
        system: ctx.rule.system,
        rule: ctx.rule,
        moves,
        // pregnant breeders: they stay where they are (never in moves)
        pinned: breeders.filter((a, i) => ctx.pinned[i]).map(a => a.id),
        // pregnant females who should get contraception, and why
        contraception: contraceptionAdvice(model, species, { moves, info: ctx.info, rule: ctx.rule, kin: opts }),
        // breeders taken out of the trade centre / waiting there (and usable)
        fromTrade: moves.filter(m => m.fromTrade).length,
        tradeWaiting,
        usedTradeCentre: !!opts.useTradeCentre,
        score: finalState.total,
        startScore: startState.total,
        exact: solved.exact,
        engine: deep ? 'deep' : 'classic',
        starts: solved.starts != null ? solved.starts : 1,
        bestStart: solved.bestStart || 0,
        startsPlanned: deep ? Math.max(1, Math.floor(opts.starts)) : 1,
        stopped: solved.stopped || null,
        resume: solved.resume || null,
        msPerStart: solved.msPerStart || null,
        evaluations: ctx.budget.evals,
        timedOut: ctx.budget.timedOut,
        searchMs: Math.round(ctx.budget.ms()),
        before: programmeStats(ctx, start),
        after: programmeStats(ctx, place),
        groups: groupsOf(ctx, place),
        capacity: Object.fromEntries(ctx.capacity),
        // per habitat: the adults staying (not breeders) and the make-up's target
        staying: Object.fromEntries(ctx.fixedAdults),
        targets: Object.fromEntries(Array.from(ctx.capacity, ([k, cap]) => [k, groupTarget(ctx.rule, cap - (ctx.fixedAdults.get(k) || 0))])),
        habitats,
    });
}

// info: { social: {min,max}, fertilityAges: {maturity, infertility},
//         mating: 'monogamy'|'polygyny'|'polyandry'|'mixed'|null,
//         sexMax: {male, female}, groups: [{kind, m, f}],
//         conception: [[p]], habitats: { habId: { available, required, adults } } }
// destinations: the Species board destinations; assignments: habitat -> species.
// options: PROGRAMME_DEFAULTS. Runs the whole search at once.
export function planProgramme(model, species, info = {}, destinations = null, { assignments = null, options = {} } = {}) {
    const gen = programmeSteps(model, species, info, destinations, assignments, options);
    for (;;) {
        const r = gen.next();
        if (r.done) return r.value;
    }
}


// What a search of this species reads, as one string: a deep result
// stays good while it is the same (problemSig below). Same arguments as
// planProgramme.
export function programmeProblemSig(model, species, info = {}, destinations = null, { assignments = null, options = {} } = {}) {
    const prep = prepare(model, species, info, destinations, assignments, options);
    if (!prep) return '';
    // the young waiting at the trade centre: the plan's "young: back to a
    // habitat" moves come from them, so a kept (deep) plan made before they
    // arrived must not be reused (2026-10-19: young from Bring all stayed
    // in the trade centre)
    const opts = Object.assign({}, PROGRAMME_DEFAULTS, options);
    const young = opts.youngBack === false ? [] : (prep.all || []).filter(a => a.juv && a.lt === 'trade' && !a.moving).map(a => a.id).sort();
    return `${problemSig(prep.ctx)}#young:${young.join(',')}`;
}

// The breeders (where they are, pinned, mates), the adults that only count
// towards room, each place's room, the make-up and the facts the pair
// values use; not the juveniles or the game's raw habitat data, so a birth
// or a habitat that finishes measuring with the same room changes nothing
// (the room with the young's places free: a birth takes one).
function problemSig(ctx) {
    const rows = ctx.B.map((a, i) => [a.id, ctx.placeKeys[ctx.home[i]], a.sex, ctx.pinned && ctx.pinned[i] ? 1 : 0,
        (a.mates || []).slice().sort().join('+'), (a.bond && a.bond.mate) || '', (a.fert && a.fert.state) || '',
        a.genes ? ['F', 'I', 'S', 'L'].map(k => a.genes[k] || '').join('/') : ''].join(',')
        // a pack: who leads (ages keep their order as they grow)
        + (ctx.rule.pack ? `,${a.alpha ? 'lead' : ''}` : ''));
    rows.sort();
    const room = (k, p) => (ctx.cap[p] == null ? '' : habitatCapacity(ctx.info, k, ctx.opts.defaultCapacity, true));
    const leads = p => (ctx.packFixed ? `:${ctx.packFixed[p].m.alpha ? 'm' : ''}${ctx.packFixed[p].f.alpha ? 'f' : ''}` : '');
    const places = ctx.placeKeys.map((k, p) => `${k}:${room(k, p)}:${ctx.fixed[p]}:${ctx.allowedPlace[p] ? 1 : 0}${leads(p)}`).sort();
    const r = ctx.rule;
    const facts = [ratioKey(r) + (r.pack ? ' pack' : ''), r.maxMales, r.maxFemales, r.system, JSON.stringify(ctx.info.fertilityAges || null), JSON.stringify(ctx.info.conception || null)].join('|')
        + (ctx.opts.goal === 'ceiling' ? '|ceiling' : '') + (ctx.opts.kinRule === 'genes' ? `|genes:${ctx.opts.kinFloor}` : '')
        // the strand bonus reads the juveniles' strands too: its targets
        + (ctx.opts.strandTargets ? `|strands:${ctx.opts.strandBonus}:${ctx.opts.strandTargets.best.S}/${ctx.opts.strandTargets.best.L}` : '')
        + (ctx.packMourn ? `|mourn:${ctx.opts.mourner}:${ctx.mournFactor}:${ctx.B.filter((a, i) => ctx.interbirth[i]).map(a => a.id).sort().join('+')}` : '')
        + (ctx.cooled.some(x => x) ? `|cooled:${ctx.opts.cooledCost}:${ctx.B.map((a, i) => (ctx.cooled[i] ? a.id + '/' + Array.from(ctx.noBack[i] || []).join('/') : '')).filter(Boolean).sort().join('+')}` : '');
    const spares = (ctx.spares || []).map(a => `${a.id}@${a.hab}:${a.sex}:${a.contra ? 1 : 0}`).sort();
    return `${rows.join(';')}#${places.join(';')}#${facts}#${spares.join(';')}`;
}

// The same, in slices of about sliceMs with restMs between them (CPU use),
// so the page stays responsive. onProgress(0..1) after each slice;
// isCancelled() -> true drops it (the promise then gives null; the deep
// engine's options.stop instead ends it with the best so far). Classic's
// time cap counts only the time spent searching, the deep engine's
// wallLimitMs the wall clock.
export function planProgrammeAsync(model, species, info = {}, destinations = null, { assignments = null, options = {}, sliceMs = 24, restMs = 0, onProgress = null, isCancelled = null } = {}) {
    let busy = 0, sliceStart = 0, running = false;
    const clock = () => busy + (running ? wallClock() - sliceStart : 0);
    const gen = programmeSteps(model, species, info, destinations, assignments, Object.assign({}, options, { clock }));
    return new Promise((resolve, reject) => {
        const slice = () => {
            if (isCancelled && isCancelled()) return resolve(null);
            sliceStart = wallClock();
            running = true;
            let last = 0;
            try {
                for (;;) {
                    const r = gen.next();
                    if (r.done) return resolve(r.value);
                    if (typeof r.value === 'number') last = r.value;
                    if (wallClock() - sliceStart >= sliceMs) break;
                }
            }
            catch (e) {
                return reject(e);
            }
            finally {
                busy += wallClock() - sliceStart;
                running = false;
            }
            if (onProgress) {
                try {
                    onProgress(last);
                }
                catch (e) {
                    // the page's business
                }
            }
            setTimeout(slice, Math.max(0, restMs));
        };
        setTimeout(slice, 0);
    });
}

// Breeding pairs, expected young and related pairs for a layout.
function programmeStats(ctx, place) {
    const st = makeState(ctx, Int32Array.from(place));
    let pairs = 0, related = 0, quality = 0, chance = 0, idle = 0;
    const breedingFemales = new Set();
    for (let p = 0; p < ctx.P; p++) {
        const list = st.members[p];
        if (!list.length) continue;
        if (!ctx.groupPlace[p]) {
            // (a pack's: sent away so a better pair leads, not short of a partner)
            if (!ctx.rule.pack) idle += list.length;
            continue;
        }
        if (ctx.rule.pack) {
            // a pack: its leaders breed (or are related); the other adults
            // are pack members, not idle breeders
            const pair = breedingPairs(ctx, list, p)[0];
            if (pair && pair[0] < 0) related++;
            if (pair && pair[0] >= 0) {
                pairs++;
                quality += youngQuality(ctx.B[pair[1]], ctx.B[pair[2]]);
                chance += conceptionChance(ctx.B[pair[1]], ctx.B[pair[2]], ctx.info);
                breedingFemales.add(pair[2]);
            }
            else {
                const L = packLeaders(ctx, p, list);
                idle += (L.m.some(i => i >= 0) ? 1 : 0) + (L.f.some(i => i >= 0) ? 1 : 0);
            }
            continue;
        }
        related += relatedCount(ctx, list);
        const busy = new Set();
        for (const [, m, f] of groupPairs(ctx, list, p)) {
            pairs++;
            quality += youngQuality(ctx.B[m], ctx.B[f]);
            chance += conceptionChance(ctx.B[m], ctx.B[f], ctx.info);
            busy.add(m);
            busy.add(f);
            breedingFemales.add(f);
        }
        for (const i of list) if (!busy.has(i)) idle++;
    }
    return {
        breedingPairs: pairs,
        relatedPairs: related,
        youngQuality: pairs ? Math.round(quality / pairs * 100) : null,     // 0..100
        conception: pairs ? Math.round(chance / pairs * 100) : null,        // %
        breedingFemales: breedingFemales.size,
        idle,                                                               // breeders without a partner
    };
}

// Each place's breeders, with its room and the make-up's target (a pack:
// also its leaders, the breeders that lead it: ids).
function groupsOf(ctx, place) {
    const map = new Map();
    for (let i = 0; i < ctx.n; i++) {
        const k = ctx.placeKeys[place[i]];
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(i);
    }
    return Array.from(map.entries()).map(([hab, list]) => {
        const animals = list.map(i => ctx.B[i]);
        const capacity = ctx.capacity.has(hab) ? ctx.capacity.get(hab) : null;
        const staying = ctx.fixedAdults.get(hab) || 0;
        const p = ctx.placeOf.get(hab);
        const L = ctx.rule.pack && ctx.groupPlace[p] ? packLeaders(ctx, p, list) : null;
        return Object.assign({
            hab,
            animals,
            males: animals.filter(a => a.sex === Sex.Male).length,
            females: animals.filter(a => a.sex === Sex.Female).length,
            capacity,
            staying,
            target: hab === TRADE || capacity == null ? null : groupTarget(ctx.rule, capacity - staying),
        }, L ? { leaders: leadersIn(L).map(i => ctx.B[i].id) } : {});
    });
}

// ------------------------------------------------- contraception advice
//
// A pregnant female stays where she is (plans never move her), so the
// programme says instead whether she should get contraception once she has
// given birth. The game lets contraception be set during a pregnancy
// (AnimalInfoPopUp sets canHaveContraceptives = true for every animal and
// its toggle has no pregnancy check); whether it touches the pregnancy
// itself is native and not known, so the advice reads "after birth".
//
// The rule, for each pregnant female of the species in a habitat, not on
// contraception (first match wins; never applied, only shown):
//   1. no mate:     no male (unisex: any partner) in her habitat, now or
//                   after the plan, that breeds now or matures within
//                   futureMateYears (a juvenile whose maturity is unknown
//                   counts as a mate: no advice on a guess);
//   2. related:     there are such mates, but every one is related to her
//                   (the game's rule or close kin);
//   3. genes:       her own gene score (mean of her gene grades, 0..100) is
//                   at least geneMargin below the median of the other
//                   breeding females in her habitat after the plan (at least
//                   minPeers of them with gene data);
//   4. surplus:     more breeding females there after the plan than its
//                   breeding males can take under the make-up (1:1, 1:3...)
//                   and hers is the lowest gene score of them (at least one
//                   other with gene data).
// Rules 3 and 4 need her gene data; without it there is no gene advice.
export const CONTRA_ADVICE = Object.freeze({
    geneMargin: 10,       // points (0..100) below the other females' median
    minPeers: 2,          // other breeding females with gene data, for rule 3
    futureMateYears: 2,   // a young male maturing within this counts as a mate
});

// Her own gene score, 0..100 (null without gene data): the mean of the
// game's gene grades (kincull.js geneScore, x100).
export function ownGeneScore(a) {
    const g = ownGrades(a && a.genes);
    const v = Object.values(g).filter(x => typeof x === 'number' && isFinite(x));
    return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 100) : null;
}

function medianOf(list) {
    const s = list.slice().sort((x, y) => x - y);
    if (!s.length) return null;
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// -> [{ id, name, hab, kind: 'nomate'|'related'|'genes'|'surplus', reason,
//       text ("Contraception after birth: ..."), score, median }]
// options: moves (the plan, [{ id, to }]), info (isBreeder), rule
// (groupRule; null: mixed), limits (CONTRA_ADVICE overrides), kin (the
// programme's options: kinRule, kinFloor; null: the family tree).
export function contraceptionAdvice(model, species, { moves = [], info = {}, rule = null, limits = null, kin = null } = {}) {
    if (!model || !model.animals || !species) return [];
    const L = Object.assign({}, CONTRA_ADVICE, limits || {});
    const all = Array.from(model.animals.values()).filter(a => a.species === species && !a.exhibit && a.alive !== false);
    const moved = new Map((moves || []).map(m => [String(m.id), String(m.to)]));
    const after = a => (moved.has(a.id) ? moved.get(a.id) : a.hab);
    const per = partnersPer(rule);
    const out = [];
    for (const f of all) {
        if (!f.preg || f.contra || f.sex !== Sex.Female || !f.hab) continue;
        const hab = f.hab;
        // her mates: now in her habitat or there after the plan
        const around = all.filter(b => b.id !== f.id && (b.hab === hab || after(b) === hab));
        const mateOf = b => {
            if (b.contra || !(b.sex === Sex.Male || b.sex === Sex.Unisex)) return false;
            if (fertileNow(b)) return true;
            const st = b.fert && b.fert.state;
            if (b.juv || st === 'juvenile' || st === 'young') {
                const y = b.fert ? b.fert.yearsToMature : null;
                return y == null || y <= L.futureMateYears;
            }
            return false;
        };
        const mates = around.filter(mateOf);
        const related = mates.filter(b => relatedPair(model, f, b, kin));
        const add = (kind, reason, extra = {}) => out.push(Object.assign({ id: f.id, name: f.name, hab, kind, reason, text: `Contraception after birth: ${reason}`, score: null, median: null }, extra));
        if (!mates.length) {
            add('nomate', all.some(b => b.sex === Sex.Unisex) ? 'no partner here, now or after the plan' : 'no male here, now or after the plan');
            continue;
        }
        if (related.length === mates.length) {
            const names = related.slice(0, 2).map(b => {
                const rel = f.guid && b.guid ? model.ped.relation(f.guid, b.guid) : null;
                const word = rel ? relationWord(rel, b.sex) : '';
                return word ? `${b.name}, her ${word}` : b.name;
            });
            add('related', `only related mates here (${names.join('; ')}${related.length > 2 ? '…' : ''})`);
            continue;
        }
        // the genes: against the other breeding females there after the plan
        const score = ownGeneScore(f);
        if (score == null) continue;
        const peers = all.filter(b => b.id !== f.id && b.sex === Sex.Female && after(b) === hab && !b.contra && (b.preg || isBreeder(b, info)));
        const known = peers.map(ownGeneScore).filter(v => v != null);
        const median = medianOf(known);
        const weakest = known.length > 0 && known.every(v => score <= v);
        if (known.length >= L.minPeers && median != null && score <= median - L.geneMargin) {
            add('genes', `${weakest ? 'weakest genes in the group' : 'genes well below the group'} (${score} vs median ${median})`, { score, median });
            continue;
        }
        const males = all.filter(b => b.sex === Sex.Male && after(b) === hab && !b.contra && fertileNow(b)).length;
        const females = peers.length + 1;
        if (males > 0 && per.male !== Infinity && females > males * per.male && weakest) {
            add('surplus', `weakest genes of ${females} females for ${males} male${males === 1 ? '' : 's'} (${score} vs median ${median})`, { score, median });
        }
    }
    return out;
}
