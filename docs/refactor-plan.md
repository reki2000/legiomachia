# Stepwise refactoring plan

Survey base: `4862d1d`. Largest coupled files: `sim/stage.js` 1,186 lines (height field, mutable raster and ten builders); `camera.js` 1,046 (input, POV, event queue and director); `sim/command.js` 938 (leaders, field/objective/siege AI); `main.js` 869 (bootstrap, menu, selection and HUD); `terrain.js` 841 (queries plus rendering); `render/stageRender.js` 693 (static/dynamic structures); `scenario.js` 549 (builder plus deployments).

Each numbered change is a separate green commit and push. Keep public entry points, constructor timing, iteration order, constants, language resolution and every random call unchanged. Do not update the simulation baseline or introduce dependencies. No speed benchmarks or UI-check runs.

Every step must pass `npm test`, `node tools/i18n-check.mjs`, `node tools/head-check.mjs`, and `npx vite build` (build/check execution under the team lock). Require the exact snapshot counts 140/239, regiment counts 228/239 and 811 agents, not merely the baseline tolerance. Tick a step only after validation. If a step grows or fails unexpectedly, restore the last green commit and mark it deferred with the reason.

| Step | Status | Independent change and files | Risk and additional verification |
|---|---|---|---|
| 1 | [x] | Separate immutable raster flags and polygon helpers into `src/sim/stage-flags.js` and `stage-geometry.js`; retain flag re-exports from `stage.js`. | Low. Compare every stage's generated data, sampled height/flags and post-build random value against the original module. Establish an oracle for later splits. |
| 2 | [x] | Move environmental, river and pass builders verbatim from `stage.js` into `src/sim/stages/environment.js`. Keep `buildStage` dispatch and baking order unchanged. | Low–medium. Stage oracle across every stage and S/M scales; imports use flag/helper modules, never the Stage class. |
| 3 | [x] | Move the harbour builder verbatim into `src/sim/stages/harbor.js`. | Low. Compare harbour/naval structures, raster and random tail with the stage oracle. |
| 4 | [x] | Move the concentric siege builder verbatim into `src/sim/stages/siege.js`. | Medium. Stage oracle covers siege/camp geometry, gates, stairs and raster; retain local builder closures and their order. |
| 5 | [x] | Extract deployment `Builder` and spacing constants into `src/scenario-builder.js`; keep scenario dispatch and deployment functions in `scenario.js`. | Low. Exact simulation snapshot; compare seeded initial deployments for all stages, including agent identity/order, looks, regiments and random tail. |
| 6 | [x] | Extract camera event-queue/director-event methods into `src/camera-events.js`; leave input, POV, shot update and camera PRNG in `camera.js`. | Low–medium. Preserve method bodies, receiver and constructor initialization; compare duplicate merging, expiry, score/cooldown, subject resolution and tie ordering. |
| 7 | [x] | Extract tree geometry creation and its local merge helper from `terrain.js` into `src/render/tree-geometries.js`; retain `makeTreeGeos` re-export. | Low. Compare position/normal buffers and indices against the original functions; confirm no seeded random draw on construction. |
| 8 | [x] | Extract collapsible panel setup from `main.js` into `src/ui/panels.js`, returning `ensurePanelButton` for tree redraws. | Low–medium. Keep the installation call at the original location and preserve DOM/storage operations; test close/reopen, persisted state and tree-button recreation with a small DOM fixture. |

These are mechanical responsibility splits, not rewrites. The large stage file is first because builder boundaries already exist and deterministic output can be compared without a browser. `command.js` and the static/dynamic renderer remain surveyed follow-ups: their shared mutable state deserves separate coverage before extracting siege AI or render closures. No dead-code deletion is planned without proof that all era/stage callers are covered.

Additional oracle runner: `node tools/refactor-check.mjs` compares generated stages, initial deployments, camera events, tree buffers and panel DOM/storage traces against `4862d1d`.

Progress: 8/8 steps completed and validated; no deferred steps.

## Second pass (base `20a58fe`)

One green commit and push per row. Each step runs the exact Japanese and English snapshots (`140/239`, regiment totals `228/239`, 811 agents), i18n-check, head-check, refactor-check and Vite build. Keep every random call and iteration order. No benchmarks or UI-check. Historical oracle source paths stay tied to their original revision even when current imports move.

| Step | Status | Change | Additional verification |
|---|---|---|---|
| A1 | [x] | `git mv` sound/music/tracks into `src/audio/`; rewrite imports including test.mjs. | Existing track and simulation tests; no body changes. |
| A2 | [x] | Move minimap and DOM translation into `src/ui/` beside panels; rewrite imports. | Existing DOM trace and build; no body changes. |
| A3 | [x] | Move camera and camera-events into `src/camera/`; preserve historical oracle references. | Camera event oracle; no body changes. |
| A4 | [x] | Move scenario and scenario-builder into `src/scenario/`; update app and all tools. | All initial deployment oracles; no body changes. |
| B | [x] | Add a mid-run oracle against the full base module graph for field, escort and triple-wall siege. | Compare each tick's orders, target ids, event sequence and random tail; use an isolated git snapshot, not current collaborators. |
| C1 | [x] | Extract camera event wiring into `src/camera/camera-input.js`. | Compare listener registration and keyboard/mouse/touch state traces against base. |
| C2 | [x] | Extract escortPairing/escortAI into `src/sim/command/escort.js`, retaining receiver/ordering. | Mid-run escort oracle and exact snapshots. |
| C3 | [x] | Extract updateRegiment/followLeader/updateVolley into `src/sim/ai/regiment.js`, retaining exports. | Mid-run field/escort/siege oracles and exact snapshots. |
| D1 | [x] | If quota permits, extract camera shot composition into `src/camera/shots.js`. | Defer if motion/PRNG ownership cannot be isolated mechanically. |
| D2 | [x] | If quota permits, extract mounted AI into `src/sim/ai/mounted.js`. | Mid-run oracles; defer if helper-sharing becomes broad. |
| D3 | [x] | If quota permits, extract siege defence into `src/sim/command/siege-defence.js`. | Triple-wall mid-run oracle; defer if layer-state coupling grows. |

## Round 3

- [x] C1. Extract camera input registration and compare keyboard, mouse and multi-touch state after each event.
- [x] C2. Extract escort assignments and decisions.
- [x] C3. Separate regiment movement and volley decisions.
- [x] D1. Separate subject shot composition and verify camera frames.
- [x] D2. Separate mounted unit decisions and crew events.
- [x] D3. Extract siege state and layered defence.
- [x] E1. Separate overview framing and tour stops.
- [x] E2. Separate army and wing construction.
