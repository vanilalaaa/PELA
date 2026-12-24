"""Nhập CSV lộ trình qua API Admin (UC-18). Mỗi bước dừng lại nếu bước trước có gì bất thường.

    python tools/content/import_roadmap.py               # chỉ liệt kê Topic
    python tools/content/import_roadmap.py --upload      # tới bước xem trước, ghi mọi cảnh báo, không lưu
    python tools/content/import_roadmap.py --save        # xem trước, rồi lưu nháp khi không có lỗi hay cảnh báo nào
    python tools/content/import_roadmap.py --publish     # như --save, đối chiếu Topic đã lưu rồi phát hành
    python tools/content/import_roadmap.py --diff        # liệt kê từ có nội dung khác CSV, không ghi
    python tools/content/import_roadmap.py --update      # như --diff, hỏi xác nhận rồi sửa các từ đó (cả Topic đã phát hành)

Email và mật khẩu nhập từ bàn phím; mật khẩu và token chỉ nằm trong bộ nhớ, không ghi ra đâu.
Kết quả ghi vào backend/build/roadmap-import/ (git bỏ qua).
"""
import collections
import csv
import getpass
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

API = "http://localhost:8080/v1"
ROOT = Path(__file__).resolve().parents[2]
CSV = ROOT / "tools/content/roadmap-A1-C2.csv"
OUT = ROOT / "backend/build/roadmap-import"
# Trường API -> cột CSV. Topic đã phát hành chỉ cho sửa nội dung, không sửa chữ hay từ loại (UC-18 A1, K24)
CONTENT = {"meaning": "meaning", "ipa": "ipa", "exampleSentence": "example_sentence",
           "exampleMeaning": "example_meaning"}
WAITING = ("queued", "processing")
# Lưu 240 từ là hàng trăm câu SQL chạy lần lượt tới Supabase ở xa, có thể mất vài phút
TIMEOUT_SECONDS = 600


def call(method, path, token=None, body=None, content_type="application/json"):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if body is not None:
        headers["Content-Type"] = content_type
    request = urllib.request.Request(API + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        sys.exit(f"HTTP {error.code} {method} {path}: {error.read().decode('utf-8', 'replace')[:500]}")
    except TimeoutError:
        sys.exit(f"Qua {TIMEOUT_SECONDS} giay chua xong: {method} {path}. Backend co the van dang chay; "
                 "doi vai phut roi chay lai, script tu bo qua phan da xong.")
    except urllib.error.URLError as error:
        sys.exit(f"Khong goi duoc backend {API}: {error.reason}")


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def list_topics(token):
    rows, page = [], 1
    while True:
        result = call("GET", f"/admin/topics?page={page}&limit=50", token)
        rows += result["items"]
        if not result["items"] or len(rows) >= result["total"]:
            break
        page += 1
    rows.sort(key=lambda t: (t["cefrLevel"], t["orderIndex"]))
    write("topics.json", rows)
    print(f"\n{len(rows)} Topic:")
    for t in rows:
        print(f"  {t['cefrLevel']} #{t['orderIndex']} {t['name']} | {t['lessonCount']} lessons, {t['wordCount']} words"
              f" | {t['status']}")
    return rows


def upload(token):
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nroadmap_csv\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{CSV.name}"\r\n'
        "Content-Type: text/csv\r\n\r\n"
    ).encode() + CSV.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    job = call("POST", "/admin/imports", token, body, f"multipart/form-data; boundary={boundary}")
    job_id = job["jobId"]
    print(f"\nJob {job_id}")
    for _ in range(60):
        job = call("GET", f"/admin/imports/{job_id}/roadmap", token)
        if job["status"] not in WAITING:
            break
        time.sleep(1)
    write("preview.json", job)
    issues = job.get("issues") or []
    print(f"status={job['status']} canSave={job['canSave']} topics={len(job.get('topics') or [])} issues={len(issues)}")
    for issue in issues:
        print("  " + json.dumps(issue, ensure_ascii=False))
    return job


def expected():
    """(cấp, tên) -> (thứ tự, số Lesson, số từ) theo CSV."""
    lessons, words, orders = collections.defaultdict(set), collections.Counter(), {}
    with CSV.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            key = (r["cefr_level"], r["topic"])
            orders[key] = int(r["topic_order"])
            lessons[key].add(r["lesson_order"])
            words[key] += 1
    return {k: (orders[k], len(lessons[k]), words[k]) for k in orders}


def save(token):
    job = upload(token)
    if job["status"] != "preview_ready" or not job["canSave"] or job.get("issues"):
        sys.exit("Ban xem truoc co loi hoac canh bao: KHONG luu.")
    print("Dang luu, co the mat vai phut, dung tat cua so...")
    saved = call("POST", f"/admin/imports/{job['jobId']}/roadmap/save", token)
    write("saved.json", saved)
    print(f"Da luu {len(saved['savedTopicIds'])} Topic nhap.")


def verify(rows):
    """Trả các Topic của CSV theo thứ tự cấp; dừng nếu lệch với CSV hoặc trùng thứ tự trong một cấp."""
    count = collections.Counter((t["cefrLevel"], t["orderIndex"]) for t in rows)
    clash = [k for k, n in count.items() if n > 1]
    stored = {(t["cefrLevel"], t["name"]): t for t in rows}
    wrong = [k for k, want in expected().items() if k not in stored or want != (
        stored[k]["orderIndex"], stored[k]["lessonCount"], stored[k]["wordCount"])]
    if clash or wrong:
        sys.exit(f"Doi chieu KHONG khop: trung thu tu {clash}, lech {wrong}. Khong phat hanh.")
    print("Doi chieu khop: khong trung thu tu, moi Topic moi dung so Lesson va so tu.")
    return [stored[k] for k in expected()]


def publish(token, topics):
    results = []
    for t in topics:
        if t["status"] == "published":
            print(f"  bo qua (da phat hanh): {t['cefrLevel']} {t['name']}")
            continue
        r = call("POST", f"/admin/topics/{t['topicId']}/publish", token)
        results.append({"cefrLevel": t["cefrLevel"], "name": t["name"], "topicId": t["topicId"],
                        "status": r["topic"]["topic"]["status"], "notifiedLearners": r["notifiedLearners"]})
        write("published.json", results)
        print(f"  {t['cefrLevel']} {t['name']}: {results[-1]['status']}, bao {r['notifiedLearners']} learner")


def content_changes(token, topics):
    """[(Topic, [phần sửa của từng từ])] cho các từ có nội dung khác CSV; dừng nếu tập từ của một Lesson lệch CSV."""
    wanted = collections.defaultdict(dict)
    with CSV.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            wanted[(r["cefr_level"], r["topic"])][(int(r["lesson_order"]), r["word"], r["part_of_speech"])] = r
    result, log = [], []
    for t in topics:
        rows = wanted[(t["cefrLevel"], t["name"])]
        detail = call("GET", f"/admin/topics/{t['topicId']}", token)
        stored = {(lesson["orderIndex"], w["word"], w["partOfSpeech"]): w
                  for lesson in detail["lessons"] for w in lesson["words"]}
        if stored.keys() != rows.keys():
            sys.exit(f"{t['cefrLevel']} {t['name']}: tap tu lech CSV {sorted(map(str, stored.keys() ^ rows.keys()))}. "
                     "Khong sua gi.")
        edits = []
        for key, w in stored.items():
            changed = {field: rows[key][column].strip() for field, column in CONTENT.items()
                       if (w[field] or "") != rows[key][column].strip()}
            if changed:
                edits.append({"vocabId": w["vocabId"], **changed})
                log.append({"cefrLevel": t["cefrLevel"], "topic": t["name"], "word": key[1],
                            "before": {field: w[field] for field in changed}, "after": changed})
        if edits:
            result.append((t, edits))
    write("content-diff.json", log)
    print(f"\n{len(log)} tu khac CSV:")
    for c in log:
        print(f"  {c['cefrLevel']} {c['topic']} | {c['word']}")
        for field, value in c["after"].items():
            print(f"    {field}: {c['before'][field]} -> {value}")
    return result


def update(token, topics):
    changes = content_changes(token, topics)
    if not changes:
        return
    if input(f"Go 'yes' de sua {sum(len(e) for _, e in changes)} tu tren {API}: ").strip() != "yes":
        sys.exit("Khong sua gi.")
    # Giữ bản trước khi sửa: content-diff.json bị ghi đè ở lần đối chiếu cuối
    (OUT / "content-diff.json").replace(OUT / f"content-updated-{time.strftime('%Y%m%d-%H%M%S')}.json")
    for t, edits in changes:
        call("PATCH", f"/admin/topics/{t['topicId']}", token, json.dumps({"words": edits}).encode())
        print(f"  {t['cefrLevel']} {t['name']}: da sua {len(edits)} tu")
    if content_changes(token, topics):
        sys.exit("Van con tu khac CSV sau khi sua.")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode not in ("", "--upload", "--save", "--publish", "--diff", "--update"):
        sys.exit(__doc__)
    email = input("Email Admin: ").strip()
    password = getpass.getpass("Mat khau (khong hien khi go): ")
    login = json.dumps({"email": email, "password": password}).encode()
    token = call("POST", "/auth/login", body=login)["accessToken"]
    try:
        rows = list_topics(token)
        if mode == "--upload":
            upload(token)
        elif mode == "--diff":
            content_changes(token, verify(rows))
        elif mode == "--update":
            update(token, verify(rows))
        elif mode in ("--save", "--publish"):
            if not {(t["cefrLevel"], t["name"]) for t in rows} & expected().keys():
                save(token)
                rows = list_topics(token)
                write("topics-after-save.json", rows)
            topics = verify(rows)
            if mode == "--publish":
                publish(token, topics)
                list_topics(token)
    finally:
        call("POST", "/auth/logout", token, b"{}")
    print(f"\nDa ghi ket qua vao {OUT}")


if __name__ == "__main__":
    main()
