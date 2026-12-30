#!/usr/bin/env python3
"""
Builds the website data from the files in content/.

What it does
  1. Reads every content/*.json file (one file per lecture).
  2. Checks the content for missing fields, wrong ids and similar mistakes.
  3. Cuts one or more screenshots out of the lecture PDFs for each case, highlights
     the answer lines and numbers the lines in the left margin.
  4. Writes assets/js/questions.js, which the website loads.

You only need this if you change or add questions. The website itself has no build step.

Usage
  pip install pymupdf pillow
  python tools/build.py --pdfs "path/to/folder/with/the/lecture/PDFs"
  python tools/build.py --skip-images      (text changes only, no PDFs needed)
"""
import argparse
import json
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
IMAGES = ROOT / "assets" / "img" / "sources"
OUTPUT = ROOT / "assets" / "js" / "questions.js"

LEVELS = ("medium", "hard")
HARD_SHARE = 0.75       # three quarters of the cases are hard
MAX_GENERAL = 5         # cases that are not from the lecture PDFs
CONTEXT_LINES = 3      # lines shown above and below the answer
ZOOM = 2.6             # render scale, 72 dpi * 2.6
GUTTER = 30            # width of the line-number margin, in PDF points
MARKER = (255, 232, 92)


# ---------------------------------------------------------------- content

def load_lectures():
    lectures = []
    for path in sorted(CONTENT.glob("*.json")):
        lectures.append(json.loads(path.read_text(encoding="utf-8")))
    return lectures


def validate(lectures):
    errors = []
    questions = [q for lec in lectures for q in lec["questions"]]
    ids = [q["id"] for q in questions]
    if ids != list(range(1, len(ids) + 1)):
        errors.append("Question ids must run 1, 2, 3... in file order with no gaps.")
    for q in questions:
        where = f"Question {q.get('id')}"
        for field in ("topic", "level", "case", "ask", "options", "parts", "memory", "related"):
            if not q.get(field):
                errors.append(f"{where}: missing '{field}'.")
        if q["level"] not in LEVELS:
            errors.append(f"{where}: level must be one of {LEVELS}.")
        if len(q["options"]) != 4:
            errors.append(f"{where}: needs exactly 4 options.")
        if any(not o.get("text") or not o.get("why") for o in q["options"]):
            errors.append(f"{where}: every option needs 'text' and 'why'.")
        if len({o["text"] for o in q["options"]}) != 4:
            errors.append(f"{where}: two options have the same text.")
        if len(q["parts"]) < 2 or any(not p.get("q") or not p.get("a") for p in q["parts"]):
            errors.append(f"{where}: needs at least 2 parts, each with 'q' and 'a'.")
        if bool(q.get("sources")) == bool(q.get("general")):
            errors.append(f"{where}: needs either 'sources' (from the PDFs) or 'general' (not from the PDFs).")
        if "general" in q and not all(q["general"].get(k) for k in ("mention", "reference", "url")):
            errors.append(f"{where}: 'general' needs 'mention', 'reference' and 'url'.")
        if any(s.get("lecture", lectures[0]["id"]) not in {l["id"] for l in lectures} for s in q.get("sources", [])):
            errors.append(f"{where}: a source names a lecture that does not exist.")
        if not q["memory"].get("hook") or len(q["memory"].get("also", [])) < 3:
            errors.append(f"{where}: memory needs a 'hook' and at least 3 'also' rows.")
        for r in q["related"]:
            if r not in ids or r == q["id"]:
                errors.append(f"{where}: related question {r} is not valid.")
        if "\u2014" in json.dumps(q, ensure_ascii=False):
            errors.append(f"{where}: contains an em dash.")
    general = sum("general" in q for q in questions)
    if general > MAX_GENERAL:
        errors.append(f"{general} general knowledge cases, the maximum is {MAX_GENERAL}.")
    hard = sum(q["level"] == "hard" for q in questions) / len(questions)
    if abs(hard - HARD_SHARE) > 0.02:
        errors.append(f"{hard:.0%} of the cases are hard, the target is {HARD_SHARE:.0%}.")
    return errors


def arrange_options(lectures):
    """
    In the content files the correct option is written first. Here it gets a fixed,
    evenly spread position, so A, B, C and D are each correct about as often.
    Questions with 'keepOrder' (numbers in rising order) stay as written.
    """
    questions = [q for lec in lectures for q in lec["questions"]]
    rng = random.Random(2026)
    counts = [0, 0, 0, 0]
    for q in questions:
        if q.get("keepOrder"):
            counts[q["answer"]] += 1
    previous = [None, None]
    for q in questions:
        if q.get("keepOrder"):
            previous = [previous[1], q["answer"]]
            continue
        low = min(counts)
        slots = [i for i in range(4) if counts[i] <= low + 1 and previous != [i, i]]
        slot = rng.choice(slots or range(4))
        counts[slot] += 1
        correct, wrong = q["options"][0], q["options"][1:]
        rng.shuffle(wrong)
        wrong.insert(slot, correct)
        q["options"], q["answer"] = wrong, slot
        previous = [previous[1], slot]
    return counts


# ---------------------------------------------------------------- PDF lines

def text_lines(page, x_range=None, top=0):
    """Text lines of a page from top to bottom, without the page-number footer."""
    words = [w for w in page.get_text("words") if w[4].strip()]
    if x_range:
        words = [w for w in words if x_range[0] <= (w[0] + w[2]) / 2 < x_range[1]]
    words = [w for w in words if w[1] >= top]
    words.sort(key=lambda w: ((w[1] + w[3]) / 2, w[0]))
    lines = []
    for w in words:
        middle, height = (w[1] + w[3]) / 2, w[3] - w[1]
        for line in reversed(lines[-4:]):
            line_middle = (line["y0"] + line["y1"]) / 2
            if abs(middle - line_middle) < 0.45 * min(height, line["y1"] - line["y0"]):
                line["words"].append(w)
                line["y0"], line["y1"] = min(line["y0"], w[1]), max(line["y1"], w[3])
                break
        else:
            lines.append({"y0": w[1], "y1": w[3], "words": [w]})
    for line in lines:
        line["words"].sort(key=lambda w: w[0])
        line["x0"] = line["words"][0][0]
        line["x1"] = max(w[2] for w in line["words"])
        line["text"] = " ".join(w[4] for w in line["words"])
    lines.sort(key=lambda l: (l["y0"] + l["y1"]) / 2)
    footer = page.rect.height * 0.91
    return [l for l in lines
            if len(l["text"]) > 1 and not (l["y0"] > footer and len(l["text"]) < 16)]


def render(page, clip):
    import pymupdf
    from PIL import Image
    pix = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=pymupdf.Rect(*clip), alpha=False)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def highlight(image, boxes):
    """
    Yellow marker effect. The background of each box becomes yellow and the ink on it
    stays dark, so it looks the same on white pages and on coloured tables.
    """
    from PIL import Image, ImageChops
    image = image.copy()
    for box in boxes:
        x0, y0, x1, y1 = (round(v * ZOOM) for v in box)
        area = (max(0, x0), max(0, y0), min(image.width, x1), min(image.height, y1))
        part = image.crop(area)
        paper = max(part.getcolors(part.width * part.height))[1]
        scale = [255 / max(c, 1) for c in paper]
        flat = Image.merge("RGB", [
            band.point(lambda v, s=s: min(255, round(v * s)))
            for band, s in zip(part.split(), scale)])
        image.paste(ImageChops.multiply(flat, Image.new("RGB", part.size, MARKER)), area)
    return image


def cut_text(page, src):
    from PIL import Image, ImageDraw, ImageFont
    column = src.get("column")
    x_range = {"left": (0, 300), "right": (300, 612)}.get(column)
    lines = text_lines(page, x_range, src.get("columnTop", 0))
    marked = {n for a, b in src["lines"] for n in range(a, b + 1)}
    if max(marked) > len(lines):
        raise ValueError(f"page {page.number + 1} has only {len(lines)} lines")
    first = max(1, min(marked) - CONTEXT_LINES)
    last = min(len(lines), max(marked) + CONTEXT_LINES)
    shown = lines[first - 1:last]

    if column:
        left, right = {"left": (44, 301), "right": (301, 556)}[column]
    else:
        left = max(0, min(l["x0"] for l in lines) - 14)
        right = min(page.rect.width, max(l["x1"] for l in lines) + 14)
        for info in page.get_image_info():
            x0, y0, x1, y1 = info["bbox"]
            if y1 > shown[0]["y0"] and y0 < src.get("extendTo", shown[-1]["y1"]) and x1 < page.rect.width:
                right = max(right, x1 + 8)
                left = max(0, min(left, x0 - 8))
    # Cut halfway between two lines, so no neighbouring line is sliced.
    above = lines[first - 2]["y1"] if first > 1 else shown[0]["y0"] - 12
    below = lines[last]["y0"] if last < len(lines) else shown[-1]["y1"] + 12
    top = max(shown[0]["y0"] - 7, (above + shown[0]["y0"]) / 2)
    bottom = min(shown[-1]["y1"] + 7, (below + shown[-1]["y1"]) / 2)

    bottom = src.get("extendTo", bottom)      # optional: include a figure below the text

    image = render(page, (left, top, right, bottom))
    boxes = [(l["x0"] - left - 2, l["y0"] - top - 0.5, l["x1"] - left + 2, l["y1"] - top + 0.5)
             for n, l in enumerate(shown, first) if n in marked]
    image = highlight(image, boxes)

    gutter = round(GUTTER * ZOOM)
    canvas = Image.new("RGB", (image.width + gutter, image.height), "white")
    canvas.paste(image, (gutter, 0))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, gutter - 2, canvas.height], fill=(232, 239, 237))
    font = ImageFont.load_default(size=round(8.5 * ZOOM))
    for n, l in enumerate(shown, first):
        y = ((l["y0"] + l["y1"]) / 2 - top) * ZOOM
        color = (14, 79, 74) if n in marked else (120, 138, 135)
        if n in marked:
            half = min(5.5, (l["y1"] - l["y0"]) / 2) * ZOOM
            draw.rectangle([0, y - half, gutter - 2, y + half], fill=MARKER)
        draw.text((gutter - 14, y), str(n), font=font, fill=color, anchor="rm")
    quote = " ".join(l["text"] for n, l in enumerate(shown, first) if n in marked)
    return canvas, quote


def cut_figure(page, src):
    left, top, right, bottom = src["crop"]
    image = render(page, src["crop"])
    x0, y0, x1, y1 = src["mark"]
    return highlight(image, [(x0 - left, y0 - top, x1 - left, y1 - top)]), src["figure"]


def image_name(q, n):
    return f"q{q['id']:02d}.webp" if n == 0 else f"q{q['id']:02d}-{n + 1}.webp"


def build_images(lectures, pdf_folder):
    import pymupdf
    IMAGES.mkdir(parents=True, exist_ok=True)
    pdfs = {lec["id"]: pymupdf.open(pdf_folder / lec["pdf"]) for lec in lectures if "pdf" in lec}
    kept = set()
    for lec in lectures:
        for q in lec["questions"]:
            for n, src in enumerate(q.get("sources", [])):
                page = pdfs[src.get("lecture", lec["id"])][src["page"] - 1]
                image, quote = (cut_figure if "figure" in src else cut_text)(page, src)
                name = image_name(q, n)
                image.save(IMAGES / name, "WEBP", quality=80, method=6)
                src["_image"] = {"width": image.width, "height": image.height, "quote": quote}
                kept.add(name)
    for path in IMAGES.glob("*.webp"):
        if path.name not in kept:
            path.unlink()


# ---------------------------------------------------------------- output

def page_label(lec, src):
    page = src["page"]
    printed = page + lec.get("printedPageOffset", 0)
    label = f"Page {page}"
    if printed != page:
        label += f" of the PDF (printed as page {printed})"
    return label


def line_label(src):
    if "figure" in src:
        return src["figure"]
    parts = [str(a) if a == b else f"{a} to {b}" for a, b in src["lines"]]
    single = len(src["lines"]) == 1 and src["lines"][0][0] == src["lines"][0][1]
    label = ("Line " if single else "Lines ") + " and ".join(parts)
    if src.get("column"):
        label += f", {src['column']} side of the table"
    return label


def typographic(value):
    """Straight quotes to curly ones, in every text of the content."""
    if isinstance(value, str):
        value = re.sub(r'"([^"]*)"', "\u201c\\1\u201d", value)
        return value.replace("'", "\u2019")
    if isinstance(value, list):
        return [typographic(v) for v in value]
    if isinstance(value, dict):
        return {k: typographic(v) for k, v in value.items()}
    return value


def existing_images():
    """Image sizes and quotes from the last build, used with --skip-images."""
    if not OUTPUT.exists():
        return {}
    text = OUTPUT.read_text(encoding="utf-8")
    data = json.loads(text[text.index("{"):text.rindex("}") + 1])
    return {q["id"]: q.get("sources", []) for q in data["questions"]}


def write_output(lectures):
    old = existing_images()
    by_id = {lec["id"]: lec for lec in lectures}
    out = {"lectures": [{"id": l["id"], "title": l["title"]} for l in lectures], "questions": []}
    for lec in lectures:
        for q in lec["questions"]:
            sources = []
            for n, src in enumerate(q.get("sources", [])):
                before = old.get(q["id"], [])
                image = src.get("_image") or (before[n] if n < len(before) else None)
                if not image:
                    sys.exit(f"Question {q['id']} has no screenshot yet. Run again with --pdfs.")
                origin = by_id[src.get("lecture", lec["id"])]
                sources.append({
                    "image": f"assets/img/sources/{image_name(q, n)}",
                    "width": image["width"], "height": image["height"], "quote": image["quote"],
                    "lecture": origin["title"], "page": page_label(origin, src), "lines": line_label(src),
                })
            words = {k: typographic(q[k]) for k in ("topic", "case", "ask", "options", "parts", "memory")}
            out["questions"].append({
                "id": q["id"], "lecture": lec["id"], "level": q["level"], **words,
                "answer": q["answer"], "related": q["related"], "sources": sources,
                **({"general": typographic(q["general"])} if "general" in q else {}),
            })
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        "/* Generated by tools/build.py from content/. Do not edit by hand. */\n"
        "window.EXAM = " + json.dumps(out, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Build the exam review website data.")
    parser.add_argument("--pdfs", type=Path, help="folder that holds the lecture PDFs")
    parser.add_argument("--skip-images", action="store_true", help="keep the current screenshots")
    args = parser.parse_args()
    if not args.pdfs and not args.skip_images:
        parser.error("give --pdfs FOLDER, or --skip-images for text changes only")

    lectures = load_lectures()
    errors = validate(lectures)
    if errors:
        sys.exit("Content problems:\n  " + "\n  ".join(errors))
    counts = arrange_options(lectures)
    if not args.skip_images:
        build_images(lectures, args.pdfs)
    write_output(lectures)
    total = sum(len(l["questions"]) for l in lectures)
    print(f"Built {total} cases. Correct answers: " +
          ", ".join(f"{k} {v}" for k, v in zip("ABCD", counts)))


if __name__ == "__main__":
    main()
