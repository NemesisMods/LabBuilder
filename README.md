# Lab Builder

Adds [ImperfectLab](https://nemesismods.com/#lab) characters into Marvel Nemesis ports.<br />
Runs at [nemesismods.com/builder](https://nemesismods.com/#builder) and requires Chrome or Edge.

Original code by sXe_Wolverine on Discord. Provided to EsotericEngineer to publish.

## Targets

**Xbox Recomp (15Cyber)**: [15Cyber's Windows port](https://github.com/15Cyber/marvel-nemesis-recomp) of the Xbox version. It needs [Turlin Engine](https://github.com/NemesisMods/TurlinEngine) v190 (V2.4) or newer installed in the port.

How it works:

1. Each character is built with ImperfectLab's pipeline from the player's GameCube disc, without `main.dol` (`RECOMP` in `src/recomp/target.ts`).
2. The build is converted to the Xbox formats.
3. It's cut into self-contained pieces in `mods/characters`, which Turlin Engine joins into the game at every start.
4. Features Turlin Engine does not have yet are listed per character and left out (`unsupported` in `src/recomp/target.ts`). Supported features that work differently there are noted too (`limits`).

Arenas and add-ons (`src/recomp/packages.ts`) are installed as a set: the port ends up with exactly the arenas and add-ons on Arena Lab's lists.

- Each `.stage` file is renamed `08_<name>.stage`, `09_...` in list order, so the engine gives them their slots in that order. A stage's `_overlayENG.xsh` is renamed with it.
- Each package's files are listed in `mods/Stages/<name>.files.txt` or `mods/addons/<id>.files.txt`. The next install replaces only what those lists name.
- Add-on joins (`src/recomp/joins.ts`) make their files from the port's own Xbox image and are listed in `mods/addons/_joins.files.txt`.
- Nothing is written if any check fails: a package that breaks the format, two packages writing the same file, a file that belongs to a character or Turlin Engine, a file in mods that Lab Builder didn't put there, a missing add-on, or an engine older than a package needs.

Keep this app's built-in steps dropdown in line with TurlinEngine's `release/README.txt`, if anything changes there.

Only the GameCube disc and the port's own Xbox image are read. Nothing is uploaded.

## Shared Components

- **Character list:** ImperfectLab's Multi-Character Patch list, through [`@nemesismods/workspace`](https://github.com/NemesisMods/NemesisModsCore). "Add ImperfectLab's list" copies it into Lab Builder's own list (up to 27).
- **Disc:** the GameCube disc linked in either tool.
- **Arenas and add-ons:** Arena Lab's lists.

## Develop

```sh
npm install
npm run dev
npm run lint && npm test && npm run build
```

Disc tests run with:

- `IMPERFECTLAB_ISO=<GameCube disc>`
- `IMPERFECTLAB_XBOX=<the port's assets/*.iso>`
- `LABBUILDER_CHARACTER=<a .imperfect file>`
- `LABBUILDER_PACKAGES=<a folder of .imperfectarena and .imperfectaddon files>` (with `IMPERFECTLAB_XBOX`)