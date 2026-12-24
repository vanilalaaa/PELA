# Nguồn nội dung học

## Lộ trình từ vựng A1–C2

Tệp nội dung: [`tools/content/roadmap-A1-C2.csv`](../../tools/content/roadmap-A1-C2.csv) (10 Topic, 30 Lesson, 240 từ; nạp qua import CSV lộ trình, UC-18).

Tệp nguồn ở [`tools/content/sources/`](../../tools/content/sources/), tải ngày 24/12/2026 từ [openlanguageprofiles/olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj), commit `d4e45b75b38f27b30dfc5c44d8c571aec7e7092f`, giữ nguyên nội dung. Repo nguồn không có tệp LICENSE riêng; điều khoản sử dụng nằm trong [`README.md`](../../tools/content/sources/README.md) gốc, lưu kèm.

| Cấp | Nguồn | Tệp | Điều khoản |
|---|---|---|---|
| A1, A2, B1, B2 | CEFR-J Vocabulary Profile v1.5 | `cefrj-vocabulary-profile-1.5.csv` | Bản quyền thuộc Tono Laboratory, TUFS (Tokyo University of Foreign Studies). Dùng miễn phí cho nghiên cứu và thương mại nếu trích dẫn đúng |
| C1, C2 | Octanove Vocabulary Profile C1/C2 v1.0, Octanove Labs | `octanove-vocabulary-profile-c1c2-1.0.csv` | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

### Trích dẫn

- The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020.
- Octanove Vocabulary Profile C1/C2 (ver 1.0). Created by [Octanove Labs](http://www.octanove.com/). Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

(Ngày 1/20/2020 trong trích dẫn CEFR-J là ngày Open Language Profiles lấy dữ liệu, ghi theo README gốc.)

### Phần lấy từ nguồn và phần tự soạn

- Lấy đúng như nguồn: `word`, `part_of_speech`, `cefr_level`. Từ được nguồn xếp vào nhiều cấp với cùng từ loại thì không dùng.
- Thay đổi so với nguồn: chỉ chọn 240 từ, nhóm thành Topic và Lesson, thêm nghĩa, IPA và ví dụ.
- Do AI soạn: `topic`, `ipa` (giọng Mỹ), `meaning`, `example_sentence`, `example_meaning`. Cấp độ đối chiếu tự động với nguồn: khớp 240/240.
  - A2, B2, C2 (120 từ): Uyên rà ngày 24/12/2026; đã sửa theo review #57.
  - A1, B1, C1 (120 từ): Văn báo đã rà xong ngày 24/12/2026. Sau review #57, AI rà lại các câu điền từ có nhiều đáp án đúng và viết lại 73 câu ví dụ kèm câu dịch; Văn chưa đọc lại các câu này.
- Các từ cấp C1 và C2 trong tệp nội dung là phần phái sinh từ nguồn CC BY-SA 4.0: khi chia sẻ lại phải ghi nguồn và giữ cùng giấy phép.

Kiểm tệp nội dung với nguồn: `python tools/content/check_roadmap_csv.py`.
