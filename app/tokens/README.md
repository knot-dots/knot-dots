# Design tokens (prototype)

The color variables from Figma as design tokens in the
[DTCG format](https://www.designtokens.org/) (2025.10), and the CSS
generated from them. This is a prototype: only colors, and `app.css` does not
import `colors.css` yet.

| File                              | What it is                                                   |
| --------------------------------- | ------------------------------------------------------------ |
| `export-figma.js`                 | Exports a Figma file's color variables; runs inside Figma    |
| `<collection>/<mode>.tokens.json` | The exported tokens, one file per mode of a Figma collection |
| `build-css.js`                    | Generates `colors.css` from the token files                  |
| `colors.css`                      | Generated, do not edit                                       |
| `figma-plugin/`                   | The Figma plugin that exports the tokens to a pull request   |
| `build-plugin.js`                 | Bundles `figma-plugin/code.js`, which Figma loads            |

## Where the tokens come from

Two Figma library files hold the variables:

- **Design System Variables**: the palette (`Colors`, mode `PNK` →
  `colors/pnk.tokens.json`). The `Flowbite` mode is the UI kit's original
  palette and is not exported.
- **Design-Bibliothek**: everything that refers to the palette — `01 - Theme`,
  the `02 - …` collections, `Neutral` and `Chart`.

Figma's REST API for variables needs an Enterprise plan, so `export-figma.js`
uses the Plugin API instead and has to run inside Figma.

## Updating the tokens

After publishing a library, click **Export tokens to GitHub** in the right
sidebar of the file (shown when nothing is selected). The plugin exports the
file's color variables, shows which tokens differ from the base branch and,
on **Open pull request**, commits them to a new branch `tokens/figma-…` and
opens a pull request. Each of the two library files exports its own tokens.

The plugin only exports the collections listed in `COLLECTIONS` in
`figma-plugin/main.js`, by their Figma key, so a copy of a library or a scratch
file cannot change the tokens. A new color collection in a library shows up in
the plugin as not exported. To add it, put its key into `COLLECTIONS`, decide
in `build-css.js` how it maps to CSS, and rebuild the plugin.

The plugin does not generate the CSS. In the pull request, run

```sh
npm run tokens:css
```

and commit `colors.css`.

Without the plugin, Claude Code with the Figma connector can run
`export-figma.js` through its `use_figma` tool and write the returned files.

## Installing the plugin

The plugin is not published; everyone who uses it loads it once:

1. In the Figma desktop app, open any design file and choose **Plugins →
   Development → Import plugin from manifest…**, then pick
   `app/tokens/figma-plugin/manifest.json`.
2. Run it from **Plugins → Development → knot dots: Export tokens to GitHub**.
   The first run in a library file adds the sidebar button to that file; this
   needs edit access. With a Dev seat, run it from the plugins in Dev Mode,
   which exports the same way but cannot add the button.
3. The plugin asks for a GitHub token: a
   [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new)
   with the resource owner `knot-dots`, only the repository `knot-dots`, and
   read and write access to _Contents_ and _Pull requests_. Figma keeps it on
   this computer only.

The plugin consists of `main.js`, which runs in Figma's sandbox and calls
`exportColorTokens()`, and `ui.html`, the plugin window that talks to GitHub.
After changing `main.js` or `export-figma.js`, rebuild `code.js`:

```sh
npm run tokens:plugin
```

## How the tokens map to CSS

- `color.text.accent-strong` becomes `--color-text-accent-strong`; palette steps
  are padded, so `color.gray.25` becomes `--color-gray-025`.
- `:root` gets the palette, `02 - System / base`, `01 - Theme / system`,
  `Neutral / light` and `Chart / light`.
- Each mode of `02 - System`, `02 - Module`, `02 - Status` and `02 - Content`
  becomes a class like `.module-goal-setting` that sets the accent tokens
  directly to palette colors, like the hand-written classes in `app.css`.
- Other modes of `Neutral` and `Chart` become classes like `.neutral-dark`.
- Figma can alias a color with an opacity, which DTCG cannot express. Such a
  token has the resolved color as `$value` and the reference in
  `$extensions["de.knotdots.figma-alias"]`; the CSS keeps the reference as
  `rgb(from var(--color-gray-400) r g b / 0.1)`.
