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

For now, ask Claude Code with the Figma connector to run `export-figma.js`
in both files: in Design System Variables with
`{ collections: ['Colors'], modes: ['PNK'] }`, in Design-Bibliothek without
options. It writes the returned files here and checks them against the
returned checksums. Then generate the CSS:

```sh
npm run tokens:css
```

Later, our own Figma development plugin can call `exportColorTokens()` and
commit the files to a branch, so that designers can start an export themselves.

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
