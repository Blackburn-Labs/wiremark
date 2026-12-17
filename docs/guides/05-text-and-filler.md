# Text & filler

Wireframing should be fast, so in wiremark **text is opt-in**. You can write the
real words when they matter, or let the renderer generate placeholder **filler**
when they do not — and control how much filler and in what style.

## Real text

To draw specific text, give a quoted literal. On a text-bearing component it
resolves to the label/content:

```wireframe
Typography h4 "Sign in"
Button "Save" contained
ListItem "Settings" to=#settings
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE2WNOw4CMQwF-5zCcq5AS0OHRAdSagu8iSXiRIlZbW6_KfgUlG9GTxOk8dIoM3jeKNcnO4DbqCU2qmlAOgBeJSqI4jSnl1nRiWhlhHtRI1F-THORbmfjPB2bicaOYOXo-3s5F36pL_xvfc5uB33reB6aAAAA)

Quoting is mandatory for text (see [the quoting rule](03-syntax-and-structure.md#the-quoting-rule)).

Typography labels word-wrap to their container's width, like real MUI
Typography; add `noWrap` to pin a single line trimmed with a trailing `…`
instead. Other text (buttons, table cells, labels in rows) is single-line and
trims with `…` when its box is too narrow — give the element (or its
container) more width to show the full string.

## Filler: when the words do not matter yet

Omit the text and a text-bearing component draws placeholder filler at the
variant's size. This is the fastest way to block out a screen:

```wireframe
Typography h3        // a heading-sized line of filler
Typography           // one body-sized line of filler
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE23LMQqAMAxG4d1T_OAsHbyK4BxpagNpU-piPb0dBBF88_tWqRwqJcbIJ6WiPABLK7ZXKrEhznhyDoTI5CXv0yEXe6hkhgUEUeX6hW8dWv828-3f3YA_ulyEAAAA)

| Written                  | Result                                            |
|--------------------------|---------------------------------------------------|
| `Typography`             | One line of filler at the variant's default size. |
| `Typography "Real text"` | Exactly that text.                                |
| `Typography ~3`          | About 3 lines/sentences of filler.                |
| `Typography ~5w`         | About 5 words of filler (good for headings).      |
| `Typography ~2l`         | About 2 lines of filler (explicit line unit).     |
| `Typography ___`         | Coarse visual hint: `_` short, `__` medium, `___` long. |

## Filler amount: `~N[unit]`

The precise control is `~N` with an optional unit suffix:

- `~N` — N units (sentences/lines, scaled to the variant).
- `~Nw` — N words.
- `~Nl` — N lines.

```wireframe
Stack column
  Typography h4 ~4w        // a ~4-word heading
  Typography ~2            // ~2 sentences of body
  Typography ~3l           // ~3 lines
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE2XLMQrDMBBE0d6nGEhtDLFv4kDqjbS2RKRdITk4anz2qEgRnOn-wLv7zEumyLjwm2IK3AHzRuYJo-EVpSVwq0nXTMlVuAnHtOO7YQC17nfNFo7JelnP4rjiZ020o7BsLIYLdMFDbf1DYzihEcELl-4D6jQfWLIAAAA)

When a specific length matters, prefer `~Nw` / `~Nl`.

## Underscore shorthand

A run of underscores is a lazy, *visual* length hint — the source roughly "looks
like" the length it produces:

```wireframe
Stack column
  Typography h5 __         // medium-length heading
  Typography ___           // long line of body filler
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE13LMQrDMAxG4T2n-KFzyNSTtNDRqLFsi0qyMQnUt28IFErf9obvIZ1TJ2Nc-E3WlCfgttH6wlp1Nz8WuI9Wc6dWBsoVIeDbssA4ym6zsuetoDBF8fyvwo85lVbPUHFGTXjWOJBElfv0AQDTdH6RAAAA)

It maps to coarse buckets (`_` short, `__` medium, `___` long). Use `~N` when you
need precision.

## Filler style: `filler=`

`filler=` sets the *visual style* of generated filler. It comes in three styles:

- `squiggle` — faux-handwritten lines (the Balsamiq look).
- `lorem` — lorem-ipsum-style real-ish words.
- `blocks` — grey bars.

You can set it at two levels.

**Frame-level** — the default for the whole frame, on the `Wireframe` root:

```wireframe
Wireframe #screen filler=squiggle
  Typography h3
  Typography
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAEwvPLEpNK0rMTVVQLk4uSk3NU0jLzMlJLbItLizNTE_PSeVSUAipLMhPL0osyKhUyDBG4XMBAEVo7zQ_AAAA)

**Per-element** — overrides the frame default for one element. Any
text-displaying component (`Typography`, a `TextField` value, `Link`, `Chip`,
`ListItem`, ...) may carry its own `filler=`:

```wireframe
Wireframe #screen filler=squiggle
  Typography h3                 // squiggle (inherits the frame default)
  Typography body1 filler=lorem // lorem (local override)
  TextField "Notes" filler=blocks
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE12Nuw7CMBAE-3zFKTShihA1LSUVErUTr-MTlzicnQj_PY_IBWy1xc7sjRVOzQjaxV6BiRyLQE_xsfAwCCqia57DoGb2mfyR_tO2VLbU8OShnCIlD9q8Fs4skva_oi7YfChfEhTjR7SVRkJvhMIKVbb4knimM0Ms1ZeQEOuCdu_tPVYv3Ip048cAAAA)

**Precedence:** an element's own `filler=` wins over the frame default; if
neither is set, the renderer's own default applies.

> `filler=` controls *style only*. The *amount* of filler is still the `~N` /
> underscore mechanism above. The two are independent: `Typography ~3 filler=lorem`
> is three sentences, drawn in the lorem style.
>
> Note also that `filler=` is **not** theming — it shapes placeholder content,
> not the look of the wireframe. wiremark has no `style=`/`sx=`; hand-drawn is
> the one render model.

## Font

Text is drawn in [Comic Neue](https://comicneue.com/), a hand-drawn face that
wiremark **embeds in every SVG** — the wireframe looks the same wherever it is
opened, with nothing to install.

To use a different font, add one top-level `Font` line anywhere in the file
(like `Flow`, it applies to the whole document):

```wireframe
Font "Patrick Hand"

Wireframe #login mobile
  Typography h4 "Sign in"
  Button "Continue" contained
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAEw3MMQqAMAxG4b2n-IlX8AQK4igoOEeNNaiJlDp4e7s9-OB1bhk0cE66nujZNgph1iR74ltQXR7VcPuilwRg-h6PiZ_jw1GDRo0GNSrSvDm7gdoyVHuFsJZiNdnCDxw4_ehlAAAA)

The font is **not** embedded for you: it must be installed on the viewer's
machine or loaded by the page showing the wireframe (a host app can also hand
wiremark the font file to embed). If it is missing, text falls back to Comic
Neue, then Comic Sans MS.

wiremark measures text to size and wrap it, so a font noticeably wider or
narrower than the default needs its measurements adjusted:

```wireframe
Font "Brand Hand" width=0.85 leading=1.3
```

- `width=` — how wide the font runs compared with the default (`1` = same,
  `0.85` = 15% narrower). Default `1`.
- `leading=` — line height as a multiple of the font size. Default `1.4`.

`Patrick Hand` and `Architects Daughter` are pre-measured and need neither.
`Font "Comic Neue"` means the default. A family name may contain letters,
digits, spaces, `-`, `_`, and `.`.

## Which components take filler

Any text-bearing element: `Typography`, `Button` (its label), `TextField` (label
and value), `Link`, `Chip`, `ListItem`, and similar. Non-text elements (`Box`,
`Divider`, `Img`, `Control`, ...) do not. The
[component reference](../reference/components.md) notes filler behavior per
component.

Next: [Frames, anchors & flow](06-frames-and-flow.md).
