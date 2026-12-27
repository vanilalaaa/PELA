# Công cụ và nội dung học

| Tệp | Nội dung |
|---|---|
| [`roadmap-A1-C2.csv`](roadmap-A1-C2.csv) | Lộ trình A1–C2 (10 Topic, 240 từ), đúng template import CSV lộ trình (UC-18) |
| `review-sheet.csv` | Phiếu rà, không lưu trong git và không dùng để import; tạo bằng `python tools/content/check_roadmap_csv.py --review-sheet` |
| [`check_roadmap_csv.py`](check_roadmap_csv.py) | Kiểm `roadmap-A1-C2.csv` với nguồn |
| [`import_roadmap.py`](import_roadmap.py) | Nhập CSV qua API Admin: xem trước, lưu nháp, đối chiếu, phát hành; `--diff` và `--update` đưa nội dung từ đã sửa trong CSV lên Topic đã có |
| [`smoke_roadmap.py`](smoke_roadmap.py) | Smoke test Lesson, Final Test, Placement, Level-Up bằng tài khoản học viên test mới |
| [`sources/`](sources/) | Tệp nguồn gốc, giữ nguyên nội dung |
| [`gen_writing_seed.py`](gen_writing_seed.py) | Sinh seed đề Writing |

## Giấy phép của `roadmap-A1-C2.csv`

### C1 và C2: CC BY-SA 4.0

Danh sách từ, nghĩa và ví dụ của các dòng cấp C1 và C2 được phát hành theo [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).

- Nguồn: Octanove Vocabulary Profile C1/C2 (ver 1.0), do [Octanove Labs](http://www.octanove.com/) tạo, lấy từ [openlanguageprofiles/olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj).
- Thay đổi so với nguồn: chọn 48 từ, nhóm thành Topic và Lesson, thêm IPA, nghĩa tiếng Việt và ví dụ.
- Khi chia sẻ lại phần này phải ghi nguồn, nêu thay đổi và giữ cùng giấy phép.

### A1 đến B2: trích dẫn CEFR-J

Từ, từ loại và cấp lấy từ CEFR-J Vocabulary Profile v1.5. Bản quyền thuộc Tono Laboratory, TUFS (Tokyo University of Foreign Studies); được dùng miễn phí cho nghiên cứu và thương mại nếu trích dẫn đúng:

> The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020.

Chi tiết nguồn và phần do AI soạn: [`docs/content/SOURCES.md`](../../docs/content/SOURCES.md).
