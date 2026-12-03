# UI: Coherent Gameface

## Runtime

- Coherent Gameface (cohtml) runs the game UI. It is written in **Preact** with ES modules served
  from `coui://UIGameface/...`. **proven**
- Main views:
  - `Frontend.html`: the hub (Market, Animal Storage, Franchise).
  - `HUD.html`: the in-park HUD, including zoo management. **HUD.html is also active in the hub.**
  **proven**
  - **The Frontend page outlives the switch to the zoo and is drawn over the park** (**proven**,
    D: 2026-10-18): a fixed card the mod added on Animal Storage stayed on screen in the zoo after
    Send to Zoo, and Storage's header still measured as visible, so "hide when Storage is not
    visible" never fired. Mod overlays on the hub page must end themselves (PZ2QoL
    `storagefetch.js`: the curtain closes 8 s after the send at the latest).
  - Pitfall (harness): starting work (`engine.trigger` calls) synchronously from inside an
    `engine.on` handler, even via `setTimeout(fn, 0)` in that handler, lost those triggers in the
    browser harness; driving it from the page's own interval worked. Whether Gameface does the same
    is a **guess**.
- The JS↔native bridge is a global `engine`:
  - `engine.trigger(name, ...args)` sends an event to Lua/native listeners **and** to JS `engine.on`
    handlers;
  - `engine.on(name, fn)` listens.
  - The game also wraps these in `/js/common/core/Engine.js` (`triggerListener`, `addListener`).
  **proven**

## Injecting mod UI

1. Ship copies of the entry pages (`PZ2QoLFrontend.html`, `PZ2QoLHUD.html`). Each loads the game's
   own bundle and then `js/mods/<mod>/main.js`. **proven**
2. Redirect the view in Lua (see `lua-runtime.md`).
3. In `main.js`, install each feature with `step(name, fn)` so one failure doesn't stop the rest.
- Wrapping `engine.trigger` lets the mod intercept UI→game events, e.g. to filter select-all.
  **proven**
- **Game layers sit under fixed mod overlays.** The game renders modals, dropdowns and the hub's
  Zoopedia through `Layer` (`js/common/components/Layer.js`) into one `.LayerCollection` div under
  `<body>` (`position: absolute`, no z-index; `.hideAllLayers` hides it). A mod element with
  `position: fixed` and a z-index paints over all of it. Seen by a player (Nexus, 2026-10-20): the
  storage toolbar covered Animal Storage's species-search suggestions (`InputField` renders them as
  `.InputField_resultsMenu` in a Layer, only while editing with matches) and stayed over the Zoopedia
  opened from storage (a Layer with `.Layer_background.darken`). In the park HUD the Zoopedia is a
  plain `.ZoopediaModule_root` (`.hidden` when closed). PZ2QoL's `cover.js` `gameOnTop()` checks all
  of these plus `.PopupActionsModule_root.show`; the storage/market toolbars (`bars.js`), the lister
  panel and the zoo toolbar hide while it is true. **offline** (UI source; harness `kin_storage.mjs`
  section 5)

## CSS rules for Gameface

- **Set `display:flex` explicitly.** Gameface's default differs from browsers, and the game sets
  `display:flex` about 2,300 times. Mod CSS sets it on all its descendants
  (`.PZ2QoL_card *` etc.). **proven**
- Not supported or avoided: CSS grid, `backdrop-filter`, `conic-gradient`. Box-shadow, transforms,
  transitions, keyframe animations and `filter` on icons all work. **proven**
- Size with `rem`, like the game does.
- The browser harness's compat CSS leaves mod elements as `block`, so a missing `display:flex`
  shows up in tests.
- **Colour classes clash.** `Shared.css` sets `--modifier` from colour classes written as
  `body .whiteBrown20` (specificity 0,1,1) but the value colours as `.positive` / `.negative`
  (0,1,0), so the background colour wins on an element that has both. `MarketPriceTag` passes
  its `modifiers` to the labels and the icon as well as the background, so a tag given
  `modifiers: 'colorBackground whiteBrown20'` with `labelsAndIconModifier: 'colorValue positive'`
  draws its amount beige on beige. Game bug, History tab Transaction column (seen by the owner,
  2026-12-01; UI source unpacked 2026-12-01 and a browser check with the game's own CSS); the
  Market tab passes its background in `bgModifier` and is not hit. PZ2QoL `pz2qol.css` restores
  `var(--positive)` / `var(--negative)` (the player's accessibility colours: default teal
  `#589690`, red `#E55454`) under `.MarketAnimalListItem_container.transaction`. **offline**

## DataStore and lists

- `/js/common/core/DataStore.js`: `getValue(ctx, key)` and `setValue(ctx, key, v)`. A context is
  an array path, e.g. `['hubAnimalsData','animalStorageData','list']`. **proven**
- `DataStoreCollection(ctx)` (`/js/common/data/DataStoreCollection.js`) backs lists:
  - `.source` is the array of item contexts;
  - `._source` holds the raw contexts;
  - `.dispose()` releases it.
- **Filtering a game list:** patch `DataStoreCollection.prototype.source`'s getter, scoped to one
  list context (PZ2QoL `listfilter.js` registry). Never filter globally. **proven**
- **Rows are recycled** by the game's `Repeater`. Never restyle or attach state to row roots. Put
  badges inside an inner element (`.MarketAnimalListItem_listRoot`) and refresh them after updates.
  **proven**
  - The `Repeater` places its row elements with `transform: translate(0, y)`, so DOM order is not
    screen order: `:first-child` is not the top row, and no CSS rule can pick the top row alone.
    `.Repeater_container` clips with `overflow: hidden` at the list's top edge. **proven** in the
    harness (2026-10-29).
  - PZ2QoL's row badge (`pz2qol.css` `.PZ2QoL_badge`) sits at `top: -0.3rem` (was −0.5rem: the list
    hid half of the first row's badge). The list now cuts only its border on the first row, and the
    badge ends above the row's name, whose line box starts 16 px (0.9rem) below the row's top.
    **proven** in the harness; in game: **open** (Gameface font metrics; −0.35rem if a badge touches
    the name).
- **Select-all safety:** while a filter hides rows, turn the game's select-all event into "clear,
  then tick each visible row" with the per-item checkbox event. Clear the selection whenever a
  filter changes. **proven**

## Layout facts

- **A scroll box inside a column-direction flex box needs `flex: 1 1 0; min-height: 0` on its
  column**, and the strip around it `min-height: 0; overflow: hidden`. With `flex-shrink: 0` (set
  for a sideways row of columns) the column grows with its cards and spills out instead of
  scrolling. Seen in game (developer, 2026-10-18): the Species board's pinned trade column flipped
  between scrolling and spilling over the footer every few seconds once stored adults were listed;
  the harness (Edge) didn't show it. Fix in `pz2qol_kinboard.css` (`.PZ2QoL_kbCol.pinned`); the in-game
  fix is **offline** until checked.

- **In-park HUD (1.0.4/1.0.5, harness 1920×1080, 1rem = 18px × the UI scale), offline:**
  - Top-left column `.NotificationsModule_buttons` (0,20, 50 wide): Help, Zoopedia, Research,
    Timeline, Objectives, Challenges, Inspector, then the alert buttons. It grows down with alerts
    to about y≈594.
  - Bottom-left tools column `.ToolsBar_root` (`js/project/modules/HUD/Components/ToolsBar.js`,
    0,645, 50×315, `bottom: 6.667rem`, grows upward): Paths, Barriers, Terrain, Foliage, Multi-select
    and Demolish. Its background panel `.ToolsBar_background` is #3C472E with radius 0 10px 10px 0.
    Buttons are 40px round, background #fff2dd, outline 2/2/4px #c7b5a3 at opacity 0.9, 26px icon
    with the brown filter, and pink #FFC5C5 on hover (the `.hover` class, set by the game's JS).
  - The column gets `.hidden` while a management screen is open, in camera or photo mode, with the
    UI hidden, during cinematics and in explorer mode. It is only dimmed when the build browser or
    an info panel is open.
  - Management shortcuts (Zoo management, Staff, Market & Storage) are tabs in the bottom TaskBar
    row, which is centred and sized by its text, so it is a poor anchor.
  - PZ2QoL's launcher (`hudlauncher.js`, `pz2qol_hud.css`) docks above `.ToolsBar_root` in its own
    element under `<body>`, never inside the game's preact column (the game recreates it). It
    hides with the column and drops buttons when the alert column leaves no room.
- The game's icons (`/img/icons/*.svg`) are not in the unpacked UI OVL, so they don't render in
  the harness. Names the game uses: `IconAnimals`, `save`, `Icon_SaveLoad`, `IconTime`.
- `::before` / `::after` in Gameface: unproven. Mod widgets use real elements instead.
- **Measuring an element just un-hidden** (`display: none` removed in the same tick, content
  replaced): the Kin card ran off the right edge in game, flipping left only when it was already
  showing (Nexus report, 2026-10-18). Likely Gameface returns the previous layout (0×0) for it:
  **guess**. Floating cards are placed with `placement.js besideAnchor()`, the CSS width
  (25rem) and a minimum height as floors for the measured size, left of anchors in the right half,
  and placed again after `setTimeout` 0 and 60 ms (`kinui.js place`).

- Management Animals panel root: `.ManagementAnimals_root`. Reserve toolbar space with
  `padding-top`. **proven** in harness.
- The management screen is chosen with `Management_SetManagementIndex(sectionId)`.
  `ManagementSectionID.Animals = 7` (`js/project/data/GameTypes.js`). **offline**
- **`localStorage` is not kept across game restarts** (strong evidence): the game's own UI never
  uses it, and no storage file exists anywhere in the profile or install after using it. Treat it
  as session memory (fine for toolbar collapse state, `PZ2QoL.collapsed.<key>`). Anything the
  player expects to keep goes through the Lua file store: `js/mods/pz2qol/userstore.js`
  (`getUserData`/`updateUserData`, status `loading|file|memory`), Lua `Kin.StoreLoad/StoreSave`
  in `pz2qol.kin.lua` (events `PZ2QoL_StoreLoad` -> `PZ2QoL_StoreData` chunks,
  `PZ2QoL_StoreSave` -> `PZ2QoL_StoreSaved`). Changes made before the file is read are replayed
  on top of it, so updates must be idempotent (set on/off, not toggle).
  The Lua side keeps this data on the device in the game's player save, one entry per zoo,
  Franchise included (see lua-runtime.md "the player save"; the api.debug file calls are retail
  stubs). Status `file` means "kept on this device"; `memory` comes with a reason
  (`userDataReason()`: `wait` (zoo or player profile not known yet; a `PZ2QoL_StoreReset` follows,
  and changes made meanwhile are replayed), `noplayer`, `nopark`, `failed`, `nolua`). The Species
  board shows its "last until you close the game" notice only for reasons other than `wait`.
  Keys in use: `kinAssign` (habitat assignments), `kinRatio` (make-up per species), `kinMute`
  (`{ <species>: true }`, species whose kin alerts are muted in this zoo; `kinmute.js`).
  `PZ2QoL_StoreReset` (Lua to JS) makes the page read the store again when a park starts or ends
  or the zoo's store becomes known. The store is the truth once read: data the page held before
  (another zoo's, the localStorage mirror) is not merged in, only this view's pending changes.

## Localisation (species names)

- `/js/common/core/Localisation.js`: `translate(str)` wants a **bracketed** symbol
  (`'[Animal_Warthog_Common]'`); `doesTextSymbolExist(id)` takes the id **without** brackets. Both
  call `_impl`, which is set once the engine is ready, so they throw a TypeError before that: wrap
  them in try/catch and retry later. In the detached Coherent player (the harness) an unbracketed
  or unknown key comes back as `!key!`. **offline**
- A species' display name is the symbol `Animal_<id>`, where `<id>` is what Lua `GetSpecies` gives
  and what Kin snapshots carry (`Lion`, `Warthog_Common`); the market schema's `SPECIES_NAMES` are
  `[Animal_Leopard_African]`… and storage rows' `species` is already bracketed. **offline**
  (suggested by a player, salula1986 on Nexus; not yet checked in a non-English game).
- PZ2QoL: `speciesnames.js` `speciesName(raw)` (game name, else the internal name with spaces;
  caches successes only, reports a failure once, silently), pure logic in `speciesnamecore.js`
  (node-tested; node tests can't import game modules). Kin setting `gameSpeciesNames` (default on,
  session-only like every Kin setting; switch in the Kin planner's Settings) turns it off
  everywhere: Species board, Kin planner, kin cards, Find a habitat, Market lister and desk.
  Sorts, matching (`lister.js` `speciesUid`) and `data-species` keep the ids.
- The harness has no loc files (`.locxml` 404, dictionary empty), so names fall back to the ids;
  `_setSpeciesLocaliserForTests({ exists, translate })` plugs in a fake (`kin_speciesnames.mjs`).
- **Reading the text outside the game** (**proven** 2026-10-19, 1.0.5): `ovl_tool_cmd.py extract
  Content0\Localised\English\UnitedStates\Loc.ovl -o <dir>` writes one UTF-8 `.txt` per key, file name =
  the key in lower case (42,962 files). Species: `animal_<id>.txt` (+ `_plural`),
  `zoopedia_scientificname_<id>`, `zoopedia_description_<id>`, `zoopedia_funfacts_<id>_1..5`; groups
  `zoopedia_cohabitation_<group>` (some groups have none); `terraintag_<tag>`, `biome_<name>`,
  `continent_<name>`.

## Preact runtime: hooking game components (used by Kin)

- The game ships its **own fork of Preact 8**, not Preact 10 (`/js/common/lib/preact.js`, import by URL):
  VNodes are `{nodeName, attributes, children, key}`; no hooks, no Fragment; `options.afterUpdate`
  fires on updates only, never on mount. **offline**
- Event props go through a fixed table (`onClick`, `onMouseDown/Up/Over/Out/Enter/Leave/Move`, ...),
  attached with `addEventListener` on the element. **offline**
- A component's `id` prop becomes the DOM `id`. Children get Preact context
  `{dataStoreContext: props.context}`, so anything rendered inside a DataStore row knows its row. **offline**
- **Decorated components** (`DataStoreComponent.decorate`, `Focusable.decorate[Ex]`) wrap an
  anonymous inner class; the wrapper's `render(props)` is `h(Inner, {...props})`, so
  `W.prototype.render.call({props:{},state:{},context:{}}, {}, {}, {}).nodeName` is the inner class.
  Patch the inner class's `prototype.render` once: call the original, then append a mod VNode to a
  known child (`kinhooks.js`: `unwrap`, `patchRender`, `findVNode`, `appendVNode`). The game renders
  the mod's node itself, so it **survives row recycling**. Never push onto a VNode's `children`
  (childless VNodes share one constant array); assign a new array. **proven** in the harness (Kin
  badges on zoo, habitat-panel and Habitats rows).
- **Foreign DOM between Preact-managed siblings is removed** on the parent's next render (raw DOM
  appended after all managed children survives). Prefer VNode injection.
- A mod Preact component that subscribes to the mod's own store and calls `setState` keeps injected
  badges live (`kinhooks.js` `KinSlot`).
- Row hover can change a game row's layout (e.g. the Animals list), which moves an injected badge
  out from under the pointer; a "hide on mouseout" must check the pointer is really outside.
  **proven** in the harness.
- `DS.setValue` / `createContext` **throw in the real game** (they assert the Coherent debug player);
  they only work in the harness. Mod data must come from Lua. **offline**
- `InfoPanelModule` (HUD) shows **one** info panel at a time; its context arrives with
  `InfoPanel_SetContext` (`ctx[2]` = entity) and it opens/closes on `InfoPanel_Show` / `InfoPanel_Hide`.
  **proven** in the harness.
  - Its place (1.0.5 CSS, **offline**): `.InfoPanel_root` is `position: absolute`, flush right,
    `top: 8.3333rem; bottom: 7.2222rem; width: 26.1111rem` (bottom grows with the build browser:
    `browserHeight-N`); top-left radius 0.5556rem; header `InfoPanelTopBar` is a white
    `InfoPanelHeader_*.png` pattern tinted with `filter: var(--land-tint)` (a `coh-color-matrix`,
    Gameface only: in the Edge harness it stays white).
  - Kinds in `ctx[1]`: a habitat's own panel is `habitatGateInfoPanel` (`ctx[2]` = habitat id, the
    Kin model's habitat key); animal panels name an animal kind (`/animal/i`). **harness**; that a
    click on a habitat's fence opens the gate panel too is a **guess**.
  - Closing it from JS: `engine.trigger('InfoPanel_UI_Close')` (what its close button sends,
    `InfoPanelComms.sendInfoPanelCloseEvent`); Lua then hides it. `isInfoPanelOpen()` in
    `InfoPanelComms.js` tracks Show/Hide. **offline**
  - PZ2QoL's Breeding window (`breedwin.js`) takes this place: opening it sends `InfoPanel_UI_Close`;
    an `InfoPanel_Show` the player caused closes the window; in "Pick in the park" mode it reads the
    clicked habitat (or an animal's habitat) from `InfoPanel_SetContext` and closes the game's
    panel again (every 200 ms tick while it shows, for 2.5 s), all from the page's own timer.
- **Zoopedia species list** (**guess**, not checked in game): DataStore `['Zoopedia','Animals']`
  is a list (`Animal_<id>` keys; `id`, `name`, `isShoal`, `isExhibitAnimal`, `isLocked`,
  `isDlcLocked`, `ZoopediaSchema.js`). The Breeding window reads it as the "every species" list for
  its search; whether Lua fills it before the Zoopedia is first opened is unknown (trace
  `bw_catalogue` / `bw_catalogue_empty`).
- The HUD heat map panel opens on the JS event `ShowHeatmap(categoryIndex, subIndex)` (what Lua's
  `HUDUI:ShowHeatmap` sends); `-1, -1` closes it. Indexes are into `categories` of
  `js/project/modules/Heatmaps/HeatmapsData.js` (`items[]`); InbreedingRisk is Animals/1.
  Don't send `Heatmaps_Select` alone. **offline**
- `.PZ2QoL_x *` "display:flex" catch-all rules have the same specificity as single-class rules, so a
  later file's catch-all overrides an earlier file's `flex-direction: column`; restate it.
  This also hits blocks one panel renders inside another: Auto mode's panel inside the Species
  board came out as rows (`pz2qol_kinboard.css` loads after `pz2qol_autopilot.css`), so the latter
  prefixes its rules with `.PZ2QoL_kb` (`.PZ2QoL_kb .PZ2QoL_apSection …`).
- The Species board's column heads have a fixed height (`.PZ2QoL_kbColHead`, 9.2rem): a column
  head can't take an extra row without a taller head.
- `kinpanel.js makeScroll(cls)` adds `cls` as given, without the `PZ2QoL_` prefix: the box is
  `.PZ2QoL_kpScroll.<cls>`, so CSS must target that (a `.PZ2QoL_<cls>` rule never matches).

## Scrolling and big mod panels

- **The game UI never scrolls natively.** Its CSS has no `overflow: auto/scroll`. `ScrollPane`
  (`js/common/components/ScrollPane.js`) keeps the content in an `overflow: hidden` box, sets
  `scrollTop`/`scrollLeft` itself, handles `wheel` (sign of `deltaY` × `scrollSpeed` em) and draws its
  own `ScrollBar`. Mod scroll areas do the same: `kinpanel.js` `makeScroll` (wheel, draggable
  thumbs, Shift+wheel sideways), shared by the Kin planner and the Species board. **offline**; works
  in the harness.
- **Big mod panels share one kit** (`kinpanel.js`): scroll areas, buttons, switches, count pills,
  `placePanel` (min(96rem, 92vw) × 84vh, centred) and a registry (`registerPanel`, `panelApi`,
  `closeOtherPanels`) so panels open each other without import cycles and only one is on screen.
  A later stylesheet's `.X *` catch-all overrides the kit's single-class rules (direction,
  `display: none` on scroll thumbs), so `pz2qol_kinboard.css` restates them with two-class selectors.
- **Pointer drag** (Species board): mousedown on the card, then document `mousemove`/`mouseup`, a
  6 px threshold, a `position: fixed; pointer-events: none` ghost, and drop targets found by
  hit-testing the columns' rects (no HTML5 drag and drop, no `elementFromPoint`). Call
  `preventDefault()` on the mousedown and set `user-select: none`: in a browser a text selection
  left by one drag makes the next mousedown start a native text drag, and no more `mousemove`
  arrives. Clear the "this click belongs to the drag" flag in a `setTimeout(0)` after mouseup, since
  no click fires when the drag ends on another element. Hold re-renders while a drag or a menu is
  open. **harness**
- **Frozen table headers** without `position: sticky`: put the column heads and row heads in their own
  `overflow: hidden` strips and copy the body's `scrollLeft`/`scrollTop` to them (the Kin planner's
  relatedness matrix). Also copy on the body's native `scroll` event: a click or focus can scroll an
  `overflow: hidden` box by itself (Playwright's click does). **harness**
- The game's icons (`/img/icons/*.svg`) are not in the unpacked UI, so harness screenshots show them
  blank. Check icon names by grepping the game's JS (`Icon_Close`, `Icon_Heart`, `Icon_Heatmap`,
  `IconSettings`, `Icon_CircleWithArrows`, `IconExhibit` exist). Never let a layout depend on an icon:
  draw small marks (close cross, check mark, chevron, selection ring) with CSS borders.
- Pseudo-elements (`::after`) and inset `box-shadow` are unconfirmed in Gameface; the mod uses real
  child elements with borders for anything that must show. **guess**
- `title` tooltips are probably not drawn by Gameface; put what matters in visible text or an
  expandable row. **guess**

## HUD hub flags and events (1.0.5, **offline**)

- DataStore `['park'].hasBuildingForAnimalStorage` (bound by `HUDModule`; the TaskBar's Market &
  Storage tab is disabled and shows `IconTradeCentre` without it) and `['ui','HUD'].hubDisabled`.
  `HUDModule.canOpenHUB()` also needs the heat map panel not to be open.
- `HUD_OpenHubAnimalMarket` (no args): what the tab sends (after closing the build browser);
  Lua `MainHUD.OnOpenAnimalMarket` opens the hub on the Market. `Zoopedia_FilterMarketToSpecies(sAnimal_X)`
  only stores a pending filter nothing reads in 1.0.5.
- PZ2QoL trade shortcuts (`tradejump.js`) read both flags to grey out their buttons with a visible
  reason, and fall back to `HUD_OpenHubAnimalMarket` when Lua can't reach the MainHUD. The storage
  toolbar's one-species chip sits above the stats (`.PZ2QoL_statsCol`), not among the filter chips:
  one more chip there wrapped the bar to a third row (108 px; harness).

## No WebAssembly, no Web Workers (**proven** 2026-10-18, D:, 1.0.5)

- On the hub page, `typeof WebAssembly` and `typeof Worker` are both missing, so `kinprogdeep.js` logs `ui_caps wasm=false worker=false`.
- `navigator.hardwareConcurrency` is not given.
- So mod JS runs on the UI thread only, and long work must be sliced (as `planProgrammeAsync` is). Multi-core work needs a native helper (`lua-runtime.md`, "Loaders and a native return channel").

- **Settings must not live in localStorage** (**proven**: the developer's Kin settings reset on every restart, 2026-10-18). Keep player-wide settings in `prefs.js` (the player save) and per-zoo data in `userstore.js`. `marketdesk.js` filters, `kinmates.js` sort, `bars.js` collapsed bars and `lister.js` enabled/offset are still session-only.

- **Gamepad buttons on a mod panel** (2026-10-18, **offline**; harness proven): `import { onShouldBlockInput } from '/js/common/core/Input.js'`
  and add a listener `e => ...`: every UI input (`e.inputName` `UI_Select` = A, `UI_Cancel` = B/back; `e.button.isPressed()` /
  `isReleased()`) passes it before the focus system and the game; returning `true` blocks it. The Market desk's quick sheet
  uses it for A = Confirm and to keep the game's own back-out from closing the screen (`marketdesk.js sheetInput`).

## Timing JS on the page (script profiler, 2026-10-19, **offline**; harness proven)

- **Native → JS events don't go through a JS dispatcher in game.** In attached mode `cohtml.js`'s
  `engine.on` registers with the native side (`engine.AddOrRemoveOnHandler`) and the engine calls the
  callback itself; `engine._trigger` only serves the detached player (the harness). So the only way to
  time handlers is to wrap `engine.on` before they are registered, and then `engine.off(name, fn)`
  must be mapped to the wrapper (`profhooks.js` keeps a `WeakMap` fn → name → wrappers), or
  `DataStore.releaseListener` (→ `Engine.removeListener` → `engine.off`) would leave the wrapper behind.
- **The game UI's data binding is DataStore listeners:** `getPropertyListener` /
  `getContextChildrenListener` register `engine.on('DSCallID<n>', callback)` (`DataStore.js`), so
  wrapping `engine.on` early also times the binding callbacks of every component mounted later (one
  row: "DataStore change callbacks"). The C++ side (`GetDataStore` bound object) is invisible.
- **Preact re-renders can't be hooked from outside:** the game's Preact 8 fork defers `rerender` with
  `Promise.resolve().then` inside the module (`/js/common/lib/preact.js`), and ES module bindings are
  read-only. Their cost only shows as the page frame interval. **One part can:** the exported
  `options` object is a plain object, and `renderComponent` calls `options.afterUpdate(component, …)`
  after every component update. Mods hang code there (PZ2QoL's score badges run on every row the game
  redraws), so `profhooks.js hookAfterUpdate` puts a setter on `options.afterUpdate` before the
  features load and wraps whatever is set (labelled from the setter's stack; a chain of hooks times
  each link). Harness proven 2026-12-03: "preact afterUpdate (badges.js installBadges)" in the PZ2QoL
  group. The game also has its own UI profiler (`/js/common/core/Profile.js`, push/pop around every
  component render), but it is off unless a debug input turns it on and it reports only through
  `console.log`, so it is no use in game.
- **Row badges must not work rows out on every update** (proven in game, BEAST S12; fixed 2026-12-03).
  - The game updates its rows' parts all the time: on the Market about 250-270 `afterUpdate` calls a
    game frame for 9 or 10 rows (the profiler showed 90 to 135 per page frame, at 2 page frames a game
    frame: see "The page draws at its own rate" below), all inside rows, a countdown tick and a page turn
    alike.
  - `badges.js` worked the row out on each call: 21 DataStore reads, the strand marks, the pick, about
    0.1 ms in game. That was about 30 ms of every Market game frame (the panel's 14-15 ms per page frame).
  - Now it remembers each row element's badge with the row's identity (name, species, price, currency,
    one gene: 5 reads). A call looks at the identity at most once a frame (the first update of the row in
    the frame, which comes from the change). Later calls only check the badge element is still in place
    (a `WeakMap` from component to row skips the DOM walk). The badge is worked out again only for a new
    animal or context. Every 500 ms all rows are looked at (and the page's best value, the dim); every
    10 s, or when the picks or the herd's strands change (`strandmark.js herdVersion`), all are worked
    out again.
  - Measured in the browser harness (the game's real Market page, every row's `auctionTimerSeconds` set
    each update; 76 calls an update for 7 rows, about 11 a row, near the game's 10-14 a row per page frame):
    - DataStore reads per update: 1,512 before, 35 after (0 for further updates in the same frame);
    - the badges' time per update: 0.9-1.7 ms before, 0.1-0.2 ms after;
    - the same badges after a page turn (name and genes changed) and a price change.

    The game's engine is slower (a read costs about 2.8 µs in game), so the in-game gain is larger: to
    measure with a profiler build, Market tab hands off (BEAST S12 run H).
  - **In game (BEAST S13, 0b3e0f4):** the Market tab's frame fell from 52 to 22 ms; the badges from about
    30 to 2.25 ms per game frame (page and game both at 45 fps in that run), 250 calls a game frame at
    about 9 µs each. That rest is per-call DOM work, which a desktop browser hides (its DOM reads are
    nearly free).
  - **Trimmed after S13:** a call on a row already looked at this frame reads one DOM property (is the
    badge still on the row?) and the clock, nothing else. Components are mapped to their row
    (`WeakMap`), and leaf components (no child elements: the gene icons deep in the rows) are mapped to
    "no rows". The clock stays: in the harness, with animation frames stalled (a hidden page), dropping
    it left rows unlooked and their badges stale. Counted in the harness (the `parentNode` getter and
    `querySelector*`, not `_component` reads): DOM reads per update 180 before the trim, 72 after. In
    game (BEAST S14, 91703cd): about 1.2 ms per game frame (the panel's 0.60 per page frame at 102 page fps
    against 51), the Market tab at 19.7 ms a frame (17.3 without mods).
- **The page draws at its own rate, not the game's** (proven, BEAST S12-S14, BEAST spec 2.76). The hub
  page ran at 38 fps on the Market while the game ran at 19, 102 against 51, and 120-300 on Storage
  against 60. Before PZ2QoL's fix of 2026-12-03 the profiler panel showed page JS, page rows and their
  calls per page frame, but Frame and Lua per game frame, and took Rest of frame as game frame - Lua -
  page JS. So page work looked half its size and Rest of frame looked bigger than it was (S12's Market:
  35 ms of rest shown, about 19 real). `profcore.js jsPerGameFrame` now takes the page's per-frame
  figures to game frames (x page fps / game fps); per-call figures and a row's worst frame (one page
  frame) stay as they are. Older screenshots of the panel need that factor (the Page JS tile's "page N
  fps").
- `window.setTimeout` / `setInterval` / `requestAnimationFrame` can be replaced (callers look them up at
  call time). PZ2QoL wraps intervals always and timeouts/animation frames only while profiling.
- Callback labels come from `new Error().stack` at registration (V8 format in the harness: `at fn
  (url:line:col)`); whether Gameface gives a stack there is a **guess** (falls back to the function's
  name). Harness rAF ran at ~160 fps (headless Edge), so JS rows age out of a 120-frame window in under
  a second there.
- PZ2QoL's profiler panel (`profiler.js`, `pz2qol_profiler.css`, `.PZ2QoL_pf`): a fixed panel on the
  right (54rem, top 5.5rem, bottom 8rem) so the park stays visible; opened from the park dock's fourth
  button (`IconTime`, dropped first when the dock has no room), in the hub from the clock button at
  the right end of the Market and Storage toolbars (`bars.js`, `.PZ2QoL_profBtn`, hidden until Lua's
  profiler answers), or Ctrl+Shift+P on any mod page. **The key did nothing in Animal Trading &
  Storage** (proven, BEAST session S10, 2026-12-03, a `--profiler` build: the page knew of the
  profiler, as Lua sends its data to every PZ2QoL page). Whether key events reach a game page at all
  without a focused text field is a **guess**: the game's own UI takes keys through the engine's
  input contexts (`Input.onInput`), its DOM `keydown` listeners run only in the Coherent player, and
  BEAST's X13 found a mod's own view got keys only while its text field had focus. So every
  profiler entry point in game is a button.
