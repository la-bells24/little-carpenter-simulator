# Little Carpenter: rules for agents

- **Always open a PR and merge it into `main` yourself after every change.** Never push straight to `main` (operator, 30 Dec 2026). GitHub Pages publishes `main`, so check the live site after the merge.
- Keep the art style. The operator likes the graphics. Improvements go into what the player does with their hands (operator, 30 Dec 2026).
- Everything a mouse or finger can do also needs a keyboard way and has to work with **Less motion**.
- After changing a file the game loads, run `npm run cache` and commit `offline-files.js`. Run `npm test` and the browser tests in `tests/` before you open the PR. See "Run and test" in the [README](README.md).
- Stop any server you start.
