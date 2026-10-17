# ThinqBridge App

## Design System

The app uses Tailwind CSS v4 with Apple-inspired neutral surfaces, native system
fonts, blue actions, and shared light/dark tokens in [src/index.css](src/index.css).
No external font files are loaded. Typography uses fixed sizes rather than
viewport-scaled text.

Prefer semantic utilities so components adapt automatically to the theme:

```tsx
<section className="bg-background-subtle px-6 py-12 text-text-primary">
  <h2 className="text-heading-md font-semibold">Account details</h2>
  <p className="mt-3 text-body text-text-secondary">Account information</p>
</section>
```

Available token families include surfaces (`background`, `background-subtle`,
`background-elevated`), text (`text-primary`, `text-secondary`, `text-tertiary`),
borders, links, actions, and semantic status colors. Raw `apple-*` palette utilities
are also available, but semantic tokens are preferred for theme-aware UI.

Type utilities: `text-display`, `text-heading-xl`, `text-heading-lg`,
`text-heading-md`, `text-lead`, `text-body`, `text-small`, and `text-caption`.
Container widths: `max-w-content-sm`, `max-w-content-md`, `max-w-content-lg`, and
`max-w-content-xl`. Controls use `rounded-control` and `rounded-pill`;
optional surface shadows are `shadow-soft` and `shadow-elevated`.

Add the `dark` class to the root `html` element to activate the dark palette.
Semantic components do not need separate dark-mode classes. Custom dark-only
styles can use Tailwind's `dark:` variant.

The auth header has a mode button; the dashboard's mode action is in the account
dropdown at the bottom of the left navigation. The choice is saved under
`thinqbridge-theme` in local storage; the initial theme follows the system
preference when there is no saved choice. Both headers have transparent backgrounds.

## Account Navigation

Click the user details at the bottom of the sidebar to open Settings, switch mode,
or sign out. The dropdown supports keyboard navigation, Escape, and outside-click
dismissal. The dashboard logo lives above the navigation rather than in its header.

`/dashboard/settings` contains profile name editing and passkey creation,
renaming, and removal. Email is shown read-only. `/dashboard/security` redirects
to Settings for existing links.

## Articles

Administrators can browse articles at `/dashboard/admin/articles` and view article
details and generated summaries. Articles are populated through link extraction.
The grid's **Delete** action asks for confirmation and soft-deletes the article.
The article drawer has **Form**, **Preview**, **Summary**, and **Information**
tabs. Administrators can edit the title, author, publication, language, image URL,
description, and article text on Form. Preview displays the saved article;
Summary displays existing generated output. Saving does not regenerate summaries.

Adding a feed queues link discovery and article extraction through the API's
Temporal worker. Feed, link, and article lists refresh every five seconds.
Extraction errors are available in feed information and on links; extracted full
text appears in the article details drawer.

The Feeds grid includes an **Extract** action for active feeds. It starts a new
Temporal ingestion run, or reports that extraction is already running. Feed
errors remain available in the Information tab rather than a grid column.
The **Links** column counts saved, non-deleted links for each feed, regardless of
extraction status or active state.

The Links page can be filtered by feed (including **Unassigned**), processing
status, and active state alongside text search. **Reset link filters** clears
all filters.

## Shared Components

Import reusable controls from [src/components/ui/index.tsx](src/components/ui/index.tsx):

```tsx
import { Mail } from 'lucide-react'
import { Button, Feedback, TextField } from './components/ui'

<TextField autoComplete="email" label="Email address" required type="email" />
<Button icon={Mail} loading={isSubmitting} type="submit">Send login code</Button>
<Feedback variant="success">Code sent.</Feedback>
```

- `Button`: `primary`, `secondary`, or `ghost`; optional icons and loading state.
- `IconButton`: requires an accessible `label`, which also supplies its tooltip.
- `TextField`: native input props, associated label, optional description/error,
  and React 19's native `ref` prop.
- `Feedback`: `error`, `success`, or `info`, with accessible live announcements.
- `PageHeading`: title, optional eyebrow/supporting content, and heading ID.
- `PageState`: full-page loading/error state with optional recovery actions.
- `Brand`: standalone ThinqBridge logo and navigation link, with artwork selected
  for the current theme.
- `ThemeToggle`: accessible icon button for switching light/dark modes.

[src/components/AccountMenu.tsx](src/components/AccountMenu.tsx) provides the
dashboard account dropdown using Radix's accessible menu primitive.

Controls accept native element props and `className`. Tailwind Merge handles
conflicting class overrides. Loading buttons are disabled and expose `aria-busy`.

## Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname
      }
      // other options...
    }
  }
])
```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname
      }
      // other options...
    }
  }
])
```
