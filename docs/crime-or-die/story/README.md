# Crime or Die: the story book

The story of the game lives in [index.html](index.html), a book that the owner reads as a page. It is the only place for the
story: no second copy in Markdown.

- **What is sure:** every page of the book has a label, decided, draft or open. Nobody builds on a draft or an open page.
- **Light on story:** the game stays about blowing stuff up with friends. Little to read, and funny.
- **To change it:** edit `index.html`, add a line to "To be continued" on the last page, and publish the folder again to the same
  page. The id of that page is in `page-id.txt`:
  `pa publish docs/crime-or-die/story --id <id> --json`.
- **Pictures:** `img/city.webp` and `img/islands.webp` come from the map maker of the game. The faces, the mainland and the world
  are drawn by the page itself.
