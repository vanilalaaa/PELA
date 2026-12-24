"""Smoke test nội dung lộ trình qua API bằng một tài khoản học viên TEST MỚI (chưa làm khảo sát).

    python tools/content/smoke_roadmap.py

Luồng: khảo sát tự đánh giá C2 → Placement rút từ C1 → nộp trống (xếp A1) → Level-Up lên B2, trả lời đúng
→ học 3 Lesson của Topic B2 mới → Final Test 20 câu. Có ghi dữ liệu học của tài khoản này, không dùng tài khoản thật.
"""
import csv
import getpass
import json
import re
import sys
import uuid

from import_roadmap import CSV, call, write

RESULTS = []


def check(name, ok, detail):
    RESULTS.append({"check": name, "ok": bool(ok), "detail": detail})
    write("smoke.json", RESULTS)
    print(f"[{'DAT' if ok else 'LOI'}] {name}: {detail}")


def words(level):
    with CSV.open(encoding="utf-8", newline="") as f:
        return [r for r in csv.DictReader(f) if r["cefr_level"] == level]


def solve(question, pool):
    """Đáp án suy từ CSV; None nếu câu hỏi không thuộc nhóm từ này."""
    prompt, options = question["prompt"], question["options"]
    for r in pool:
        word, meaning = r["word"], r["meaning"]
        if question["type"] == "fill_blank":
            before, _, after = prompt.partition("___")
            if re.fullmatch(re.escape(before) + re.escape(word) + re.escape(after), r["example_sentence"], re.I):
                return word
        elif prompt == word and meaning in options:
            return meaning
        elif prompt == meaning and (question["type"] == "spelling" or word in options):
            return word
    return None


def submission(questions, answers):
    return json.dumps({"answers": [{"answerId": str(uuid.uuid4()), "questionId": q["questionId"], "answer": a}
                                   for q, a in zip(questions, answers)]}).encode()


def placement(token):
    body = json.dumps({"occupation": "other", "learningGoals": ["certificate"], "interests": [],
                       "dailyGoalMinutes": 10, "selfAssessedLevel": "C2"}).encode()
    call("POST", "/onboarding/survey", token, body)
    test = call("POST", "/placement-test/start", token)
    found = sum(solve(q, words("C1")) is not None for q in test["questions"])
    n = len(test["questions"])
    check("Placement C2 rut tu C1", test["orientedLevel"] == "C2" and test["testedLevel"] == "C1" and 10 <= n == found,
          f"dinh huong {test['orientedLevel']}, kiem tra {test['testedLevel']}, {n} cau, {found} cau la tu C1 trong CSV")
    result = call("POST", f"/placement-test/{test['attemptId']}/submit", token, b'{"answers": []}')
    print(f"  nop trong, xep cap {result['placedLevel']}")


def level_up(token):
    test = call("POST", "/level-up-tests", token, b'{"targetLevel": "B2"}')
    answers = [solve(q, words("B2")) for q in test["questions"]]
    found, n = sum(a is not None for a in answers), len(answers)
    check("Level-Up B2 rut duoc cau", n == 20 == found, f"{n} cau, {found} cau la tu B2 trong CSV")
    r = call("POST", f"/level-up-tests/{test['attemptId']}/submit", token, submission(test["questions"], answers))
    check("Level-Up B2 cham dung", r["passed"] and r["cefrLevel"] == "B2",
          f"{r['correctCount']}/{r['totalQuestions']}, cap sau thi {r['cefrLevel']}")


def lessons_and_final_test(token):
    topic = next(t for t in call("GET", "/roadmap?level=B2", token)["topics"] if t["name"] == "Business and Finance")
    for i, lesson in enumerate(sorted(topic["lessons"], key=lambda x: x["orderIndex"])):
        content = call("GET", f"/lessons/{lesson['lessonId']}", token)
        cards = [x["vocab"] for x in content["items"] if x["kind"] == "card"]
        questions = [x["question"] for x in content["items"] if x["kind"] == "question"]
        if i == 0:
            check("Mo Lesson 1 cua Topic B2 moi", len(cards) == 8 and questions,
                  f"{content['topicName']}: {len(cards)} the tu, {len(questions)} cau hoi")
            audio = sum(bool(c["audioUrl"]) for c in cards)
            check("Lesson 1 co audio", audio == len(cards), f"{audio}/{len(cards)} tu co audio_url")
        body = json.dumps({"sessionId": str(uuid.uuid4()), "answers": [
            {"questionId": q["questionId"], "answer": q["correctAnswer"], "attemptNo": 1} for q in questions]}).encode()
        done = call("POST", f"/lessons/{lesson['lessonId']}/complete", token, body)
        print(f"  Lesson {lesson['orderIndex']}: {done['correctCount']}/{done['totalCount']}, {done['starsEarned']} sao")
    path = f"/topics/{topic['topicId']}/final-test"
    test = call("POST", path + "/start", token)
    answers = [solve(q, words("B2")) for q in test["questions"]]
    distinct = len({q["vocabId"] for q in test["questions"]})
    check("Final Test rut du 20 cau", len(answers) == 20 == distinct and None not in answers,
          f"{len(answers)} cau, {distinct} tu khac nhau, {sum(a is not None for a in answers)} cau khop CSV")
    r = call("POST", f"{path}/{test['attemptId']}/submit", token, submission(test["questions"], answers))
    print(f"  nop bai: {json.dumps({k: r.get(k) for k in ('score', 'passed', 'newLevel')})}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    print("Chi dung tai khoan hoc vien TEST moi, chua lam khao sat.")
    email = input("Email hoc vien test: ").strip()
    password = getpass.getpass("Mat khau (khong hien khi go): ")
    token = call("POST", "/auth/login", body=json.dumps({"email": email, "password": password}).encode())["accessToken"]
    try:
        status = call("GET", "/onboarding/survey", token)["status"]
        if status["orientedLevel"] or status["cefrLevel"]:
            sys.exit(f"Tai khoan nay da qua khao sat ({status}); can tai khoan moi. Chua ghi gi.")
        placement(token)
        level_up(token)
        lessons_and_final_test(token)
    finally:
        call("POST", "/auth/logout", token, b"{}")


if __name__ == "__main__":
    main()
