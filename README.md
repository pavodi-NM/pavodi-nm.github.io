# pavodi-nm.github.io

Academic homepage of Pavodi N. Maniamfu, Ph.D. A static site served by GitHub Pages at <https://pavodi-nm.github.io/>. There is no build step.

- `index.html`: all page content (one scrollable page)
- `styles.css`: the classic X11 workstation theme, mobile layout and print rules
- `scripts.js`: optional enhancements (Dark / Light switch saved in `localStorage`, expanding sections for print)
- `assets/`: portrait, favicon and the public CV
- `sam_annotator/`: SAM Annotator documentation (separate, untouched by the homepage styles)

## Local preview

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>, save changes and refresh. Stop with Ctrl+C.

## Publishing

GitHub Pages publishes from the branch and folder set in the repository's Pages settings. Merging to that branch updates the live site.

## Adding a paper

1. In `index.html`, add an `<article class="pub" id="short-anchor">` inside `#publications`, with the full title, venue and year, and a one-sentence contribution.
2. Only add Paper, Code, Poster, DOI or BibTeX links that exist.
3. Add a dated item to the top of `#news` and move the oldest of the three visible items into the "Older news" disclosure.
4. Update the "Last updated" date in the footer.

## Replacing the CV

Overwrite `assets/Pavodi_Maniamfu_CV.pdf`, keeping the filename. Every link on the page points to that path.
