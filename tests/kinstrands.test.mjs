// node --test tests/kinstrands.test.mjs
// Best strands and the Breeding goal "Push the ceiling" (kinstrands.js):
// the chance of a 100% young, copies, carriers and the ceiling; the default
// goal plans and culls exactly as before; the ceiling goal pairs for 100%
// young, keeps the best pair and holds the animal a gene depends on (the
// needed-strands guard), by hand and in Auto mode; the strand bonus adds the
// young's copies of a best strand only while it is rare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKinModel, predictOffspring, Sex } from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kincore.js';
import { TRADE } from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kinboardcore.js';
import { perfectStateOf, planProgramme, relatedBy, youngQuality } from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kinprogramme.js';
import { cullPlan, keepValue } from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kincull.js';
import { planAutoRun, programmeOptionsFor } from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kinautocore.js';
import {
    breedingValue, carrierKeepers, ceilingText, chanceText, copiesText, lastCarrier, outclasses, perfectChance, perfectState, perfectSummary, perfectText, perfectWays,
    speciesStrands, usefulCopies, youngImmunity,
    decodeHerdBest, encodeHerdBest, herdBest, strandEdge, strandEdgeText, strandEdgeWords, strandsFromLoci, strandTargets, youngCopies,
} from '../mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/kinstrands.js';
import { SEEDS } from './helpers/enginedigest.mjs';
import { makeZoo } from './helpers/zoogen.mjs';

const M = Sex.Male, F = Sex.Female;
// a strand with v good letters (A) out of 6
const str = v => 'A'.repeat(v) + 'Z'.repeat(6 - v);
// a hetero gene (fertility, immunity) whose two strands differ at k loci
const het = k => 'AAAAAA' + 'B'.repeat(k) + 'A'.repeat(6 - k);
// genes: Size and Longevity strands, fertility and immunity grades (k of 6)
const G = (s1, s2, l1, l2, f = 6, i = 6) => ({ F: het(f), I: het(i), S: str(s1) + str(s2), L: str(l1) + str(l2) });
const FACTS = { Lion: { maturity: 3, infertility: 15, life: 20 } };
const an = (id, sex, hab, genes, over = {}) => Object.assign({
    id, key: 'animal_' + id, guid: 'g' + id, name: id.toUpperCase(), species: 'Lion', sex, juv: false, contra: false, infertile: false,
    hab, loc: 'H' + hab, lt: hab ? 'habitat' : 'trade', par: [], mates: [], genes, age: 6,
}, over);
const snap = (animals, habs = ['1', '2']) => ({
    v: 1, seq: 1, scope: 'park', mode: 'offline', park: 'P',
    habitats: habs.map(h => ({ id: h, name: 'H' + h })), habs: habs.map(h => ({ id: h, name: 'H' + h, hid: 'h' + h })),
    animals, anc: {}, speciesFacts: FACTS, tradeCentre: { id: '99', name: 'Trade Centre' },
});
const DEST = ids => ({ bySpecies: { Lion: Object.fromEntries(ids.map(i => [i, { ok: true }])) }, habitats: [], tradeCentre: { id: '99', name: 'Trade Centre' } });
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ------------------------------------------------- a 100% young

// Gianluca and Shizu (Golden eagles, Halcyon Living Confluence, 2026-11-30):
// the in-game Compare Mates shows Longevity 92-100, Fertility 17-100,
// Immunity 67-100; their two young are 100/100/100/100 and 100/100/50/67.
const GIANLUCA = { S: 'BAABAB' + 'BAABAB', L: 'BABAAB' + 'BADAAB', F: 'BABCDC' + 'CDDBAA', I: 'BBAABA' + 'AABBAB' };
const SHIZU = { S: 'AAAABB' + 'BAABAB', L: 'BABAAB' + 'BABAAB', F: 'ACDDAA' + 'BABDDC', I: 'CCACCA' + 'DABDDC' };

test('perfectWays and perfectChance: two golden eagles have a 100% young 1 time in 8', () => {
    const m = { genes: GIANLUCA }, f = { genes: SHIZU };
    assert.deepEqual(perfectWays(m, f), { size: 4, longevity: 2, fertility: 2, immunity: 2 });
    assert.ok(near(perfectChance(m, f), 1 / 8));
    assert.equal(chanceText(1 / 8), '1 in 8');
    assert.equal(chanceText(0), 'none');
    // two 0% Fertility parents whose strands differ everywhere: every young 100%
    const a = { genes: Object.assign({}, GIANLUCA, { F: 'AAAAAAAAAAAA' }) }, b = { genes: Object.assign({}, SHIZU, { F: 'BBBBBBBBBBBB' }) };
    assert.equal(perfectWays(a, b).fertility, 4);
    // the expected young can be high with no chance at all
    const c = { genes: Object.assign({}, SHIZU, { S: 'AAAAAZ' + 'AAAAAZ' }) };
    assert.equal(perfectChance(m, c), 0);
    assert.ok(youngQuality(m, c) > 0.8);
    assert.equal(perfectChance({ genes: null }, f), null);
    assert.equal(perfectChance({ genes: { S: GIANLUCA.S } }, f), null, 'all four genes needed');
});

// Fertility and Immunity: the males' strands differ from the females' at
// every locus, so every young is 100% there; Size and Longevity decide
const MF = { F: 'AAAAAABBBBBB', I: 'AAAAAABBBBBB' }, FF = { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD' };
const P = (sex, s1, s2, l1, l2) => Object.assign(G(s1, s2, l1, l2), sex === M ? MF : FF);
const stateOf = (animals, related = null) => {
    const model = buildKinModel(snap(animals));
    const all = Array.from(model.animals.values());
    const st = perfectState(all.filter(a => !a.juv), related, speciesStrands(model, 'Lion'), all);
    return { st, model, text: perfectText(perfectSummary(st, speciesStrands(model, 'Lion').best)) };
};

test('perfectState: ready, the best pair stays; pairs the kin rule forbids do not count', () => {
    const animals = [an('m1', M, '1', P(M, 6, 6, 6, 6)), an('m2', M, '2', P(M, 6, 0, 6, 0)), an('f1', F, '1', P(F, 6, 0, 6, 6)), an('f2', F, '2', P(F, 6, 6, 6, 6))];
    const { st, text } = stateOf(animals);
    // m1 x f2: every young; m1 x f1: 1 in 2 (Size); m2 x f2: 1 in 4; m2 x f1: 1 in 8
    assert.equal(st.state, 'ready');
    assert.equal(st.pairs, 4);
    assert.equal(st.ready, 4);
    assert.ok(near(st.best.p, 1) && st.best.m.id === 'm1' && st.best.f.id === 'f2');
    assert.deepEqual(Array.from(st.keep.keys()).sort(), ['f2', 'm1']);
    assert.match(st.keep.get('m1'), /best pair for a 100% young \(M1 × F2, 1 in 1\)/);
    assert.deepEqual(st.hold, [], 'no holds once a pair can have a 100% young');
    assert.match(text, /^Best chance of a 100% young: 1 in 1 \(M1 × F2\)\. 4 of 4 pairs have a chance/);
    const rel = stateOf(animals, (m, f) => m.id === 'm1' && f.id === 'f2').st;
    assert.ok(near(rel.best.p, 1 / 2) && rel.best.f.id === 'f1', 'the kin rule forbids m1 x f2: the next best');
});

test('perfectState: blocked; a bought female, the only one that opens Vitality, is held with her best male', () => {
    // the males carry a 6/6 Vitality strand, the females don't
    const herd = () => [an('m1', M, '1', P(M, 6, 2, 6, 6)), an('m2', M, '1', P(M, 6, 2, 6, 2)), an('f1', F, '1', P(F, 4, 4, 6, 6)), an('f2', F, '1', P(F, 4, 4, 6, 6))];
    let { st, text } = stateOf(herd());
    assert.equal(st.state, 'blocked');
    assert.equal(st.blocks.size, 4);
    // the two males are the first carriers: one is held, so daughters carry it
    assert.deepEqual(st.hold.map(x => [x.m.id, x.f.id, x.gene]), [['m1', 'f1', 'size']]);
    assert.equal(text, 'No pair can have a 100% young yet: Vitality rules out all 4 pairs. Held together: M1 × F1 (brings the 6/6 Vitality strand the pairs lack).');
    // she has a 6/6 Vitality strand but poor Longevity: still no chance, but
    // every pair with 100% Vitality young goes through her
    ({ st, text } = stateOf(herd().concat([an('b', F, '', P(F, 6, 1, 3, 3))])));
    assert.equal(st.state, 'blocked');
    assert.equal(st.hold.length, 1);
    assert.deepEqual([st.hold[0].m.id, st.hold[0].f.id, st.hold[0].gene], ['m1', 'b', 'size']);
    assert.equal(st.keep.get('b'), 'held: the only female whose young can be 100% in Vitality');
    assert.ok(st.keep.has('m1'));
    assert.match(text, /Held together: M1 × B \(the only female whose young can be 100% in Vitality\)\.$/);
    // once a young of hers carries a 6/6 Vitality strand, the hold ends
    const kid = an('k', F, '1', P(F, 6, 2, 6, 6), { juv: true, age: 1, par: ['gb', 'gm1'] });
    ({ st } = stateOf(herd().concat([an('b', F, '', P(F, 6, 1, 3, 3)), kid])));
    assert.deepEqual(st.hold, []);
});

test('perfectState: never; then a bought 6/6 Longevity carrier is held with a 6/6 Vitality male', () => {
    const herd = () => [an('m1', M, '1', P(M, 6, 6, 5, 5)), an('m2', M, '1', P(M, 6, 2, 5, 2)), an('f1', F, '1', P(F, 6, 6, 5, 5)), an('f2', F, '1', P(F, 6, 3, 5, 5))];
    let { st, text } = stateOf(herd());
    assert.equal(st.state, 'never');
    assert.deepEqual(st.hold, []);
    assert.equal(text, "No pair can have a 100% young: the herd's best Longevity strand is 5/6. Only a bought animal with a 6/6 strand changes that.");
    ({ st, text } = stateOf(herd().concat([an('b', F, '', P(F, 3, 3, 6, 1))])));
    assert.equal(st.state, 'blocked', 'the herd has a 6/6 Longevity strand now');
    assert.equal(st.hold.length, 1);
    assert.deepEqual([st.hold[0].m.id, st.hold[0].f.id, st.hold[0].gene], ['m1', 'b', 'longevity']);
    assert.equal(st.keep.get('b'), 'held: brings the 6/6 Longevity strand the pairs lack');
});

// ------------------------------------------------ copies and the ceiling

test('speciesStrands: best strands, copies, carriers, sole carrier and the ceiling', () => {
    const animals = [
        an('m1', M, '1', G(5, 1, 4, 4)),
        an('f1', F, '1', G(5, 5, 2, 1)),
        an('f2', F, '1', G(3, 2, 4, 3)),
        // a juvenile counts: it holds the best Longevity strand
        an('j1', M, '1', G(2, 2, 6, 1), { juv: true, age: 1 }),
        // too old: its strands don't count for the best, it is no carrier
        an('o1', F, '1', G(6, 6, 6, 6), { age: 16, infertile: true }),
    ];
    const model = buildKinModel(snap(animals));
    const st = speciesStrands(model, 'Lion');
    assert.deepEqual(st.best, { S: 5, L: 6 });
    assert.deepEqual(st.copies.get('m1'), { S: 1, L: 0 });
    assert.deepEqual(st.copies.get('f1'), { S: 2, L: 0 });
    assert.deepEqual(st.copies.get('j1'), { S: 0, L: 1 });
    assert.deepEqual(st.copies.get('o1'), { S: 2, L: 2 }, 'copies are counted for every animal');
    assert.deepEqual(usefulCopies(st, model.animals.get('o1')), { S: 0, L: 0 }, 'but an old one passes none on');
    assert.deepEqual(st.carriers.S.map(a => a.id).sort(), ['f1', 'm1']);
    assert.deepEqual(st.carriers.L.map(a => a.id), ['j1']);
    assert.equal(st.sole.L.id, 'j1');
    assert.equal(st.sole.S, null);
    assert.ok(near(st.ceiling, (10 + 12 + 24) / 48));
    assert.equal(ceilingText(st), 'Ceiling 95% · best V 5/6 (2 carry) · L 6/6 (only J1)');
    assert.equal(copiesText(st.copies.get('m1')), 'V1 L0');
    assert.equal(ceilingText(speciesStrands(model, 'Zebra')), '', 'no animals: no ceiling');
});

test('breeding value: the better strands, the fertility grade and the Immunity of its young with the herd', () => {
    // without a herd: its own Immunity grade stands in
    const a = { genes: G(5, 1, 2, 4, 3, 0) };
    assert.ok(near(breedingValue(a), (10 / 12 + 8 / 12 + 0.5 + 0) / 4));
    assert.equal(breedingValue({ genes: null }), null);
    // with the herd: how far its Immunity strands differ from the others'
    const animals = [
        an('m1', M, '1', Object.assign(G(5, 1, 3, 3), { I: 'AAAAAABBBBBB' })),
        an('f1', F, '1', Object.assign(G(5, 1, 3, 3), { I: 'AAAAAABBBBBB' })),
        an('f2', F, '1', Object.assign(G(5, 1, 3, 3), { I: 'CCCCCCDDDDDD' })),
    ];
    const model = buildKinModel(snap(animals));
    const st = speciesStrands(model, 'Lion');
    assert.equal(st.iStrands.length, 6);
    // m1 against f1 (A, B) and f2 (C, D): 2 of 4 strands differ at every locus
    assert.ok(near(youngImmunity(st, model.animals.get('m1')), 0.75));
    assert.ok(near(youngImmunity(st, model.animals.get('f2')), 1));
    assert.ok(breedingValue(model.animals.get('f2'), st) > breedingValue(model.animals.get('m1'), st));
});

test('outclasses: at least as many copies of each and more of one', () => {
    assert.equal(outclasses({ S: 2, L: 1 }, { S: 1, L: 1 }), true);
    assert.equal(outclasses({ S: 1, L: 1 }, { S: 1, L: 1 }), false);
    assert.equal(outclasses({ S: 2, L: 0 }, { S: 0, L: 1 }), false);
    assert.equal(outclasses({ S: 2, L: null }, { S: 0, L: 0 }), false);
});

test('carrierKeepers: two per best strand, one of each sex where possible', () => {
    const animals = [
        an('m1', M, '1', G(5, 1, 3, 3)), an('m2', M, '1', G(5, 5, 3, 3)), an('f1', F, '1', G(5, 0, 3, 3)),
        an('f2', F, '1', G(2, 2, 3, 3)),
    ];
    const model = buildKinModel(snap(animals));
    const st = speciesStrands(model, 'Lion');
    const keep = carrierKeepers(st, Array.from(model.animals.values()));
    // Size: the male with two copies and the only female carrier; Longevity
    // (everyone 3/6, two copies): m2 (most copies of both), then f1 (by id)
    assert.deepEqual(Array.from(keep.keys()).sort(), ['f1', 'm2']);
    assert.match(keep.get('m2'), /best Vitality strand \(5\/6\)/);
    // one sex only: the two best of it
    const males = buildKinModel(snap([an('m1', M, '1', G(5, 1, 3, 3)), an('m2', M, '1', G(5, 5, 3, 3)), an('m3', M, '1', G(5, 2, 3, 3)), an('f2', F, '1', G(2, 2, 2, 2))]));
    const k2 = carrierKeepers(speciesStrands(males, 'Lion'), Array.from(males.animals.values()));
    assert.ok(k2.has('m2') && (k2.has('m1') || k2.has('m3')));
});

// ------------------------------------------------ the default is unchanged

const ZOO_SEEDS = SEEDS.slice(0, 10);
const progDigest = p => p && { moves: p.moves, score: p.score, startScore: p.startScore, before: p.before, after: p.after, evaluations: p.evaluations, groups: p.groups.map(g => [g.hab, g.animals.map(a => a.id)]) };

test('default goal: the same programme plans and Thin out culls as with no goal at all', () => {
    let differs = 0, species = 0;
    for (const seed of ZOO_SEEDS) {
        const z = makeZoo(seed);
        const model = buildKinModel(z.snap);
        for (const sp of z.species) {
            const info = () => JSON.parse(JSON.stringify(z.info[sp]));
            const base = { moveCost: 0.04 };
            const plain = planProgramme(model, sp, info(), z.dest, { assignments: z.assignments, options: base });
            const avg = planProgramme(model, sp, info(), z.dest, { assignments: z.assignments, options: Object.assign({ goal: 'average' }, base) });
            assert.deepEqual(progDigest(avg), progDigest(plain), `seed ${seed} ${sp}: programme`);
            const ceil = planProgramme(model, sp, info(), z.dest, { assignments: z.assignments, options: Object.assign({ goal: 'ceiling' }, base) });
            if (plain && ceil && !near(plain.score, ceil.score)) differs++;
            for (const o of [{ fill: 0.85 }, { fill: 0.55, genes: 'below', oldAlways: true, young: true }]) {
                assert.deepEqual(cullPlan(model, sp, info(), { options: Object.assign({ goal: 'average' }, o) }), cullPlan(model, sp, info(), { options: o }), `seed ${seed} ${sp}: Thin out`);
            }
            species++;
        }
    }
    assert.ok(species >= 15, `only ${species} species checked`);
    assert.ok(differs > 0, 'the ceiling goal scores plans differently');
});

test('default goal: the tuning adds nothing, Auto mode gets the goal only when chosen', () => {
    const settings = { step: 3, trade: true };
    assert.equal('goal' in programmeOptionsFor(settings, 'auto', null, null), false);
    assert.equal('goal' in programmeOptionsFor(settings, 'auto', null, { goal: 'default' }), false);
    assert.equal(programmeOptionsFor(settings, 'auto', null, { goal: 'ceiling' }).goal, 'ceiling');
});

// ------------------------------------------------- the ceiling goal

test('ceiling goal: a pair with a chance of a 100% young beats one with a better average young', () => {
    // fc: one 6/6 Size and Longevity strand each (1 in 4 with m); fn: 5/6
    // strands only (none), but the better expected young
    for (const order of [['fc', 'fn'], ['fn', 'fc']]) {
        const genes = { fc: P(F, 6, 0, 6, 0), fn: P(F, 5, 5, 5, 5) };
        const animals = [an('m', M, '1', P(M, 6, 6, 6, 6))].concat(order.map(id => an(id, F, '', genes[id])));
        const model = buildKinModel(snap(animals, ['1']));
        const [m, fc, fn] = ['m', 'fc', 'fn'].map(id => model.animals.get(id));
        assert.ok(youngQuality(m, fn) > youngQuality(m, fc));
        assert.ok(near(perfectChance(m, fc), 1 / 4) && perfectChance(m, fn) === 0);
        const plan = goal => planProgramme(model, 'Lion', { mating: 'monogamy', social: { max: 2 } }, DEST(['1']), { options: { moveCost: 0, outsiderCost: 0, goal } });
        const avg = new Map(plan('average').moves.map(x => [x.id, x.to]));
        assert.equal(avg.get('fn'), '1', `order ${order}: the average young picks fn`);
        const ceil = plan('ceiling');
        const to = new Map(ceil.moves.map(x => [x.id, x.to]));
        assert.equal(to.get('fc'), '1', `order ${order}: Push the ceiling picks fc`);
        assert.equal(ceil.perfect.state, 'ready');
        assert.ok(near(ceil.perfect.best.p, 1 / 4));
    }
});

// one habitat, room 4: two carriers of the best Size strand with poor own
// grades (immunity), four animals with better own grades and no best strand
const guardZoo = () => [
    an('ma', M, '1', G(5, 0, 2, 2, 3, 1)), an('mb', M, '1', G(3, 3, 3, 3)),
    an('fa', F, '1', G(5, 0, 2, 2, 3, 1)), an('fb', F, '1', G(3, 3, 3, 3)), an('fc', F, '1', G(3, 3, 3, 3)), an('fd', F, '1', G(3, 3, 3, 3)),
];
const GUARD_INFO = { social: { max: 4 }, mating: 'polygyny' };

test('Thin out, ceiling goal: the last carriers of a best strand stay, one of each sex', () => {
    const model = buildKinModel(snap(guardZoo(), ['1']));
    const plain = cullPlan(model, 'Lion', GUARD_INFO, { options: { fill: 1 } });
    const out = new Set(plain.moves.map(x => x.id));
    assert.ok(out.has('ma') && out.has('fa'), `the default sends the carriers away (${Array.from(out)})`);
    const ceil = cullPlan(model, 'Lion', GUARD_INFO, { options: { fill: 1, goal: 'ceiling' } });
    const gone = new Set(ceil.moves.map(x => x.id));
    // the carriers, the breeding core (mb, fb, fc) and the Longevity
    // keepers stay: only fd can leave, so the habitat stays one over
    assert.deepEqual(Array.from(gone), ['fd']);
    assert.deepEqual(ceil.strands.best, { S: 5, L: 3 });
    assert.ok(ceil.strands.keep.includes('ma') && ceil.strands.keep.includes('fa'));
    const keep = ceil.habitats[0].keep.find(x => x.id === 'ma');
    assert.match(keep.why, /best Vitality strand/);
    // the player's own choice still wins
    const hand = cullPlan(model, 'Lion', GUARD_INFO, { options: { fill: 1, goal: 'ceiling', cullIds: new Set(['ma']) } });
    assert.ok(hand.moves.some(x => x.id === 'ma' && x.reason === 'your choice'));
});

test('Thin out, ceiling goal: the best pair for a 100% young stays; otherwise it culls by own grades', () => {
    // room for 3. m1 x f1 can have a 100% young (1 in 4), though f1 has the
    // poorest own grades; f2 carries both 6/6 strands twice but her
    // Fertility strands never differ from m1's at every locus; f3 has none
    const f2 = Object.assign(P(F, 6, 6, 6, 6), { F: 'ABABAB' + 'BABABA' });
    const animals = [an('m1', M, '1', P(M, 6, 6, 6, 6)), an('f1', F, '1', P(F, 6, 0, 6, 0)), an('f2', F, '1', f2), an('f3', F, '1', P(F, 5, 5, 5, 5))];
    const model = buildKinModel(snap(animals, ['1']));
    const INFO = { social: { max: 3 }, mating: 'polygyny' };
    const plain = cullPlan(model, 'Lion', INFO, { options: { fill: 1 } });
    assert.deepEqual(plain.moves.map(x => x.id), ['f1'], 'the default: the poorest own grades');
    const ceil = cullPlan(model, 'Lion', INFO, { options: { fill: 1, goal: 'ceiling' } });
    assert.ok(!ceil.moves.some(x => x.id === 'f1'), JSON.stringify(ceil.moves));
    assert.match(ceil.habitats[0].keep.find(x => x.id === 'f1').why, /best pair for a 100% young \(M1 × F1, 1 in 4\)/);
    assert.equal(ceil.strands.perfect.state, 'ready');
    // no pair with a chance: the same as the default (the carriers stay)
    const none = [an('m1', M, '1', G(3, 3, 3, 3)), an('f1', F, '1', G(2, 2, 2, 2)), an('f2', F, '1', G(3, 3, 3, 3)), an('f3', F, '1', G(3, 3, 3, 3))];
    const nm = buildKinModel(snap(none, ['1']));
    assert.deepEqual(cullPlan(nm, 'Lion', INFO, { options: { fill: 1, goal: 'ceiling' } }).moves.map(x => x.id), cullPlan(nm, 'Lion', INFO, { options: { fill: 1 } }).moves.map(x => x.id));
});

// Auto mode: one habitat. C holds the only best Size strand but lives with
// his daughters, so the programme sends him to the trade centre (a harem:
// one breeding male, and no unrelated female for him)
const AUTO_INFO = {
    social: { min: 2, max: 6 }, mating: 'polygyny', fertilityAges: { maturity: 3, infertility: 15 },
    habitats: { 1: { available: { land: 4000 }, required: { land: 2500 }, adults: 5 } },
};
const autoZoo = () => [
    an('c', M, '1', G(5, 5, 3, 3)), an('n', M, '1', G(3, 3, 3, 3)),
    an('d1', F, '1', G(3, 3, 3, 3), { par: ['gc', 'gx'] }), an('d2', F, '1', G(3, 3, 3, 3), { par: ['gc', 'gx'] }),
    an('u', F, '1', G(3, 3, 3, 3)),
];
const autoRun = (tune, thin) => planAutoRun({
    model: buildKinModel(snap(autoZoo(), ['1'])), species: 'Lion', info: AUTO_INFO, destinations: DEST(['1']), assignments: null,
    settings: { thin }, view: {}, tradeFree: null, tune,
});

test('Auto mode, ceiling goal: the carrier guard holds against the programme and Thin out', () => {
    const plain = autoRun(null, false);
    assert.ok(plain.moves.some(m => m.id === 'c' && m.to === TRADE), `the default sends C away: ${JSON.stringify(plain.moves)}`);
    for (const thin of [false, true]) {
        const r = autoRun({ goal: 'ceiling' }, thin);
        assert.ok(!r.moves.some(m => m.id === 'c' && m.to === TRADE), `thin ${thin}: C stays: ${JSON.stringify(r.moves)}`);
        const held = r.held.find(x => x.id === 'c');
        assert.ok(held && /best Vitality strand/.test(held.why), `thin ${thin}: held ${JSON.stringify(r.held)}`);
        if (thin) assert.ok(r.thin && r.thin.strands, 'Thin out ran with the ceiling goal');
    }
    const off = autoRun(null, true);
    assert.ok(off.thin && !off.thin.strands, 'the default goal reaches Thin out too');
});

// ------------------------------------------- the needed-strands guard

// the bought female b (waiting at the trade centre) is the only female that
// opens Vitality: m1 x b; two habitats, a pair each
const neededZoo = () => [
    an('m1', M, '1', P(M, 6, 2, 6, 6)), an('f1', F, '1', P(F, 4, 4, 6, 6)),
    an('m2', M, '2', P(M, 6, 2, 6, 2)), an('f2', F, '2', P(F, 4, 4, 6, 6)),
    an('b', F, '', P(F, 6, 1, 3, 3)),
];

test('ceiling goal: the programme places the held pair together', () => {
    const model = buildKinModel(snap(neededZoo()));
    const INFO = { mating: 'monogamy', social: { max: 2 } };
    const plan = goal => planProgramme(model, 'Lion', INFO, DEST(['1', '2']), { options: { moveCost: 0, outsiderCost: 0, goal } });
    const place = (p, id) => (new Map(p.moves.map(x => [x.id, x.to])).get(id) || model.animals.get(id).hab || TRADE);
    const avg = plan('average');
    assert.notEqual(place(avg, 'b'), place(avg, 'm1'), `the average young leaves her out: ${JSON.stringify(avg.moves)}`);
    const ceil = plan('ceiling');
    assert.equal(place(ceil, 'b'), place(ceil, 'm1'), `held together: ${JSON.stringify(ceil.moves)}`);
    assert.equal(ceil.perfect.state, 'blocked');
    assert.deepEqual(ceil.perfect.hold.map(x => [x.mName, x.fName, x.gene]), [['M1', 'B', 'size']]);
    // Thin out and Auto mode see the same state
    const st = perfectStateOf(model, 'Lion', INFO, { goal: 'ceiling' });
    assert.deepEqual(st.hold.map(x => [x.m.id, x.f.id]), [['m1', 'b']]);
});

test('Auto mode, ceiling goal: a bought female the herd needs is not sent away (no hands off)', () => {
    // the player put b in habitat 1 (room for 3 adults); her own grades are
    // the poorest, so the default sends her to the trade centre
    const zoo = () => [an('m1', M, '1', P(M, 6, 2, 6, 6)), an('f1', F, '1', P(F, 4, 4, 6, 6)), an('f2', F, '1', P(F, 4, 4, 6, 6)), an('b', F, '1', P(F, 6, 1, 3, 3))];
    const INFO = { social: { min: 2, max: 3 }, mating: 'polygyny', fertilityAges: { maturity: 3, infertility: 15 } };
    const run = tune => planAutoRun({
        model: buildKinModel(snap(zoo(), ['1'])), species: 'Lion', info: INFO, destinations: DEST(['1']), assignments: null,
        settings: { thin: true }, view: {}, tradeFree: null, tune,
    });
    const plain = run(null);
    assert.ok(plain.moves.some(m => m.id === 'b' && m.to === TRADE), `the default sends her away: ${JSON.stringify(plain.moves)}`);
    const ceil = run({ goal: 'ceiling' });
    assert.ok(!ceil.moves.some(m => m.id === 'b' && m.to === TRADE), `she stays: ${JSON.stringify(ceil.moves)}`);
    assert.ok(ceil.programme && ceil.programme.perfect && ceil.programme.perfect.hold.length === 1, JSON.stringify(ceil.programme && ceil.programme.perfect));
});

// ------------------------------------------- who counts as related

// grandparents ga x gb; their son c1 and daughter c2; c1's son x and c2's
// daughter y are first cousins (kinship 1/16, the default close kin). The
// elders and x's sister xf don't breed (infertile), so only x and y can pair.
const ELDER = { infertile: true };
const cousins = (xGenes, yGenes) => [
    an('ga', M, '3', G(3, 3, 3, 3), Object.assign({ age: 12 }, ELDER)), an('gb', F, '3', G(3, 3, 3, 3), Object.assign({ age: 12 }, ELDER)),
    an('c1', M, '3', G(3, 3, 3, 3), Object.assign({ par: ['gga', 'ggb'], age: 8 }, ELDER)), an('c2', F, '3', G(3, 3, 3, 3), Object.assign({ par: ['gga', 'ggb'], age: 8 }, ELDER)),
    an('x', M, '1', xGenes, { par: ['gc1', 'gu1'] }), an('y', F, '2', yGenes, { par: ['gu2', 'gc2'] }),
    an('xf', F, '3', G(3, 3, 3, 3), Object.assign({ par: ['gc1', 'gu1'], age: 4 }, ELDER)),
];
const GOOD_X = Object.assign(G(3, 3, 3, 3), { F: 'AAAAAABBBBBB', I: 'AAAAAABBBBBB' });
const GOOD_Y = Object.assign(G(3, 3, 3, 3), { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD' });
const SAME = Object.assign(G(3, 3, 3, 3), { F: 'AAAAAAAAAAAA', I: 'AAAAAAAAAAAA' });

test('kin rule: by the young\'s genes, close kin with good young are not related; the game\'s own rule always is', () => {
    const model = buildKinModel(snap(cousins(GOOD_X, GOOD_Y), ['1', '2', '3']));
    const [x, y, c1, xf] = ['x', 'y', 'c1', 'xf'].map(id => model.animals.get(id));
    const rel = model.ped.relation(x.guid, y.guid);
    assert.ok(rel && !rel.game && near(rel.kinship, 1 / 16), JSON.stringify(rel));
    assert.equal(relatedBy(model, x, y), true, 'the family tree: first cousins are close kin');
    assert.equal(relatedBy(model, x, y, 'genes'), false, 'by genes: their young would have 100% Fertility and Immunity');
    assert.equal(relatedBy(model, c1, xf, 'genes'), true, 'father and daughter: the game\'s own rule');
    const bad = buildKinModel(snap(cousins(SAME, SAME), ['1', '2', '3']));
    assert.equal(relatedBy(bad, bad.animals.get('x'), bad.animals.get('y'), 'genes'), true, 'young with 0% Fertility: related');
    // Thin out counts relatives by the same rule
    assert.equal(keepValue(model, x, [x, y]).relatives, 1);
    assert.equal(keepValue(model, x, [x, y], { kin: { kinRule: 'genes' } }).relatives, 0);
});

test('kin rule: by the young\'s genes the programme pairs first cousins the family tree leaves idle', () => {
    const model = buildKinModel(snap(cousins(GOOD_X, GOOD_Y), ['1', '2', '3']));
    const INFO = { mating: 'monogamy', social: { max: 2 } };
    const plan = extra => planProgramme(model, 'Lion', INFO, DEST(['1', '2']), { options: Object.assign({ moveCost: 0, outsiderCost: 0 }, extra) });
    const tree = plan({});
    const genes = plan({ kinRule: 'genes' });
    const pairedXY = p => {
        const to = new Map(p.moves.map(m => [m.id, m.to]));
        const hx = to.get('x') || '1', hy = to.get('y') || '2';
        return hx === hy;
    };
    assert.equal(pairedXY(tree), false, 'the family tree keeps them apart');
    assert.equal(pairedXY(genes), true, `by genes they breed together: ${JSON.stringify(genes.moves)}`);
});

// The game's most per sex outranks the strand guard while another carrier
// of the strand stays in the habitats (2026-10-26: two male leopards, both
// carrying the best Longevity strand, were both kept in one habitat).
const LEO = { social: { min: 1, max: 2 }, mating: 'mixed', sexMax: { male: 1, female: 1 }, bachelorMax: { male: 1, female: 2 }, fertilityAges: { maturity: 3, infertility: 15 } };

test('lastCarrier: the last staying carrier of a best strand, else nobody', () => {
    const model = buildKinModel(snap([an('a', M, '1', G(3, 3, 5, 2)), an('b', M, '1', G(3, 3, 5, 3)), an('c', F, '2', G(6, 2, 2, 2))]));
    const st = speciesStrands(model, 'Lion');
    const [a, b, c] = ['a', 'b', 'c'].map(id => model.animals.get(id));
    assert.equal(lastCarrier(st, a, [a, b, c]), '', 'b carries it too');
    assert.match(lastCarrier(st, a, [a, c]), /last carrier of the best Longevity strand \(5\/6\)/);
    assert.match(lastCarrier(st, c, [a, b, c]), /Vitality/);
    assert.equal(lastCarrier(st, b, [b]), lastCarrier(st, b, []), 'itself never counts');
});

test("the game's most per sex: a strand's second carrier gives way, its last one stays and is named", () => {
    // H1: two males alone, both carry the best Longevity strand; H2: a pair
    let model = buildKinModel(snap([an('a', M, '1', G(3, 3, 5, 2)), an('b', M, '1', G(3, 3, 5, 3)), an('m', M, '2', G(3, 3, 2, 2)), an('f', F, '2', G(3, 3, 2, 2))]));
    let plan = cullPlan(model, 'Lion', LEO, { options: { fill: 1, ratio: '1:1', goal: 'ceiling' } });
    assert.equal(plan.moves.length, 1, JSON.stringify(plan.moves));
    assert.ok(['a', 'b'].includes(plan.moves[0].id) && plan.moves[0].limit === true);
    // Auto mode's carrier guard lets that send go (the other carrier stays)
    const run = planAutoRun({ model, species: 'Lion', info: LEO, destinations: DEST(['1', '2']), assignments: null, settings: { thin: true }, view: {}, tradeFree: null, ratio: '1:1', tune: { goal: 'ceiling' } });
    assert.ok(run.moves.some(m => m.id === plan.moves[0].id && m.to === TRADE), JSON.stringify([run.moves, run.held]));
    // each carries a best strand nobody else has: both stay, the one over the limit is named
    model = buildKinModel(snap([an('a', M, '1', G(6, 2, 2, 2)), an('b', M, '1', G(2, 2, 6, 2)), an('m', M, '2', G(3, 3, 2, 2)), an('f', F, '2', G(3, 3, 2, 2))]));
    plan = cullPlan(model, 'Lion', LEO, { options: { fill: 1, ratio: '1:1', goal: 'ceiling' } });
    assert.deepEqual(plan.moves, []);
    assert.equal(plan.overLimit.length, 1);
    assert.equal(plan.overLimit[0].hab, '1');
    // a female not yet of age next to an adult one: not sent away for the
    // limit (the programme places her); room for three here
    model = buildKinModel(snap([an('m', M, '1', G(3, 3, 3, 3)), an('f', F, '1', G(3, 3, 3, 3)), an('y', F, '1', G(3, 3, 3, 3), { age: 2.6, infertile: true })]));
    plan = cullPlan(model, 'Lion', Object.assign({}, LEO, { social: { min: 1, max: 3 } }), { options: { fill: 1, ratio: '1:1' } });
    assert.ok(!plan.moves.some(m => m.id === 'y'), JSON.stringify(plan.moves));
});

// ------------------------------------------------- the strand bonus
// Auto mode's pair value + lambda x the young's expected copies of the
// herd's best Size and Longevity strands, per gene while that strand is rare.

test('strandTargets: the best strands of the animals in habitats that can still breed, while rare', () => {
    const model = buildKinModel(snap([
        an('m1', M, '1', G(5, 1, 4, 4)), an('f1', F, '1', G(5, 5, 2, 1)),
        an('j1', M, '1', G(2, 2, 6, 1), { juv: true, age: 1 }),              // young count
        an('t', M, '', G(6, 6, 6, 6)),                                        // waiting at the trade centre
        an('o', F, '2', G(6, 6, 6, 6), { age: 16, infertile: true, ageQ: 3 }), // past breeding
    ]));
    const t = strandTargets(model, 'Lion');
    // Size 5/6: 3 of the 6 strands (half: still rare); Longevity 6/6: 1 of 6
    assert.deepEqual(t.best, { S: 5, L: 6 });
    assert.ok(near(t.share.S, 0.5) && near(t.share.L, 1 / 6), JSON.stringify(t.share));
    assert.equal(t.n, 3);
    // common: more than the gate of the herd's strands
    assert.deepEqual(strandTargets(model, 'Lion', {}, 0.4).best, { S: null, L: 6 });
    assert.deepEqual(strandTargets(model, 'Lion', {}, 0.1).best, { S: null, L: null });
    assert.deepEqual(strandTargets(model, 'Zebra').best, { S: null, L: null }, 'no animals: nothing');
    assert.deepEqual(strandTargets(null, 'Lion').share, { S: null, L: null });
});

test('youngCopies: each parent passes a copy with chance copies / 2', () => {
    const m = { genes: G(5, 1, 6, 6) }, f = { genes: G(5, 5, 4, 1) };
    assert.ok(near(youngCopies(m, f, { S: 5, L: 6 }), 0.5 + 1 + 1 + 0));
    assert.ok(near(youngCopies(m, f, { S: null, L: 6 }), 1), 'a gene left out counts nothing');
    assert.equal(youngCopies(m, f, null), 0);
    assert.equal(youngCopies({ genes: null }, f, { S: 5, L: 6 }), 1, 'no gene data: that parent passes none');
});

test('strand bonus: off by default; with every best strand common the plans are the same as off', () => {
    let differs = 0, on = 0;
    for (const seed of ZOO_SEEDS.slice(0, 4)) {
        const z = makeZoo(seed);
        const model = buildKinModel(z.snap);
        for (const sp of z.species) {
            const info = () => JSON.parse(JSON.stringify(z.info[sp]));
            const plan = extra => planProgramme(model, sp, info(), z.dest, { assignments: z.assignments, options: Object.assign({ moveCost: 0.04 }, extra) });
            const plain = plan({});
            if (!plain) continue;
            assert.equal('strandBonus' in plain, false, `seed ${seed} ${sp}: no bonus in the result`);
            assert.deepEqual(progDigest(plan({ strandBonus: 0 })), progDigest(plain), `seed ${seed} ${sp}: 0 is off`);
            assert.deepEqual(progDigest(plan({ strandBonus: 0.4, strandGate: 0 })), progDigest(plain), `seed ${seed} ${sp}: all common`);
            const sb = plan({ strandBonus: 0.4 });
            if (sb.strandBonus) on++;
            if (!near(sb.score, plain.score)) differs++;
        }
    }
    assert.ok(on > 0 && differs > 0, `the bonus scores plans differently (${on} on, ${differs} differ)`);
});

// m carries the herd's best Size strand (5,1), fc too; fn (3,4) has the
// better expected young (by 1/96), but only fc can pass the best strand on.
// Fertility and immunity: every young gets 100% (no spread to mask Size).
const bonusZoo = order => {
    const sexed = (sex, s1, s2) => Object.assign(G(s1, s2, 3, 3), sex === M ? { F: 'AAAAAABBBBBB', I: 'AAAAAABBBBBB' } : { F: 'CCCCCCDDDDDD', I: 'CCCCCCDDDDDD' });
    const genes = { fc: sexed(F, 5, 1), fn: sexed(F, 3, 4) };
    return buildKinModel(snap([an('m', M, '1', sexed(M, 5, 1))].concat(order.map(id => an(id, F, '1', genes[id]))), ['1']));
};
const BONUS_INFO = { mating: 'monogamy', social: { max: 2 } };

test('strand bonus: a pair that passes on the rare best strand beats one with slightly better young', () => {
    for (const order of [['fc', 'fn'], ['fn', 'fc']]) {
        const model = bonusZoo(order);
        const [m, fc, fn] = ['m', 'fc', 'fn'].map(id => model.animals.get(id));
        assert.ok(near(youngQuality(m, fn) - youngQuality(m, fc), 1 / 96));
        const plan = extra => planProgramme(model, 'Lion', BONUS_INFO, DEST(['1']), { options: Object.assign({ moveCost: 0, outsiderCost: 0 }, extra) });
        const out = p => new Set(p.moves.filter(x => x.to === TRADE).map(x => x.id));
        assert.deepEqual(Array.from(out(plan({}))), ['fc'], `order ${order}: without the bonus the better young stay`);
        const sb = plan({ strandBonus: 0.4 });
        assert.deepEqual(Array.from(out(sb)), ['fn'], `order ${order}: with it the carrier`);
        // Size 5/6 is 2 of the 6 strands; every Longevity strand is 3/6 (common)
        assert.deepEqual(sb.strandBonus.best, { S: 5, L: null });
        assert.ok(near(sb.strandBonus.share.S, 1 / 3) && near(sb.strandBonus.share.L, 1) && sb.strandBonus.lambda === 0.4);
        // a gate under a third: Size is common too, the bonus is off
        const gated = plan({ strandBonus: 0.4, strandGate: 0.3 });
        assert.equal(gated.strandBonus, undefined);
        assert.deepEqual(Array.from(out(gated)), ['fc']);
        // the ceiling goal while it waits: on top of the expected young
        assert.deepEqual(Array.from(out(plan({ strandBonus: 0.4, goal: 'ceiling' }))), ['fn']);
    }
});

// ------------------------------------------- better strands elsewhere
// The market shows only the grades (the developer, 2026-10-28): animals
// outside the herd with a better Vitality or Longevity strand are marked.

test("the herd's best strands: animals in habitats that can still breed, not the trade centre or storage", () => {
    const model = buildKinModel(snap([
        an('a', M, '1', G(4, 3, 5, 2)), an('b', F, '1', G(3, 3, 4, 4)),
        an('t', M, '', G(6, 6, 6, 6)),                                        // waiting at the trade centre
        an('o', F, '2', G(6, 1, 6, 1), { age: 16, infertile: true, ageQ: 3 }), // past breeding
        an('j', F, '2', G(5, 1, 1, 1), { juv: true, age: 1 }),               // young count
    ]));
    assert.deepEqual(herdBest(model).get('Lion'), { S: 5, L: 5, n: 3 });
    assert.equal(herdBest(null).size, 0);
});

test("strands from the game's genetic identity: strand A then strand B per locus", () => {
    const lit = (x, y) => `[STRING_LITERAL:Value=|${x}${y}|]`;
    assert.deepEqual(strandsFromLoci(['A', 'B', 'A', 'B', 'A', 'B'].map((x, i) => lit(x, i < 4 ? 'C' : 'A'))), [6, 2]);
    assert.deepEqual(strandsFromLoci(['AD', 'BD', 'CA', 'DB', 'AA', 'CC']), [3, 3]);
    assert.equal(strandsFromLoci(['AB', 'AB', '??', 'AB', 'AB', 'AB']), null, 'unknown locus');
    assert.equal(strandsFromLoci(['AB', 'AB']), null);
    assert.equal(strandsFromLoci(undefined), null);
});

test('a strand edge: exact from the strands, a lower bound from the grade alone', () => {
    const best = { S: 6, L: 5 };
    const e = strandEdge({ S: [5, 4], L: [6, 2] }, null, best);
    assert.deepEqual(e.L, { value: 6, exact: true, beats: true, best: 5 });
    assert.equal(e.S.beats, false);
    assert.equal(strandEdgeText(e), 'L6');
    assert.match(strandEdgeWords(e, 'Cradle'), /^Better than any in your herd at Cradle: a Longevity strand of 6\/6 \(your best: 5\/6\)\.$/);
    // grades: 11/12 (91%) must hold a 6/6 strand; 10/12 (83%) may be 5 + 5
    const g = grade => strandEdge(null, { S: 0.5, L: grade }, best).L;
    assert.deepEqual(g(0.92), { value: 6, exact: false, beats: true, best: 5 });
    assert.equal(g(0.9167).beats, true);
    assert.equal(g(0.83).beats, false);
    assert.equal(g(1).value, 6);
    assert.equal(strandEdgeText(strandEdge(null, { L: 0.92 }, { S: 4, L: 4 })), 'L6+');
    assert.equal(strandEdgeText(strandEdge(null, { S: 0.83, L: 0.92 }, { S: 4, L: 4 })), 'V5+ L6+');
    assert.equal(strandEdgeText(strandEdge(null, { S: 0.83, L: 0.92 }, { S: 4, L: 4 }), { S: 'Vit', L: 'Long' }), 'Vit5+ Long6+');
    assert.deepEqual(strandEdge({ S: null, L: null }, null, best), {}, 'nothing known: no mark');
    assert.equal(strandEdgeText({}), '');
    assert.equal(strandEdgeWords({}), '');
});

test("the herd's best for the hub: compact, cut by the fewest animals, read back", () => {
    const best = new Map([['Dog_AfricanWild', { S: 6, L: 5, n: 31 }], ['Lion', { S: 4, L: 3, n: 2 }], ['[Animal_Meerkat]', { S: 5, L: 5, n: 9 }], ['bad name!', { S: 1, L: 1, n: 50 }]]);
    const text = encodeHerdBest(best);
    assert.equal(text, 'Dog_AfricanWild:65,Lion:43,Meerkat:55');
    assert.deepEqual(Array.from(decodeHerdBest(text)), [['Dog_AfricanWild', { S: 6, L: 5 }], ['Lion', { S: 4, L: 3 }], ['Meerkat', { S: 5, L: 5 }]]);
    assert.equal(encodeHerdBest(best, 32), 'Dog_AfricanWild:65,Meerkat:55', 'cut: the species with the most animals stay');
    assert.equal(decodeHerdBest('x:9,Lion:43,:12,Okapi:7').size, 1);
    assert.equal(decodeHerdBest(undefined).size, 0);
});
