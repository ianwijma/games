# Crime or Die: the idea shop

A page with ideas for the game, made to be read on a phone. The owner says Yes, Maybe or No to each one. Nothing in here is
decided: an idea with a Yes still gets its own questions and a row in the decisions before anybody builds it.

## Where is what

| File                 | What                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| `aisles/list.txt`    | Which aisles there are, in which order and in which group                   |
| `aisles/<aisle>.txt` | The ideas of one aisle. To change or add one, this is the only file to edit |
| `ideas.js`           | Reads those files, draws the pictures, keeps the choices                    |
| `app.js`             | The pages: shop, one by one, compare, basket, and the list of an aisle      |
| `play.js`            | The four try-outs                                                           |
| `style.css`          | How it looks. Colours and letters are those of the story book               |
| `page-id.txt`        | The id of the page on Personal Artifacts                                    |

## How an idea is written

```text
T4 🏧 Pull the cash machine [S5 loud duo]
What you do, in one or two short sentences.
> The joke, or what goes wrong.
@ What really happened | https://link-to-the-real-story
```

- **The code** (T4) never changes, because the choices are kept under it. A new idea gets the next free number.
- **`S5`** is the work (`S`, `M`, `L`, or `X` for huge) and the fun, from 1 to 5. Both are a guess.
- **Words after that**, all optional: `quiet` or `loud`, `duo` or `crew`, `fix` (makes something better that is there), `list`
  (was in our plans already), `p2` `p3` `p4` (part of the story, 1 when nothing is there), `pick` (favourite of the writer),
  `yours` (idea of the owner), `core` (needs a change in the shared libraries).
- **The last line** is only for real crimes, always with a link.
- **Keep it short.** The owner has dyslexia.

## Publish, and read the choices

```sh
pa publish docs/crime-or-die/ideas --id "$(cat docs/crime-or-die/ideas/page-id.txt)" --json
pa data "$(cat docs/crime-or-die/ideas/page-id.txt)" list --json
```

`vote:T4` is `yes`, `maybe` or `no`. `made:<number>` is a job somebody kept out of the job machine. To look at the page on this
machine it needs a server, because it fetches the aisles: `npx serve docs/crime-or-die/ideas`.
