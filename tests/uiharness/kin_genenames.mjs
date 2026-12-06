// Browser-harness scenario: the Species board's Gene names (kinboard.js
// geneNamesEl, kinmoves.js renameAnimal), on the in-park HUD page with the
// kin fixture and a fake Lua side for PZ2QoL_KinRename ->
// PZ2QoL_KinRenameResult (gated by window.__kgn.active). One lion already
// has a gene name. Checks the header button, the strip with what would
// change (count, "Left as they are", examples, Rename N), nothing sent
// before Rename, one request per animal with a gene name for a lion of
// this species, the done line, Close, and the layout.
import { seedZooKin } from './kin_fixture.mjs';

export const name = 'genenames';

const BOARD = '/js/mods/pz2qol/kinboard.js';

async function click(locator) {
    try {
        await locator.first().click({ timeout: 2500 });
    }
    catch (e) {
        await locator.first().dispatchEvent('click');
    }
}

const stripText = page => page.evaluate(() => {
    const n = document.querySelector('.PZ2QoL_kb .PZ2QoL_kbGeneNames');
    return n ? n.innerText.replace(/\s+/g, ' ').trim() : '';
});

export async function hud(page, ctx) {
    const facts = ctx.facts || {};
    const problems = [];
    facts.problems = problems;

    const onAnimals = await page.evaluate(() => {
        const r = document.querySelector('.ManagementAnimals_root');
        return !!r && r.getBoundingClientRect().width > 0;
    });
    if (!onAnimals) {
        await page.evaluate(() => engine.trigger('World_ShowHUD'));
        await page.waitForTimeout(800);
        await page.evaluate(() => engine.trigger('Management_SetManagementIndex', 7 /* ManagementSectionID.Animals */));
        await page.waitForSelector('.ManagementAnimals_root', { state: 'visible', timeout: 15000 });
        await page.waitForTimeout(1200);
    }
    await seedZooKin(page);
    facts.setup = await page.evaluate(async () => {
        const board = await import('/js/mods/pz2qol/kinboard.js');
        board.closeSpeciesBoard();
        const kin = await import('/js/mods/pz2qol/kin.js');
        const snap = JSON.parse(JSON.stringify(window.__kinFixture.snapshot));
        snap.seq = 801;
        const lions = snap.animals.filter(a => a.species === 'Lion' && !a.exhibit);
        // one lion has a gene name already
        lions[0].name = '7987 Leo 5858';
        kin.applyKinSnapshot(snap);
        window.__kgn = { active: true, asks: [] };
        if (engine.events) engine.events.PZ2QoL_KinRename = [];
        engine.on('PZ2QoL_KinRename', (reqId, id, nm) => {
            const k = window.__kgn;
            if (!k || !k.active) return;
            k.asks.push({ id: String(id), name: String(nm) });
            setTimeout(() => engine.trigger('PZ2QoL_KinRenameResult', reqId, true, String(nm)), 15);
        });
        return { lions: lions.map(a => a.id), named: lions[0].id };
    });

    try {
        await page.evaluate(async url => (await import(url)).openSpeciesBoard({ species: 'Lion' }), BOARD);
        await page.waitForSelector('.PZ2QoL_kb .PZ2QoL_kpMainHead', { state: 'visible', timeout: 10000 });
        await page.waitForTimeout(400);
        const btn = page.locator('.PZ2QoL_kb .PZ2QoL_kpMainHead .PZ2QoL_kpBtn', { hasText: 'Gene names' });
        facts.button = await btn.count();
        if (facts.button !== 1) problems.push(`header button: ${facts.button}`);

        // 1. the strip: what would change, nothing sent
        await click(btn);
        await page.waitForTimeout(300);
        facts.plan = await stripText(page);
        await ctx.shot(page, 'kgn_1_plan');
        const want = facts.setup.lions.length - 1;
        if (!facts.plan.includes(`${want} Lion in the park get a gene name`)) problems.push(`strip count: ${facts.plan.slice(0, 200)}`);
        if (!/Left as they are: 1 already has a gene name/.test(facts.plan)) problems.push(`strip left: ${facts.plan.slice(0, 300)}`);
        if (!/→ \d{4} .+ \d{4}/.test(facts.plan)) problems.push(`strip examples: ${facts.plan.slice(0, 300)}`);
        if (!facts.plan.includes(`Rename ${want}`)) problems.push(`strip button: ${facts.plan.slice(-80)}`);
        if ((await page.evaluate(() => window.__kgn.asks.length)) !== 0) problems.push('a rename was sent before Rename');
        facts.layout = await page.evaluate(() => {
            const s = document.querySelector('.PZ2QoL_kb .PZ2QoL_kbGeneNames');
            const b = document.querySelector('.PZ2QoL_kb');
            if (!s || !b) return null;
            const r = s.getBoundingClientRect(), q = b.getBoundingClientRect();
            return { inside: r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5, h: Math.round(r.height) };
        });
        if (!facts.layout || !facts.layout.inside) problems.push(`strip layout: ${JSON.stringify(facts.layout)}`);

        // 2. Rename: one request per lion without a gene name, each a gene name
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: /^Rename \d+$/ }));
        for (let i = 0; i < 80; i++) {
            if (/Renamed \d+ of \d+/.test(await stripText(page))) break;
            await page.waitForTimeout(100);
        }
        facts.asks = await page.evaluate(() => window.__kgn.asks.slice());
        facts.done = await stripText(page);
        await ctx.shot(page, 'kgn_2_done');
        const ids = new Set(facts.asks.map(a => a.id));
        if (facts.asks.length !== want || ids.has(facts.setup.named) || facts.asks.some(a => !facts.setup.lions.includes(a.id))) problems.push(`asks: ${JSON.stringify(facts.asks.map(a => a.id))}`);
        if (facts.asks.some(a => !/^\d{4} .+ \d{4}$/.test(a.name))) problems.push(`names: ${JSON.stringify(facts.asks.map(a => a.name))}`);
        if (!facts.done.includes(`Renamed ${want} of ${want}.`)) problems.push(`done: ${facts.done}`);

        // 3. Close: the strip goes
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: /^Close$/ }));
        await page.waitForTimeout(250);
        facts.closed = (await stripText(page)) === '';
        if (!facts.closed) problems.push('the strip stayed after Close');

        // 4. Rename (owner, 2026-12-06), a header button beside Gene names:
        // one typed name for the selected lions, or for every lion in the
        // park when none are selected; a cheat name is never offered
        const rlink = page.locator('.PZ2QoL_kb .PZ2QoL_kpMainHead .PZ2QoL_kpBtn', { hasText: /^Rename$/ });
        facts.renameButton = await rlink.count();
        if (facts.renameButton !== 1) problems.push(`header Rename button: ${facts.renameButton}`);
        const pick = facts.setup.lions.slice(1, 3);
        for (const id of pick) {
            await page.evaluate(i => {
                const c = document.querySelector(`.PZ2QoL_kb .PZ2QoL_kbCard[data-id="${i}"]:not([data-planned="1"])`);
                if (c) c.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
            }, id);
            await page.waitForTimeout(200);
        }
        facts.pillLinks = await page.locator('.PZ2QoL_kb .PZ2QoL_kbSel .PZ2QoL_kbLink').allInnerTexts();
        if (facts.pillLinks.join('|') !== 'Clear') problems.push(`selection pill links: ${facts.pillLinks.join('|')}`);
        await click(rlink);
        await page.waitForTimeout(300);
        facts.nameEmpty = await stripText(page);
        if (!/Type the new name for the 2 selected/.test(facts.nameEmpty)) problems.push(`rename, no name yet: ${facts.nameEmpty.slice(0, 200)}`);
        await page.locator('.PZ2QoL_kb input.PZ2QoL_kbNameInput').fill('MeggieB');
        await page.waitForTimeout(500);
        facts.nameCheat = await stripText(page);
        if (!/cheat names; pick another/.test(facts.nameCheat) || /Rename \d/.test(facts.nameCheat)) problems.push(`rename, cheat name: ${facts.nameCheat.slice(0, 200)}`);
        await page.locator('.PZ2QoL_kb input.PZ2QoL_kbNameInput').fill('Pride Keeper');
        // the board redraws on its own (every 2 s): the box keeps the focus
        await page.waitForTimeout(2600);
        facts.namePlan = await stripText(page);
        facts.nameFocused = await page.evaluate(() => document.activeElement === document.querySelector('.PZ2QoL_kb input.PZ2QoL_kbNameInput'));
        await ctx.shot(page, 'kgn_3_rename');
        // the fullest head (two buttons, the selection, the habitat hint):
        // nothing past its edge, the species name readable
        facts.head = await page.evaluate(() => {
            const head = document.querySelector('.PZ2QoL_kb .PZ2QoL_kpMainHead.kb');
            const title = head && head.querySelector('.PZ2QoL_kpMainTitles');
            if (!head || !title) return null;
            const hr = head.getBoundingClientRect();
            const over = Array.from(head.children).map(c => Math.round(c.getBoundingClientRect().right - hr.right)).filter(x => x > 1);
            return { over, title: Math.round(title.getBoundingClientRect().width), h: Math.round(hr.height) };
        });
        if (!facts.head || facts.head.over.length || facts.head.title < 120) problems.push(`board head layout: ${JSON.stringify(facts.head)}`);
        if (!/2 selected animals get the name "Pride Keeper"/.test(facts.namePlan) || !/Rename 2/.test(facts.namePlan)) problems.push(`rename plan: ${facts.namePlan.slice(0, 240)}`);
        if (!facts.nameFocused) problems.push('the name box lost the focus while typing');
        const asked = await page.evaluate(() => window.__kgn.asks.length);
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: /^Rename 2$/ }));
        for (let i = 0; i < 80; i++) {
            if (/Renamed 2 of 2/.test(await stripText(page))) break;
            await page.waitForTimeout(100);
        }
        facts.nameAsks = await page.evaluate(n => window.__kgn.asks.slice(n), asked);
        if (JSON.stringify(facts.nameAsks.map(a => a.id).sort()) !== JSON.stringify(pick.map(String).sort()) || facts.nameAsks.some(a => a.name !== 'Pride Keeper')) problems.push(`rename asks: ${JSON.stringify(facts.nameAsks)}`);
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: /^Close$/ }));
        // nothing selected: one click renames every lion in the park
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbSel .PZ2QoL_kbLink', { hasText: /^Clear$/ }));
        await page.waitForTimeout(300);
        await click(rlink);
        await page.waitForTimeout(300);
        await page.locator('.PZ2QoL_kb input.PZ2QoL_kbNameInput').fill('');
        await page.waitForTimeout(500);
        facts.allEmpty = await stripText(page);
        const lionCount = facts.setup.lions.length;
        if (!facts.allEmpty.includes(`Type the new name for all ${lionCount} Lion in the park`)) problems.push(`rename all, no name yet: ${facts.allEmpty.slice(0, 200)}`);
        await page.locator('.PZ2QoL_kb input.PZ2QoL_kbNameInput').fill('Pride');
        await page.waitForTimeout(500);
        facts.allPlan = await stripText(page);
        await ctx.shot(page, 'kgn_4_rename_all');
        const m = /(\d+) Lion in the park get(?:s)? the name "Pride"/.exec(facts.allPlan);
        const allN = m ? Number(m[1]) : 0;
        if (allN !== lionCount || !facts.allPlan.includes(`Rename ${allN}`)) problems.push(`rename all plan: ${facts.allPlan.slice(0, 240)}`);
        const asked2 = await page.evaluate(() => window.__kgn.asks.length);
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: new RegExp(`^Rename ${allN}$`) }));
        for (let i = 0; i < 80; i++) {
            if (new RegExp(`Renamed ${allN} of ${allN}`).test(await stripText(page))) break;
            await page.waitForTimeout(100);
        }
        facts.allAsks = await page.evaluate(n => window.__kgn.asks.slice(n), asked2);
        const allIds = facts.allAsks.map(a => a.id).sort();
        if (JSON.stringify(allIds) !== JSON.stringify(facts.setup.lions.map(String).sort()) || facts.allAsks.some(a => a.name !== 'Pride')) problems.push(`rename all asks: ${JSON.stringify(facts.allAsks)}`);
        await click(page.locator('.PZ2QoL_kb .PZ2QoL_kbGeneNames .PZ2QoL_kpBtn', { hasText: /^Close$/ }));
    }
    finally {
        await page.evaluate(async url => {
            if (window.__kgn) window.__kgn.active = false;
            (await import(url)).closeSpeciesBoard();
        }, BOARD).catch(() => {});
    }
    if (problems.length) throw new Error('gene names (board): ' + problems.join('; '));
    return facts;
}
