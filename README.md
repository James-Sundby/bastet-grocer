# Bastet Grocer

[![Continuous Integration](https://github.com/James-Sundby/bastet-grocer/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/James-Sundby/bastet-grocer/actions/workflows/ci.yml)

Bastet Grocer is a shared grocery list application built for everyday household shopping.

It combines real-time shared lists, reusable Quick Adds, automatic item categorization, and a focused shopping mode in a responsive interface designed for both phones and desktop browsers.

The project also serves as a portfolio application for exploring authentication, multi-user data, real-time updates, responsive UI design, and secure access to Supabase from a Next.js application.

## Features

- **Shared household lists** - Grocery lists are shared between members of a household.
- **Multiple shopping lists** - Create, rename, switch between, and manage separate lists.
- **Real-time updates** - Changes are synchronized between household members and devices.
- **Quick Adds** - Save frequently purchased items and add them to a shopping list with one action.
- **Automatic categories** - Item categories can be suggested from the item name and remembered from previous choices.
- **Quantity tracking** - Increase or decrease quantities without recreating an item.
- **Shopping Mode** - A simplified mobile interface for checking items off while shopping.
- **Responsive desktop workspace** - Desktop views use sortable tables and persistent add/edit panels for faster list management.
- **Household authentication** - Clerk handles user authentication and household organization membership.
- **Row-level security** - Supabase RLS policies restrict household and personal data at the database level.

## Tech Stack

- **Next.js** - Main framework
- **Clerk** - Authentication
- **Supabase** - PostgreSQL database, RPC functions, Row Level Security, and real-time updates
- **Tailwind CSS** - Utility-first styling
- **DaisyUI** - UI components and application theme
- **Vercel** - Application hosting and preview deployments
- **Vitest** - Unit testing and V8 coverage reporting
- **Biome** - Linting and formatting
- **GitHub Actions** - Continuous integration

## Testing and Quality Assurance

Bastet Grocer uses automated testing and protected development workflows to help maintain application reliability.

- Vitest unit testing with V8 coverage reporting.
- Biome linting and formatting.
- GitHub Actions continuous integration on Linux.
- CodeQL security analysis.
- Vercel preview deployment verification.
- Protected production branch with required status checks.
- Isolated development and production databases.
- Version-controlled database migrations.
- Documented database backup and recovery procedures.

### Local Verification

Node.js 24 and npm are required. Run the following commands from the repository root:

```sh
npm ci --include=dev --include=optional
npm run lint
npm run test:coverage
npm run build
```

Use `npm test` to run the unit tests without coverage reporting, or `npm run test:watch` during development. Unit tests do not require application credentials or live database access. The Next.js build requires appropriate development environment configuration; see the database development documentation before running it.

The current coverage scope is application utilities, not the entire application. See the [testing documentation](docs/TESTING.md) for test organization, coverage and continuous integration details.

## Development Documentation

| Document | Description |
| --- | --- |
| [Database Development](docs/DATABASE.md) | Database environments and migration workflow |
| [Backup and Recovery](docs/BACKUP-AND-RECOVERY.md) | Manual database backups and restoration procedures |
| [Maintenance](docs/MAINTENANCE.md) | Regular maintenance, branch protection and release verification |
| [Testing](docs/TESTING.md) | Unit testing, coverage and continuous integration |

## License

This project is open source and available under the [MIT License](LICENSE).
