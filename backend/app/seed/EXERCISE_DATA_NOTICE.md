# Exercise catalog data — attribution

`exercise_catalog.json` combines two sources.

## Starter entries (30 records, with media URLs)

Original seed data carried over from the project's first exercise list, with
media hosted on `assets.exercisedb.dev`.

## Imported entries (1289 records)

Converted from [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)
by `convert_exercises_dataset.py`. That dataset is MIT licensed:

> MIT License
>
> Copyright (c) 2026 Hasan Emir Yıldırım
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation and data files (the "Software"),
> to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
> sell copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

### Media was deliberately not imported

The dataset's thumbnails and GIFs are **© Gym visual (https://gymvisual.com/)**,
redistributed in that repository under a separate written permission granted to
its author. Reuse in another project is governed by Gym visual's terms
(https://gymvisual.com/content/3-terms-and-conditions-of-use), so imported rows
carry empty `imageUrls` / `gifUrls` and the UI shows a placeholder tile instead.

To add imagery later, either license it from Gym visual (the media id is the
part of `exerciseId` after `edb_`, e.g. `edb_2gPfomN` -> `2gPfomN`, matching the
dataset's `images/<id>-<media_id>.jpg`) or self-host your own images and fill in
the media fields.

### Fields not present in the source

- `difficulty` — left `null` rather than guessing a level.
- `relatedExerciseIds` — empty; the source has no relationship data.
- `overview` — generated from the record's own equipment, target and secondary
  muscles.
- `exerciseTypes` — `cardio` for cardio body parts, otherwise `strength`.
