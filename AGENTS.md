# AGENTS.md

## Workflow (spec-driven project)
- Feature work follows `/spec` → human review/approval → `/spec-impl`. The authoritative definitions are `.agents/skills/spec/SKILL.md`, `.agents/skills/spec-impl/SKILL.md`, and the spec shape in `.agents/skills/spec/template.md`. Both skills set `disable-model-invocation: true`: the user invokes them explicitly; do not auto-run them.
- There is no `opencode.json` registering these skills, so in OpenCode read the files above directly when the user invokes the workflow.
- Specs go in `specs/NN-slug.md`. `/spec` saves them as `Draft` only; `/spec-impl` refuses any state that does not mean `Approved`, and the human changes that status. Config `specs/.spec-config.yml` defaults to `AutoCreateBranch: true` and `AutoCommitSteps: false`.
- When `AutoCommitSteps: true`, commit each finished step as `spec-NN-step-MM` with only that step's files staged (`git add -- <files>`, never `-A`/`.`); never push and never bypass hooks with `--no-verify`.
- Spanish-first repo: README, UI strings, and code comments are in Spanish; spec states may be `Borrador`/`Aprobado`. Reply in the user's language and match the wording of existing specs.

## Running and verification
- No `package.json`, build, test, lint, formatter, or dev-server config exists. Open `src/index.html` in a browser (`file://` works) and verify manually through the canvas and browser console; do not look for npm scripts.

## Code wiring
- `src/index.html` loads classic scripts in a fixed order: `maze.js` → `game.js` → `render.js` → `main.js`. There are no ES modules or bundler; APIs are published as globals on `window` (`MAZE`, `createGame`, `update`, `draw`). Preserve the order and globals when adding files.
- `MAZE` is pristine; `createGame()` copies it into `game.grid`, where dots are consumed. Coordinates are cells with origin top-left; row 14 is the wrapping tunnel; ghosts can cross the pen door (`3`), Pac-Man cannot.
- `game.js` owns state/rules, `render.js` draws from `game.grid` (not `MAZE`) to reflect eaten dots, and `main.js` owns the `requestAnimationFrame` loop, keyboard input, and overlay screens.
