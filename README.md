# Operative Dentistry Exam Review

50 exam review questions taken from the 7 lecture files. Plain HTML, CSS and JavaScript, with no build step, no accounts and no tracking. Answers are saved only in the student's own browser.

To preview it, open `index.html` in any browser.

## Publish on GitHub Pages

1. Create a new repository on GitHub, for example `operative-dentistry-review`.
2. Upload everything inside this folder to it (`index.html` must be at the top level).
3. Open **Settings**, then **Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute or two the site is live at `https://YOUR-USERNAME.github.io/operative-dentistry-review/`.

Do not upload the lecture PDFs. The site does not need them, and `.gitignore` already blocks them for git users.

## Folders

| Path | What it is |
| --- | --- |
| `content/*.json` | The questions, one file per lecture. **Edit these.** |
| `assets/js/questions.js` | Generated from `content/`. Do not edit by hand. |
| `assets/img/sources/` | Screenshots cut from the PDFs, one per question. |
| `assets/js/app.js`, `assets/css/styles.css` | The website. |
| `tools/build.py` | Checks the content, cuts the screenshots, writes `questions.js`. |

## Change or add questions

Edit the lecture file in `content/`. The correct option is always written **first**. The build gives it a position from A to D, unless `keepOrder` is set for numbers in rising order.

```bash
pip install pymupdf pillow

# Text changes only
python tools/build.py --skip-images

# New questions, or changed page and line numbers
python tools/build.py --pdfs "path/to/the/lecture/PDFs"
```

The build stops with a clear message if something is missing, if a question has no memory note, or if there are more than 3 very hard questions.

## How pages and lines are counted

`page` is the page number shown by a PDF reader. Where the number printed on the page is different, the website shows both. `lines` counts every line of text from the top of the page, including headings. For the two tables in "Repair versus Replacement, Part 2", lines are counted from the top of the table column.

## Fonts

Atkinson Hyperlegible Next and Bricolage Grotesque, both under the SIL Open Font License (see `assets/fonts/`).
