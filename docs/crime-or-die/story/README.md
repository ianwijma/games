# Crime or Die: the story book

The story of the game lives here, and the owner reads it as a page that looks like a book. There is no second copy.

- **What is sure:** pages have a label, decided, draft or open. Nobody builds on a draft or an open page.
- **Light on story:** the game stays about blowing stuff up with friends. Little to read, and funny.

## Change something

1. Change a line in [book/story.js](book/story.js), or in [book/names.js](book/names.js) for the list of names.
2. New round? Change the draft on the cover, and add a line to the last page.
3. Check it, with pictures of the pages you changed: `node docs/crime-or-die/story/check.mjs oops top`
4. Publish it to the same page: `pa publish docs/crime-or-die/story/book --id "$(cat docs/crime-or-die/story/page-id.txt)" --json`

| File            | What                                            | When you need it                |
| --------------- | ----------------------------------------------- | ------------------------------- |
| `book/story.js` | All text, page by page                          | Nearly always                   |
| `book/names.js` | The names for the game, one on each line        | For a name                      |
| `book/book.css` | How it looks                                    | For another look                |
| `book/book.js`  | Makes the pages, turns them, draws the pictures | For something the book can't do |

## The marks in story.js

One line is one thing. Page numbers and the list of contents are made by the book itself: a new page is a new `===` block.

| Line                                   | Becomes                                                             |
| -------------------------------------- | ------------------------------------------------------------------- |
| `=== id \| Title`                      | A new page. With `+id` it is in the contents, under its title or under a third part: `\| Other words` |
| `title`                                | Puts the title here, and not below the first label or picture       |
| `[decided] text`, `[draft]`, `[open]`  | The label                                                           |
| `Some text`                            | A paragraph. `**bold**` and `[words](link)` work everywhere         |
| `! text`                               | A big first line                                                    |
| `# text`                               | A small title                                                       |
| `- text`                               | A bullet                                                            |
| `~ text`                               | A note in grey                                                      |
| `6. Title \| text \| new`              | A step. Title and new can be left out                               |
| `> text` and `> -- name`               | A line of a letter, and who signed it                               |
| `Label :: text`                        | A fact with a label                                                 |
| `sign OOPS \| Order Of ...`            | A big shop sign, instead of a title                                 |
| `* OOPS \| Order Of ... \| #oops`      | A small sign that goes to a page. Or to a name in the list: `FINE`  |
| `picture city \| what you see`         | A picture: `city`, `islands`, `land` or `world`                     |
| `zoom #act1 \| city \| Title \| text`  | A small picture that goes to a page                                 |
| `face nana \| Name \| text`            | A face, drawn in `book.js`                                          |
| `door text` ... `end of door`          | Hidden until you open it                                            |
| `names`, `contents`                    | The list of names with hearts, the list of contents                 |
| `reader`                               | A button that says who is reading, to change it                     |

## Hearts and comments

- **Readers:** the page cannot see who looks at it, and a browser keeps nothing for it. So readers have a name, and the book keeps
  the page and the hearts of each one. With one reader it opens as that one, with more it asks. Whoever can open the page can see
  and change all of it.
- **Read the hearts:** `pa data iune4gjm list --prefix like: --json`. The keys are `reader:ian`, `at:ian` and `like:ian:OOPS`.
- **Storage:** that needs the data storage of the page. It is on. For a new page: `pa allow <id> data`, with `pa` 0.3.0 or newer.
- **Comments** in the page: `pa comments iune4gjm --state open --json`.
- **The pictures** of the city and the islands come from the map maker of the game.
