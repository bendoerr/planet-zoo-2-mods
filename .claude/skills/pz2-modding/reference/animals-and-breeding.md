# Animals, lineage and inbreeding (game 1.0.4)

All **offline** (decompiled Lua under `src/Content0/`, unpacked UI) unless marked otherwise.
Used by the proposal `docs/PROPOSAL-inbreeding-qol.md`.

## How the game decides "inbred"

- The only check is Lua: `CompareMatesPopup.CompareParentsForInbreeding`
  (`editors.animal.comparematespopup.lua`). It flags a pair when one is a parent of the other or
  when they share a parent (full or half siblings). It does **not** flag grandparents,
  aunts/uncles or cousins.
- No native "are related" or kinship-coefficient call exists, in Lua or in the exe's API names.
  The only inbreeding strings in the exe are `InbreedingRisk`, `InbreedingImminent`,
  `PregnancyInbreeding` and `VM_InbreedingRisk`.
- The result is written only for the selected pair, to `['compareMates','offspring']` →
  `inbred`. The UI then shows `[AnimalExchange_Inbred]` (`OffspringDisplay.js`).
- Market listings return `{}` for parents, so they are never flagged.
- The genetic cost: fertility and immunity grades count the loci where an animal's two allele
  strands differ (`CompareMatesUIUtils.GetMinMaxGeneGrades`). Related parents share alleles,
  which lowers their offspring's fertility and immunity. The UI prediction is in code; that the
  native breeding uses the same rule is **inferred**.
- A **0% fertility** (or immunity) grade means both strands are identical at all 6 loci, which is
  what deep inbreeding produces. Such animals pass identical strands on, so their young score low
  too. The developer saw them survive Thin out (2026-10-16) because it only used the average gene
  score; `kincull.js` now sends them away from every habitat by default (`zeroFertility`,
  `fertilityGene()`). **offline** (grade rule from `ownGrades()` in `kincore.js`)

## Lineage APIs (`api.world.GetWorldAPIs()`)

- `animals:EntityIDToAnimalGUID(e)` / `AnimalGUIDToEntityID(guid)`: return 0 if absent.
- `animals:GetParents(guid)`: a table of parent GUIDs, with `""` for an unknown parent.
  Synchronous and local. Works in park and in the hub for storage animals (ID type 2).
  Whether it still answers for dead or traded animals is **open**.
- `exhibits:GetAnimalFamilyMemberUID(uid, 0|1)`: parent 1 or parent 2 of an exhibit animal.
- Collective species (shoals, colonies such as butterflies) breed as one group, so Kin leaves them
  out. The game's own checks take the species symbol (`sSpecies` of `GetUIAnimalListDataForIDs`):
  `animals:IsSpeciesABoid(sp)` (shoals) and `exhibits:IsColonySpecies(sp)` (returns colony,
  aquatic boid, air boid), as `ParkRatingManager` and `ExhibitAnimalInfoPopup` use them. In
  storage and market rows the flag is `isShoal`, which the exhibit popup also sets for colony
  animals. Kin sends `speciesFacts[sp].collective` (`pz2qol.kin.lua` `_SpeciesFacts`) and skips
  those species in `buildKinModel` and the Species board list; storage skips `isShoal` rows
  (`kinstorage.js`). **offline** (1.0.5 decompiled Lua; not yet seen in game).
- `franchise:RequestAnimalData` / `GetAnimalData`, `RequestFamilyTreeData` /
  `GetAnimalFamilyTreeData`, `GetAnimalChildren`: **asynchronous** (the reply arrives via
  `MsgType_LocalAnimalDatastoreUpdatedMessage`) and may need the server in Franchise. Don't use
  them for bulk scans.
- `animals:GetMateData(e)` returns `{bIsBeta, bIsMonogamous, tMateData={{nID,sName,nGender}}}`.
  `GetRelationship(a,b)` is the social bond, not kinship.
- **Compare Mates' "can't conceive" verdict** (`CompareMatesPopup._SetOffspringData`, **offline**, 1.0.5):
  `state = NEGATIVE` when either animal's `GetMatingWarnings(id, type).bMatingBlocked`, or the
  best-case conception chance is 0, or either `animals:GetMatingMonogamyIcon(self, other,
  otherIdType)` is `"IconLock"` (checked both ways; `"ring"` = they are mates). `inbred` is worked
  out separately, so the game itself keeps "related" and "can breed" apart. A contraception-only
  warning is `tWarningsArray[1] == "IconFailedConception"`.
- **A monogamous bond outlives the mate's presence** (`AnimalInfoPopUp._UpdateBondedMateData`,
  **offline**): `tMateData[1]` is still listed when the mate is dead (`IsInDeathState`), has left the
  zoo (no assigned habitat) or was moved (`not IsInHabitat` or another assigned habitat). The panel
  then shows a broken-bond timer, `GetCurrentMournTimeForUI(e)` → `sText, nMournTime`. So PZ2QoL's
  `mateIds` (`pz2qol.kin.lua`) can include absent or dead mates. Whether `IconLock` still applies
  while mourning, and whether it ends with the timer, is **open** (needs an in-game probe).
- **PZ2QoL uses this as "Bonded elsewhere"** (severity `held`, 2026-10-16; `docs/PLAN-pair-bonds.md`).
  - Lua's bond pass (`Kin._BondStep`, after every animal is read, `Kin.nBondPerFrame` calls per
    frame) runs for monogamous adults with a mate. Each one gets `GetMatingMonogamyIcon(e, mate, 0)`
    (the `ring` check) and `GetMatingMonogamyIcon(e, o, 0)` against every other adult of its species
    in its habitat with a compatible sex. It records `bond = { mate, ring, lock: [ids], mourn }` and
    the snapshot gets `bondsOk`. If the call is missing or every call fails, `bondsOk = false` and no
    bonds are recorded. Debug builds log the outcome as marks (`kin_bonds_ok|none|some_failed|unavailable`,
    `kin_bonds_locks|no_locks`) when it changes; `trace()` text never reaches `dbg/trace.log`.
  - The JS rule is `kincore.js` `bondHold`/`bondIntact`. A risk or close-kin pair is held only on
    a lock from either side **and** while the bonded mate is alive, in the model and in the same
    habitat. A mate at the vet or in transport is in no habitat list, so Lua also sends
    `bond.here`: `GetAssignedHabitatEntityID` is the same for both and `IsInDeathState(mate)` is
    false. That keeps the hold (but not when the mate is in the trade centre). Otherwise the pair
    stays a risk (fail-safe: a mourning animal is warned about).
  - `newRisks` gives "Bond ended" only when the bond really broke. A missing lock with the bond
    still whole gives no alert.
  - Plans clear the bond of moved animals and of their mates (`plannedSnapshot`), and a rebuilt
    model keeps `model.opts` (the switch `bondHolds`).
  - **Proven 2026-10-17 (Y:, Franchise zoo, build 1023906):** `GetMatingMonogamyIcon(e, other, 0)` exists
    in retail and returns `IconLock` for real pairs. Trace `kin_bonds_ok` + `kin_bonds_locks` on every
    scan, no failed calls.
  - The lock semantics (I1: only an animal with a mate locks; I2: a lock really means no
    conception) are **guess** until the in-game probe in the plan has been run.
- Decompiled 1.0.5 Lua and unpacked UI from an earlier session were left in a scratchpad
  (`%ProgramData%\ao-home\AppData\Local\Temp\claude\C--Github-Planet-Zoo-2-Mods\96a3309f-…\scratchpad\unpack\lua\Content0`);
  that is temporary, so unpack again if it's gone.
- `animals:GetGenes(e)` returns 12 alleles per stat (strand A = 1..6, B = 7..12).
  `GetGeneticGrades(e)` returns grades from 0 to 1.
- `animals:GetMatingWarnings(id, idType)` is for one animal only; it is not a pairwise
  inbreeding check.
- Compare Mates ID types: 0 entity, 1 listing, 2 GUID, 3 exhibit entity, 4 exhibit UID,
  5 exhibit listing, 6 exchange, 7 markets GUID.
- GUID type (string or number) is **open**; Compare Mates calls `tonumber` on some of them.

## Habitats and per-animal state

- `habitat:GetHabitats()`, `GetAnimalsInHabitat(h)` (entity IDs), and
  `GetSortedAnimalsPerSpeciesInHabitat(h, true)` → `{{sName, tIndividuals}}`
  (`helpers.notificationtasks.lua`, `components.ui.habitatgateinfopopup.lua`).
- `animals:GetAssignedHabitatEntityID(e)`, `IsInHabitat`, `GetGender`, `GetAgeStatus`,
  `IsUsingContraceptive` / `SetUsingContraceptive`, `IsInfertile`, `IsPregnant`, `GetName`,
  `GetSpecies`, `IsAlive`.
  `GetSpecies` gives the species id (e.g. `Warthog_Common`); its display name is the text symbol
  `Animal_<id>` (`[Animal_Warthog_Common]`), **offline** (see ui-gameface.md "Localisation").
- `animals:GetUIAnimalListDataForIDs(tIDs)`: the management list's bulk read (50 per frame). It has
  no lineage or habitat-ID fields.
- Moving an animal goes through `AnimalMovementMode` →
  `animals:AttemptRequestToTransportAnimalToTarget`.

## Bulk animal data

- `animals:GetUIAnimalListDataForIDs(tIDs)` returns `{[entity] = {sName, sSpecies, nGender (0 m, 1 f,
  2 unisex), nAgeGroup (== animals.Juvenile for young), bIsUsingContraceptive, bIsInfertile,
  bPregnant, bAlive, bAlpha, nLocationType, sLocation (habitat or exhibit name, same text as the
  Animals list's location), nLocateEntity, bBoxed, ...}}`. Exhibits have the same call on
  `exhibits` with UIDs from `exhibits:GetAllAnimalIDs()`. **offline** (field names from
  `editors.park.animaldatabasetab.lua`).
- Contraception: the Animals list and info panel both just call
  `animals:SetUsingContraceptive(entity, b)` (exhibits: `SetExhibitAnimalUsingContraceptiveUsingUID`).
- **Exhibit animal UIDs can be GUIDs, not numbers** (a 3.2.0 player's Franchise log: `bad animal id x01a1583f-37da-76dd-b9aa-ea664ebd5888`). The Kin page id is `"x" .. idString(uid)`, so `tonumber` can't turn it back. `Kin.tExhibitUids` keeps each scanned UID exactly as `GetAllAnimalIDs` gave it, and `entityOf` passes that value back to the game (`pz2qol.kin.lua`). **proven** (that the GUID form exists); the round trip is **offline**.
- Locate: `CameraModeManager:RequestMode("Orbit", {targetEntityID = nLocateEntity, bLocate = true})`
  then `InfoPopUpComponent:CreateAndOpenInfoPopUpForEntity` (the Animals list's own locate).
- **Locating a habitat or an exhibit** (**offline**, 1.0.5): `GuestUIUtils.FocusCameraOnEntity(transform,
  InfoPopUpComponent, CameraModeManager, entity)` (`helpers.guestuiutils.lua`) walks
  `transform:GetParent` up to the first entity with `HasInfoPopUpComponent`, then the same Orbit +
  info panel. The Habitats list passes `GetUIHabitatListData()[nId].nLocateEntity`, where the list
  is **keyed by the habitat entity id** (its rename handler calls `api.ui2.SetEntityName(nId)`;
  `editors.park.animaldatabasetab.lua` ~2220-2291, aquariums the same list with `bIsAquarium`); the
  Exhibits list passes the exhibit entity (~2611). PZ2QoL `Kin.LocatePlace` (`PZ2QoL_KinLocatePlace(place,
  sample)`) copies it: habitat → list entry by key, by `sName` == `GetEntityName(h)`, the habitat
  entity itself, then a resident's `nLocateEntity`; `xe:<n>` → the exhibit entity; `xh:<name>` →
  `GetAnimalParentExhibit(ExhibitAnimalUIDToEntityID(uid))` of a sample animal. Trace
  `kin_place_list|name|entity|animal|exhibit|fail`. Not yet seen in game.
- The game's offspring gene prediction (`GetMinMaxGeneGrades`): genes are letters, strand A = 1..6,
  B = 7..12; the young get one strand from each parent (4 equal combinations). Fertility and
  immunity = loci where the two strands differ (0..6); size and longevity = count of 'A'/'B'
  alleles in both strands (0..12). Kin's `predictOffspring` mirrors it.
- Consequence of that rule (**offline**, from the formula): a young's **mean** size (Vitality in
  game) and longevity always equal its parents' average, so a pair value built on the predicted
  means (`kinprogramme.js` `youngQuality`) cannot raise them by pairing; it only steers fertility,
  immunity and conception. Fertility and immunity are not passed on as scores (they depend on how
  the two inherited strands differ). The herd can only rise by stacking the best strands: per
  species the best size and longevity strand (A/B letters, 0..6) among animals present and not
  past breeding, juveniles included; ceiling = (2 × best S + 2 × best L + 12 + 12) / 48. From
  parents with c1 and c2 copies a young gets two copies with chance c1/2 × c2/2. Mutation
  (about 1% per letter) is ignored. `kinstrands.js` (copies, carriers, ceiling) and the Breeding
  goal "Push the ceiling" (`kinprogtune.js` `goal`; below).
- **A 100% young** (**offline**, from the formula and independent genes): per gene a pair has 4
  equally likely strand combinations, so the chance of a young that is 100% in all four genes is
  the product over the genes of (combinations at 100%) / 4: Size and Longevity need two 6/6 strands,
  Fertility and Immunity two strands that differ at all six loci. Two 0% Fertility parents can
  give only 100% young (AAAAAA/AAAAAA × BBBBBB/BBBBBB); two 100% siblings can give 0% ones.
  Proven against the game's Compare Mates on two golden eagles (2026-11-30: Longevity 92–100,
  Fertility 17–100, Immunity 67–100 = 2, 2 and 2 of 4 at 100%: 1 in 8). Mutation spoils about 1 in
  5 would-be-perfect young. `kinstrands.js` `perfectWays`, `perfectChance`.
- Inheritance facts from 565 parent/young trios in one player's Franchise saves (**offline**,
  1.0.5, 2026-10-21, records read from the saves): strand A always comes from the mother, strand B from
  the father; whole strands, no crossover; genes assort independently. Mutation is **1.00% per
  letter**, independent, to a uniformly random other letter (338 of 33,900 letters); a 5/6 strand
  becomes 6/6 about once in 150 transmissions, a 6/6 strand loses a letter 3.9% of the time.
  Inbred young lose nothing beyond what the strands predict: observed minus predicted young
  Fertility and Immunity is ~0 at every kinship level, and lifespan is unchanged. So a kin rule
  judged by the young's predicted genes loses nothing (`kinprogramme.js` `relatedBy`, tuning
  "Who counts as related": the game's own rule always, other close kin only when the young's
  expected Fertility or Immunity is under 50%).
- Longevity sets lifespan: death age = species min + (max − min) × L/12 (**offline**, residual sd
  0.4–1.2 y in 10 species). Most species stay fertile until death (`InfertileWhenElderly` 0 except
  hyena and lion, `animals.fdb`, **offline**).
- `animals.fdb` `Social_MatingRules` (**offline**): only the leader male mates in the harem species
  (warthog, springbok, wildebeest, zebra, ostrich, nyala, sable, gazelle, lion), only the leader
  female in meerkat and hyena. Extra adults of that sex breed nothing. Cycle = gestation +
  interbirth (1 y most species, 2 y zebra and aardvark). Interbirth counts from the birth to the
  next conception (**proven** in the saves, 2026-10-29: "Breeding measured" below).
- A simulation of real herds 23–35 points below their ceilings: breeding for the young's best
  quarter plus a keep value without Immunity lowered the four-gene mean by 2–8 points over 20
  years (Immunity fell to 54–72%). Push the ceiling then waited until a herd was within 5 points of
  a ceiling that counts Fertility and Immunity at 100%; no herd ever got there (the owner,
  2026-11-30), so it bred for the average young.
- **Push the ceiling, since 2026-11-30** (the owner: near the top what sells is a 100% young, far
  above a 90% one): `kinstrands.js` `perfectState` per species: *ready* (a pair can have a 100%
  young), *blocked* (none can; 6/6 strands exist) or *never* (the best Vitality or Longevity strand
  is below 6/6). The pair value is (young + `perfectWeight` × chance of a 100% young) × conception ×
  breeding years (`kinprogramme.js`); the best pair is never sent away (Thin out, Auto mode). The
  needed-strands guard (blocked, never): the one animal of a sex through which a gene can be 100%
  (a door), or one of the first one or two carriers of a 6/6 strand no pair can use, is held with
  its best mate (`holdBonus` on that pair's value, kept by Thin out and Auto mode) until a young of
  it carries the strand; never for an animal without breeders of its own sex beside it. Thin out
  otherwise culls by own grades, as for the average young. Texts: `perfectText` (Breeding window,
  Auto panel).
- **Strand bonus** (PZ2QoL 2026-10-29, built, **off**): `kinprogramme.js` option `strandBonus` (λ,
  0 off) adds λ / 4 × the young's expected copies of the herd's best Size and Longevity strands
  (`kinstrands.js` `youngCopies`: c / 2 per parent per gene) to a pair's young, per gene while that
  strand's copies are at most `strandGate` (0.5) of the herd's strands (`strandTargets`, the herd as
  `herdBest` reads it). Tuning "Strand bonus" Off / Low 0.1 / Medium 0.25 / High 0.4 (player-wide,
  board and Auto mode); Auto mode's own `AUTO_STRAND_BONUS` 0. Never in Thin out's keep value (a
  keep-value variant lowered Immunity). `problemSig` carries the targets, so a birth that gates a
  strand off re-plans a kept plan. Simulated (**offline**): it doubles the best strands' spread, but
  Fertility and Immunity give most of it back; on top of Auto mode's 2026-10-29 build, dogs +0.4 to
  +0.9 at year 15, and hyenas lose 2.3–3.5 Fertility or Immunity. Not a default.

## UI surfaces and keys

- No row in any list (zoo Animals, Habitats tab, habitat panel, storage, market) has a parent,
  lineage or relatedness field.
- Zoo Animals list row `id` = `"animal_<entityID>"`, or `"exhibit_animal_<uid>"`
  (`AnimalID` in `editors.park.animaldatabasetab.lua`).
- Habitat panel: `...tab_habitatAnimals.speciesList[<species>]` has the male/female counts plus
  `animalsList`. Each row's `id` = `tostring(entityID)`, and it has `warningIcon` /
  `warningsContext` slots (`AnimalStatusItem`).
- Info panel Studbook tab: `tab_animalStudbook` → `familyTreeParentsInfo` /
  `familyTreeSiblingsInfo` / `familyTreeChildrenInfo`, with items `{id, name, gender, inZoo,
  absentLabel, isMate, ...}`.
- Genealogy popup `['genealogy']`: `parents|siblings|mates|offsprings/dataProvider` (GUIDs) give
  one generation each way. It has no location or alive flags. Events: `Genealogy_UI_Select(id)`,
  `_Back`, `_Close`, `_ToggleOffspring`, `_ResetOffspring`. Lua opens it with
  `PopupAction_ShowGeneaologyPopup(bool)` (the game's spelling).
- Compare Mates `['compareMates']`: the `mothers|fathers/<animal_<id>_<idType>>` candidate rows
  carry a `warningIcon` but none of their icons is about kinship. Events:
  `CompareMates_UI_SelectMother/SelectFather(id)` and `_ContraceptionToggled`.
- Heatmap: `InbreedingRisk` (`[HeatMap_Breeding]`, Animals category, sub-index 1) is drawn by the
  engine (`VM_InbreedingRisk`). Select it with `Heatmaps_Select('InbreedingRisk')`. Per-animal
  values can't be read. A Notifications-database entry opens it; that entry's name is **open**.
- `geneticsTooltip` on zoo rows is defined in the schema but no game component renders it.
- Contraception from the UI: `ManagementAnimals_ContraceptionToggled(id, bool)` and
  `InfoPanel_Animal_Contraceptive(bool)`.

## Popups and storage (found while building Kin)

- Genealogy opens via `InfoPanel_UI_Select('genealogy')` (the info panel's animal) or the
  management footer id `'genealogy'`, which only works with exactly one non-exhibit animal
  selected. Its row DS `id` is the GUID (a **number** in JS) or `'unknown'`; the row's DOM root `id`
  is the GUID. GUIDs above 2^53 lose digits as JS numbers: Lua sends them as strings, and the page
  matches numbers as a fallback. **offline**
- Compare Mates lists adults only, sorted by `sortField` (written by Lua `_SortMates`); a row's key
  equals its `id`, `animal_<id>_<type>`. `ParentListItem_leftChildren` is 200 px with overflow
  hidden; `AnimalListButton_root` is `position: relative`; `OffspringDisplay_root` has a fixed
  height of 26.8rem. **offline**
- Storage row roots are `position: absolute` (set inline by the Repeater). The storage info panel
  shows Cancel instead of Send to Zoo when a selected row has `isMoving`. **offline**
- Game popups add `.PopupActionsModule_root.show`; fixed mod overlays (toolbars, toasts) should
  hide while it is there. **proven** in the harness.

## Moving animals (Species board)

- **Trade-centre animals are not in `animalsDataHelpers:GetAllAnimalEntities(AnimalListType_Habitat)`**
  (offline, 2026-10-16). The game reads them separately with
  `AnimalListType_HabitatInTradeCenterWithEntities` (`helpers.notificationtasks.lua`
  CheckNoStaffForDelivery). Kin's scan read only the Habitat list, so newly bought animals never
  reached the Species board or the breeding programme. `Kin._StartPark` now adds the second list
  too (Lua test: animal 7, `lt == "trade"`). In-game check pending.
- **Park "trade centre" ≠ hub Animal Storage** (offline 1.0.5, 2026-10-18; developer saw ~8 of a
  species in Storage, 3 on the Species board). The game calls every storage row "In trade centre"
  (`AnimalMarketAndStorageSchema.js` `getAnimalLocationString`: `[AnimalExchange_InTradeCentre]`
  unless `isMoving`), and the trade centre's panel has no animal list, only a capacity and an
  "open storage" button (`FacilityInfoPopUp.CreateOverviewTabTradeCentre`, `_OpenAnimalStorage`).
  In the park only the stored animals **with entities** are scannable (the enum's own name);
  the rest are GUID records: Compare Mates adds them as GUIDs (type 2) from
  `api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender` (Franchise only, adults only).
  Which stored animals keep an entity (sent there this session? awaiting delivery?) is a **guess**.
  So the board's trade column shows a subset; storage-only animals need the planetHub call.
  Since 2026-10-18 the board's pinned trade column lists them too (Franchise): `kinboardcore.js`
  `storedCards` / `boardColumns({ stored })` fill `trade.stored` (skips an animal whose guid or id
  the park scan has; relatives from `withStored`'s merged pedigree against the species' park
  animals of a compatible sex; counts and risk untouched), `kinboard.js` `storedGroup` renders them
  read-only ("N here · +M in storage", first 6 then "N more", Storage shortcut, hover relatives,
  a plain relation line; no inbreeding badge or stripe: stored animals can't breed, developer 2026-10-18).
  Asked once per species per board opening, and on Rescan. Stored young are never listed: the
  park only gets adults. **Find a habitat can't apply** from the park: it arms the hub's own Send
  to Zoo on storage rows (`storagesend.js` on the Frontend page), and `Kin.Move` needs an entity.
  Since 2026-10-18 the stored block has **Bring <species> to the trade centre** (`storagefetch.js`,
  see "From storage to the trade centre" below), which does exactly that hub step from one click.
  In-game check pending: does "N here · +M" add up to the storage screen's adults?

- **There is no batch move in the game (offline, 2026-10-16).** Every multi-select move is a Lua
  loop of single-animal calls:
  - The Management Animals Move button (`editors.park.animaldatabasetab.lua:701`) opens
    `AnimalMovementMode` with `tSelectedAnimals`.
  - `HabitatAnimalDestinationSelected` (:736) then runs `CanTransportToEntity(false, dest)` once.
    It claims boxing for every animal that doesn't need staff; if any is already claimed it moves
    none. Then it loops `AttemptRequestToTransportAnimalToTarget(e, dest, nType)`, stops at the
    first failure, and keeps the claims on success.
  - Bulk trade-centre send, Sell and Release (`RelocateAnimalsPopup`) are loops too.
  - The exe's animals API has no list-taking transport.
  - The only list hand-over is the hub's `planetHub.StorageUISetAnimalsToBeSentToZoo(tIDs, bReturn)`
    (`AnimalStorage_SendToZoo`), a queue that `SelectMode` reads in the park via
    `park:GetAndClearPendingSendToZooEntityIDs()`.
  - So a mod's "group move" is the same loop in Lua (one event from JS, one destination). Opening
    the game's movement mode remotely is not recommended: it is mouse-driven, yields, and is where
    the 1158 crash happens. Batching doesn't reduce server traffic (**guess**).

All **offline** (decompiled `editors.animal.animalmovementeditmode.lua`,
`editors.animal.relocateanimalspopup.lua`, `components.ui.animalinfopopup.lua`); Lua mock tested.
- **Valid destinations** (`AnimalMovementEditMode.UpdateValidDestinations`): every
  `habitat:GetAllCompleteHabitats()` entry where `editors:IsValidTutorialPlacement(h, false)` and
  `animals:IsValidHabitatForAnimalsGUID(h, {guids})` hold, except an aquarium whose gate is above the
  water (`habitat:IsAquarium`, `IsAquariumGateBelowWaterLevel`). Quarantines
  (`facilities:GetQuarantines()`) and exhibits (`exhibits:IsExhibitValidDestination`) are separate.
  On hover the mode also checks `staff:CanStaffDeliverAnimalToFacility(entity, h)` (reachability).
- **The move** (`HabitatAnimalDestinationSelected`): `bCan, nType = animals:CanTransportToEntity(false, h)`;
  for animals with `DoesTransportRequireStaff(e, h) == false` claim the box (`IsBoxingClaimed` /
  `ClaimBoxing`); then `AttemptRequestToTransportAnimalToTarget(e, h, nType)` (returns a bool) for
  each animal; release the claims (`ReleaseBoxing`) when the transport is refused.
- **A booked move is not a done move** (seen in game 2026-10-23, Franchise, Sable antelope): the
  request only books a keeper (`GetAnimalTransportData(e).bHasTransportJob`); the animal stays in
  its habitat list until a keeper boxes it, and keepers take the jobs in their own order. Of six
  moves booked together, two were done within minutes and three were still waiting 9 real
  minutes (about 5 game days) later. A boxed animal being carried has no position in the save
  (Helix `liveinfo`). So moves that depend on each other (a harem male in after the old one out)
  must wait for the first to finish, not for its booking: PZ2QoL Auto mode `waitForLeavingMales`.
- **Trade centre: use `animals:AttemptToSendToTradeCentre(e)`** (proven 1.0.4): what the info
  panel, radial menu, habitat gate and facility panel call, after `animals:CanSendAnimalToTradeCentre(e)`
  and capacity `park:GetNumberOfAnimalsInTradeCentre() < park:GetTradeCentreMaxCapacity()`. The game
  picks the centre. **No keeper** (seen in game by the owner, 2026-10-24, Franchise): the animal is
  boxed at once and the box disappears; the info panel's bottom button "Send animal to storage in
  Trade Center" (`InfoPanel_Animal_SendToTradeCentre_Tooltip`, `_SendToTradeCentre`) is this call.
  `RequestTransportToQuarantine(e)` books staff (the info panel's quarantine button shows
  `tTransportData.nAssignedStaffMemberEntity` / `bHasTransportJob`). PZ2QoL's "Quarantine sick
  animals first" (`tradeq:`, sick = `IsAnimalInfected` or `IsAnimalInjured`) takes that path.
  **Guess**, not seen in game: in the 2026-10-24 outbreak this queued Auto mode's Thin out sends
  (36 of 48 warthogs it had sent away were sick or incubating, and stayed in their habitats while
  the game refused other moves for them). Unknown: whether `IsAnimalInfected` is true while a
  disease is still incubating. **Pitfall (proven):** `AttemptRequestToTransportAnimalToTarget(e,
  tc, nType)` (as in `RelocateAnimalsPopup._AttemptSendToTradeCentre`) returns true for a habitat animal
  but nothing happens: no transport job, the animal stays. Used in `pz2qol.kin.lua` `Kin.Move`.
- **The Animals list's own bulk Send to Trade Centre is all-or-nothing** (1.0.5, **offline**,
  `editors.park.animaldatabasetab.lua` `GetAnimalRelocationStats` / `CanExchange`): one ticked animal
  failing `CanSendAnimalToTradeCentre` (already in the trade centre, boxed, in the vet, escaped,
  dead) sets `nCanSendToTradeCentre = 0` and greys the footer button (`exchangeButtonEnabled`) for
  the whole selection, so Select all never works once any animal waits in the trade centre. The
  button then opens `RelocateAnimalsPopup` (`g_sModeSendToTradeCentre`, `Fanfare_SetDataExchange`),
  whose send is the no-op transport above. That is why players send one animal at a time.
- **Out of the trade centre** (`FacilityInfoPopUp` trade centre tab, **offline**): Move opens the
  same `AnimalMovementMode` as for habitat animals (so `AttemptRequestToTransportAnimalToTarget`
  works from there); **Return to habitat** is `animals:RequestTransportToAssignedHabitat(e)` (the
  animal keeps its assigned habitat while it waits). Location: `animals:GetCurrentLocationType(e)`
  vs `animals.CurrentLocationType_TradeCentre`. `Kin.Move` uses Return when the target is the
  animal's own habitat, else the usual Move. The breeding programme counts trade-centre breeders
  (`lt == 'trade'`) as breeders without a group (`useTradeCentre`, default on).
- **Busy animals:** `animals:GetAnimalTransportData(e).bHasTransportJob`, `IsBoxAnimating`,
  `IsBoxingClaimed` (the info panel disables Move on these); `api.planetHub.IsPlayerAnimalMovementEnabled()`.
- `animals:GetUIAnimalListDataForIDs` location types: `animals.CurrentLocationType_Habitat`,
  `_TradeCentre`, `_VetSurgery`, `_Quarantine`, `_FreeRoaming` (escaped), `_BeingCarried`.
- Game mode in a park: `franchise:GetPlanetHubType() == franchise.PlanetHubType_FranchiseOnline`.
- `api.ui2.GetEntityName(entity)` gives a habitat's or facility's name.
- PZ2QoL Kin runs **one** move per `PZ2QoL_KinMove` exactly this way; a staged plan is sent one move
  at a time, each confirmed by the next scan (`bHasTransportJob`) before the next, and in a
  Franchise (or unknown-mode) zoo only with the player's opt-in (`allowPlansOnline`, off by default).
- Park name: `park:GetParkName()` (world API `park`). PZ2QoL keys habitat assignments by it inside
  each zoo's data, and the player store keys offline parks by it (Franchise zoos by their GUIDs;
  see lua-runtime.md "the player save").
- **Habitat entity ids are not kept across loads** (**proven** by the developer, 2026-10-16, game
  1.0.5: saved assignments landed on the wrong habitat or on ids that no longer exist, shown as
  ghost columns on the Species board). Never save an entity id (habitat or animal) for use after a
  reload. Stable across loads: animal GUIDs (lineage keys), habitat names (until renamed).
- A habitat also has a separate **habitat id**: `habitat:GetHabitatIDFromEntityID(e)` /
  `GetEntityIDFromHabitatID(n)` (**offline**; boundary panels keep it as `nLeftHabitatID`, used by
  `HabitatGateInfoPopUp` and the boundary edit mode). Whether it survives a load is a **guess**.
  PZ2QoL sends it as `hid` (snapshot `habs`: every habitat, empty ones too; destinations) and uses
  it only as a tie-break. Trace: `js_assign_hid_same` / `js_assign_hid_diff` after a reload tell.
- PZ2QoL saved assignments: `{ species, name, hid, guids (≤ 8 residents), seen }`, matched to
  today's habitats by `kinboardcore.js resolveAssignments` (residents, then name, hid as tie-break;
  the entity id counts only within the load the player clicked in) and re-keyed to today's ids
  once the zoo's data is read; unmatched entries are hidden and dropped after 3 loads. A load
  counts as a miss only when the snapshot carries the full habitat list `habs`
  (`kinboardcore.js fullHabitatList`): without it empty habitats are missing from the model and
  would age out (data loss).
- **Visiting a Franchise wildlife reserve reloads the zoo** (**proven**, trace on Y 2026-10-16
  21:12–21:29, game 1.0.5): zoo → reserve → zoo is a park end + park start each way. The reserve
  gets its own player-store key (`assign_store_franchise` + `assign_store_empty`), and the zoo
  comes back with new habitat entity ids, so with a build that keys by entity id alone every
  round trip leaves ghost habitats. The JS kin park model is dropped on `PZ2QoL_StoreReset`
  (`kin.js`, trace `js_kin_park_reset`) so a page that outlives the park never matches saved
  assignments against the previous load's ids.

## From storage to a habitat ("Find a habitat", 2026-10-16, **offline**)

- Storage's Send to Zoo does not place animals. `StorageUISetAnimalsToBeSentToZoo(ids, false)` plus a
  world transition; back in the park `SelectMode`'s Advance takes them with
  `park:GetAndClearPendingSendToZooEntityIDs()` → `(tEntityIDs, bReturnToHabitat)` and calls
  `BaseUIMode.SetNewMode("AnimalMovementMode", {tSelectedAnimals = tEntityIDs})` (exhibit animals:
  `GetAndClearPendingSendToZooExhibitAnimalGUIDs`, `bIsExhibit = true`). With `bReturnToHabitat` it
  calls `RequestTransportToAssignedHabitat` for each instead (after `CanStaffDeliverAnimalToFacility`).
  The market's Send to Zoo is `MarketUISetAnimalToBeSentToZoo(id)`, the same path.
  (`editors.select.selectmode.lua`, `startscreen.globe.animalstoragehubmode.lua`)
- The Move screen gives **one destination to the whole selection**: valid habitats need
  `IsValidHabitatForAnimalsGUID(h, allGuids)`, so a mixed-species selection usually has no habitat
  at all. Right-click (`EndPlacement`) leaves the animals where the game put them.
- `VerifyHabitatAnimal(e)`: alive and not escaped, or escaped **and boxed** (arrivals may be boxed).
- **Boxed animals** (**offline**, 1.0.5): the game's only warning is the native notification
  `AnimalBoxedOutsideOfHabitatForProlongedTime` (`helpers.notificationalerts.lua` ~50-54), after a
  long time. Readable: `animals:IsAnimalBoxed(e)`, `bBoxed` in `GetUIAnimalListDataForIDs`
  (`animaldatabasetab.lua` ~1203), `GetAnimalTransportData(e).bHasTransportJob`,
  `GetCurrentLocationType`. PZ2QoL sends `boxed` in the Kin snapshot (only when true) and
  `kinboxed.js` / `kinboxedcore.js` alert (Needs you) when an animal is boxed, has no transport
  job, is in no habitat and its `lt` is not habitat/vet/quarantine/transit (trade only with the
  setting) for `boxedAfterS` (default 10 s); buttons Locate and Find a habitat (one `PZ2QoL_SendMove`
  via `storagesend.js askFacts` + `pickHabitat`). Which `lt` a boxed animal waiting for a
  destination has is a **guess** (FreeRoaming likely); trace `js_kin_boxed_<lt>` tells.
- **Animals boxed inside their own habitat are boxed by native SOS code** (**offline**, 1.0.5,
  `docs/RESEARCH-aquarium-boxing.md`). No game Lua boxes an animal by itself; `BoxAnimal` is only
  called from player buttons. Exe strings show `AnimalSOSComponentManager`, which boxes an animal
  when `NavAgentInHabitatComponentManager::CanGetToResultArrived()` fails ("Current Situation:
  %s"), when a species is in an aquarium it doesn't use, on `SOSAnimalsForNavRebuild` (Lua calls
  it at load when `navigationworld:LoadedOldMesh()`, `worlds.darwinworld.lua` ~642), and at spawn
  with no dwelling point. Each SOS has an `i_unbox` flag, and the automatic unbox fails "on animal
  which is not on accessible land", so the animal can stay boxed with
  `DoesAnimalWantToBeLetOutOfBox` true ("Boxed for too long") until the player unboxes it. The
  Unbox button is `ClaimBoxing(e)` then `UnboxAnimal(e)` (guard: `IsAnimalUnboxableByPlayer`,
  `IsBoxWaitingForNavMeshRebuild`). `animals:SOS(e)` is a retail API (debug "SOS from here").
  The reachability check and the SOS decision are out of a mod's reach; releasing the animal
  isn't. Aquarium species use 3D underwater nav worlds, and juveniles often a smaller one than
  adults (`animals.fdb` `Navigation_Navmesh`; e.g. Sand tiger R-0.5 → R-2.5). Whether that makes
  an animal fail the check when it grows up is a **guess**.
  Debug builds trace it: `pz2qol.boxtrace.lua` (area `box`: park/hab/start/change/still/end/age/msg;
  a position trail with metres below the surface, above the floor and to the nearest lake side
  before each boxing). Test: `tests/lua/test_boxtrace.lua`.
  **Proven** on Y: (2026-10-19): aquarium turtles were boxed mid-water (7 m deep, 1-2 m off the
  floor), not at the surface. A game-made boxing shows `claimed`+`animating` for 2-4 s, then
  `claimed=false, unboxable=true`, with no `reqUnbox` ever; `wantsOut` turns true after ~2-3 min.
  Land and shore animals get `reqUnbox` and come out after 2-6 s. Park load unboxes saved-boxed
  aquarium animals. Details: `docs/RESEARCH-aquarium-boxing.md`.
  **The fix** (`pz2qol.boxrelease.lua`, `boxrelease.js`, Kin setting `releaseBoxed`, default on): from
  `SelectMode.Advance` (main mode, not the worker-thread manager tick), every 2 s, aquarium animals
  and deep swimmers that are boxed, unboxable, unclaimed, have no job, are not requested
  boxed or unboxed, and are not waiting on the navmesh, for 20 s get `ClaimBoxing` + `UnboxAnimal`,
  one at a time, 2 s apart. After 3 quick re-boxings (within 120 s of a release) the mod rests for
  600 s and shows a Needs-you alert; a release itself shows nothing (developer 2026-10-19). Tests:
  `tests/lua/test_boxrelease.lua`. **Proven** working in game on Y: (developer, 2026-10-19; then
  on real time: 30 s wait, 3 s scans).
  **All those times are game time** since 2026-10-20 (developer: real time was far too slow at
  5x): `PZ2QoL.GameClock` (`pz2qol.gameclock.lua`, see `game-data-and-events.md` "Park calendar
  and game time"). At 5x a stuck animal is out ~4-5 real s after boxing; paused, nothing runs.
  Real-time floors keep 0.5 s between scans and between releases. The trace's `release` `clock`
  LOG line names the clock source (`calendar` expected; game-time version **offline** only).
  **Stopped after a park reload** (**proven**, Y: 2026-10-20, 3.2.0 debug trace): in the first park
  of a launch it released ~20 animals; after the player left the park and loaded one again
  (`x_park_end` → `x_hud_init`) it released nothing for 40 min although turtles sat boxed,
  unclaimed and unboxable for 50-104 s (BoxTrace saw them). No `release error`, no second
  `release_patched`. Cause not pinned (no per-tick trace then): Select not the current mode, a
  fresh world-API table per call (the old code reset its waits whenever `animals` was another
  table), or a lost patch. Fix (offline, 2026-10-20): ticks from `Worlds.DarwinWorld.
  OnAdvanceWhileRunning` too (park world, every frame, any mode); a new park is the HUD's
  `PZ2QoL_ReleaseSet`, not a changed table; stands down while `Kin.bStartScreen` and, for the world
  tick, between DarwinWorld `OnDeactivate` and the next `OnActivate` (the pause menu pauses the
  world, `windows.mainhud.lua` `OnPauseMenu_Open`, so game time stops during the exit save). Trace: `release
  tick src=world|select` (first tick after each Set) and `release scan habs aquariums animals stuck
  due apiChanges clock` (after each Set, then every 30 s while any are stuck).
- **Storage arrivals are already in the trade centre** (**proven** on D:, 2026-10-18, game 1.0.5,
  Franchise): after the hub's Send to Zoo, every arrival the mod took from the Move-screen request
  read `GetCurrentLocationType == CurrentLocationType_TradeCentre` at once (trace: 10 ×
  `fetch_arrival_lt_trade`, 0 move requests), and the board showed them in the trade centre. So
  leaving the Move screen (or taking its request) leaves them waiting there, movable like any
  trade-centre animal. Hub → zoo after Send to Zoo took ~0.5 s (`js_fetch_hub_sent` 15:35:30.59 →
  `send_taken` 15:35:31.05). Pitfall when reading the alerts: `helpers.notificationalerts.lua` entries are `fAddressedAlert`
  tests (when the alert counts as dealt with), not when it fires, so
  `AnimalBoxedOutsideOfHabitatForProlongedTime`'s `IsAnimalBoxed and IsInTradeCentre` says nothing
  about where arrivals wait. PZ2QoL traces it on arrival (`fetch_arrival_lt_<lt>`). Kin.Move accepts
  boxed escaped animals as the Move screen does.

## From storage to the trade centre (2026-10-18, **offline** 1.0.5)

- **Franchise: the trade centre's capacity is the whole account's storage** (**proven** by the
  developer, 2026-10-18, game 1.0.5): a zoo's trade centre panel showed 90/250 = every stored animal
  across all zoos. The panel reads `park:GetNumberOfAnimalsInTradeCentre()` /
  `GetTradeCentreMaxCapacity()` (`FacilityInfoPopUp.CreateOverviewTabTradeCentre`), so in Franchise
  these two are the shared storage pool, not one zoo's room. Stored animals count there, yet only
  those sent to this zoo have entities the park can move (the rest are GUID records). PZ2QoL labels
  the number "storage, all zoos" in Franchise. Whether a stored animal sent to the zoo changes the
  count is **open**.

- **No park-side call moves a stored animal into the zoo.** Every `api.planetHub.*` call in the
  decompiled Lua and every exe Lua-name string with Storage / SendToZoo / TradeCentre was checked:
  the park can only read storage (`GetAdultsOfSpeciesInStorageSplitByGender`). The park has no
  storage or trading screen (the `AnimalTrading` UI mode is dead; the trade centre's "Open storage"
  is a world transition to the hub). So it always takes the hub's Send to Zoo.
- `facilities:CreateAnimalInTradeCentreFromGUID(guid, token)` exists, but the game uses it only for
  an exhibit animal moved to a habitat (`AnimalMovementEditMode.HabitatAnimalDestinationSelected`
  ~939). Calling it for storage records is not a normal game request: don't.
- **The Move screen offers the trade centre** for any selection (storage arrivals too):
  `UpdateValidDestinations` adds each `facilities:GetTradeCentres()` entry when
  `GetTradeCentreMaxCapacity() >= GetNumberOfAnimalsInTradeCentre() + #selection` (the whole
  selection at once; exhibit animals use `GetExhibitTradeCentreMaxCapacity` /
  `GetNumberOfAnimalsInExhibitTradeCentre`). Picking it calls `animals:AttemptToSendToTradeCentre(e)`
  per animal (~917-933) **without** `CanSendAnimalToTradeCentre` first (only `VerifyAnimals`: alive,
  not escaped unless boxed). The info panel / management "Send to trade centre" is stricter:
  `RelocateAnimalsPopup` `g_tSendToTradeCentrePreventers` = dead, already in trade centre, escaped,
  in vet, **boxed** (`relocateanimalspopup.lua` :34), and `Kin.Move("trade:…")` checks
  `CanSendAnimalToTradeCentre` like them. So a boxed arrival may need the Move screen's own sequence.
- So "storage → trade centre" = the hub's Send to Zoo for the selection (one game action), then in
  the park, per arrival not yet in the trade centre, the Move screen's trade-centre sequence (or the
  game's Move screen itself). Whether the hub's Send to Zoo checks trade-centre room (native
  `sendToZooAllowed`) and whether storage rows include this zoo's trade-centre animals: **open**.
  Plan: `docs/PLAN-storage-to-trade-centre.md`.
- PZ2QoL `PZ2QoL.StorageSend` wraps `Editors.Shared.BaseUIMode.SetNewMode` (SelectMode calls it as a
  module field, so the wrap is seen): only when armed by the mod's button, the first
  `AnimalMovementMode` request with ≤ N entity ids (not exhibits, no return screen) is not opened and
  the ids go to the HUD page, which moves them one at a time with `Kin.Move` (best habitat: own,
  a parent's, its species' biggest group, then any allowed and reachable; least crowded first).
  In a Franchise (or unknown) zoo only with the player's switch (off by default); otherwise the
  vanilla Move screen opens. Not yet seen in game: trace `send_taken`, `send_move_ok`.

## Stored adults as mates (Compare Mates in the park, 2026-10-18, **offline** 1.0.5)

- `CompareMatesPopup._SetParentsData`: next to `animals:GetAllAdultsOfSpeciesSplitByGender(sp)` the
  game adds `api.planetHub.GetAdultsOfSpeciesInStorageSplitByGender(sp)` → `{[1] = male GUIDs,
  [2] = female GUIDs}` **only when** `franchise:GetPlanetHubType() == PlanetHubType_FranchiseOnline`,
  as id type 2 (GUID). It is called synchronously in the popup, so a local read is likely; that it
  never contacts the server is a **guess**.
- Per row: `animals:GetMarketAnimalCompareMatesData(guid, 2)` → `sName`, `tGenes` (grades `nSize,
  nLongevity, nFertility, nImmunity` 0..1), `nGender`, `nMaturity` (`EAnimalMaturity`, 4/5/6 =
  infertile), `nAppeal`, `sRating`, `bForSale`, `sIconName`. Parents: `animals:GetParents(guid)`
  (`CompareMatesUIUtils.GetParents`), alleles `GetMarketAnimalGenes(guid, 2)`. Contraception is
  always false for type 2 (`CompareMatesUIUtils.IsUsingContraceptive`).
- PZ2QoL: `Kin.StoredAdults` (`PZ2QoL_KinStored` → chunked `PZ2QoL_KinStoredChunk`, ≤ 150 per
  species, `tStored` cache cleared at park end; trace `kin_stored_ok|none|unavailable|failed|offline`).
  The page keeps them out of `model.animals` (`kincore.js` `normalizeStored`, `withStored`: a view with
  a merged pedigree) so board, programme, Thin out, badges and alerts are unchanged; the Kin
  planner's Find a mate lists them ("Storage too", Franchise only) and Compare Mates rows of type 2
  in the park get kin badges (`kinmates.js` `storedView`). Not yet seen in game.

## Growing up (Kin alerts levels, 2026-10-18, **offline** 1.0.5)

- **Adult age** (`AnimalInfoPopUp._UpdateStudbookData`): `GetAnimalDeathAge(e) * GetAgeProps(e).nAdult`,
  in the same years as `GetAge(e)` (the studbook timeline's "adult" mark). That the juvenile stage
  ends exactly there is a **guess**; that `GetUIAnimalListDataForIDs().nAge` equals `GetAge` is a
  **guess** too (PZ2QoL sends `adultIn = adultAge - GetAge(e)`, falling back to `nAge`).
- **Group limit**: `GetSocialRequirements(sp)` → `{nMin, nMax}` against
  `habitat:GetNumberOfAdultsOfGivenSpecies(h, sp)`, shown only with the sandbox setting
  `EnableSocialGroups` (`_GetPopulationToleranceUpdateData`). PZ2QoL assumes it is on and counts
  adults from its own scan.
- **Outsiders**: `HasEnemiesInHabitat(e)` (with `EnableSocialGroups`) then `GetRejectionReason(e)` vs
  `RejectionReason_Overpopulation|Maturation|GenderRatio`; for maturation the tooltip depends on
  `GetSocialityData(e).nMaturationType` vs `MaturationType_RejectMales` (matrilineal),
  `_RejectFemales` (patrilineal), `_RejectAll` (solitary), `_RejectNone`.
- **The game has no maturity or birth alerts**: its only population notifications are
  `IsHabitatTooCrowded` / `IsExhibitOverpopulated` (`helpers.notificationalerts.lua`,
  `helpers.notificationtasks.lua`).
- PZ2QoL: the snapshot adds `adultAge`/`adultIn` (juveniles), `out` = `pop|mat|sex|yes` (adults in
  habitats), `speciesFacts[sp].social` / `.maturation` (trace `kin_social_*`, `kin_adultage_*`,
  `kin_maturation_*`); `kinlife.js` turns them into levelled notices (Needs you / Heads-up / note;
  `kinalerts.js`). Notification only. Not yet seen in game.

## Breeding-programme facts (2026-10-15, all **offline**: decompiled Lua, UI, exe strings)

- **The medal (none/bronze/silver/gold) is a genetics rating that the native code calls the "appeal
  state"; it does not raise appeal.** The info panel's `geneticsRank` =
  `animals:GetAppealStateForInfoPopUpUI(e)` (variants: `GetAppealStateForTradingUI`,
  `GetAppealStateFromGUID`, `GetAppealStateFromGUIDFamilyTree`,
  `exhibits:GetAnimalUIDAppealStateForInfoPopUp`); the park list data
  (`GetUIAnimalListDataForIDs` / `GetUIAnimalListData`) carries it as **`sAppeal`** (the Animals
  list's Rating column, `geneticRatings = {none=1, bronze=2, silver=3, gold=4}` in
  `editors.park.animaldatabasetab.lua`) next to `nAppeal`. **offline** 1.0.5.
  - The game's own text (Loc, 1.0.5): "The genetic rating indicates the overall quality of all genes
    of this animal compared to the general population" (`AnimalExchange_GeneticRating`); Gold =
    "Outstanding genetics", Silver "Above average", Bronze "Average", Unranked "Below average"
    (`InfoPanel_Animal_GeneticsRank_*_Desc`). Appeal comes from species, welfare (low welfare up to
    -50%), marketing and guest views (`HelpNode_AnimalAppeal_*`, `InfoPanel_Animal_Appeal_Tooltip`);
    genes are not listed.
  - Market data agrees (**proven**, 116 rows, Y: trace 2026-10-18): within a species appeal is the
    same for every medal (grey wolf Unranked, Bronze and Gold all ~4,000; lower only from
    welfare/views), while the medal follows the mean gene score: Unranked up to 65, Bronze 67-71,
    Silver 73, Gold 73-85 (PZ2QoL `geneScore`, rounded).
  - So Gold is bred for through the genes (one strand per gene from each parent), which the
    breeding programme's mean-genes objective already does. The thresholds are native; whether
    they are the same for every species and how the genes are weighted: **open** (the 73 overlap
    above may be rounding, weighting or a juvenile).
  - Whether appeal restarts low when an animal arrives in a new zoo ("on display for a while before
    reaching maximum appeal"): **guess** yes.
  - The market's `ratings` is the same value (see `game-data-and-events.md`, Genetics medal).
- **Appeal can't be bred for** (developer agreed 2026-10-18): it is a species value lowered by the
  animal's current welfare and time on view, so a listing's appeal says how the animal is kept now,
  not what it is. Breed (and buy, within a species) on genes. A "breed for Gold" goal was tried and
  dropped the same day: the medal follows the mean genes the programme already maximises.
- Gene grades: `GetGeneticGrades(e)` -> `{nSize, nLongevity, nFertility, nImmunity}` 0..1;
  fertility and immunity are out of 6 loci, size and longevity out of 12 (Compare Mates divides
  by these). `geneticDiversity` is a Release-to-Wild group metric only.
- Conception chance: `animals:CalculateProbabilityOfBreedingEvent(welfareMother, welfareFather,
  fertMother*6, fertFather*6, GetAnimalSpeciesFertility(sp), GetMatingResearchBonus(sp))` -> 0..1,
  a pure function (best case welfare 1). Whether it is per breeding event or per season is not
  known; the saves give 0.48 litters per eligible dog pair-summer ("Breeding measured" below).
- Social: `GetSocialRequirements(sp)` -> `{nMin, nMax}` adults; `GetSocialityData(e)` -> members
  `{nID, nGender, nAlpha, nType}` + `nMaturationType` (`MaturationType_RejectMales|RejectFemales|
  RejectAll|RejectNone`); outsiders: `GetIntegrationProgress(e)`, `GetRejectionReason(e)`
  (`RejectionReason_Overpopulation|Maturation|GenderRatio`). `GetMateData(e).bIsBeta` (betas
  don't mate), `.bIsMonogamous`; `GetMatingMonogamyIcon(a, b, 0)` -> "ring" (mates), "IconLock"
  (bonded elsewhere). Exe-only, signatures unknown: `GetMonogamyRule`, `GetAlphaRule`,
  `DoesSpeciesFormPacks`; enums `Monogamy|Polygyny|Polyandre|Polygyandry`,
  `AlphaMale|AlphaFemale|AlphaPair|AlphaNone`. Zoopedia datastore (JS, after it is populated):
  `['Zoopedia','Animals','Animal_<id>','Social'|'Habitat']` with group counts, matingSystem and
  `maxMale` / `maxFemale`.
- Space: required `animals:GetSpaceRequirementsInHabitatForSpecies(h, sp)` -> `{nLandArea,
  nWaterArea, nClimbArea, nDeepSwimArea, nFlyArea}` (for the current population); available
  `habitat:GetHabitatSpeciesOverallNavAreaData(h, sp)` -> `bCalculating, {...}` (wait while
  calculating). No Lua call gives a per-animal figure, but the data does: see "Habitat planning
  data" below. `habitat:GetHabitatSpeciesSuitability(h, sp)` has `Space`,
  `SocialGroup`...; `habitat:IsHabitatTooCrowded(h)`.
- **Moving has no stress stat.** Costs of a move are outsider integration (or rejection) when
  joining a group, and mourning when a bonded mate is left (`GetCurrentMournTimeForUI(e)`).
  Pregnancy does not block a move (see "Pregnant animals" below).
- Breeding timing: `GetSpeciesBreedingSeasons(sp)` (four booleans, indexed by
  `TimeOfMonth:Season() + 1`: `game-data-and-events.md`, Park calendar), `GetSpeciesFertilityBounds(sp)`
  -> `nMaturityAge, nInfertilityAge` years (>900 = never), `GetMatingWarnings(e, 0)` ->
  `{tLabelsArray, bMatingBlocked, bInfertile}` (Interbirth is a per-animal flag only).
  `IsInfertile` is probably also true under contraception: sterile = infertile and not contracepted.
- **Fertility over a life** (2026-10-16, **offline**): `IsInfertile(e)` (and `bIsInfertile` in the
  list data) is true for juveniles and for adults not yet at the maturity age as well as for old
  animals, so "infertile" alone does not mean "too old". `GetAgeStatus(e)` only has `Juvenile` /
  `Adult`; the **elderly** stage is `GetAgeQuarterForUI(e)` = 3 (0 child, 1 youngAdult, 2 adult,
  3 elderly: `AnimalUtils.GetHabitatAnimalAgeCategoryForUI`, `tAgeCategories`). Lifespan:
  `GetSpeciesLongevity(sp)` -> `min, max` years. The game's own release screen rates fertile time
  left as `1 - (age - maturity) / (infertility - maturity)` (infertility > 900 -> longevity max;
  `RelocateAnimalsPopup._GetHabitatAnimalReleaseRatings`). PZ2QoL: `fertilityOf()` in `kincore.js`
  (states juvenile / young / fertile / ending / old / sterile, years left), snapshot fields `ageQ`
  and `speciesFacts` (`pz2qol.kin.lua` `_SpeciesFacts`, cached per species).
- Mixing: `animals:DoAllSpeciesCohabit({[sp]=n})`; skip exhibit species (`exhibits:IsExhibitSpecies`)
  and boids (`animals:IsSpeciesABoid`).

## Habitat planning data (2026-10-19, **offline** 1.0.5; study `docs/RESEARCH-habitat-planner.md`)

- **Cohabitation** (`animals.fdb`, `shoalfish.fdb`): species share a habitat when they share any
  `COHABITATION_<Group>` tag in `Animal_Tags` (21 groups, checked pair by pair), or when
  `Social_TrophicOverrides(AnimalType, AnimalEncountered, Relationship)` has a row (335 rows, all
  `Cohabitation`, one-way predator → prey, no reverse rows). There is no deny list. 623 of 5,565
  pairs are compatible (85 habitat + 21 shoal species). 30 habitat species have no tag (solitary:
  Galapagos tortoise, hippo, big cats, bears, crocodilians). That this union is the game's rule is
  a **guess**; the game's own check is `animals:DoAllSpeciesCohabit({[sp]=n})`, which takes no habitat.
- **Predators:** `Social_TrophicMatrix(TrophicType Predator|Prey|Invulnerable, Adult/Juvenile/
  FormationTrophicLevel)`; shoals `Interaction_TrophicLevels`. The rule combining them is native.
  `shoalfish.Interaction_InterspeciesCompatibility` has 0 rows. The predation and interspecies
  fight alerts (`HabitatPredationAlert`, `HabitatFightingInterspeciesAlert`) fire after the event.
- **Space:** `Requirements_HabitatSpace` gives min + per-additional for land, aquatic, climb, deep
  swim, flight, plus shelter per animal (Hawksbill turtle deep swim 100 + 25, zebra land 460 + 140).
  Need = `Min + Per × (n − 1)` is a **guess**. Whether species' needs add up in a shared habitat is
  open. The game's prepared statement `Animals/GetAnimalSpaceRequirements` (ps_c0
  animals.pscollection) selects the whole table; PZ2QoL reads it with the group limits
  (`Kin._SpeciesDb` `tSpace`, sent as `info.space` = `{ land|water|deepSwim|climb|fly: { base, per } }`,
  only types with a per-animal part). Shoals: `shoalfish.Requirements_Space(MinDeepWater, AdditionalDeepWater)`, `Requirements_ShoalSize`.
- **Hard filters:** `Requirements_ValidEnclosureTypes(Habitat, ClimbProof, Roofed, Aquarium)`
  (16 aquarium-only species, none allows both); `Requirements_Salinity` (check it separately: the
  overrides pair saltwater species with freshwater fish), game check `animals:IsSalinitySuitable(sp,
  park:GetSalinity(h))` (`park.Salinity_Freshwater|Brackish|Saltwater`). **The Move screen does not
  refuse wrong water**: `animalmovementeditmode` keeps the aquarium valid and only sets the warning
  `[RelocatingToBadSalinity_Description]`, so `IsValidHabitatForAnimalsGUID` passes sharks into a
  freshwater tank (Nexus report 2026-10-20, Find a habitat). PZ2QoL's `Kin._HabitatOk` checks
  salinity itself (species via `animals:GetSpeciesFromGUID`) and refuses it. **offline**. Environment: `Requirements_Environment` (temperature, plant cover;
  `animals:GetTemperatureRequirements(sp)`, `habitat:GetTemperatureRange(h)`), `Requirements_Terrain`,
  `Requirements_Biomes`. Barriers: `c0zoopedia.fdb` `BarrierRequirements` (no Lua call).
- **Unlocks:** `Requirements_Accreditation(CareerTier, OnlineFranchiseTier)`,
  `Animal_Definition.ContentPack`; at runtime Zoopedia `isLocked` / `isDlcLocked`,
  `animals:OwnRequiredDLCForSpecies(sp)`, `park:GetCurrentAccreditationTier()`. What `isLocked`
  means in Franchise is open.
- **The game's own answers:**
  - Zoopedia `['Zoopedia','Animals','Animal_<id>','CompatibleSpecies','species_<x>']` →
    `{id, label, isFloursihingRelationship (sic), isLocked, thumbnail}` lists the compatible species
    without a habitat.
  - `zoopediaui2:SetAnimalNumbers(n)` + `UpdateDataStore_RequirementUnits()` refill
    `...'Habitat'.Requirements[]` for N planned adults (`editors.animal.zoopediauimode.lua`).
  - The habitat **pinning modal** (`['pinnedAnimals']`, `habitatgateinfopopup.lua` ~3624) plans one
    species against one real habitat: `isCompatible`, `plannedPopulation`, `recommendedPopulation`,
    `requirements[]`. `SetHabitatSpeciesPinnedStatus` writes habitat state.
  - Habitat areas: `habitat:GetHabitatSpeciesTerrainData(h)` → `bCalculating, {nLandArea,
    nClimbArea, nFlyArea, nWaterArea, nWaterDepth, nPerimeterArea}`.
  - Species list: `api.database.GetPreparedStatementInstance("Animals","GetReadyAnimals")`
    (`ShoalFish`/`GetShoalSpecies`).
- **Terrain tags are hierarchical, but `Requirements_Terrain.ParentTagName` is always null**: the
  parents are in `Requirements_Terrain_DEF(TerrainName, ParentName)` (`Sand_Fine` -> `Sand`,
  `Grass_Short` -> `Grass`, `Wetland_Sediment` -> `Soil`). Roll children up through the DEF table or
  minimum shares get double counted. **offline**
- **Used by** the Mixed Habitat Planner web app (`apps/habitat-planner/`, 2026-10-19; README there):
  `tools/fetch_data.py --game <PZ2 folder>` unpacks `Content0\Main.ovl` (`--type .fdb`) and the English
  `Loc.ovl` with cobra-tools (~50 s) and `tools/extract.py` writes `public/data/species.json` (git-ignored:
  Frontier's data); `public/core.js` holds the rules (tests: `tests/habplanner.test.mjs`, synthetic
  fixture); `npm start` serves it on `http://localhost:5178`.

## Pregnant animals (2026-10-18, game 1.0.5)

- **The game lets a pregnant animal be moved** (**offline**): `RelocateAnimalsPopup`
  `g_tMovePreventers = {bContainsDead, bEscaped}` and `g_tSendToTradeCentrePreventers` (dead, in
  the trade centre, escaped, at the vet, boxed) have no pregnancy entry; `AnimalMovementEditMode`
  has no pregnancy check. Selling and release do list `bPregnant` (`g_tSellPreventers`,
  `g_tReleasePreventers`). Whether moving her harms the pregnancy is unknown (**guess**: no).
- **Contraception can be set during a pregnancy** (**offline**): the info panel sends
  `canHaveContraceptives = true` for every animal (`AnimalInfoPopUp` ~3475) and
  `_ToggleHasContraceptives` just calls `SetUsingContraceptive(e, not IsUsingContraceptive(e))`;
  the Animals list (`AnimalDatabaseTab.ContraceptAnimal`) and Compare Mates do the same, none
  checks `IsPregnant`. Whether it touches the current pregnancy is native: **guess** that it only
  stops the next conception (PZ2QoL words its advice "after birth").
- Pregnancy fields: park `bPregnant` (`GetUIAnimalListDataForIDs`) → Kin snapshot `preg`
  (`pz2qol.kin.lua`); info panel also `IsExpectingOffspring(e)`; storage rows `isPregnant`.
- **PZ2QoL** (developer, 2026-10-18: pregnant animals can't be sold and must give birth first):
  - plans never move one: `kinboardcore.js` `isPinned(a)` (= `a.preg`); the breeding programme
    pins pregnant breeders to their place (`kinprogramme.js` `ctx.pinned`: only target home,
    `canGo` home only, `evaluate` refuses a change, never a mover in `reassign` / `reassignScarce`
    or ruin-and-recreate), so she still counts in her group and can anchor it; `suggestPlan`
    never picks her; Thin out never sends her, not even by the player's click (`kincull.js`).
  - the player may still move her by hand: a drag or "Move N here" sets `byPlayer` on the plan
    move (`setMove(..., { byPlayer })`) and shows a warning; `kinmoves.js runPlan` skips a pregnant
    move without `byPlayer` ("skipped: pregnant", trace `js_kin_plan_skip_pregnant`).
  - contraception advice (`kinprogramme.js` `contraceptionAdvice`, `CONTRA_ADVICE`; in the
    programme result as `contraception`, shown under each habitat with a one-click
    Contraception button, `setContraception(id, true)`, one at a time): for each pregnant female
    in a habitat, not contracepted, first match: (1) no male (unisex: partner) there now or after
    the plan that breeds now or matures within 2 years (unknown maturity counts as a mate);
    (2) every such mate is related to her (game rule or close kin); (3) her gene score (mean of
    her gene grades ×100) is ≥ 10 below the median of the other breeding females there after the
    plan (≥ 2 of them with gene data); (4) more breeding females there than its fertile males can
    take under the make-up (`partnersPer(rule).male`, 1:1, 1:3…) and she has the lowest gene
    score (≥ 1 other with data). No gene data for her: no gene advice. Never applied by itself.

## Breeding measured (2026-10-29: conception, the wait between litters, seasons)

Source: 34 save copies of the developer's Cradle #2 (park years 8–49), 55 wild dog litters (182
pups), 89 spotted hyena litters (166 cubs); births dated by animal ID (UUIDv7) and the save's
`ParkTime` (`game-data-and-events.md`, Park calendar). Why it matters: every simulator before it let a
pair litter every summer at (fM+fF)/12, so their gains were too high.

- **Conception** (**proven** in the saves): an eligible wild dog leader pair (adult, not elderly,
  past the wait) litters in **0.48** of summers (14 of 29, CI 0.31–0.66); (fM+fF)/12 predicted 0.735
  (p = 0.002). No Fertility effect visible in grades 1–6 (slope −0.18 per sixth, CI −0.65 to +0.27;
  F1 × F6 and F2 × F3 pairs bred). Spotted hyena: a leader female past her wait conceives at 2.1 a
  year (CI 1.3–3.3; 0.41 a quarter), no Fertility effect, births in all four seasons. **Guess**: the
  game's table (`CalculateProbabilityOfBreedingEvent`, PZ2QoL `info.conception`) has a Fertility
  effect, and the rate is about 6.5 × FertilityValue a year (dog : hyena 2.6 : 2.1 = 0.4 : 0.3).
  Used in: the simulators and forecasts (scratch, not repo).
- **The wait between litters counts from the birth to the next conception** (**proven**: hyena
  minimum birth gap 1.27 y = InterBirthYears 0.95 + gestation 0.30; dogs consistent). A dog mother
  never litters two summers running (16 of 16 gaps 1.85 y or more), and a leader female that
  littered blocks her pack the next summer (7 of 7, p ≈ 0.01; 5 had free adult females): only the
  leader female breeds. Consequence: a stable dog pair litters at most 0.48 / 1.48 = **0.32 a
  pack-year**. Used in: `kinautocore.js` `fertilityAgesOf` (the mother's wait), `seasonHold`,
  `stageRestructures`.
- **Wild dog season** (**proven**: saves, `animals.fdb` and game Lua agree): summer = season index 1
  (0-based), park months 4–6, year fraction 0.25–0.50; all 55 litters conceived inside it, births at
  0.48–0.72; conceptions spread over the whole window. Used in: `breedingWindow`, `seasonHold`.
- **Litter sizes** (**proven**, not rejected on small samples): uniform 1–6 (dogs) and 1–3
  (hyenas); no Fertility effect. Pup loss before maturity is small (at most 4 of 182 dog pups, 0 of
  166 cubs; storage hides young moved out).
- **A new leader pair breeds in the first season after the change** (6 dated cases, 0.34–0.65 park
  years after it; **proven** in the saves). Males also switched to another leader female in the same
  pack while their blocked mate stayed: the bond did not stop it.
- **Mourning**: the mate left behind lost no summer in the one dated case; whether the mate that
  moves mourns: **open** (one weak case for). PZ2QoL assumes both may (`mourner: 'both'`).
- **The breeding-season table** (**offline**, 1.0.5): `animals.fdb`
  `BehaviourParameters_BreedingSeasons (AnimalType, BreedsInSpring, BreedsInSummer, BreedsInAutumn,
  BreedsInWinter)`, `ENUM_Season` A (Spring) 0 … D (Winter) 3; the game reads it through
  `GetSpeciesBreedingSeasons` (shape and index: `game-data-and-events.md`, Park calendar). 85
  species: all year 31 (spotted hyena, lions, leopards, meerkats, Plains zebra among them), summer
  only 20, spring only 19, autumn only 7, winter only 3, two seasons 5. Seasonal species with leader
  rules:

  | Kind | Summer | Spring | Autumn | Winter |
  |---|---|---|---|---|
  | Packs | African wild dog | Grey wolf | Golden lion tamarin (and winter) | Eurasian beaver |
  | Harems | Sable, ostrich, giant grouper | Bactrian camel, saltwater crocodile, Galápagos tortoise, Przewalski's horse, black and blue wildebeest | Nyala, European bison, wild boar, red deer | Gharial |
- **Prepared statements** (**offline**, `animals.pscollection`): `Animals/GetBreedingSeasons` (the
  table above); `Animals/GetFertilityData` (AnimalType, FertilityValue, ElderlyAge,
  InfertileWhenElderly, GestationYears, InterBirthYears, MinLitterSize, MaxLitterSize);
  `Animals/GetFertilityDataForZoopedia`. InterBirthYears ranges 0.25–9: African wild dog 1.0, grey
  wolf 0.81, Eurasian beaver 0.71, golden lion tamarin 0.64, warthog 0.58, sable 0.29, Plains zebra
  0.917, spotted hyena 0.95, lion 2.7, elephants 8–9. PZ2QoL `Kin._SpeciesDb` reads it
  (`SpeciesInfo.interBirthYears`).
- **Wild dog ages** (**offline**, `Lifecycle_LongevityData`): SexualMaturityAge 1.5, AdultPrimeAge 4,
  AdultOldAge 8, ElderlyAge 10, InfertileWhenElderly 1.
- **Spotted hyena** (**offline**, `animals.fdb` 1.0.5): `Social_MatingRules` 1 / 0 / 0 / 1, mourning
  0; `Social_LeadershipRules` female only, PromoteEldestPeacefully 1; `Requirements_GroupComposition`
  2–3, MaxMixed 2 / 2, MaxBachelor 3 / 3 (dog: 2–27, 26 / 26, 27 / 27); space 940 m² + 180; longevity
  12–20, mature 3, elderly and infertile 12; FertilityValue 0.3, gestation 0.3, litters 1–3, all
  seasons; `Social_Sociality` Matrilineal; females fight. Males sired with two females within a year 9
  times (not monogamous in practice). **Open**: when a hyena counts as adult (`juv` at 2–3 years). In
  the simulator, with adults from 2, Auto mode sent young adults away before maturity and lost the
  herd; if so in game, `AUTO_LIMITS.growUpYears` needs a per-species gap.

## Group make-up: males per female (2026-10-17)

- **The game's own composition data** (**offline**, decompiled 1.0.5 Lua): the world API
  `wildterritory` (in zoo parks too: `AnimalMovementEditMode` holds it) has
  `GetTerritorySocialGroupsForSpecies(sSpecies)` → array of `{ nSocialGroupType, sNameSymbol, nMale,
  nFemale }` (`editors.wildterritory.releasegroupstoragemode.lua`, `events.eventactioncreatereleasegroup.lua`).
  Type values are fields on that API: `SocialGroupType_MixedGroup|MixedGroupLarge|BreedingPartners|
  MaleBachelor|FemaleBachelor|MaleSolitary|FemaleSolitary`; `sNameSymbol` is the same name. These are
  the wild release groups; that they match zoo habitat groups is a **guess**. **Proven (Y:,
  Franchise zoo, 2026-10-17 15:48):** the call answers in a zoo park (`kin_groups_found`), but for
  the species the developer opened no group had both sexes (a solitary species: male alone /
  female alone is the likely shape). The board then said the mating rule was unknown, **but that
  was not shown**: until 2026-10-17 evening the note appeared for every make-up of source `none`,
  which included a rule read as Polygyandry (`mixed`), and `matingRaw` was sent even for a rule
  that matched. No log on the PC holds the value (trace marks are fixed names; the game writes no
  log; the mod stores no species facts). The raw value is still unseen.
- **The mating rule's values** (**offline**): `GetMonogamyRule` is exe-only (no game Lua calls it);
  enum fields on the animals API, bare names (exe strings, beside `AlphaMale|AlphaFemale|AlphaPair|
  AlphaNone`): `Monogamy`, `Polygyny`, `Polyandre` (sic), `Polygyandry`. Numbers unknown.
  `animals.fdb` holds the source data (Python `sqlite3` reads it):
  - `Social_MatingRules (AnimalType, MaleHasSingleMate, FemaleHasSingleMate, OnlyLeaderMaleCanMate,
    OnlyLeaderFemaleCanMate, MourningSeasons)`. That the rule is built from the two SingleMate flags
    (1/1 Monogamy, 0/1 Polygyny, 1/0 Polyandre, 0/0 Polygyandry) is a **guess** that fits the names
    and the Meerkat (1/0, the only polyandrous species).
  - `Lifecycle_FertilityData.MatingType` (the Zoopedia's `[Zoopedia_MatingType_%s]`): Monogamous 21,
    Polygynous 32, Polyandrous 1, **Promiscuous 31** of 85 habitat species. Promiscuous species are
    all 0/0 (Polygyandry), e.g. tigers, bears, snow leopard, red/giant panda, lynx, sharks, rays,
    komodo; 12 of them are `Solitary`. Many Polygynous species are 0/0 too (giraffes, elephants,
    deer, rhino): their harem comes from `OnlyLeaderMaleCanMate` (23+ species), not the rule.
  - `Social_Sociality.MaturationType`: Gregarious 0, Matrilineal 1, Patrilineal 2, Solitary 3
    (`Social_Sociality_DEF`). `ENUM_Gender`: Male 0, Female 1, Flock 2.
  - `Requirements_GroupComposition (MinPopulation, MaxPopulation, MaxBachelorMale/Female,
    MaxMixedMale/Female)`: the game's per-sex limits (likely the Zoopedia's max per sex), e.g. tiger
    1/1 (max 2), lynx 1/2, lion 1/29, meerkat 20/20. No Lua call returns them (`kin_sexmax_none`).
  - `GetAlphaRule` (`AlphaMale|AlphaFemale|AlphaPair|AlphaNone`) may be the OnlyLeader flags or
    `Social_LeadershipRules` (who leads, by gender); the two disagree (elephants: both lead, only
    the male leader mates), so it is not used.
- **Right make-up** (PZ2QoL, 2026-10-17): Polygyandry (`mixed`) is a known rule, source `mating`,
  mixed groups (each female her best unrelated male); room per habitat from `GetSocialRequirements`
  `nMax` (tiger 2, so in effect one pair). A solitary species (all groups one sex: `rule.solitary`)
  keeps its mating rule's make-up (monogamy 1:1, polygyny 1:*). Only no readable rule and no
  two-sex group gives source `none` and the note (`kinprogramme.js unknownMakeupText`, which
  names the raw rule and the groups). Unisex species: make-up does not matter (both sides).
- **Trace** (`Kin._MatingSystem`): `kin_mating_monogamy|polygyny|polyandry|mixed`, `kin_mating_bonds`
  (read from a bonded mate), `kin_mating_none` (no rule), or `kin_mating_unknown` then
  `kin_mating_raw` + `chr_*` digits (`Core:MarkNumber`; `kin_mating_raw_<type>` for a non-number),
  then for each of Monogamy, Polygyny, Polyandre, Polyandry, Polygyandry `kin_mating_enum` + digits
  or `kin_mating_enum_missing`. `matingRaw` is sent only for a rule not understood; text rules
  match `polygyandr|polygynandr|promiscu` (mixed), `polyandr`, `polygyn`, `monogam`.
- **"Max per sex" exists but no Lua call is known**: the Zoopedia habitat panel and the habitat
  pinning modal show `maxMale` / `maxFemale` (`[AnimalPinning_MaxPerSex]`; Zoopedia `Habitat` context,
  pinning `recommendedPopulation` with `countMale|countFemale|countMixed`), filled by the exe (no game
  Lua sets them). The exe also has `GetSpeciesSocialityData`, `GetMatingRules`, `GetAnimalMatingData`,
  `GetSocialBehaviourData` (signatures unknown), and the strings `InfoPanel_Animal_Tooltip_SocialGroup_
  TooManyMales|TooManyFemales` and `Zoopedia_MaleFemaleRatio_`, so the game has its own per-sex limit.
  PZ2QoL probes `GetSocialRequirements(sp)` and `GetSpeciesSocialityData(sp)` (**guess** signature) for
  number fields named max+male/female (one level deep): trace `kin_sexmax_found` / `kin_sexmax_none`.
  **Proven 2026-10-17 (Y:): `kin_sexmax_none`** — neither table carries such a field. Since
  2026-10-22 the probe skips `bachelor` names and ranks `mixed` names first (smaller value on a tie).
- **The game's animal database answers it** (**offline**, 1.0.5, 2026-10-22; not yet seen in game):
  `Content0\Main.ovl` `animals.pscollection` binds prepared statements on the named database
  `"Animals"`, among them `GetDesiredPopulationSizes` (`SELECT AnimalType, MinPopulation,
  MaxPopulation, MaxBachelorMale, MaxBachelorFemale, MaxMixedMale, MaxMixedFemale,
  WelfareScalingStep FROM Requirements_GroupComposition`) and `GetMatingRules` (`AnimalType,
  MaleHasSingleMate, FemaleHasSingleMate, OnlyLeaderMaleCanMate, OnlyLeaderFemaleCanMate,
  MourningSeasons`). Also `GetSpeciesSocialityData` there is a database statement (GroupNameLoc,
  MaturationType), not the per-sex limits. The game's Lua runs such statements as
  `inst = api.database.GetPreparedStatementInstance("Animals", name)`, `api.database.BindComplete(inst)`,
  `api.database.Step(inst)`, `api.database.GetAllResults(inst, false)` → rows as arrays in SELECT order
  (`releasegroupstoragemode.lua` `GetReadyAnimals`). `pz2qol.kin.lua` `Kin._SpeciesDb` reads both once
  per session (marks `kin_db_found` / `kin_db_none`, `kin_sexmax_db`); `Kin.SpeciesInfo` then sends
  `sexMax` = the mixed-group limits, `sexMaxFrom: 'db'`, `leaderMale`, `leaderFemale`. Plains zebra:
  MaxPopulation 6, MaxMixedMale 1 / Female 5, MaxBachelorMale 6, OnlyLeaderMaleCanMate 1 (a harem).
  Extract the statements with `ovl_tool_cmd.py extract <ovl> -o <dir> --type .pscollection`.
  **Cause found** (2026-10-22, the programme's note in game): `_SpeciesDb` called a bare `next`,
  which is nil in a game module ("attempt to call a nil value (global 'next')"), so every read
  failed and the make-up fell back to the social groups (springbok 1 ♂ : 2 ♀, two males with four
  females). Fixed with `local next = global.next` (lua-runtime.md). Earlier guesses, kept as they
  are harmless: `_SpeciesDb` no
  longer requires `api.database` to be a table (it may be userdata), reads `GetAllResults` with
  `pairs`, falls back to row by row (`IsReadyForResult`, `GetResultColumn(inst, c)` from column 1,
  `Step`, as `components.challengemanager.lua` reads `GetChallengeCoolDownTimers`), and keeps
  `Kin.sDbStatus`. `SpeciesInfo` sends `dbStatus` (the reason, or `no row for <species>`) when the
  species has no database row; `kinprogramme.js` `makeupDbNote` shows it under the programme's
  settings (board and Breeding window).
- `kinprogramme.js` `groupRule`: `leaderMale` (not monogamy or polyandry) gives a harem (1:*) before
  the per-sex limits, which still cap the males; a game limit of one male sets `rule.oneMale`, and
  Thin out then sends a second adult male away from a habitat with an adult female even with room
  (`kincull.js`; a bachelor group is left alone). `leaderFemale` (not monogamy or polygyny; meerkat,
  spotted hyena) gives one breeding female per habitat (*:1).
- **Old leaders block a group** (2026-10-27, a developer report: no female in Wild Dog 01 could
  breed). African wild dog (`Dog_AfricanWild`): `Social_MatingRules` MaleHasSingleMate 1,
  FemaleHasSingleMate 1, OnlyLeaderMaleCanMate 1, OnlyLeaderFemaleCanMate 1, MourningSeasons 4;
  `Social_LeadershipRules` both sexes FightsForLeader 0, PromoteEldestPeacefully 1; maturity 1.5,
  ElderlyAge 10, InfertileWhenElderly 1, litter 1-6, breeds in summer only; group 2-27. So the
  pack's leader male and leader female (the eldest there when the role fell empty) are its only
  breeders: an elderly (infertile) leader stops the pack. In the save, packs 01, 03 and 04 were
  led by dogs of 10-12 years. The programme ignored the leader rules for a monogamous species
  until 2026-10-28 (packs, below), and Thin out sends the old away only from a habitat over its
  room.
  PZ2QoL: `kinautocore.js` `leaderBlockers` (before the programme, Auto mode only).
  PromoteEldestPeacefully reads as "when the leader leaves", not "the eldest takes over at once"
  (meerkats, 2026-10-24).
- **Packs: only the leader pair breeds** (2026-10-28, a developer report: Cradle #2's wild dog herd
  stayed at a 69% gene average, strong dogs aged out as pack members, elderly ones filled the trade
  centre). Both leader flags in `Social_MatingRules`: `Beaver_Eurasian`, `Dog_AfricanWild`,
  `Gibbon_Siamang`, `Monkey_GoldenLionTamarin`, `Otter_AsianSmallClawed`, `Wolf_Grey`; all with
  both SingleMate flags, `Social_LeadershipRules` both sexes FightsForLeader 0,
  PromoteEldestPeacefully 1. Wild dog: `Requirements_HabitatSpace` 930 m² + 100 per extra,
  `Lifecycle_FertilityData` FertilityValue 0.4, gestation 0.21 y, InterBirthYears 1.0, litters of
  1-6. The wait counts from the birth, so a mother skips the summer after a litter (**proven** in the
  saves, 2026-10-29: "Breeding measured" below), not one litter a year as read before.
  - **Proven 2026-10-28 (Cradle #2's wild dogs: the developer's in-game alphas at 16:34 and
    19:30, a few seasons apart, with Auto mode's move history and the young's parents):**
    - A leader (`bAlpha`) keeps leading while it stays, whoever joins: Wild Dog 03's Mosi (3.1)
      and Chibeka (6.8) still led after Rafiki (7.7), Mapalo (7.7) and the former leaders Tariro
      and Thembile joined; Wild Dog 04's Tariro had kept leading when Runako (8.6) and Matondo
      (8.4) joined.
    - Leadership does not move with an animal: Tariro and Thembile led Wild Dog 04, not 03.
    - An empty role goes to the eldest adult of that sex there: Wild Dog 02's Gyasi (4.6) over
      Masamba (4.4) and two of 1.8 that had stayed; Wild Dog 04's Ojore (1.6, adult at 1.5) and
      Asha once the older dogs had gone.
    - Not at once, but within days: at 16:34 Wild Dog 03 showed no male leader, yet its six pups,
      0.0 years old at 19:30 (gestation 0.21 y; 0.23 y had passed), are Mosi's.
    - Auto mode's first runs on the pack build got the leaders they planned in all four packs.
    - Unexplained: at 16:34 Morowa (4.1) led Wild Dog 01 over females of 7-9. Most of them came
      in that day's 15:35 run; when she took over is not known.
    Ages come to 0.1 year, so littermates tie; plans count the worse of the pairs they could make.
  - `bAlpha` was sent by Lua (`alpha`) but dropped by `kincore.js` `normalizeSnapshot` until
    2026-10-28, so Thin out's alpha bonus never applied. `plannedSnapshot` clears it on a moved
    animal (a newcomer).
  - PZ2QoL: `groupRule` `rule.pack` (source `leaders`, 1:1, ahead of the per-sex limits; the
    player's make-up wins). `kinprogramme.js`: `packLeaders` (per sex: a staying alpha, else the
    eldest; ties all count), `breedingPairs` (the leader pair, the worst over ties), no related
    pairs but the leaders', no family-line bonus, no spares (non-breeders stay as members),
    `installLeaders` / `packKick` (a pair made leaders with the ones that would lead instead moved
    out in one step), `packLeaveCost` 0.03 (the trade centre costs more than another pack) and
    `packKeepYears` 1.5 (under it the other way round). `kincull.js`: the core is the leaders
    (`packLeaderOf`), relatives count 0, `retireYears` 1.5 (a non-leader goes while it can still
    be traded, best genes too). `kinautocore.js` `waitForNewLeaders`: a leader moved out waits
    (wait kind `leader`, `at`, `arrive`) until the run's newcomers of its sex have arrived and the
    others of its sex leaving have gone; `waitsReady` drops it when a newcomer did not arrive.
  - Simulation (2026-10-28, 15 years from the 14:33 save's 31 dogs, three seeds; only the leader
    pair breeds, the eldest present is promoted, keepers deliver a run's moves in random order):
    herd average 69% to 82 / 80 / 76% (before: 71 / 74 / 71%); litters 45 / 48 / 52 (27 / 33 /
    31); elderly dogs to the trade centre 3 / 6 / 2 (25 / 25 / 22). Longevity stays at 70-75%:
    the best Longevity strand present is 5/6. (Old breeding rule: a litter every summer at
    (fM+fF)/12; the measured game gives far fewer, "Breeding measured" below.)
- **The game's most per sex, both kinds of group** (2026-10-26, a developer report: Auto mode left
  two male leopards together, and two females). `Requirements_GroupComposition` for
  `Leopard_African`: MaxPopulation 2, MaxMixedMale 1, MaxMixedFemale 1, MaxBachelorMale 1,
  MaxBachelorFemale 2; males and females fight (`Social_FightingRules`), solitary.
  - Lua `Kin.SpeciesInfo` now also sends `bachelorMax = { male, female }` (from the same row;
    0 = no limit sent). `groupRule` carries the game's numbers apart from the make-up:
    `gameMales`, `gameFemales` (mixed group, `sexMax`), `bachelorMales`, `bachelorFemales`.
  - `kincull.js` `sexLimit(rule, sex, group)`: the mixed-group limit when the other sex's adults
    live there, else the one-sex limit. Thin out sends the extras away for both sexes (weakest by
    keep value; `move.limit`), its breeding core keeps no more of a sex than the mixed-group limit,
    and a habitat's target never exceeds its room (a core of 1 + 2 over a room of 2 had hidden the
    third leopard). Fixed ones over the limit stay and are listed (`overLimit`). In Auto mode only
    the player's keeps hold over the limit (`limitKeepIds`: hands off; until 2026-10-27 also moved by the player), not
    Auto mode's own cooldown; `kinautocore.js` `addMove` lets such a send pass the cooldown. The
    strand guard gives way too unless the animal is a best strand's last carrier among those staying
    (`kinstrands.js` `lastCarrier`, in Thin out and in `keepCarriers` for `move.limit` sends: the
    first fix still kept two Longevity carriers, two males, in one leopard habitat). Not yet of age
    (`fert.state 'young'`) is never sent for a limit: the programme places it.
  - **The player's keep holds its place** (2026-10-27): what can't go at all (`limitKeepIds`,
    pregnant, moving, away) counts against the limit even when not yet of age (the game counts
    every adult: two leopard males of 2.4 and 5.2 fought, light injuries on both) and holds a place
    first; the breeding core, the species' best genes and a strand's last carrier give way to it
    (`move.yields`; `keepCarriers` does not hold such a send). Without it a young male the player
    put there and Auto mode's older male (the habitat's breeding core) both stayed until the young
    one came of age.
  - **The cause, seen offline on the save**: the programme planned four pairs that relied on sending
    three males to the trade centre; the carrier guard (Breeding goal "Push the ceiling") held them,
    and the moves into their habitats still ran. `keepGameLimits` (after the holds) drops moves into
    a habitat that would then be over a limit (the sex over it first, then anyone, a female's young
    with her); `overLimitNotes` names what must stay. And a leopard of 2.3 (mature at 2.5), adult in
    looks and reported infertile, was a spare to the programme: `projectGrownUp` now also projects
    such animals (not yet of age within `growUpYears`).
- **A female counts once** (2026-10-22): `partnersPer` gives every female one partner in the
  pairing (her best male), so under a reverse harem extra males add no young; `overStructure` allows
  k males per breeding female for k:1 and one for *:1, `groupTarget('*:1', room)` = 1 ♀ + 1 ♂, and
  Thin out's `maleRoom` matches. Before, each male counted as another pair: one meerkat female drew 7
  males in, and 1:1 drew extras through the family-line bonus. Data: leader-female-only species are
  meerkat (MaxMixed 20/20), spotted hyena (2/2) and western chimpanzee (`OnlyLeaderFemaleCanMate`);
  monogamous pack species (wolf, African wild dog, small-clawed otter, beaver, siamang, golden lion
  tamarin) have both leader flags: only the leader pair breeds (modelled since 2026-10-28: packs,
  above).
- PZ2QoL (`pz2qol.kin.lua` `Kin.SpeciesInfo` → `info.groups = [{kind, m, f}]`, `info.sexMax = {male,
  female}`; `kinprogramme.js` `groupRule`): the make-up is the player's choice per species (`kinRatio`
  in the player store, per zoo; `RATIO_CHOICES` 1:1…1:5, 1:*, 2:1, 3:1, *:1, mixed), else the game's
  max per sex (also kept as caps), else the game's social groups (mixed, mixedLarge, pair first; only
  if it agrees with the mating system), else the mating system (monogamy 1:1, polygyny 1:*, polyandry
  *:1, Polygyandry mixed), else mixed (source `none`). Thin out (`kincull.js` `maleRoom`) keeps the same number of breeding males.

## Breeding programme optimiser (2026-10-17, `kinprogramme.js`)

- **Player tuning** (2026-10-19, `kinprogtune.js`, harness + node only): every rule in
  `PROGRAMME_DEFAULTS` the player may change (move / outsider / bond-break cost, related, room and
  make-up penalties, line bonus, `spareOut`, `defaultCapacity`, Classic search budget,
  `exactLimit`), a few named choices each, set in the Breeding window's **More options** and kept
  player-wide in prefs `progTune` (`{ key: choiceId }`, defaults left out). `applyTuning` is applied
  last in the board's `programmeOptions`, the window's, and `kinautocore.programmeOptionsFor`
  (4th arg); a non-empty `tuningKey` is appended to the board's `programmeKey`, so deep results
  are kept per tuning. Empty pref = the plans as before.

- Objective per habitat: the best pairs under the make-up (exact b-matching, `maxWeightPairs`:
  Hungarian method on copies of the animals with several partners; "any" partners = each animal of
  the other sex takes its best), minus related pairs (2 each), adults over the room (1 each),
  breeders over the make-up (1 each: 1:k allows `max(1, ceil(females / k))` males), plus 0.01 per
  family line; minus move costs, outsider and bond-break costs. Scores are cached per (place,
  members) with xor-hash keys; a step re-scores only the habitats it changes.
- **Monogamous bonds in the optimiser** (2026-10-19, `makeContext` `monoMate`/`monoExt`,
  `groupPairs(ctx, list, p)`): a bond counts only when it is monogamous (the bond pass recorded it
  on either animal, or `info.mating === 'monogamy'`). Mates living together pair only with each
  other (a related couple still takes both out of the matching, and keeps its related penalty); a
  breeder whose monogamous mate lives there but does not breed (old, contracepted, moving) pairs with
  no one. This follows the game's `IconLock` rule (proven), so plans no longer count pairs the game
  won't allow. `bondBreakCost` (0.15, flat) is charged only for monogamous bonds; mates listed for
  other species cost nothing to part. Since 2026-10-29 Lua reads `MourningSeasons` (`GetMatingRules`
  column 6, `SpeciesInfo.mourningSeasons`) and Auto mode's packs scale the cost by it (next bullet);
  the board keeps the flat cost. Tests: `kinprogramme.test.mjs` "bonds: …".
- **Pack mourning in the optimiser** (2026-10-29, `kinprogramme.js` option `packMourn`, `bondCost`;
  Auto mode passes it unless the player's tuning sets "Splitting a bonded pair"): a pack's bond is
  its leader pair's; either leader moving ends it (leadership stays behind), even both to one
  habitat. Cost: `mournWeight` (0.5) × years of mourning (`info.mourningSeasons` / 4, else 4
  seasons) × the pair value of the pack the mourner leads in the plan; nothing if it leads nothing.
  `mourner: 'both'` (default) charges both partners; `'stayer'` only the one left behind (both
  leaving: the one moved second). `kinautocore.js` `waitForMates`: when both mates leave, the one
  that leads after the plan goes first and the other waits for it (wait kind `leader`, `after`).
  `interbirth` (off): a female with young under a year skips the next season, one year less lost
  (simulator: lost more litters). Simulated (**offline**): litters lost to mourning in 15 years
  11.4 → 0.6. Whether the mover mourns, and whether a pair moved together keeps its bond: **open**
  (the planner assumes not). Tests: `kinprogramme.test.mjs` "packs: …".
  The objective changed, so the `kinprogrammedeep.test.mjs` benchmark optima were proven again with
  HiGHS (the MILP gets `y + x_i + x_j ≤ 2` for every pair of a bonded animal with someone else, and
  no pairs for a breeder at its non-breeding mate's place; it matched the exhaustive plan on 144
  small zoos): 20 monogamy seed 1 = 3.002778, 40 1:3 seed 4 = 9.963160 (seed 1, 7.003958, has only
  polygynous mates now and Classic reaches it), 40 monogamy seed 1 = 7.612535.
- **Mourning by species** (**offline**, `animals.fdb` `Social_MatingRules`, 1.0.5): `MourningSeasons`
  is 0 for every species without single mates on both sides. Of the 1/1 (monogamous) species, 15 have
  4 seasons, the Asian small-clawed otter 8, the siamang 12, and the Malayan tapir and long-eared owl
  0. Meerkats and spotted hyenas (1/0) have 0.
- Search: every layout when there are ≤ `exactLimit` (20 000); else local search (move, swap, a
  male and a female together), **reassign** (one sex placed at once given the other: an assignment
  of the plentiful sex to the habitats' room and partner slots, and of the scarce sex to group-head
  slots), then rounds of 80 % kicks (move 1–2 scarce-sex animals, often a group head, then reassign
  both sexes) and 20 % ruin-and-recreate, settled by local search, accepted by simulated annealing
  (T 0.03 → 0.001); last a polish and the removal of every unneeded move. Deterministic (seeded by
  species and breeder ids). `planProgrammeAsync` runs it in ~24 ms slices with progress (the board
  uses 3 M evaluations / 6 s of search time; plain `planProgramme` 600 k / 1.5 s). The board caches
  results per setting and per `programmeSig` (the species' animals and assignments), not per kin
  model: a scan every 6 s would otherwise restart a long search forever. Unisex animals sit on both
  sides of the matching; two of them make one couple (`groupPairs`).
- Benchmarks (Node, random zoos, scratchpad): old greedy hill climb vs new, both scored with the
  new objective: the new one wins or ties in all but 4 of 160 zoos at the old budget, and with the
  final settings is within 0.00 / 0.09 / 0.13 % (mean) of 3 M-evaluation reference runs at 40 / 70 /
  100 breeders (~0.2 / 0.6 / 0.9 s); the whole-sex reassign was the step that mattered (polyandry
  and harem species, where choosing group heads is the hard part). Small zoos: the search alone hits
  the exhaustive optimum in 160 of 160 random cases (`tests/kinprogramme.test.mjs`).
- **Against proven optima (2026-10-18, exact MILP with HiGHS WASM, `docs/RESEARCH-breeding-optimisation.md`)**
  the "0.1 %" above was optimistic. Those reference runs were the same search and stall in the same
  places. With the board budget, the true gap is 0.7 / 0.8 / 1.7 % mean (max 3.7 %) at 20 / 40 / 70
  breeders, and the search was optimal in 9 of 29 proven zoos. At 100 breeders the best known
  layouts beat it by about 2 % (1:1 up to 13.7 %). Harem is nearly solved; **1:1 and 1:3 lose
  most**. The annealing stops after `min(6000, 300+40n)` rounds, so more `maxEvaluations` buys
  nothing. Other seeds reach the best known layout where one seed stays stuck, so multi-start is the
  cheap fix. The MILP (y continuous: a bipartite b-matching is TU) proves the optimum up to ~40–70
  breeders in 5 min, but its LP bound is weak (2–22 %), because a relaxed `z ≥ x+x−1` ignores
  co-location. **offline** (synthetic zoos, Node).


- **Deep engine (2026-10-18, `kinprogramme.js` `solveDeep`, `kinprogdeep.js`; plan
  `docs/PLAN-deep-optimiser.md`)**:
  - **Start 0** is the Classic plan. The panel passes its moves as `warm` only for the same
    `programmeKey` and problem sig; otherwise Deep runs `solveLayout` itself on the board budget
    `classic`. So Deep is never below Classic.
  - **Starts 1…K** run in rounds of 4. Each start rebuilds part (odd starts) or all (even starts) of
    the best layout of the rounds before it, then runs `effort` × Classic's rounds of
    kick / ruin / exact repair under annealing. A round depends only on its base, so
    **Stop + Continue (`resume = {round, base}`) gives the uninterrupted plan** (tested, including a
    stop partway through a round). It could also run in parallel later.
  - **Exact repair**: `light` = 2 habitats, ≤ 2 000 layouts; `strong` = 3 and 20 000.
    - At equal time light beats off and strong: on 24 zoos (30 s each) the mean / max gap was light
      0.63 / 2.4 %, off 0.75 / 4.5 %, strong 1.34 / 7.0 %, Classic 2.56 / 13.7 %.
    - Over 10-minute runs light still won 3 of 4. Every preset uses light.
  - **Wall time per start** (Node, light): 0.8 s at 40 breeders, 3 s at 70, 6–10 s at 100. Gameface
    is unmeasured: trace `kin prog_deep_done` (detailed log) gives `msPerStart` per run.
  - **Problem sig** (`programmeProblemSig`): breeders, pinning, fixed adults, capacity integers,
    rule, ages and the conception table. It contains no juveniles and no raw habitat data. It keys
    the deep cache and marks a result stale.
  - **Job lifecycle**: one job per page. It survives closing the panel or the board. A Classic auto
    start never takes over a running job. Execute of the job's species stops it.
    `PZ2QoL_StoreReset` drops it and every result.
  - Marks: `js_kin_prog_deep_*`, `js_kin_prog_opt_<engine>_<preset>`, and `js_wasm_yes|no` /
    `js_worker_yes|no` (UI capabilities, for a faster engine later). **offline**: Node + browser
    harness `kin_programme_deep`, not yet seen in game.

- **Room and make-up are hard limits** (2026-10-18). This was a developer report: Sumatran tigers got
  1 ♂ + 2 ♀.
  - **The data**: the game's data has MaxPopulation 2 and MaxMixedMale/Female 1/1, but the mod reads
    the rule as Polygyandry (`mixed`) and gets `kin_sexmax_none`.
  - **The cause**: an over-capacity penalty of 1 roughly equalled one pair's value. Once Best
    genetics had no move cost, a third adult could win.
  - **The fix, part 1**: `overCapacityPenalty` and `structurePenalty` are now 2. That is above any
    pair (≤ 1) plus the line bonus.
  - **The fix, part 2**: `groupRule` caps each sex at `social.max − 1` when the game gives no
    per-sex limit, so a group of 2 is 1 ♂ + 1 ♀.
  - **Side effect**: Classic alone (with `exactLimit: 0`) misses 1 of 160 small test zoos. Deep finds
    it, and in game such zoos are scored exhaustively.
  - **Detailed log**: `kin prog_classic_done` / `prog_deep_done` record the make-up, the caps and
    each group (`hab:Nm Nf/cap+staying`).

## Quarantine before the trade centre (2026-10-18, **offline**; not yet seen in game)

- **Why it's needed**: the game's Send to Trade Centre doesn't check health (`relocateanimalspopup.lua:34`), so an infected or seriously injured animal reaches storage and the market refuses it (`AnimalList_Problem_Infected` / `SeriouslyInjured`).
- **What a quarantine does**: it finds the illness, and the game sends the animal to the vet by itself. `facilities:IsAnimalReadyToLeaveQuarantine(q, e)` says when it has passed. The quarantine panel's own trade button then sends it on (`facilityinfopopup.lua:412`, `:606-616`).
- **The API**: `animals:RequestTransportToQuarantine(e)`, checked first with `CouldRequestTransportToQuarantine(e)` (`animalinfopopup.lua:4454`, `:1075-1119`). Health: `animals:IsAnimalInfected(e)` / `IsAnimalInjured(e)`.
- **PZ2QoL**:
  - **Lua**: `Kin.Move` takes `tradeq:<tc>`. A sick animal goes to quarantine and the answer is `quarantine`; a healthy one goes to the trade centre. The snapshot adds `sick` and, for animals in quarantine, `qReady`. Marks `kin_move_quarantine` and `_failed`. `sickOf` / `quarantinePassed` use a local `try`, because the file's `call` is defined later (a forward reference would be a nil global).
  - **JS**: `kinmoves.js` `moveAnimal` sends `tradeq:` when the Kin setting `quarantineSick` is on (default on, under Trade centre in the Kin settings). `kinquarantine.js` shows "Passed quarantine" (Needs you) with a **Send to trade centre** click (`moveAnimal(..., { direct: true })`). That keeps the Franchise rule: one click, one action.
- **Open questions (in-game test)**: whether `IsAnimalInfected`/`IsAnimalInjured` match the market's problem keys, how long a quarantine takes, and whether serious injuries are found too.
- **Sick animals already in storage**: the Market desk row says to use Return to zoo, then send the animal to the trade centre from the Species board. That isn't automated yet.

## Away but assigned (2026-10-18, **offline**; developer report: many animals go to the vet)

- **The problem:** `habitat:GetAnimalsInHabitat` lists only the animals physically there. An animal at the vet, in a quarantine or being carried dropped out of its habitat on the board, in the Breeding programme and in Thin out, so plans shifted every scan.
- **The fix in the scan** (`Kin._AddParkAnimal`): when the location is `vet`, `quarantine` or `transit`, `animals:GetAssignedHabitatEntityID(e)` (a habitat of this zoo) gives `hab`, and the record gets `away = <kind>`. `lt` keeps the real location.
- **What uses it:**
  - `kinprogramme.js`: the animal is a pinned breeder in its assigned habitat.
  - `kincull.js`: it's kept ("away for now").
  - `kinboard.js`: its card shows "at the vet", "quarantine" or "in transit".
  - `canMove` is unchanged, so it's never moved while away.
- **Tests:** Lua (a vet animal gets `hab` + `away`) and kinprogramme (never moved, still pairs).
- **On its way** (2026-10-27, Cradle #2's leopards): `animals:GetAnimalTransportData(e)` gives
  `bHasTransportJob`, `nTransportTargetEntity` (where the keeper takes it), `sTransportTargetName`
  and `nAssignedStaffMemberEntity` (`AnimalInfoPopUp` reads all four). Carried (`transit`) or with
  the location `Habitat` but not in `GetAnimalsInHabitat` (a box set down in a habitat, not opened
  yet): `hab` = the keeper's target when it is a habitat of the scan, else the assigned habitat;
  `away = 'transit'`. Before, a box in a habitat counted nowhere (`lt` habitat, no `hab`) and a
  run planned a second male into it. The game's location types: `CurrentLocationType_Habitat`,
  `_TradeCentre`, `_VetSurgery`, `_Quarantine`, `_FreeRoaming` (escaped), `_BeingCarried`.

## Colourmorphs (game 1.0.5, 2026-10-17)

- **Mutation chances are client data** (**offline**): `Content0\Main.ovl` → `animals.fdb` (SQLite) tables
  `Visual_ColourmorphData (AnimalType, MorphIndex, ColourMorphProbability DEFAULT 0.025)` and
  `Visual_ColourVariationData (AnimalType, Colourmorph, Male/FemaleVariationCount, MorphType)` (label).
  Exhibits: `c0exhibits.fdb` `ExhibitAnimalColourMorphData`; shoals: `shoalfish.fdb` `Visual_ColourmorphData`.
  E.g. `Aardvark|0|0.025|Albino`, `Wolf_Grey` 0.3 / 0.0714 / 0.4615. 54 of 85 habitat species have morphs.
- Values look like sequential conditional rolls (target ÷ (1 − earlier targets)): **guess**.
- `MorphIndex` is a fixed shader slot: 0 Albino, 1 Erythristic, 2 Leucistic, 3 Melanistic, 4 Xanthic,
  5 Piebald; `MorphType` is only the label. Each slot needs its own `p<Slot>BaseColourAndMaskTexture`
  (piebald: `pAnimal_PiebaldMasksTexture`) in the species' `.fgm`; Aardvark fills only albino. **offline**
- Loc keys `<species>_variation_colourmorph<N>` in `Content0\Localised\English\UnitedStates\Loc.ovl`.
- **No carrier data anywhere** (**offline**, 2026-10-18): no Lua call, row field or UI shows a
  hidden (recessive, carried) morph; only the expressed morph (`colormorphLabel` on rows,
  `GetColourMorph*` in park). A "carries Albino" note is not possible.
- Zoopedia/UI only get label, description, image, isLocked; no chance reaches Lua or JS. Exe has
  Franchise server fields `chanceOfAlbino`.. `chanceOfAxanthic` (meaning unknown, maybe server-side odds).
- Every pack's `Databases.<Pack>` config is merged (`game.basegame.lua` `MergeContentPacks`,
  `api.database.MergeChildDatabase`, extra `tCollections` of prepared statements), so a mod could add
  morph rows or its own queries, as PZ1 DLCs did. Untested in game.

## Auto mode per species (PZ2QoL, 2026-10-18, **offline**: tested in Node and the harness, not in game)

- Design and status: `docs/DESIGN-autopilot.md` section 16 (it replaces the zoo-wide Autopilot of
  2026-10-16, never released). Turned on per species on the Species board; with no species on it,
  nothing of it runs (no listeners, no timers, nothing written). It runs by itself in every
  park, Franchise too (developer, 2026-10-19: the one exception to click-started Franchise
  automation); species due together take turns in a queue, one run at a time.
- A run is Thin out (`kincull.js cullPlan`) **then** the Breeding programme (`planProgrammeAsync`)
  on the zoo Thin out leaves, then the moves through `kinmoves.js runPlan`. **Order matters
  (offline, Node):** the programme counts adults that don't breed (old, infertile, contraception)
  as fixed room (`ctx.fixed`), so in a full habitat it sends *breeders* to the trade centre rather
  than the old. Thin out sends the old first.
- **The programme never pairs close kin** (`relatedPair`: the game's rule, or kinship of at least
  the close-kin threshold), and sends breeders with no place in a group to the trade centre ("no
  place in a breeding group"). Run over and over in a closed population (no new animals), that
  empties a species. A 50-park-year soak died out in 35 years. Auto mode never sends the last
  breeding male or female of a species away, and says when breeders have no unrelated partner;
  new blood has to come from the market (the player).
- **The programme's best layout shifts as the zoo changes** (births, ageing). Re-run every
  quarter park year with Best genetics (move cost 0), it moved animals back where they came from
  (80 times in 50 years in one soak). An animal Auto mode moved stays put for a park year
  (`AUTO_LIMITS.cooldownYears`); after that the soak has no back-and-forth.
- Young that grow up before the next run breed with a parent before anything moves them, because
  the programme only sees breeders (soak: 4 to 9 % inbred births). Auto mode shows the programme
  young within half a park year of maturity as adults (`kinautocore.js projectGrownUp`), which
  brought inbred births to about 0.
- **Youth is left alone** (developer, 2026-10-19): no plan sends a juvenile to the trade centre
  (`programmeSteps` drops such a move; `finishAutoRun` holds one the projection planned, "young:
  stays until grown up"). The projection still places nearly grown young in another habitat. Cost
  in the soak: inbred births 2.4-4.8 % (was ≤2 %), because a young one with no place elsewhere grows
  up beside its parents (`kinauto_soak.test.mjs` now allows 6 %). Young waiting at the trade centre
  go back to a habitat (option `youngBack`, `youngBackMoves`): the mother's habitat after the plan,
  else the father's, else its own assigned one, else the allowed habitat with the most room.
- **Juveniles don't take adults' room** (developer, 2026-10-19; **superseded 2026-10-28**).
  `GetSpaceRequirementsInHabitatForSpecies` covers the whole population (**guess**: juveniles
  included), so `estimateSpacePerAdult(info, youngByHabitat(all))` divides it by adults + young
  living there; Thin out uses the same. The adults' room then rises (fixtures: 10 -> 12, 7 -> 8);
  `engines_golden.json` re-recorded.
- **The young keep their places** (developer, 2026-10-28). Thin out's target came from a room
  that left the young out, and juveniles are never sent: a flamingo flock (young about half of it)
  went past the game's water need (simulation: 84 birds where 74 fit). `habitatCapacity` now
  gives adults: with the game's rule (`info.space`) `adults + floor((available − required) / per)`
  per area type the game requires here (the game's own adult count and requirement, so the young
  count exactly as the game counts them; an empty habitat: `1 + floor((available − base) / per)`);
  without it the estimate less the young there (`info.young`). The programme and Thin out both pass
  `info.young`.
- **Pitfall (2026-10-19, seen on Y:):** young that Bring all brought into the trade centre stayed
  there although the Breeding window ran its programme. Its Deep plan is reused while
  `programmeProblemSig` is unchanged, and that leaves juveniles out (births must not restart a
  search), so no "young: back" moves appeared; a stale Deep plan was run as it was. Now the sig
  adds the young waiting at the trade centre, and `withFreshYoung` puts the fresh plan's young
  moves into any kept plan (board and window).
- `planProgramme` option `pinIds` (Auto mode only): breeders that count where they are but never
  move, like a pregnant one (`ctx.pinned`). Unset, the plan is unchanged.
- Its data is keyed by animal GUID and habitat name + habitat id (`kinautoledger.js`, `kinAuto` v2),
  never by entity id (entity ids change on every load, see above).
- **Pitfall (userstore.js, offline):** a write made while `userDataStatus()` is not `'file'`
  (a park loading, the hub, no profile) is queued and replayed into whatever zoo the store reads
  next, and the old zoo's data stays in memory until then. Per-zoo state must only be read and
  written while the status is `'file'` and under the same `userDataEpoch()` it was read in
  (`kinauto.js` `storeReady` / `checkZoo`); otherwise one zoo's data lands in another.
- Franchise vs offline for an action without a click: the scan's `mode` alone fails open
  (`Kin._GameMode` says offline whenever the hub type is not the Franchise constant, also when the
  constant is missing). Auto mode also needs `PZ2QoL_AutoGate`'s `hubTypeKnown` and
  `franchiseZoo === false` (`franchise:GetCurrentZooGUID()` is nil outside Franchise).
- **The breeder build** (2026-10-29, branch `feat/ceiling-goal`; **offline**: Node, harness and
  simulator, not yet in game; design `docs/DESIGN-autopilot.md` 16, results
  `docs/PLAN-best-breeder.md` 14). Auto mode only; the board's panels answer as before.
  - **Thin out across the herd** (`kincull.js` option `herd`, Auto mode's `AUTO_CULL`): after the
    per-habitat rules, a habitat over its room gives up its own; then, while the herd's adults exceed
    the sum of its habitats' targets, the herd's next goes from any habitat above its floor
    (max(breeding core, `social.min`), at most its target). Order: can't breed → fertile males beyond
    `maleRoom` → own grades (+ the pair setting's bond part; High / Never unpaired first; the ceiling
    goal's strand tiers first). A best strand's last carrier stays for any goal (`lastCarrier`).
    Moves come in priority order (a nearly full trade centre takes the important sends first).
    Output `herd: { target, kept }`; a habitat may keep more than its target, up to its room. Why:
    per habitat, a litter lowers its habitat's target (room = space − young), so the natal habitat
    sent its own weakest, often the leaders' grown young above the herd (simulator: 34% of sends
    above the herd mean, 29% with `herd`). Hyena groups (at most 3) have no slack: no change.
  - **Places** (`handStockedPlaces`): where a species has assigned habitats, the programme's places
    are those, plus each habitat its breeders live in as their home only (they may stay or leave;
    nobody is moved in). Auto mode adds each unassigned habitat where only this species lives now
    (no other species, not an exhibit, not unsuitable by the destinations, one of it there now);
    passed to `planProgramme` as extra assignments, derived each run, never saved, named last in the
    notes. Thin out takes no assignments (every habitat the species lives in has its target).
  - **Season hold** (`seasonHold`, `breedingWindow(info, months)`): for a leader species with a
    breeding season, no move takes a breeding leader out of its group in the season or the
    `seasonLeadMonths` (1) before it, unless its breeding females are pregnant. Earlier, a pair stays
    only where its group would have no pair able to breed in the season (a new leader not of age, a
    mother in her wait); a group left with nobody of a leading sex only from 12 months less the
    season and one run's interval before it (one season at most). A held change keeps every breeding
    pair it links (`leaderChanges`); a group that does not breed in the season changes now (holding
    it cost −0.9 at year 15 in the simulator). Age counts in park time (age + months / 12).
  - **The mother's wait** (`fertilityAgesOf`): a mother whose youngest young is younger than
    `info.interBirthYears` less the months to the season's end does not breed.
  - **Staging** (`stageRestructures`): at most `AUTO_LIMITS.packsPerRun` (2) groups lose a breeding
    leader per run, best gains first; a change spanning packs goes whole; the first always goes.
  - **Waits** (`seasonWaits`): a wait taking a breeding leader out while its mate stays carries `by`
    (the month before the season) and `pair`; `waitsReady(model, waits, months)` drops it from then
    on. `waitForMates`: pack mates leaving together, the new leader first.
  - **Cooldown waiver** (built, **off**: `AUTO_LIMITS.waiveGain` null): `locksOf(…, waiveGain)`,
    ledger view `once` (moved once in the window), programme `cooled` (id → habitats left) /
    `cooledCost`; never back (also held in `addMove`). Simulator: no steady gain.
  - **Notes** (the run keeps 3): actionable first, then season and staging, then the pens.
  - **Simulated, the build together** (**offline**, real planner, measured breeding, 24 paired
    seeds): wild dog litters 0.31–0.32 a pack-year (the stable-pair limit; before 0.24–0.25), frictions
    22–25 → 8 of 75 pack-summers, no herd lost (today's Auto mode loses 3 of 24 within 20 years: no
    litter in years 1–2 while per-habitat Thin out keeps sending), the best 20 dogs +1.9 to +4.7,
    the whole herd −0.1 to +2.0 (it holds 8–13 more dogs). Hyenas (all year, leader female, groups
    of 3): unchanged. If neither mate mourns, most of the dog gain goes (litters +1.8 in 15 years
    instead of +5.8).

## Breeding programme: non-breeders and the make-up (2026-10-19, offline)

- Non-breeding adults (contraception, infertile, old) used to count only as room and never moved, so they could hold make-up places for ever (developer: a contracepted second male in a 1:1 Eurasian lynx habitat).
- `kinprogramme.js` option `spareOut` (default on): those adults are left out of the solver's fixed room. Afterwards `keepSpares` keeps per habitat and sex only the make-up places (`groupTarget(rule, room)`) that the placed breeders and other staying adults leave free: contracepted first, then own genes. The rest become moves to the trade centre (`spare: true`, reason "over the group make-up ...").
- Exceptions: pregnant, away, pinned (`pinIds`, Auto mode hands off) animals, and mixed make-ups.
- The engine benchmarks and the golden record run with `spareOut: false`. Tests: `tests/kinprogramme.test.mjs` "make-up: ..." cases.
