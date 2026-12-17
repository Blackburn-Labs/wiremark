# Patterns & recipes

A gallery of common screens, each a complete wireframe you can copy and adapt.
They combine everything from the earlier guides — containers, sizing, text,
filler, anchors, and flow.

## Sign-in screen

A heavily-defaulted login: a column of fields, a "remember me" row, a contained
action that navigates, and some filler below.

```wireframe
Wireframe #login mobile
  Stack column gap=2
    Typography h4 "Sign in"
    TextField "Email" startIcon=Email
    TextField "Password" startIcon=Lock
    Stack row
      Control checkbox
      Typography body1 "Remember me"
      Spacer
      Link "Forgot?" to=#reset
    Button "Sign in" contained to=#dashboard
    Divider
    Typography ~2
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE12QzWrDQAyE73kKsXmChl5NoT-BQg6lDuSs3VVt4d2VkZUmvvTZGzaGmh5n5kOM5sRKX4qZYJuk4wJZPCfaALSGYYAg6ZwLdDg2u5sJcJxH6RTHfob-EVzLXQEu7p7R1fZMKYJ7y8jJwWSo9h6kNNX4T33gNF1E4xo8SBgqdy-gcqkK4EWKqSQIPYXBy3WxV4W8xPkB3Cdlyp4UMrkFakcMpIs4cBnA7UU7sScHJs1WaSKr8fPZTMrfY7cFiiEXihWMOPVeUGOFX_mb43J31eNnt_kFGYV7pVgBAAA)

Techniques: a `Stack column` for the form; a nested `Stack row` with a `Spacer` to
push the link to the right; `to=#…` links that seed the navigation graph; a
bare `Typography ~2` for two lines of placeholder fine print.

## Dashboard: header, nav rail, card grid

The canonical app layout — an `AppBar` across the top, a fixed-width nav rail,
and a three-up card grid filling the rest.

```wireframe
Wireframe #dashboard landscape
  AppBar
    Toolbar
      Typography h6 "Acme"
  Stack row 100% *
    Box 240px *
      List
        ListItem "Home" to=#home
        ListItem "Reports" to=#reports
        ListItem "Settings" to=#settings
    Box * *
      Grid cols=3 gap=2
        Card
          Typography h3 "Card 1"
          Img
          Typography
        Card
          Typography h3 "Card 2"
          Img
          Typography
        Card
          Typography h3 "Card 3"
          Img
          Typography
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE62Qu2rDQBBF-3zFZY0bV3qYdCpsF4kglWVIPZY2krCkWWYXYv2919EiYlDhQLp7mMNlZj5b0V9CvcaqItucmaRCR0NlSzL6BdgZsyfxATgxd-eQPY2GayHTjGheoXZlr5UfFY7KC4S_EUfRGpsfe89XJNvIXAMDH611IU6QO91DvbNvgeNs1fi0IBy1YXF2cmSCBa3QzrVDHTwbaN5lM-_xJm2FkjubpajJZMlcdvCfmOHx3BTqPkWsfgl5Xy_qfylM_rswfarwBtf8p6MFAgAA)

Techniques: sizing apportions the screen (`240px` rail, `*` content); each
`ListItem` links to a frame; each `Card` flattens its children into an implicit
body (no need for explicit `CardContent`).

## Shared chrome with `background=`

When several screens share the same shell, author it once and compose it under
each screen. Put both frames in the document (here, two blocks):

````markdown
```wireframe
Wireframe #shell landscape visible=false
  AppBar
    Toolbar
      Typography h6 "Acme"
  Box 240px *
    List
      ListItem "Home" to=#home
      ListItem "Reports" to=#reports
      ListItem "Settings" to=#settings
```
````

````markdown
```wireframe
Wireframe #reports landscape background=#shell
  Stack column gap=2
    Typography h4 "Reports"
    Grid cols=2 gap=2
      Card
      Card
```
````

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE2WPsY7CMBBE-3zFKHRUpwhd5wKuuEOiOpCoN8mSWOdkrbVB8PcYYono6N54Zqydo1U-KQ2MRejZOTga29CQZ1xssLVjcyIXuADW3m9IEwAHEVdnTurmpVPy_Q39J8p1M3CZrI1cUa0-_BXLZ3BnQ8yNB24jDyh_JIURxSz6RG_2L3vRGKaETuIttOcY7djlVMiqKI6vbbk6W1dT89epnMfWTMvTt_uYHtGIOw8jOvKmKv7vW71uenrfattHI5hq1gC-SNs53gGP6VRKaAEAAA) (loads both frames)

`#shell` is `visible=false`, so it never draws on its own — but `#reports` pulls
it in as a background and renders its own content on top. See
[Frames, anchors & flow](06-frames-and-flow.md) for the full rules.

## Product card with explicit sub-parts

When you want control over a card's regions, use explicit `CardContent` and
`CardActions` children, with the media image as a direct child of the `Card`.

```wireframe
Wireframe #product
  Card
    Img ratio=16:9
    CardContent
      Typography h5 "Product name"
      Typography ~2
    CardActions
      Button "Buy" contained
      Button "Details" variant=outlined to=#detail
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE2WNsQrCQBBE-3zFcPkCBQWFFCY26SwE6yN3JgfJbtjsCWn8di9RLLRaZt7w9hbE38UOHvko7GKjGVBZcekA9dBCrAYuNvvjYa0WVjGpJ10zcJ1HbsWO3YxuB3N5a0BJav4nz-1Xc2qSmabPpoyqTDBlnA2a9MEG8u4Hnn2q-8ngYSVY0oKj9ssOykXuVpq9AL4eyhfUAAAA)

Techniques: `Img ratio=16:9` sets the media aspect ratio; `~2` fills the body
with two sentences; the actions row mixes a contained and an outlined button, the
latter linking onward.

## A form

Forms are just a `Stack column` of inputs. Use `value=` to show a filled-in field,
`required` to flag required ones, and `multiline` for text areas.

```wireframe
Wireframe #new-account mobile
  Stack column gap=2
    Typography h4 "Create account"
    TextField "Full name" required
    TextField "Email" startIcon=Email required value="you@example.com"
    TextField "Password" startIcon=Lock required
    TextField "Bio" multiline filler=blocks
    Stack row
      Control checkbox checked
      Typography body1 "I agree to the terms"
    Button "Create account" contained to=#welcome
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE3VQTUvDQBC991cM27OC4jUgLRYKHgQFz5PNNFk6uxMnsyb59y5JEbV4mg_em_fmvQelk2Ik2CYab9B7yckgSh2YNgCvhv4MXjjHBC321X1ZArzNvbSKfTdD9wBur4RGcGG7FUKTHQJxA-6QmSEVEQdKH7lINn8hTxEDOxgM1Y5eUrUsvuHwiZypcrPkR5ow9ky3XuKV0gsOwyja_Lz0LOWD_3R3QRzEzBY4JIJTYCatai6cYcGuAaiMywSwl2QqDL4jf65lWpvL4V_B1NLMd-COgK0SgQlYVwppHFbfu2wm6Sq9knYyLG6awqm2I3H5lDZfHJJKQKoBAAA)

## A settings list

`List` of `ListItem`s makes a navigable menu; each item can link to its own
screen.

```wireframe
Wireframe #settings mobile
  Stack column
    AppBar
      Toolbar
        Typography h6 "Settings"
    List
      ListItem "Profile" to=#profile
      ListItem "Notifications" to=#notifications
      ListItem "Privacy" to=#privacy
      ListItem "About" to=#about
```

[Edit online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAE22NQQrCMBBF9z3FkN7BnYu6E0SECq4nIW0Hm0xIpkJvb5tUEeruv-Hx5kHRdhGdhTpZEfJ9AseaRlsBtILmCYbHyfkFAZoQThjzBLgzj_pLC8-B-4hhmGE4gGq3nMrChZJs5jrPYh2oW-Ru-aRA-FiHAjvpykIdGRRin4rqf09_qvRCM3-qGXZSo3mSouA6qzddyMevCQEAAA)

## Where to go next

- Tighten your style with the [style guide](08-style-guide.md).
- Look up any component in the [reference](../reference/components.md).
