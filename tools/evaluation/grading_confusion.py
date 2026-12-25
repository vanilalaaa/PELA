"""PER-2: confusion matrix and category-blind detection from an evaluation run. Reads files only, never calls Gemini.

Usage: python tools/evaluation/grading_confusion.py DATASET.csv DETAILS.csv [OUT_DIR]
"""
import csv
import re
import sys
from collections import Counter, OrderedDict
from pathlib import Path

CATEGORIES = ["grammar", "spelling", "word_choice", "punctuation", "repetition", "style"]
NONE = "none"


def split_issues(cell):
    return [tuple(item.split(":", 1)) for item in cell.split("|")] if cell else []


def whole_word_spans(text, part):
    """Same rule as WritingGradingEvaluationTest.occurrences: "in" does not match inside "playing"."""
    left = r"(?<!\w)" if part[0].isalnum() else ""
    right = r"(?!\w)" if part[-1].isalnum() else ""
    return [m.span() for m in re.finditer(left + re.escape(part.lower()) + right, text.lower())]


def predictions(sentence, row):
    issues = split_issues(row["predicted_issues"])
    if row.get("predicted_spans"):
        spans = [tuple(map(int, s.split("-"))) for s in row["predicted_spans"].split("|")]
    else:  # runs before the spans were recorded (v3): the server took the first occurrence
        starts = [sentence.lower().find(original.lower()) for _, original in issues]
        spans = [(at, at + len(original)) for at, (_, original) in zip(starts, issues)]
    return [(category, original, span) for (category, original), span in zip(issues, spans)]


def analyse(dataset, details):
    """dataset: id -> sentence; details: rows of writing-grading-details.csv."""
    matrix, grammar_wrong = Counter(), []
    detection = Counter()
    for row in details:
        if row["status"] != "ok":
            continue
        row_id, sentence = row["row"].zfill(3), dataset[row["row"].zfill(3)]
        expected = [(c, o, whole_word_spans(sentence, o)) for c, o in split_issues(row["expected_issues"])]
        predicted = predictions(sentence, row)

        def hit(p, e):
            return any(p[2][0] < end and start < p[2][1] for start, end in e[2])

        for e in expected:
            touching = [p[0] for p in predicted if hit(p, e)]
            # the right category wins, then a real category, then a style suggestion
            touching.sort(key=lambda c: (c != e[0], c == "style"))
            matrix[(e[0], touching[0] if touching else NONE)] += 1
            detection["expected"] += 1
            detection["found"] += any(c != "style" for c in touching)
        for p in predicted:
            touched = [e for e in expected if hit(p, e)]
            if not touched:
                matrix[(NONE, p[0])] += 1
            if p[0] != "style":
                detection["predicted"] += 1
                detection["real"] += bool(touched)
            if p[0] == "grammar" and not any(e[0] == "grammar" for e in touched):
                kind = "a_wrong_category" if touched else "b_not_an_error" if expected else "c_clean_sentence"
                grammar_wrong.append(OrderedDict(kind=kind, row=row_id, expected=row["expected_issues"],
                                                 predicted="grammar:" + p[1]))
        if not expected:
            detection["clean"] += 1
            detection["clean_flagged"] += any(p[0] != "style" for p in predicted)
    return matrix, grammar_wrong, detection


def ratio(a, b):
    return f"{a / b:.3f}" if b else ""


def main(dataset_path, details_path, out_dir=None):
    with open(dataset_path, encoding="utf-8-sig", newline="") as f:
        dataset = {r["id"].zfill(3): r["sentence"] for r in csv.DictReader(f)}
    with open(details_path, encoding="utf-8-sig", newline="") as f:
        details = list(csv.DictReader(f))
    matrix, grammar_wrong, d = analyse(dataset, details)
    names = CATEGORIES + [NONE]
    table = [["expected\\predicted"] + names]
    table += [[e] + ["" if e == p == NONE else matrix[(e, p)] for p in names] for e in names if e != "style"]
    detection = [["metric", "value", "count"],
                 ["detection_recall", ratio(d["found"], d["expected"]), f"{d['found']}/{d['expected']}"],
                 ["detection_precision", ratio(d["real"], d["predicted"]), f"{d['real']}/{d['predicted']}"],
                 ["clean_sentences_flagged", ratio(d["clean_flagged"], d["clean"]), f"{d['clean_flagged']}/{d['clean']}"]]
    wrong = [["kind", "row", "expected", "predicted"]] + [list(w.values()) for w in grammar_wrong]
    for name, rows in (("confusion", table), ("detection", detection), ("grammar-wrong", wrong)):
        print(f"\n[{name}]")
        for r in rows:
            print(",".join(map(str, r)))
        if out_dir:
            with open(Path(out_dir) / f"writing-grading-{name}.csv", "w", encoding="utf-8", newline="") as f:
                csv.writer(f, lineterminator="\n").writerows(rows)
    print("\ngrammar wrong:", dict(Counter(w["kind"] for w in grammar_wrong)))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    main(*sys.argv[1:])
