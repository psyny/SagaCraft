# 116 - Standees

Status: Done
Requirements: SET-141, SET-142, SET-143, SET-144, SET-145, DSP-47, CHR-44, CHR-45, CHR-46, CHR-47
Depends on: 04-display-templates, 05-groups-and-encounters, 113-takes-layout-pause-desktops, 114-drags-scatter-float

## Goal

A scene where the characters **stand** on the bottom of the screen as cutouts, the way a visual novel shows who is
there, with each one's values on a bar under it:

1. An Actors Scene layout, **Standee**: each creature's standee picture standing on the scene's bottom, sized by
   the character's height, spread over the scene's width.
2. Every picture carries what is needed to draw it anywhere: its **face crop**, the **side it looks to** and a
   **fill colour** for its transparent parts.
3. A character has a **height**.
4. Display templates get a **Standee** mode: what shows on the bar.

## Out of scope

- Removing a picture's background in the app. The cutout is uploaded already cut (a PNG or WebP with transparency).
- Poses or expressions per scene.

## Design

### Pictures (CHR-44)

A picture value (`domain/ruleset.validate_block`, type `image`) is
`{file_id, face: {x, y, size}, facing: "right" | "left", fill: "#rrggbb" | null, ratio}`:

- `facing`: the side the picture looks to (default right). Asked for characters.
- `fill`: the colour drawn behind the picture's transparent parts wherever a picture needs a background (cards,
  sheets, tokens, icons, lists). None: the place's own background. A standee never uses it.
- `ratio`: width / height, set by the server from the file when the value is saved
  (`services/resources._check_refs`), so a scene lays standees out without reading files.

### A character's pictures (CHR-46, CHR-47)

`resource.presentation["pictures"] = {portraits, standees, standee, token}` (`services/resources.py`):

- `portraits` and `standees`: lists of picture values, each with its own settings; at most the character
  category's count each.
- The **portrait in use** is the value of the type's main picture variable (`TypeDef.picture()`), so cards, sheets
  and lists read it where they always did. `set_pictures` writes it there; `pictures_of` reads the lists back with
  that value as the one in use (a main picture set through its variable joins the portraits). A type without that
  variable keeps the id under `portrait`. With no portrait, `set_pictures` writes the standee picture in use there
  instead, so it shows wherever a portrait does; `pictures_of` knows it by its id and doesn't count it as a portrait.
- A new picture's fill starts as its average colour, a little darker (`components/imageEditor/averageFill.ts`:
  transparent parts don't count; nothing to average: black); `ImageUploader` hands it to `onUploaded`.
- `standee`: the standee in use: the file id of one of its standee pictures, or the name of one of the app's
  silhouettes (`SILHOUETTES` in `services/resources.py`: `man`, `woman`, each with its proportions; `man` when
  nothing else is chosen). Its first standee picture takes the silhouette's place when it is saved.
- `token`: the three sources in order (`TOKEN_SOURCES`: portrait, standee, icon). `services/locations.resource_icon`
  and the browser's `iconOf` take the first the character has.
- A character saved without them has its main picture and its other pictures as portraits.

Sent as the character's `pictures` to who sees its main picture (the DM and its players always), each picture with
its signed `url`; written through `presentation.pictures` (what is left out stays) by the DM and its players. One
is in use while a list has one. The editor: `PictureList` and `TokenOrder` in `saga/CharacterForm.tsx`.

Uploads of the character category keep their transparency (`components/imageEditor/exportImage.ts`
`transparent`): WebP, or PNG where the browser can't encode WebP. Smaller copies keep it too.

Wherever a picture is sent as an icon or a portrait, its `fill` goes with it (`services/locations.resource_icon`,
`services/displays`, the Actors Scene's cards, relationship ends and graph nodes, a document's subject), and
`Picture` and `SvgPicture` draw it behind the picture.

### Height (CHR-45)

`resource.presentation["height"]` (cm, 1 to 10 000; 170 when not set), sent as the character's `height`, written
through `presentation.height` by the DM and by the character's players. In the editor it is right under the name.

### The Standee layout (SET-141)

`set_types/actors_scene.py`: layout `standee`. A tab's settings (`STANDEE_SETTINGS`, `standee_center`):

| Setting | Meaning | Default |
|---------|---------|---------|
| Total height (`standee_height`) | The room for the tallest standee, in % of the scene's height, from its bottom | 75 |
| Tallest character (`standee_max`) | The height in cm that fills that room. A taller character present becomes the measure, and every standee gets smaller | 200 |
| Status bar height (`standee_bar`) | The band at the scene's bottom, edge to edge (0: no bar, no values) | 150 |
| Negative height (`standee_negative`) | How many cm of every character's bottom stay out of the scene (20: each one's lowest 20 cm don't show). It only chooses what shows of the picture: each character keeps the place its height gives it, and what is left of its picture fills that place, so it is drawn bigger | 30 |
| Crowded gap (`standee_gap`) | The least distance between neighbours before a crowded scene makes them smaller, in % of a standee's width, from −50 to 50. Under 0 they may overlap that much first; over 0 they keep that distance | 0 |
| Looking to the centre (`standee_center`) | Pictures are flipped so each looks to the middle of the scene | on |

Order: the tab's order (My order, By group then by name); a drag reorders.

A tab in this layout draws its cards in the style `standee` (`style_of(tab)`); the card style, card size, margins
and float don't apply. A card of that style carries `standee: {ratio, height, facing}` (`ratio` null: not known,
or no picture) and its standee picture in use as its `picture`.

Layout (`stage/sets/actorsScene/layout.ts` `standeeRects`):

- `tallest` is the tallest character setting, or the tallest present when one is taller. A character's
  place is `room × its cm / tallest` px high, `room` being the total height's share of the scene's height. Its
  picture shows all but its lowest `negative` cm in that place (so the whole picture is `cm / (cm − negative)`
  times as tall), its width from the picture's proportions.
- Each viewer's scene is laid out with the standees that viewer has: a player doesn't get hidden creatures, so
  they take no room and don't count as the tallest; the DM has them (ghosts, in their places), as with cards.
- Each has a slot as wide as its picture, at least 110 px (its values' width).
- The slots are spread over the scene's width with the same distance between them and to both edges. One standee
  is in the middle.
- When the space between neighbours would be under the crowded gap, all get smaller (down to 30 %); past it they
  overlap as much as it takes, the first and the last at the scene's edges.
- A standee's values (`slot`) never go past what is its own of the scene: overlapping, the width its neighbours
  leave it.
- The cutout has the scene's card shadow around it (`--card-drop`, as a drop shadow following its outline).

A picture saved without proportions is measured by the browser when it loads (`useStandeeRatios`). A character
standing as a silhouette has it named in its card (`standee.silhouette`), drawn from
`frontend/src/assets/standee-man.webp` or `standee-woman.webp`. In the editor the two are the first entries of
Standee pictures (`PictureList`'s `builtIn`), with no settings and no remove.

### Drawing (SET-142)

Three layers (`ActorsSceneView.tsx`, `Standee.tsx`):

1. The standees (`.standee-slot`): the picture, no frame, no fill.
2. The status bar (`.standee-bar`): 80 % opaque, fading out over 20 px above it.
3. Each character's values (`.standee-info`), on the bar, under its standee: the display template's Standee mode.

### Attention (SET-143)

- **Highlight**: a ray of light falls on the standee from the top of the scene, and the picture glows.
- **Spotlight**: the standee steps to the middle of the row, at its own size, feet on the floor; the others fade.
- Hidden, selected (Build), defeated and the current turn show as on cards (dashed outline, gold outline, grey,
  a "Turn" tag over the name).

### Display templates (DSP-47)

`domain/display.py`: mode `standee` (`STANDEE_MODES`), regions **bottom** (on the status bar) and **hover_over**
(`.standee-hover`: a panel from the top of the status bar up, as tall as what it holds, while the pointer is on
the standee or its values). A template saved without the mode
starts with what its face card shows (its top element, then its bottom ones). The template editor lists it next
to the card modes, with a preview of a standee over a bar.

### Cards and sliders (SET-144, SET-145)

- A card's full picture is cut from its top down (`.card-bg-pic img`).
- The scene's layout sliders (`PlayMenus.tsx` `LayoutSlider`) keep the user's value on the slider and on the scene
  until the server has the last change.

## Tests

- Backend `tests/test_standee.py`: a picture keeps its side, fill and proportions, and the fill goes with its icon;
  portraits and standees with one of each in use; a token's order;
  a character's height; the Standee mode's region and its start from the face card; the layout's settings and
  cards for the DM and for players; a layout the app doesn't have reads as the grid.
- Frontend `layout.test.ts` (standees: sizes by height, a taller character as the measure, even spread, the
  negative height's cut, a crowded scene) and `ActorsSceneView.test.tsx` (standees and their values, looking to the
  centre, the spotlit standee in the middle).
