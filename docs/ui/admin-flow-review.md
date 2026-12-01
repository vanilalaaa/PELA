# Rà soát luồng Admin web (Figma ↔ SRS v4.3)

Lập 02/12/2026, chỉ đọc Figma (file `1lvmT8y6aAhsOYil7blaXE`, section [WEB ADMIN · 1440](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=975-56367), 120 frame). Đối chiếu UC-15…UC-20, UC-29, UC-30; BR-14, BR-33, BR-34, BR-35, BR-37; AS-15; Admin.Navigation; UI-4. Điểm trùng [design-gaps.md](design-gaps.md) chỉ dẫn chiếu GAP, không ghi lặp. Trạng thái mỗi mục: `cần duyệt` → `đã duyệt` / `bỏ`.

Xử lý ở đâu: **Figma** = nhờ chỉnh thiết kế · **Code** = làm trong admin-web · **Backend** = hỏi API/đặc tả ([api-requests.md](../api-requests.md)).

Phạm vi đọc: `get_metadata` cả section, `get_design_context` (không ảnh) cho Sidebar và 5 hộp thoại, `get_screenshot` 5 frame (Chọn nhiều, Report, Question Bank, Listening xem trước, Đăng nhập lỗi): **12 lượt Figma**. Nội dung nằm trong instance (cột bảng, tiêu đề biểu đồ, nội dung drawer) không đọc được từ metadata; chỗ đó ghi "chưa xác nhận" và kiểm lại khi dựng trang.

## Quyết định đã chốt (02/12/2026)
1. **Đình chỉ**: dùng cho cả Tài khoản và Report (Ban và Suspend cùng là trạng thái `suspended`, UC-29 POST-2; khớp mobile "Tài khoản đang bị đình chỉ"). Nút "Đình chỉ" / "Gỡ đình chỉ"; trạng thái "Đang hoạt động" / "Đang bị đình chỉ"; thời hạn 7 ngày / 30 ngày / Số ngày khác / Vĩnh viễn. "Tạm khóa" chỉ dành cho khóa đăng nhập do nhập sai.
2. **Phát hành** thay cho Publish; trạng thái "Bản nháp" / "Đã phát hành".
3. **Ngừng sử dụng** không có kích hoạt lại ở R1.0; hộp xác nhận: "Không thể hoàn tác. Các đề AI đã sinh từ đề này sẽ hết hạn." (BR-25).
4. ADMIN-FLOW-4 và 6 mức **cao**, sửa Figma trước khi dựng trang Tài khoản/Report (U8). Ưu tiên sửa Figma **ADMIN-FLOW-1** (Listening) vì làm ngay sau P7.
5. Nhật ký, danh sách loại hành động: Tạo, Sửa, Xóa, Phát hành, Ngừng sử dụng, Đình chỉ, Gỡ đình chỉ, Bỏ qua report, Xử lý xong.

## Tóm tắt
- 19 mục: 4 cao (1, 2, 4, 6), 9 trung, 6 thấp. Thứ tự sửa Figma: **1 → 2** (Question Bank, trước P7 đợt Listening), **4, 6, 5, 3** (trước U8), còn lại gộp một đợt.
- Đạt: không có đăng ký/quên mật khẩu Admin (AS-15), Danh bạ Admin chỉ xem, Hồ sơ của tôi không có mật khẩu, xóa tài khoản từng cái một, mọi thao tác phá hủy có hộp xác nhận, Nhật ký chỉ xem kèm trước/sau.
- Chính tả kiểu cũ: quét 388 chuỗi trong section, không còn "xoá/khoá/huỷ" (đạt).

## Phát hiện

| Mã | Màn | Vấn đề | Căn cứ | Mức | Đề xuất | Xử lý ở | Trạng thái |
|---|---|---|---|---|---|---|---|
| ADMIN-FLOW-1 | F · Thêm kho đề · Listening ([1079:88153](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1079-88153), [1079:89442](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1079-89442), [1093:81491](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1093-81491), [1080:88439](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1080-88439)) | Còn luồng cũ: tải file audio → tách transcript (STT) → sinh câu hỏi; trình phát là file đã tải; có "Đổi file", "Sinh lại câu hỏi" | BR-37, UC-19 Listening 1–4, ADR 0005, AS-16; GAP-13 (đã duyệt nhưng Figma chưa sửa) | cao | 3 bước: Tải CSV theo mẫu (có "Tải file mẫu") → Xem trước theo clip, lỗi theo dòng (≤ 2 người nói, 4 đáp án khác nhau, đúng 1 đáp án, có giải thích, ≤ 3.000 ký tự) → Giọng và audio: chọn giọng từng người nói, "Sinh audio", nghe thử; nút Lưu khóa tới khi audio khớp lời thoại và giọng hiện tại; sửa lời thoại/giọng thì báo "Cần sinh lại audio". **Ưu tiên 1** | Figma | đã duyệt |
| ADMIN-FLOW-2 | F · Danh sách ([1078:87397](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1078-87397), [Writing 1078:88836](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1078-88836)), xem trước ([1080:88439](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1080-88439), [1083:89966](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1083-89966)), chi tiết ([1083:91663](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1083-91663), [1083:91968](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1083-91968)) | Cột, bộ lọc và ô "Độ khó (Dễ/Vừa/Khó)", khung "Phân loại ước lượng" | DE-5 | cao | Bỏ cột/bộ lọc/ô; chỉ giữ Topic và Level. Writing: "Rubric LLM đề xuất" → "Ghi chú chấm do AI đề xuất" (chỉ dùng cho tiêu chí task achievement; 4 tiêu chí cố định, UC-19) | Figma | đã duyệt |
| ADMIN-FLOW-3 | C · Danh sách, Chọn nhiều ([977:60973](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=977-60973)) | Thanh chọn nhiều trong ảnh chỉ có Suspend/Unlock (đúng) nhưng chú thích trên Figma ghi "Bỏ chọn / Tạm khóa / Xóa" | UC-16 bước 5 và A1 (chỉ đình chỉ/gỡ đình chỉ hàng loạt; không xóa hàng loạt) | trung | Sửa chú thích thành "Bỏ chọn / Đình chỉ / Gỡ đình chỉ"; code không dựng xóa hàng loạt | Figma (chữ) + Code | đã duyệt |
| ADMIN-FLOW-4 | Dialog Xóa ([1016:82885](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1016-82885), [977:66683](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=977-66683), [978:67540](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=978-67540)) | Nội dung "Toàn bộ tiến độ, sao và huy hiệu sẽ bị xóa" thiếu hệ quả BR-33; nút "Delete" tiếng Anh; chú thích nói phải nhập đúng email nhưng hộp thoại 420×256 không có ô nhập | BR-33, UC-16 bước 5, DI-3 | cao | Tiêu đề "Xóa vĩnh viễn tài khoản?"; nội dung: đăng xuất mọi thiết bị và ẩn khỏi người học ngay, xóa vĩnh viễn trong 30 ngày (số ngày từ server), không thể hoàn tác; thêm ô "Nhập email {email} để xác nhận"; nút "Xóa tài khoản" khóa tới khi nhập đúng; ghi vào Nhật ký. Sửa Figma trước khi dựng trang Tài khoản (U8) | Figma + Code | đã duyệt |
| ADMIN-FLOW-5 | Dialog Tạm khóa ([1016:82834](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1016-82834), [nhiều 1016:82851](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1016-82851)), Mở khóa ([1016:82868](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1016-82868)) | Tên "Tạm khóa/Mở khóa/Suspend/Unlock"; chỉ 7 ngày / 30 ngày / Vĩnh viễn; không nói người học bị đăng xuất và nhận email | UC-16 bước 3–4, Admin.Accounts.Suspend ("a number of days or permanently", sessions revoked, learner emailed) | trung | Đổi thành "Đình chỉ tài khoản?" / "Gỡ đình chỉ?"; thời hạn 7 ngày / 30 ngày / Số ngày khác (ô số ≥ 1) / Vĩnh viễn; thêm dòng "Người học bị đăng xuất khỏi mọi thiết bị và nhận email thông báo"; nút "Đình chỉ" / "Gỡ đình chỉ"; trạng thái bảng "Đang hoạt động" / "Đang bị đình chỉ" | Figma + Code | đã duyệt |
| ADMIN-FLOW-6 | G · Dialog Ban ([1023:94685](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1023-94685)), Dialog Mở khóa ([1023:94702](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1023-94702)), toast Ban 7 ngày | Không có ô nhập lý do ("Lý do lưu: Từ Report #U-0412" cố định); chỉ 7/30/Vĩnh viễn; nút "Xác nhận ban"; không nói các report đang mở về người này sẽ đóng | UC-29 bước 3, POST-2, Admin.Moderation.Ban (N ngày hoặc vĩnh viễn, có lý do) | cao | Đổi "Ban" thành "Đình chỉ" cùng bộ chữ với ADMIN-FLOW-5; thêm ô "Lý do" (bắt buộc, điền sẵn gợi ý từ report, sửa được), "Số ngày khác"; dòng "Đóng n report đang mở về người này"; nút "Đình chỉ"; "Gỡ đình chỉ" cho dòng đã xử lý. Sửa Figma trước khi dựng trang Report (U8) | Figma + Code | đã duyệt |
| ADMIN-FLOW-7 | A · Đăng nhập ([975:56378](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=975-56378), [lỗi 975:56528](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=975-56528)) | Ô "Tài khoản" (ví dụ admin.thuha) trong khi UC-15 dùng email + mật khẩu; chân trang "Release 3.0" (SRS v4.3, Release 1.0); dòng hỗ trợ "do Admin cấp trên cấp… liên hệ người quản lý" sai AS-15; thiếu trạng thái khóa 15 phút (E3), "Không có quyền" khi là tài khoản người học (E2), nút đang xử lý. Đạt: không có đăng ký, không có quên/đổi mật khẩu (AS-15, UC-15 E4) | UC-15 bước 1, E1–E4, AS-15, SEC-5 | trung | Nhãn "Email"; chữ hỗ trợ: "Tài khoản Admin do nhóm phát triển cấp. Cần hỗ trợ, liên hệ nhóm phát triển."; bỏ "Release 3.0"; thêm 3 trạng thái: tạm khóa đăng nhập (kèm giờ mở lại), không có quyền, đang đăng nhập | Figma | đã duyệt |
| ADMIN-FLOW-8 | Mọi trang | Chỉ có trạng thái dữ liệu, rỗng, không có kết quả. Thiếu: đang tải, lỗi tải kèm "Thử lại", mất kết nối, hết phiên (401), không có quyền (403), không tìm thấy (404) | [admin-web AGENTS](../../frontend/apps/admin-web/AGENTS.md) (đủ loading/empty/error/mất kết nối); UC-15 E2; UC-17 E1 | trung | Figma thêm 1 frame mẫu mỗi loại (skeleton bảng, ErrorState, banner mất kết nối, hết phiên → về đăng nhập, 403); code dựng bằng component chung, không cần vẽ từng trang | Figma (mẫu) + Code | đã duyệt |
| ADMIN-FLOW-9 | F · Danh sách ([đang xử lý nền 1078:90227](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1078-90227)), Thêm kho đề | Có "Đang xử lý nền" và tiến trình, nhưng thiếu: job lỗi (thử lại hoặc nhập tay), clip sinh audio lỗi, quay lại xem trước từ danh sách; Writing chưa thấy "Xử lý lại" ở từng thẻ | UC-19 bước 0, E2, Admin.QuestionBank.Background, UC-19 Writing bước 3 | trung | Trạng thái job: Đang xử lý / Hoàn tất (mở xem trước) / Lỗi (Thử lại, Nhập thủ công); thẻ Writing có "Xử lý lại" và "Xóa thẻ" | Figma + Backend (trạng thái `import_job`) | đã duyệt |
| ADMIN-FLOW-10 | F · Danh sách, Chi tiết, Dialog Ngừng sử dụng ([1088:82576](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1088-82576)) | Không có cột/bộ lọc trạng thái (Đang dùng / Đã ngừng); câu "có thể dùng lại sau trong Chi tiết đề" — SRS chỉ có Retire, không có kích hoạt lại | BR-14, BR-34, UC-19 A2, BR-25 | trung | Thêm cột Trạng thái và bộ lọc; bỏ câu "dùng lại" và mọi nút kích hoạt lại ở R1.0; hộp xác nhận: "Không thể hoàn tác. Các đề AI đã sinh từ đề này sẽ hết hạn." | Figma | đã duyệt |
| ADMIN-FLOW-11 | G · Report ([986:76770](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=986-76770)), bộ lọc Lý do | Nhãn lý do "Ngôn từ không phù hợp" lệch SRS 4.1.34 ("Tên không phù hợp"); trùng GAP-78 ở mobile | UC-26, BR-31 | trung | Dùng đúng 5 lý do: Spam hoặc quảng cáo, Tên không phù hợp, Giả mạo người khác, Ảnh đại diện không phù hợp, Khác | Figma | đã duyệt |
| ADMIN-FLOW-12 | H · Nhật ký ([1024:94358](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1024-94358)) | Bộ lọc loại hành động: Tạo/Sửa/Xóa/Duyệt/Tạm khóa/Mở khóa/Ban. "Duyệt" không có trong nghiệp vụ (BR-34: lưu hoặc phát hành); thiếu Phát hành, Ngừng sử dụng, Bỏ qua, Xử lý xong | BR-35, UC-30 bước 2 | trung | Danh sách chốt: **Tạo, Sửa, Xóa, Phát hành, Ngừng sử dụng, Đình chỉ, Gỡ đình chỉ, Bỏ qua report, Xử lý xong**; màu theo loại | Figma + Backend (enum `admin_action`) | đã duyệt |
| ADMIN-FLOW-13 | Mọi trang | Nhãn tiếng Anh lẫn tiếng Việt: Delete, Suspend, Unlock, Publish, "Back to step 2", trạng thái Active/Suspended, Draft/Published; "Question Bank", "Level", "Topic" | Giọng văn và chính tả của mobile ([AGENTS mobile](../../frontend/apps/mobile/AGENTS.md)); nhãn nút PELA/Button "động từ 1–3 từ" | thấp | Thống nhất: Xóa tài khoản, Đình chỉ, Gỡ đình chỉ, Phát hành, Quay lại bước 2; trạng thái "Đang hoạt động" / "Đang bị đình chỉ", "Bản nháp" / "Đã phát hành"; giữ "Question Bank", "Topic", "Level" như tên riêng của SRS | Figma | đã duyệt |
| ADMIN-FLOW-14 | Sidebar ([976:57309](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=976-57309)) | Đủ 7 mục, "Hồ sơ của tôi" mở từ avatar (đạt). Nhãn khác SRS (Trang chủ, Quản lý tài khoản, Lộ trình, Danh bạ Admin, Báo lỗi & Report, Lịch sử); thứ tự Lộ trình đứng trước Danh bạ Admin; mô tả component ghi "6 mục, không có Lộ trình" đã lỗi thời | Admin.Navigation.Sidebar | thấp | Giữ nhãn tiếng Việt, chốt tên; sửa mô tả component; thứ tự theo SRS (Danh bạ Admin trước Lộ trình) | Figma | đã duyệt |
| ADMIN-FLOW-15 | B · Dashboard ([976:57308](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=976-57308)), Đánh giá app ([976:57643](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=976-57643)) | Dashboard: 3 thẻ (đạt); kỳ "7 ngày/30 ngày/12 tháng" thay cho Tuần/Tháng/Năm (chấp nhận được); chú thích còn ghi "5 stat card" (cũ). Đánh giá app: thấy điểm trung bình và phân bố, **chưa xác nhận** có biểu đồ trung bình theo thời gian và bình luận mới nhất; chưa xác nhận 2 biểu đồ đúng (người học mới; người học theo CEFR) | UC-20 bước 1–3, A1; Admin.Dashboard, Admin.Ratings.View | thấp | Kiểm bằng ảnh khi dựng trang; nếu thiếu thì thêm "Trung bình theo thời gian" và "Bình luận mới nhất" | Figma | cần duyệt |
| ADMIN-FLOW-16 | C · Chi tiết tài khoản ([978:66159](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=978-66159), [tab Hoạt động 978:66515](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=978-66515)) | Tab Hoạt động có hoạt động học (đạt) và "Gửi report #…" (report do họ gửi); chưa thấy mục report **về** tài khoản này | UC-16 bước 2 ("report history") | thấp | Thêm khối "Report về tài khoản này" (số lượng, trạng thái, mở drawer) | Figma | cần duyệt |
| ADMIN-FLOW-17 | D2 · Lộ trình ([1085:80242](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1085-80242), [xem trước 1086:80672](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1086-80672), [dialog Publish 1088:82621](https://www.figma.com/design/1lvmT8y6aAhsOYil7blaXE/Personalized-English-Learning?node-id=1088-82621)) | Xem trước có lỗi theo dòng, cảnh báo, "Trùng từ đã có", quy tắc 20–30 từ (đạt). Thiếu "Tải file mẫu CSV" (chỉ có bảng cấu trúc); hộp Publish không nói người học ở cấp đó sẽ nhận thông báo; nhãn "Publish", "Nháp" | UC-18 bước 1, Admin.Roadmap.Publish | thấp | Thêm nút "Tải file mẫu"; hộp "Phát hành Topic …?" kèm dòng "Người học cấp B1 sẽ nhận thông báo"; nút "Phát hành"; trạng thái "Bản nháp" / "Đã phát hành"; toast "Đã phát hành" | Figma | đã duyệt |
| ADMIN-FLOW-18 | Toàn bộ 120 frame | Mọi frame 1440×900 (Sidebar 240 + nội dung 1200). Chưa có bản 1366×768: nội dung còn 1126 so với bảng 1144; chiều cao 768 < 900 (bảng 8 dòng, trang xem trước dài); drawer Report 500 | UI-4 | trung | Thêm 2 frame kiểm 1366×768 (Danh sách tài khoản, Xem trước Listening); code: bảng cuộn trong vùng nội dung (không cuộn ngang cả trang), đầu trang và nút hành động cố định, cột thu gọn theo độ rộng; không cần responsive mobile | Figma (2 frame) + Code | đã duyệt |
| ADMIN-FLOW-19 | F · Danh sách, C · Danh sách | Dữ liệu mẫu lệch: "Hiển thị 1–7 trên 126" nhưng trang cuối "303"; chip trạng thái bảng tiếng Anh | – | thấp | Sửa số mẫu khi chốt Figma | Figma | cần duyệt |

## Đạt (không cần sửa)
- Danh bạ Admin chỉ xem: không hộp chọn, không menu hành động; hộp hồ sơ chỉ xem có trạng thái "chưa có hoạt động trong 30 ngày" (UC-17, E1).
- Hồ sơ của tôi: chỉ đổi tên và ảnh, không có phần mật khẩu, mở từ avatar, không thuộc mục Sidebar (AS-15, Admin.AdminAccounts.SelfService).
- Xóa tài khoản từng cái một (UC-16); Report chỉ có "Bỏ qua" hàng loạt.
- Mọi thao tác phá hủy đều có hộp xác nhận: Xóa, Đình chỉ, Gỡ đình chỉ, Ngừng sử dụng, Phát hành, Xóa rule, Xử lý xong.
- Nhật ký chỉ xem, có hộp chi tiết trước/sau (BR-35); Dashboard bấm dòng hoạt động mở Nhật ký và tô dòng.
- Report có 2 tab (người dùng, ứng dụng) × 2 nhóm (chưa xử lý, đã xử lý); trạng thái rỗng "Không còn report nào cần xử lý".
- Xem trước lộ trình: lỗi theo dòng, cảnh báo, trùng từ, 20–30 từ mỗi Topic (BR-34, UC-18 E2).

## Sơ đồ luồng
```mermaid
flowchart LR
  L[A Đăng nhập] -->|ok| D[B Dashboard]
  L -.->|tạm khóa đăng nhập / không có quyền| L
  D --> R[Đánh giá app]
  D -->|Hoạt động gần đây| H[H Nhật ký]
  S{Sidebar} --> D & TK[C Tài khoản] & DB[D Danh bạ Admin] & LT[D2 Lộ trình] & QB[F Question Bank] & RP[G Báo lỗi & Report] & H
  AV[Avatar] --> P[P Hồ sơ của tôi]
  TK --> CT[Chi tiết] --> TK
  TK -->|Đình chỉ / Gỡ đình chỉ / Xóa 1 tài khoản| DLG[Hộp xác nhận] --> TT[Toast + ghi Nhật ký]
  DB --> HS[Hộp hồ sơ chỉ xem]
  LT --> NL[Nhập CSV] --> XT[Xem trước, sửa, lỗi theo dòng] --> ND[Lưu bản nháp] --> PB[Phát hành] --> TB[Thông báo người học]
  LT --> AX[Ánh xạ khảo sát]
  QB --> TKD[Thêm kho đề] --> LCSV[Listening: CSV → xem trước → giọng và audio → Lưu]
  TKD --> W[Writing: file → xem trước → Lưu]
  QB --> NS[Ngừng sử dụng]
  RP --> DR[Drawer] --> BAN[Đình chỉ / Bỏ qua] --> TT
  RP --> BL[Báo lỗi ứng dụng → Xử lý xong / Bỏ qua]
```

## Route đề xuất cho admin-web (react-router)

| Path | Màn | Quyền |
|---|---|---|
| `/login` | A Đăng nhập | công khai |
| `/` | B Dashboard | admin |
| `/ratings` | Đánh giá app | admin |
| `/learners` | C Danh sách tài khoản (query: q, status, level, from, to, period, page) | admin |
| `/learners/:userId` | C Chi tiết (tab `activity`) | admin |
| `/admins` | D Danh bạ Admin (hộp hồ sơ: `?view=:adminId`) | admin |
| `/profile` | P Hồ sơ của tôi | admin (chỉ chính mình) |
| `/roadmap` | D2 Danh sách lộ trình | admin |
| `/roadmap/import` | D2 Nhập CSV (bước trong state; xem trước theo `importJobId`) | admin |
| `/roadmap/topics/:topicId` | D2 Chi tiết Topic (bản nháp / đã phát hành) | admin |
| `/roadmap/survey-mapping` | D2 Ánh xạ khảo sát | admin |
| `/question-bank` | F Danh sách (tab `listening`/`writing`) | admin |
| `/question-bank/new/:kind` | F Thêm kho đề (`importJobId` để quay lại xem trước) | admin |
| `/question-bank/:kind/:itemId` | F Chi tiết / sửa | admin |
| `/reports` | G Report (tab `user`/`app`, nhóm `open`/`closed`; drawer `?report=:id`) | admin |
| `/activity-log` | H Nhật ký (query: admin, action, from, to; hộp chi tiết `?entry=:id`; tô dòng `?highlight=:id`) | admin |
| `/403`, `*` | Không có quyền, không tìm thấy | – |

Chưa đăng nhập hoặc không phải Admin: chuyển về `/login`; tài khoản người học đăng nhập vào portal thấy "Không có quyền" (UC-15 E2). Không có route đăng ký, quên mật khẩu hay sửa Admin khác (AS-15, UC-17).
