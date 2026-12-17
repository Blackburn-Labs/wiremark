# Style & best practices

The grammar is permissive — order is mostly free, detail is optional, defaults
fill the gaps. These conventions keep your wireframes readable and make the most
of the format. None of them are enforced by the parser; they are habits worth
forming.

## Lean on defaults

The fastest wireframe is the one you barely write. Start with bare component
names and add detail only where it changes the meaning of the sketch.

```wireframe
// Enough to communicate the layout:
Card
  Typography h3
  Img
  Typography ~2
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAEwvPLEpNK0rMTVVQTq1IzC3ISeVSUNDXV3DNyy9Nz1AoyVdIzs_NLc3LTE4sSVUoyUhVyEmszC8tsQIqc04sSgFSCgohlQX56UWJBRmVChnGYBHP3HR0mTojLgCfX7XwbQAAAA)

Reserve real text for the words that matter — a screen title, a primary button,
a key label — and let filler stand in for the rest.

## Pick a token order and keep it

Because keyless properties are order-free, a team can drift into writing the same
component three different ways. Choose one convention and apply it everywhere.
A common, readable choice is **variant/flags first, the text literal last**:

```wireframe
Typography h6 "Acme"
Button contained "Save"
TextField outlined "Email"
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAEyXJSwqAIBAA0L2nGKY7tC-oCyS0HnRKwR8yhd6-qO17u698VIoMAzeKJbAC0L3ks1JxHdwIOJnI-PJ8ieQEJichn9gCbnR_o7nJ6jlYyJeE_5ZIPqB6AHKqGklhAAAA)

The rule matters less than the consistency. Pick one; stick to it.

## Use filler amounts to show hierarchy

Filler is not just a placeholder — its *length* communicates. A short heading and
a long paragraph read as exactly that, even with no real words:

```wireframe
Stack column gap=1
  Typography h4 ~3w      // a short title
  Typography ~4          // a substantial body block
  Typography caption ~6w // a one-line caption
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE12MwQrCMBBE7_2KAc9SxOLNr1DwvIlrE5pkQ7ql9pJvV1oUdI4z783NF34UiowdPynmwA1wUbIDrIQpJvSUz4d3CVyXLH2h7Ba4DvU4Y03bgjA6KQr1uh78sLXDNxs7mVEpqacAI_cFJogd_jVLWb0k1NO8aZJ4H3ziz9K8AHRBXz-8AAAA)

Match the filler to the real content's shape and the wireframe tells the story.

## Name frames, and link with intent

Give every frame a meaningful `#id`, and add `to=#id` wherever a real user would
navigate. The payoff is the inferred flow graph (see
[Frames, anchors & flow](06-frames-and-flow.md)): a few `to=` links turn a pile
of screens into a navigable map for free.

```wireframe
Button "Continue" contained to=#checkout
ListItem "Order history" to=#orders
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE2WNywrCMBBF9_mKYfoLbt3oShDcCF2HdGqCJhMmE2j-3rQUVNzN49x7xiA0i40EAy025hcZgFNV5QR45qQhVUJwfbIh0QTKx8F5ck-u2tFrKHpRioA3mUjA952l4cbxeirGjB_JV_TeMj_EZt_AH7ps_-APv1f80ZutoHkDJwFbA8AAAAA)

## Factor shared chrome once

If two or more screens repeat an app bar, nav rail, or footer, lift it into a
`visible=false` frame and pull it in with `background=#id`. One edit updates
every screen, and each screen's source shows only what is unique to it.

## Keep the indentation clean

Indentation is the whole structure, so treat it with care:

- **Spaces only, never tabs.**
- **Two spaces per level**, consistently.
- Let the indentation mirror the visual nesting — if it is hard to read as text,
  it will be hard to read as a screen.

## Writing for (and as) an agent

wiremark is designed to be easy for LLMs, and the same habits help humans:

- **Use the component list's name.** The vocabulary is MUI-inspired but not
  identical (`Control`, not `Checkbox`/`Switch`; no `Container` or
  `IconButton`). Do not invent or assume components; check the
  [reference](../reference/components.md) if unsure.
- **Do not over-specify.** Every extra prop is a token and a decision. Omit
  anything the default already handles.
- **Prefer precise filler** (`~Nw`, `~Nl`) when length carries meaning, so the
  intent survives a re-render.

## Common mistakes

| Mistake                                   | Fix                                                            |
|-------------------------------------------|----------------------------------------------------------------|
| `TextField Email` (bare text)             | Quote text literals: `TextField "Email"`.                      |
| A quoted string on its own line           | Wrap it in an owner: `Typography "..."`. No bare text nodes.   |
| Indenting with tabs                       | Use spaces only; two per level.                                |
| `to=#dashboard.settings` (deep link)      | Target frames only: `to=#settings`.                            |
| Reaching for `style=` / `sx=` / colors    | Out of scope — hand-drawn is the only render model.            |
| Restating a layout for phone vs. desktop  | No breakpoints; one frame is one screen at one size.           |
| Reading sizing as height-then-width       | Sizing is always `width height`: `Box 240px *`.                |

## What is out of scope

So you do not go looking for them:

- **Theming** — no `style=`, `sx=`, colors, or elevation. Hand-drawn is the
  render model, not one theme among many.
- **Responsive / breakpoints** — a frame is a single screen at a single size.
- **Deep links** — `to=` reaches frames, not elements within them.
