# Operative Dentistry Exam Review

61 difficult clinical cases. The patients are invented. Every case mixes several topics and has a tempting wrong diagnosis. 56 cases are solved only with information from the 7 lecture files, and almost all of them need two or more lectures. The last 5 are general dental knowledge, and their answers say so. Plain HTML, CSS and JavaScript, with no build step, no accounts and no tracking. Answers are saved only in the student's own browser.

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
| `content/cases/*.json` | The cases, one file per topic. **Edit these.** |
| `content/lectures.json` | The 7 lectures: title, PDF file name, page offset. |
| `assets/js/questions.js` | Generated from `content/`. Do not edit by hand. |
| `assets/img/sources/` | Screenshots cut from the PDFs, one or more per case. |
| `assets/js/app.js`, `assets/css/styles.css` | The website. |
| `tools/build.py` | Checks the content, cuts the screenshots, writes `questions.js`. |

## Change or add cases

Edit the topic file in `content/cases/`. Each case has:

- `title`: the complaint, without giving away the diagnosis
- `covers`: the topics that the case mixes, shown after the answer
- `case`: the patient story
- `hint`: one or two short questions that point to the key finding, without giving the answer
- `ask` and `options`: the multiple choice version. Write the correct option **first**; the build gives it a position from A to D
- `trap`: why students get this case wrong
- `parts`: the open questions with their model answers
- `memory`: a short `hook`, and `also` rows that pair a clue with its answer
- `sources`: the places in the PDFs that hold the answer. Each one names its `lecture`, using the ids in `content/lectures.json`

Use only facts that are in the lectures. The exception is `content/cases/8-general.json`: at most 5 cases, each with a `general` block (where the lectures mention the topic, plus an outside reference) instead of `sources`.

```bash
pip install pymupdf pillow

# Text changes only
python tools/build.py --skip-images

# New cases, or changed page and line numbers
python tools/build.py --pdfs "path/to/the/lecture/PDFs"
```

If case numbers change their meaning, also change `STORE_KEY` in `assets/js/app.js`, so that saved answers are not shown on the wrong case.

The build stops with a clear message if something is missing, for example a memory note or the text that explains the trap.

## How pages and lines are counted

`page` is the page number shown by a PDF reader. Where the number printed on the page is different, the website shows both. `lines` counts every line of text from the top of the page, including headings. For the two tables in "Repair versus Replacement, Part 2", lines are counted from the top of the table column.

## Fonts

Atkinson Hyperlegible Next and Bricolage Grotesque, both under the SIL Open Font License (see `assets/fonts/`).
