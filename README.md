# MongoDB Deslop

A portable database review and design skill for MongoDB. Includes Meteor, Node.js, Mongoose, Prisma, PyMongo and Atlas guidance. Inspired by [Database Deslop](https://github.com/reylosql/database-deslop). Independent project. No affiliation with MongoDB.

## Install

Run `npx skills add hexsprite/mongodb-deslop --skill mongodb-deslop` or download the [skill archive](https://github.com/hexsprite/mongodb-deslop/releases/latest/download/mongodb-deslop.skill). The npm package contains the same skill under `skills/mongodb-deslop` plus the metadata comparison tool. Use `node node_modules/mongodb-deslop/scripts/catalog.mjs expected.json observed.json` from a consuming project.

## Use locally

Copy [skills/mongodb-deslop](skills/mongodb-deslop/SKILL.md) into your agent's skills directory, or start Claude Code with `claude --plugin-dir /absolute/path/to/mongodb-deslop`. The self-contained Markdown skill needs no Node installation. The catalog CLI, test suite and documentation builder run from this repository.

Try these requests with the skill selected.

- Review the changes against main. Separate newly introduced problems from earlier behavior and give me a coverage ledger.
- Design a reservation model with bounded capacity, retries and cancellation. Include accepted and rejected examples and a rollout plan.
- Audit our subscription windows. Compare server observer cost, DDP traffic and local filtering.

Start with [workflows and catalog format](skills/mongodb-deslop/references/workflows.md), [rules](skills/mongodb-deslop/references/core.md), [examples](skills/mongodb-deslop/references/examples.md), [triage](skills/mongodb-deslop/references/triage.md) and [regression probes](skills/mongodb-deslop/references/replay.md). Use the [Meteor pack](skills/mongodb-deslop/references/meteor.md) for DDP and Minimongo.

## Verify and build

Use Node 26 and run `npm ci --ignore-scripts`, then `npm run check`. The test runner starts its own single-node replica set on loopback. It downloads the requested mongod through mongodb-memory-server-core unless MONGOMS_SYSTEM_BINARY points to a local executable. Set MONGOMS_VERSION to the exact binary version. CI checks 7.0.16 and 8.0.29. Fixtures demonstrate mechanisms with synthetic data. The driver suite exercises database mechanisms independently of the framework. The test runner ignores application connection strings.

Run `npm run build` for static checks, an offline documentation site at dist/site/index.html, and dist/mongodb-deslop.skill. The archive contains only the skill directory. The repository plugin manifest supports loading the same source through Claude Code. Releases are manual. The documentation site runs locally without a server.

Use `npm run catalog -- expected.json observed.json` for an offline metadata comparison. See the workflow guide for the optional live read-only mode, manifest contract, limitations and exit codes. Never commit a private catalog or an application audit.


## Meteor runtime checks

Install Meteor 3.6.4 and Chrome, then run `npm ci --prefix runtime --ignore-scripts` and `npm run test:meteor` from the repository root after the root install. The runner starts a dedicated fixture app on loopback using Meteor’s own local MongoDB. It removes application database URLs from the child environment. The setup method resets only the fixture collection. Do not deploy the fixture. Set PROBE_PORT to choose a free adjacent port pair. The default is 43971 and 43972.

Chrome connects over DDP and checks server updates, index registration, client Minimongo projections, overlapping subscriptions, a rejected optimistic edit, a partially persisted method, tied window changes and reconnect. This tests observed behavior with the pinned packages. It does not identify the underlying observation driver or measure production load.

## License

[MIT](LICENSE)
