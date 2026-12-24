#!/usr/bin/env python3
"""Kiểm tools/content/roadmap-A1-C2.csv (UC-18) và tạo review-sheet.csv cho người rà.

Kiểm: đủ 10 Topic / 30 Lesson / 240 từ; (word, part_of_speech) không trùng; mỗi (word, part_of_speech, cefr_level)
có đúng trong nguồn ở tools/content/sources và nguồn chỉ xếp từ đó vào một cấp; đủ nghĩa, IPA, ví dụ; câu ví dụ chứa
nguyên từ (để sinh được câu điền chỗ trống); nghĩa không trùng trong Topic; audio_url, image_url trống.
Quy tắc của chính backend được kiểm ở RoadmapImportRulesTest.

Chạy (từ thư mục gốc repo):
    python tools/content/check_roadmap_csv.py                  # chỉ kiểm
    python tools/content/check_roadmap_csv.py --review-sheet   # kiểm rồi tạo review-sheet.csv (không ghi đè)

Chỉ dùng thư viện chuẩn. Có lỗi thì thoát mã 1.
"""
import csv
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROADMAP = HERE / "roadmap-A1-C2.csv"
REVIEW = HERE / "review-sheet.csv"
SOURCES = [
    HERE / "sources" / "cefrj-vocabulary-profile-1.5.csv",
    HERE / "sources" / "octanove-vocabulary-profile-c1c2-1.0.csv",
]
COLUMNS = ["cefr_level", "topic", "topic_order", "lesson_order", "word", "part_of_speech", "ipa", "meaning",
           "example_sentence", "example_meaning", "image_url", "audio_url"]
TOPICS_PER_LEVEL = {"A1": 3, "A2": 3, "B1": 1, "B2": 1, "C1": 1, "C2": 1}
LESSONS = ["1", "2", "3"]
WORDS_PER_LESSON = 8
# Chia đôi theo cấp: mỗi người 120 từ.
REVIEWERS = {"A1": "Van", "B1": "Van", "C1": "Van", "A2": "Uyen", "B2": "Uyen", "C2": "Uyen"}


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def source_levels(paths=SOURCES):
    levels = defaultdict(set)
    for path in paths:
        for row in read_csv(path):
            levels[(row["headword"], row["pos"])].add(row["CEFR"])
    return levels


def check(rows, levels):
    errors = []
    if rows and list(rows[0]) != COLUMNS:
        errors.append("header does not match the import template")
        return errors
    topics = defaultdict(Counter)
    seen = {}
    meanings = {}
    for line, r in enumerate(rows, start=2):
        def err(msg):
            errors.append("line %d (%s): %s" % (line, r["word"], msg))

        topic = (r["cefr_level"], r["topic"])
        topics[topic][r["lesson_order"]] += 1
        key = (r["word"].lower(), r["part_of_speech"])
        if key in seen:
            err("duplicate of line %d" % seen[key])
        seen.setdefault(key, line)
        meaning = (topic, r["meaning"].lower())
        if meaning in meanings:
            err("same meaning as line %d in this topic" % meanings[meaning])
        meanings.setdefault(meaning, line)
        found = levels.get((r["word"], r["part_of_speech"]), set())
        if found != {r["cefr_level"]}:
            err("source levels are %s, file says %s" % (sorted(found), r["cefr_level"]))
        for column in ("meaning", "ipa", "example_sentence", "example_meaning"):
            if not r[column].strip():
                err("%s is empty" % column)
        if not re.fullmatch(r"/[^/]+/", r["ipa"]):
            err("ipa must be wrapped in slashes")
        if not re.search(r"(?<![a-z])%s(?![a-z])" % re.escape(r["word"].lower()), r["example_sentence"].lower()):
            err("example_sentence does not contain the exact word")
        if r["image_url"] or r["audio_url"]:
            err("image_url and audio_url must stay empty")
    per_level = Counter(level for level, _ in topics)
    if per_level != Counter(TOPICS_PER_LEVEL):
        errors.append("topics per level are %s, expected %s" % (dict(per_level), TOPICS_PER_LEVEL))
    for topic, lessons in topics.items():
        if lessons != Counter({n: WORDS_PER_LESSON for n in LESSONS}):
            errors.append("%s %s: words per lesson are %s" % (*topic, dict(lessons)))
    return errors


def write_review_sheet(rows):
    # "x": không ghi đè bản người rà đang điền. BOM để Excel mở đúng tiếng Việt.
    with REVIEW.open("x", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["reviewer", "ok", "fix", "csv_line"] + COLUMNS[:2] + COLUMNS[3:10])
        # Sắp theo người rà để mỗi người có một khối liền.
        order = sorted(enumerate(rows, start=2), key=lambda x: REVIEWERS[x[1]["cefr_level"]] != "Van")
        for line, r in order:
            out.writerow([REVIEWERS[r["cefr_level"]], "", "", line] + [r[c] for c in COLUMNS[:2] + COLUMNS[3:10]])


def main(argv):
    rows = read_csv(ROADMAP)
    errors = check(rows, source_levels())
    for e in errors:
        print("ERROR " + e, file=sys.stderr)
    if errors:
        return 1
    print("OK: %d topics, %d words" % (len({(r["cefr_level"], r["topic"]) for r in rows}), len(rows)))
    if "--review-sheet" in argv:
        try:
            write_review_sheet(rows)
        except FileExistsError:
            print("ERROR review-sheet.csv already exists; delete it first to recreate it", file=sys.stderr)
            return 1
        print("Wrote " + str(REVIEW))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
