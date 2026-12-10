# Testing

Bastet Grocer uses Vitest for unit testing. Tests protect existing application behaviour, document business rules and help detect regressions during refactoring and dependency upgrades.

## Running tests

Run commands from the repository root with Node.js 24 and dependencies installed (`npm ci` as needed).

| Command | Purpose |
| --- | --- |
| `npm test` | Run the unit test suite once |
| `npm run test:watch` | Run tests in watch mode during development |
| `npm test -- tests/unit/utils/listSelection.test.js` | Run an individual test file |
| `npm run test:coverage` | Run unit tests and generate a coverage report |
| `npm run lint` | Check code quality using Biome |
| `npm run build` | Verify the Next.js production build |

The current unit tests run in a Node environment and do not require Docker, a running Next.js server, Supabase credentials, Clerk sessions or live database access. The application build is a separate check and may require development environment variables.

## Organization

The root `vitest.config.mjs` configures the Node test environment, the `@` import alias and unit test discovery under `tests/unit/**/*.test.js`.

```text
tests/
└── unit/
    └── utils/
        ├── householdPermissions.test.js
        ├── itemCategory.test.js
        ├── itemForm.test.js
        ├── itemSorting.test.js
        ├── itemValidation.test.js
        ├── listSelection.test.js
        └── refreshCoordinator.test.js
```

Test files mirror application functionality and use the `.test.js` suffix. Keep test data fictional and do not include production records, real user identifiers, credentials or session tokens.

## Current unit test scope

| Utility | Behaviour under test |
| --- | --- |
| `householdPermissions.js` | Administrator/member permissions and unsupported roles |
| `itemCategory.js` | Name normalization, remembered preferences, keyword matching and category fallback |
| `itemForm.js` | Draft initialization, category resolution, field transformations and preserving input during submission |
| `itemSorting.js` | Name comparison and category ordering |
| `itemValidation.js` | Required fields, quantities, categories, normalization and length limits |
| `listSelection.js` | Active list selection, fallback behaviour and URL handling |
| `refreshCoordinator.js` | Concurrent reads/writes, invalidation, stale responses, error handling and disposal |

These suites are implemented and reported passing. Test totals may change as cases are added; use the runner output as the source of truth.

## Coverage reporting

Bastet Grocer uses Vitest's V8 coverage provider to measure
unit test coverage across the application utilities in
`app/_utils/`.

Generate a coverage report:

```cmd
npm run test:coverage
```

Coverage results are displayed in the terminal, and a
detailed HTML report is generated in `coverage/`.

On Windows, open the HTML report using:

```cmd
start coverage\index.html
```

The report includes:

- Statement coverage
- Branch coverage
- Function coverage
- Line coverage

Coverage reporting is used to identify untested behaviour
and meaningful gaps in the existing test suites.

There are currently no enforced minimum coverage thresholds.
The goal is to test meaningful application behaviour rather
than pursue an arbitrary coverage percentage.

Generated coverage reports are excluded from version control.

## Writing tests

- Test observable behaviour rather than private implementation details.
- Use `describe`, `it` and `expect`, with descriptive names and Arrange–Act–Assert where useful.
- Use `it.each` for equivalent input cases and boundary values.
- Include success, failure and edge cases, especially for validation and authorization logic.
- Use controlled promises for asynchronous race-condition tests instead of arbitrary delays.
- Keep tests independent and deterministic; restore mocks and avoid shared mutable fixtures.
- Reproduce bugs with regression tests before changing behaviour where practical.
- Follow the existing Biome formatting conventions.

Run tests during development and before merging. A failing test should be investigated rather than deleted or weakened merely to make the suite pass. Review coverage reports for important untested paths; a high coverage percentage is not proof of correctness.

## Troubleshooting

**No test files found:** check that files are named `*.test.js` and located under `tests/unit/` as required by the Vitest configuration.

**Rolldown native binding missing on Windows:** this has occurred after installing Vitest. Check the dependency tree and the platform-specific optional package. On Windows x64:

```cmd
npm ls vitest vite rolldown
npm ls @rolldown/binding-win32-x64-msvc
```

The installation was repaired by reinstalling with optional dependencies included after removing `node_modules` and the lockfile. 

## Testing roadmap

| Layer | Tool | Status |
| --- | --- | --- |
| JavaScript unit tests | Vitest | Implemented |
| Coverage reporting | Vitest | Implemented |
| React components and hooks | React Testing Library / Vitest | Planned |
| Database functions, constraints and RLS | pgTAP / local Supabase | Planned |
| End-to-end application workflows | Playwright | Planned |
| Continuous integration and required checks | GitHub Actions | Planned |

Unit tests do not establish that database authorization is correct, that Clerk sessions behave as intended, or that complete application workflows work across devices. Database and end-to-end tests must use isolated development or disposable local environments, never the production database. In particular, future regression tests should cover first-time household initialization, cross-household isolation, Quick Add targeting after switching lists, and Realtime synchronization.

See [maintenance](MAINTENANCE.md) for release checks and [database development](DATABASE.md) for environment isolation and migrations.
