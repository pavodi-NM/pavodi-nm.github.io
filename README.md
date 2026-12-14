# pavodi-nm.github.io

Academic homepage of Pavodi N. Maniamfu, Ph.D. A static site served by GitHub Pages at <https://pavodi-nm.github.io/>. There is no build step.

- `index.html`: all page content in English (the default)
- `fr/index.html`: the same page in French
- `styles.css`: the classic X11 workstation theme, mobile layout and print rules
- `scripts.js`: optional enhancements (Dark / Light switch saved in `localStorage`, expanding sections for print)
- `assets/`: portrait, favicon and the PDF library (`vendor/jspdf`) used to generate the CV
- `sam_annotator/`: SAM Annotator documentation (separate, untouched by the homepage styles)

## Local preview

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>, save changes and refresh. Stop with Ctrl+C.

## Publishing

GitHub Pages publishes from the branch and folder set in the repository's Pages settings. Merging to that branch updates the live site.

## English and French

The site has two pages with the same structure and section IDs: `index.html` (English, default) and `fr/index.html` (French). The **EN | FR** switch in the top menu links them, and search engines find both through the `hreflang` tags in each page's `<head>`.

- **Changing content:** make the same change in both files. Paper titles and journal names stay in English on both.
- **The French page uses `../`** for shared files (`../styles.css`, `../scripts.js`, `../assets/`, `../sam_annotator/`).
- **Script messages** (terminal, CV form, generated CV) are in `scripts.js`. English and French text sit side by side as `SITE.t('English', 'Français')`. The generated CV has two versions, `CV_EN` and `CV_FR`.
- Typing `lang fr` or `lang en` in the terminal switches pages.

## Adding a paper

1. In `index.html` and `fr/index.html`, add an `<article class="pub" id="short-anchor">` inside `#publications`, with the full title, venue and year, and a one-sentence contribution.
2. Only add Paper, Code, Poster, DOI or BibTeX links that exist.
3. Add a dated item to the top of `#news` and move the oldest of the three visible items into the "Older news" disclosure.
4. Update the "Last updated" date in the footer.

## Updating the CV

No CV file is published. Visitors fill in a short form and pass a human check, then the PDF is generated in their browser. Edit `CV_EN` and `CV_FR` in `scripts.js` to change its content. Requests are emailed through Web3Forms once `WEB3FORMS_KEY` is set in `scripts.js`.

## Custom domain: pavodimaniamfu.com

The domain was unregistered on 15 December 2026. Do these steps in order. Adding the `CNAME` file before the DNS works would redirect pavodi-nm.github.io to a domain that doesn't resolve, and the site would go offline.

1. **Register** `pavodimaniamfu.com` with any registrar (for example Cloudflare, Porkbun or Namecheap).
2. **Verify the domain with GitHub** (protects it from takeover): GitHub → Settings → Pages → *Add a verified domain*, then add the TXT record GitHub shows you at your registrar.
3. **Add DNS records** at the registrar:

   | Type  | Host  | Value |
   |-------|-------|-------|
   | A     | @     | 185.199.108.153 |
   | A     | @     | 185.199.109.153 |
   | A     | @     | 185.199.110.153 |
   | A     | @     | 185.199.111.153 |
   | AAAA  | @     | 2606:50c0:8000::153 |
   | AAAA  | @     | 2606:50c0:8001::153 |
   | AAAA  | @     | 2606:50c0:8002::153 |
   | AAAA  | @     | 2606:50c0:8003::153 |
   | CNAME | www   | pavodi-nm.github.io |

   Check with `dig +short pavodimaniamfu.com` (it should list the four A addresses).
4. **Connect it**: repository → Settings → Pages → *Custom domain* → `pavodimaniamfu.com` → Save. This commits a `CNAME` file containing `pavodimaniamfu.com`. If you prefer to add it yourself, create a file named `CNAME` at the repository root with that single line.
5. **Enable HTTPS**: once the certificate is issued (minutes to a day), tick *Enforce HTTPS* on the same page.
6. **Update the site's own references** from `pavodi-nm.github.io` to `pavodimaniamfu.com`:
   - `scripts.js`: the website line in the generated CV's contact header.
   - This README's first lines.

Old links keep working: pavodi-nm.github.io and paths such as `/sam_annotator/` redirect to the same paths on the new domain.
