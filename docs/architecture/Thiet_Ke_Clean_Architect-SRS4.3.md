> Bản Markdown của tài liệu Thiết kế Clean Architecture — PELA, cập nhật theo SRS v4.3 (03/11/2026) và code hiện tại. Hình vẽ chỉ có trong bản .docx.

**Mục lục**

[1. Giới thiệu 5](#giới-thiệu)

> [1.1 Mục đích 5](#mục-đích)
>
> [1.2 Phạm vi 5](#phạm-vi)
>
> [1.3 Thuật ngữ và viết tắt 5](#_heading=h.o4ytdy5xmrjk)
>
> [1.4 Tài liệu tham chiếu 6](#tài-liệu-tham-chiếu)

[2. Tổng quan kiến trúc 6](#tổng-quan-kiến-trúc)

> [2.1 Động lực kiến trúc 6](#động-lực-kiến-trúc)
>
> [2.2 Sơ đồ ngữ cảnh và thành phần 7](#sơ-đồ-ngữ-cảnh-và-thành-phần)
>
> [2.3 Nguyên tắc chung 7](#nguyên-tắc-chung)
>
> [2.4 Mô hình triển khai 8](#mô-hình-triển-khai)

[3. Kiến trúc Backend 9](#kiến-trúc-backend)

> [3.1 Lựa chọn công nghệ 9](#lựa-chọn-công-nghệ)
>
> [3.2 Tổ chức tầng 9](#tổ-chức-tầng)
>
> [3.3 Luồng xử lý một yêu cầu 10](#luồng-xử-lý-một-yêu-cầu)
>
> [3.4 Module nghiệp vụ 10](#module-nghiệp-vụ)
>
> [3.5 Use case theo module 11](#use-case-theo-module)
>
> [3.6 Tích hợp AI và module RAG 12](#tích-hợp-ai-và-module-rag)
>
> [3.7 Xử lý nền 13](#xử-lý-nền)
>
> [3.8 Vấn đề cắt ngang 14](#vấn-đề-cắt-ngang)
>
> [3.9 Mã minh hoạ 14](#mã-minh-hoạ)

[4. Kiến trúc Mobile app 17](#kiến-trúc-mobile-app)

> [4.1 Lựa chọn công nghệ 17](#lựa-chọn-công-nghệ-1)
>
> [4.2 Tổ chức tầng 18](#tổ-chức-tầng-1)
>
> [4.3 Cấu trúc mã nguồn 18](#cấu-trúc-mã-nguồn)
>
> [4.4 Use case theo module 19](#use-case-theo-module-1)
>
> [4.5 Offline-first và đồng bộ 20](#offline-first-và-đồng-bộ)
>
> [4.6 Quản lý trạng thái 21](#quản-lý-trạng-thái)
>
> [4.7 Xử lý lỗi và trải nghiệm 22](#xử-lý-lỗi-và-trải-nghiệm)
>
> [4.8 Mã minh hoạ 22](#mã-minh-hoạ-1)

[5. Kiến trúc Admin web portal 25](#kiến-trúc-admin-web-portal)

> [5.1 Tổ chức tầng 25](#tổ-chức-tầng-2)
>
> [5.2 Điều hướng và phân quyền 26](#điều-hướng-và-phân-quyền)
>
> [5.3 Nhập nội dung 26](#nhập-nội-dung)
>
> [5.4 Các màn hình khác 26](#các-màn-hình-khác)

[6. Giao tiếp client–server 26](#giao-tiếp-clientserver)

> [6.1 Quy ước REST API 26](#quy-ước-rest-api)
>
> [6.2 Danh mục endpoint phía người học 27](#danh-mục-endpoint-phía-người-học)
>
> [6.2.1 Xác thực và tài khoản 27](#xác-thực-và-tài-khoản)
>
> [6.2.2 Khảo sát, xếp lớp và đổi cấp độ 28](#khảo-sát-xếp-lớp-và-đổi-cấp-độ)
>
> [6.2.3 Trang chủ, lộ trình, bài học và Final Test 29](#trang-chủ-lộ-trình-bài-học-và-final-test)
>
> [6.2.4 Ôn tập và thử thách 29](#ôn-tập-và-thử-thách)
>
> [6.2.5 Luyện nghe 30](#luyện-nghe)
>
> [6.2.6 Luyện viết 30](#luyện-viết)
>
> [6.2.7 Bảng xếp hạng, huy hiệu và streak 31](#bảng-xếp-hạng-huy-hiệu-và-streak)
>
> [6.2.8 Hồ sơ, bạn bè, chặn và báo cáo người dùng 31](#hồ-sơ-bạn-bè-chặn-và-báo-cáo-người-dùng)
>
> [6.2.9 Cài đặt, thông báo và phản hồi 32](#cài-đặt-thông-báo-và-phản-hồi)
>
> [6.2.10 Đồng bộ dữ liệu 33](#đồng-bộ-dữ-liệu)
>
> [6.3 Danh mục endpoint phía quản trị 33](#danh-mục-endpoint-phía-quản-trị)
>
> [6.4 Giao thức đồng bộ 34](#giao-thức-đồng-bộ)
>
> [6.5 Phạm vi API ở Release 1.0 35](#phạm-vi-api-ở-release-1.0)

[7. Thuộc tính chất lượng 35](#thuộc-tính-chất-lượng)

[8. Kiểm thử và bảo đảm kiến trúc 36](#kiểm-thử-và-bảo-đảm-kiến-trúc)

> [8.1 Chiến lược kiểm thử 36](#chiến-lược-kiểm-thử)
>
> [8.2 Kiểm tra ranh giới tầng 36](#kiểm-tra-ranh-giới-tầng)
>
> [8.3 Tích hợp liên tục 37](#tích-hợp-liên-tục)

[Phụ lục A. Truy vết yêu cầu 37](#phụ-lục-a.-truy-vết-yêu-cầu)

[Phụ lục B. Mẫu request và response 38](#phụ-lục-b.-mẫu-request-và-response)

**Danh mục hình**

[Hình 2.1. Các thành phần của PELA và hướng giao tiếp 7](#_heading=h.orwzc9wo1h70)

[Hình 2.2. Mô hình triển khai 8](#_heading=h.3s1fzkwsyk4f)

[Hình 3.1. Các tầng của Backend và hướng phụ thuộc 9](#_heading=h.mw1t71ezjgnr)

[Hình 3.2. Yêu cầu nộp Daily Challenge đi qua các tầng Backend 10](#_heading=h.h4d1mzu2uj6h)

[Hình 3.3. Thành phần của module RAG 13](#_heading=h.ejch6g2svedn)

[Hình 4.1. Các tầng của Mobile app và hướng phụ thuộc 18](#_heading=h.e1l9rpbxj6jp)

[Hình 4.2. Làm Daily Challenge khi offline và đồng bộ qua outbox 21](#_heading=h.gr7q1bbi7o8h)

[Hình 5.1. Các tầng của Admin web portal 25](#_heading=h.qf0tfqkas8tj)

**Danh mục bảng**

[Bảng 1.1. Thuật ngữ và chữ viết tắt 6](#_heading=h.4dlulvni63zw)

[Bảng 1.2. Tài liệu tham chiếu 7](#_heading=h.32f88sn8xx87)

[Bảng 2.1. Các yêu cầu có ảnh hưởng chính đến kiến trúc 7](#_heading=h.mtqnh0ygocus)

[Bảng 2.2. Thành phần của hệ thống và trách nhiệm 8](#_heading=h.jxm3xmc59u8g)

[Bảng 2.3. Các môi trường triển khai 9](#_heading=h.dutqhre8zp0u)

[Bảng 3.1. Công nghệ sử dụng ở Backend 10](#_heading=h.n1b3cn36ytjf)

[Bảng 3.2. Trách nhiệm và phụ thuộc của các tầng Backend 10](#_heading=h.syrn4s44j9u)

[Bảng 3.3. Use case chính theo module Backend 12](#_heading=h.m94d17bc7km)

[Bảng 3.4. Các domain service và quy tắc nghiệp vụ tương ứng 13](#_heading=h.3636lusclt2u)

[Bảng 3.5. Các chức năng AI, port tương ứng và cách xử lý lỗi 13](#_heading=h.h3il57se0ork)

[Bảng 3.6. Các công việc xử lý nền 14](#_heading=h.65oucjb5ltnz)

[Bảng 4.1. Công nghệ sử dụng ở Mobile app 18](#_heading=h.rr7a3jin4b3d)

[Bảng 4.2. Trách nhiệm và quy tắc của các tầng Mobile app 19](#_heading=h.o12kxju0bep8)

[Bảng 4.3. Quy tắc import giữa các phần mã nguồn 20](#_heading=h.i3rdyeu80jef)

[Bảng 4.4. Use case của Mobile app theo module và khả năng hoạt động offline 20](#_heading=h.qwoh5nq89s8n)

[Bảng 4.5. Cấu trúc bảng outbox 21](#_heading=h.zdyuic66aiut)

[Bảng 4.6. Phân loại và nơi lưu trạng thái trên Mobile app 22](#_heading=h.o55jyte4cfv9)

[Bảng 5.1. Công nghệ sử dụng ở Admin web portal 27](#_heading=h.dwc6n1ne14qt)

[Bảng 6.1. Quy ước chung của REST API 27](#_heading=h.cm6tuu90ax2e)

[Bảng 6.2. Mã trạng thái HTTP và mã lỗi nghiệp vụ 28](#_heading=h.hdn1g6dhezr3)

[Bảng 6.3. Endpoint xác thực và tài khoản 29](#_heading=h.cy899eq9pi32)

[Bảng 6.4. Endpoint khảo sát, xếp lớp và đổi cấp độ 29](#_heading=h.2k6svqnnjqm7)

[Bảng 6.5. Endpoint trang chủ, lộ trình, bài học và Final Test 30](#_heading=h.hdjbu4qluzyk)

[Bảng 6.6. Endpoint ôn tập và thử thách 31](#_heading=h.ns1d2sa2vf2n)

[Bảng 6.7. Endpoint luyện nghe 31](#_heading=h.qn2h0cv7d04q)

[Bảng 6.8. Endpoint luyện viết 31](#_heading=h.o4ju4crjcc0m)

[Bảng 6.9. Endpoint bảng xếp hạng, huy hiệu và streak 32](#_heading=h.b5q8obi87u1b)

[Bảng 6.10. Endpoint hồ sơ, bạn bè, chặn và báo cáo người dùng 32](#_heading=h.pscae9tjwn1e)

[Bảng 6.11. Endpoint cài đặt, thông báo và phản hồi 33](#_heading=h.e3ahd4vzsg3p)

[Bảng 6.12. Endpoint đồng bộ dữ liệu 34](#_heading=h.z5nat160zeo5)

[Bảng 6.13. Endpoint phía quản trị 34](#_heading=h.gkt1fkkaxau9)

[Bảng 6.14. Các chức năng không cung cấp qua API ở Release 1.0 36](#_heading=h.z4ipfb8ehqhx)

[Bảng 7.1. Thuộc tính chất lượng và giải pháp kiến trúc 36](#_heading=h.mwiv01lhv6kw)

[Bảng 8.1. Chiến lược kiểm thử theo mức 37](#_heading=h.y6t7e1kqwdt1)

[Bảng A.1. Truy vết yêu cầu SRS tới các thành phần 38](#_heading=h.64tbmnx3v059)

# 1. Giới thiệu

## 1.1 Mục đích

Tài liệu này mô tả thiết kế kiến trúc phần mềm của PELA (Personalized English Learning Application) ở Release 1.0. Trả lời ba câu hỏi:

- hệ thống gồm những thành phần nào và chúng giao tiếp với nhau ra sao;

- mã nguồn của từng thành phần được tổ chức theo tầng và module như thế nào;

- các quyết định kiến trúc đáp ứng những yêu cầu chất lượng nào trong Đặc tả yêu cầu phần mềm (SRS).

## 1.2 Phạm vi

Tài liệu bao gồm:

- Backend — dịch vụ Java cung cấp REST API /v1;

- Mobile app — ứng dụng React Native cho người học, hoạt động được khi không có mạng;

- Admin web portal — ứng dụng web React cho quản trị viên.

<span id="_heading=h.o4ytdy5xmrjk" class="anchor"></span>Tài liệu không đặc tả lại yêu cầu chức năng (thuộc SRS) và không trình bày chi tiết thiết kế cơ sở dữ liệu. Dữ liệu chỉ được nhắc tới ở mức cần thiết để giải thích kiến trúc.

## 1.3 Thuật ngữ và viết tắt

Bảng 1.1 giải thích các thuật ngữ và chữ viết tắt.

<span id="_heading=h.4dlulvni63zw" class="anchor"></span>*Bảng 1.1. Thuật ngữ và chữ viết tắt*

| Thuật ngữ           | Ý nghĩa                                                                                                      |
|---------------------|--------------------------------------------------------------------------------------------------------------|
| Clean Architecture  | Cách tổ chức mã theo các vòng tầng đồng tâm, trong đó phụ thuộc chỉ hướng từ ngoài vào trong                 |
| Port                | Interface do tầng Application khai báo để mô tả điều nó cần (output port) hoặc điều nó cung cấp (input port) |
| Adapter             | Lớp hiện thực một port bằng công nghệ cụ thể: CSDL, HTTP, Gemini, thiết bị                                   |
| Use case            | Một thao tác nghiệp vụ hoàn chỉnh, ví dụ SubmitChallengeAnswers                                              |
| Modular monolith    | Một tiến trình triển khai duy nhất, bên trong chia module nghiệp vụ có ranh giới rõ ràng                     |
| Outbox              | Bảng trên thiết bị lưu các thao tác ghi đang chờ gửi lên server                                              |
| SM-2                | Thuật toán lặp lại ngắt quãng (spaced repetition) dùng để xếp lịch ôn từ vựng                                |
| RAG                 | Retrieval-Augmented Generation — truy hồi dữ liệu tương tự trước khi sinh nội dung bằng mô hình ngôn ngữ     |
| ViewModel hook      | React hook gói logic trình bày của một màn hình, trả về trạng thái sẵn để render                             |
| UC-nn, BR-n, PER-n… | Mã use case, quy tắc nghiệp vụ và yêu cầu phi chức năng trong SRS                                            |

## 1.4 Tài liệu tham chiếu

Bảng 1.2 liệt kê các tài liệu tham chiếu.

<span id="_heading=h.32f88sn8xx87" class="anchor"></span>*Bảng 1.2. Tài liệu tham chiếu*

| Tài liệu                                                                  | Phiên bản        |
|---------------------------------------------------------------------------|------------------|
| Đặc tả yêu cầu phần mềm (SRS) — Personalized English Learning Application | 4.3 (03/11/2026) |

# 2. Tổng quan kiến trúc

## 2.1 Động lực kiến trúc

Các yêu cầu sau có ảnh hưởng lớn nhất đến thiết kế:

<span id="_heading=h.mtqnh0ygocus" class="anchor"></span>*Bảng 2.1. Các yêu cầu có ảnh hưởng chính đến kiến trúc*

| Mã SRS            | Yêu cầu                               | Hệ quả kiến trúc                                                                                     |
|-------------------|---------------------------------------|------------------------------------------------------------------------------------------------------|
| CO-1, MNT-1       | Áp dụng Clean Architecture            | Mọi thành phần chia 4 tầng; ranh giới tầng được kiểm tra tự động trong CI                            |
| OE-5, CO-2, AVL-1 | Học được khi không có mạng            | Mobile dùng CSDL trên máy (WatermelonDB) làm nguồn dữ liệu học, ghi qua outbox                       |
| BR-23, ROB-3      | Không tin kết quả do client gửi       | Server chấm lại từ đáp án thô; Star, streak, kết quả bài thi chỉ do server quyết định                |
| BR-13             | Không mất dữ liệu offline             | Bản ghi chỉ rời outbox khi server xác nhận; mọi thao tác ghi có id do client sinh để gửi lại an toàn |
| CO-4, SI-1        | Tích hợp Google Gemini                | AI nằm sau port ở Backend; client không gọi AI trực tiếp                                             |
| PER-6, USE-2      | Phản hồi nhanh                        | Daily Challenge sinh theo luật, không gọi AI; mobile đọc dữ liệu từ máy                              |
| MNT-3, MNT-4      | Cấu hình thay đổi không cần build lại | Ngưỡng, giới hạn và prompt AI đọc từ bảng cấu hình qua port                                          |
| PER-7             | Độ phủ test tầng nghiệp vụ ≥ 70%      | Domain và Application không phụ thuộc framework, test được bằng port giả                             |

## 2.2 Sơ đồ ngữ cảnh và thành phần

> *[Hình: Hình 2.1. Các thành phần của PELA và hướng giao tiếp — xem bản .docx]*

<span id="_heading=h.orwzc9wo1h70" class="anchor"></span>*Hình 2.1. Các thành phần của PELA và hướng giao tiếp*

<span id="_heading=h.jxm3xmc59u8g" class="anchor"></span>*Bảng 2.2. Thành phần của hệ thống và trách nhiệm*

| Thành phần       | Công nghệ                                                                                             | Trách nhiệm                                                                                                             |
|------------------|-------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------|
| Mobile app       | React Native (Expo dev build), TypeScript, WatermelonDB                                               | Học bài, ôn tập, Daily/Weekly Challenge, Writing, Listening, hồ sơ, bạn bè; hoạt động offline                           |
| Admin web portal | React, TypeScript, TanStack Query                                                                     | Quản lý tài khoản, lộ trình, kho đề, báo cáo, dashboard, nhật ký hoạt động                                              |
| Backend          | Java 21, Spring Boot 3, JdbcTemplate/jOOQ                                                             | Toàn bộ nghiệp vụ; nơi duy nhất ghi dữ liệu chính thức và chấm điểm                                                     |
| Supabase         | PostgreSQL 17 + pgvector 0.8, Auth, Storage                                                           | Lưu trữ dữ liệu, xác thực, lưu tệp, tìm kiếm vector                                                                     |
| Google Gemini    | gemini-3.8-flash (thinking LOW), gemini-embedding-001 (768 chiều, chuẩn hoá L2), gemini-3.8-flash-tts | Chấm Writing, tạo đề Writing, trích đề Writing từ tệp nhập, tạo audio bài nghe từ CSV (TTS, tối đa 2 giọng mỗi yêu cầu) |
| FCM / APNs       | Firebase Cloud Messaging, Apple Push Notification service                                             | Gửi thông báo đẩy                                                                                                       |

## 2.3 Nguyên tắc chung

Ba thành phần dùng chung bốn nguyên tắc, nhờ đó cấu trúc mã ở các bên tương đồng nhau.

1.  Quy tắc phụ thuộc hướng vào trong.

- *Domain* chứa quy tắc nghiệp vụ thuần: SM-2, quy đổi Star, streak, sinh câu hỏi theo luật.

- *Application* điều phối use case và khai báo các port nó cần.

- *Adapter / Infrastructure* hiện thực port bằng công nghệ cụ thể.

- *Presentation* tiếp nhận yêu cầu: controller ở Backend; màn hình và ViewModel hook ở Frontend.

2.  Chia module theo nghiệp vụ. Backend và Frontend dùng cùng tên module (challenge, writing, srs…), nên một use case ở client ánh xạ trực tiếp sang endpoint và use case ở server.

3.  Ranh giới được kiểm tra bằng công cụ. Backend dùng ArchUnit, Frontend dùng dependency-cruiser. Vi phạm làm build thất bại.

4.  Server là trọng tài. Client được tính giá trị tạm để phản hồi nhanh và để chạy offline, nhưng giá trị chính thức luôn do server tính lại.

## 2.4 Mô hình triển khai

> *[Hình: Hình 2.2. Mô hình triển khai — xem bản .docx]*

<span id="_heading=h.3s1fzkwsyk4f" class="anchor"></span>*Hình 2.2. Mô hình triển khai*

- Backend được đóng gói thành một tệp JAR và chạy như một dịch vụ duy nhất (OE-3, POR-3). Bộ lập lịch công việc nền chạy trong cùng tiến trình.

- Admin web là ứng dụng một trang (SPA), được build tĩnh và phục vụ qua static hosting.

- Backend kết nối PostgreSQL của Supabase bằng tài khoản service role (SI-2.1). Client không truy cập CSDL trực tiếp.

- Client đăng nhập qua Supabase Auth và gửi JWT kèm mọi yêu cầu tới Backend (SI-2.3).

- Tệp lớn đi thẳng giữa client và Supabase Storage bằng signed URL do Backend cấp, để không đi qua máy chủ ứng dụng. Riêng audio bài nghe do Backend tạo bằng Gemini TTS từ lời thoại trong tệp CSV, lưu vào Storage; ứng dụng chỉ phát qua signed URL có thời hạn. Tệp CSV nhập đề Listening được tải lên trực tiếp qua POST /admin/imports (giới hạn import.max_csv_mb).

- Thông báo đẩy được Backend gửi qua FCM/APNs tới thiết bị đã đăng ký.

<span id="_heading=h.dutqhre8zp0u" class="anchor"></span>*Bảng 2.3. Các môi trường triển khai*

| Môi trường | Mục đích                       | Cấu hình                                                                                              |
|------------|--------------------------------|-------------------------------------------------------------------------------------------------------|
| Local      | Phát triển                     | Backend chạy trên máy; PostgreSQL + pgvector qua Docker; Gemini dùng mock server hoặc khoá thử nghiệm |
| Staging    | Kiểm thử tích hợp, demo nội bộ | Một project Supabase riêng; dữ liệu mẫu                                                               |
| Production | Bản phát hành                  | Project Supabase chính; khoá Gemini và FCM lưu trong biến môi trường của máy chủ                      |

Khoá dịch vụ (Gemini, Supabase service role, FCM) chỉ nằm trên máy chủ, không đóng gói vào ứng dụng client.

# 3. Kiến trúc Backend

## 3.1 Lựa chọn công nghệ

Bảng 3.1 trình bày công nghệ sử dụng ở Backend.

<span id="_heading=h.n1b3cn36ytjf" class="anchor"></span>*Bảng 3.1. Công nghệ sử dụng ở Backend*

| Hạng mục           | Lựa chọn                                    | Lý do                                                                       |
|--------------------|---------------------------------------------|-----------------------------------------------------------------------------|
| Ngôn ngữ, runtime  | Java 21                                     | Yêu cầu của SRS; record và sealed type giúp mô hình hoá miền gọn            |
| Framework          | Spring Boot 3                               | Hệ sinh thái đầy đủ cho REST, bảo mật, lập lịch, transaction                |
| Truy cập dữ liệu   | JdbcTemplate / jOOQ                         | Viết SQL tường minh; ORM không hỗ trợ tốt toán tử vector \<=\> của pgvector |
| Kiểm tra kiến trúc | ArchUnit                                    | Kiểm tra ranh giới tầng bằng unit test                                      |
| Kiểm thử           | JUnit 5, Testcontainers (pgvector/pgvector) | Test Domain thuần và test adapter trên CSDL thật                            |

## 3.2 Tổ chức tầng

> *[Hình: Hình 3.1. Các tầng của Backend và hướng phụ thuộc — xem bản .docx]*

<span id="_heading=h.mw1t71ezjgnr" class="anchor"></span>*Hình 3.1. Các tầng của Backend và hướng phụ thuộc*

<span id="_heading=h.syrn4s44j9u" class="anchor"></span>*Bảng 3.2. Trách nhiệm và phụ thuộc của các tầng Backend*

| Tầng        | Nội dung                                                             | Được phụ thuộc vào                           |
|-------------|----------------------------------------------------------------------|----------------------------------------------|
| Domain      | Entity, value object, domain service, domain event                   | Không phụ thuộc gì ngoài thư viện chuẩn Java |
| Application | Input port (interface use case), output port, lớp hiện thực use case | Domain                                       |
| Adapter vào | REST controller, DTO request/response, scheduler                     | Application (input port)                     |
| Adapter ra  | Repository PostgreSQL, adapter Gemini, Storage, FCM/APNs             | Application (output port), Domain            |

Mô hình lưu trữ được tách khỏi entity miền: Domain không chứa annotation persistence, adapter có mapper riêng. Nhờ vậy thay đổi lược đồ không lan vào quy tắc nghiệp vụ.

## 3.3 Luồng xử lý một yêu cầu

Hình 3.2 minh hoạ yêu cầu nộp Daily Challenge (UC-08) đi qua các tầng.

> *[Hình: Hình 3.2. Yêu cầu nộp Daily Challenge đi qua các tầng Backend — xem bản .docx]*

<span id="_heading=h.h4d1mzu2uj6h" class="anchor"></span>*Hình 3.2. Yêu cầu nộp Daily Challenge đi qua các tầng Backend*

1.  Controller xác thực JWT, lấy userId từ token (SEC-4), chuyển request thành Command.

2.  Use case tải phiên challenge, kiểm tra quyền sở hữu và trạng thái.

3.  Use case chấm lại từng câu từ đáp án thô (BR-23), gọi Sm2Calculator cho từng thẻ và StarRatingPolicy cho cả phiên.

4.  Kết quả, Star và streak được ghi trong cùng một transaction.

## 3.4 Module nghiệp vụ

Backend là một modular monolith gồm 15 module:

> com.pela  
> ├─ shared Clock, Result, CefrLevel, StarRating, UserId, DomainEvent  
> ├─ identity đăng nhập (khoá sau 5 lần sai), tài khoản, xoá tài khoản  
> ├─ onboarding khảo sát, hồ sơ người học, xếp cấp dự phòng (BR-19)  
> ├─ assessment bài kiểm tra dùng chung: xếp lớp, Final Test, lên cấp  
> ├─ roadmap Topic, Lesson, tiến độ học, mở khoá Final Test (BR-20)  
> ├─ srs ReviewCard, Sm2Calculator, danh sách thẻ đến hạn  
> ├─ challenge Daily/Weekly Challenge: sinh theo luật, nộp, chấm Star  
> ├─ rag tạo đề Writing bằng RAG, tìm đề tương tự  
> ├─ writing nháp, nộp, chấm bằng AI, thử lại, từ gợi ý  
> ├─ listening bài nghe, câu hỏi, kết quả  
> ├─ gamification Star, streak, huy hiệu, bảng xếp hạng  
> ├─ social bạn bè, hồ sơ công khai, chặn, báo cáo người dùng  
> ├─ notification cài đặt, hộp thông báo, push, nhắc học  
> ├─ sync đồng bộ dữ liệu offline  
> ├─ admin tài khoản, nhập nội dung, kho đề, báo cáo, dashboard, nhật ký  
> └─ platform cấu hình, bảo mật (JWT, RoleGuard), xử lý lỗi, transaction

Mỗi module có cấu trúc thư mục giống nhau:

> \<module\>/  
> ├─ domain/ entity, value object, domain service  
> ├─ application/  
> │ ├─ port/in/ interface use case  
> │ ├─ port/out/ interface repository và dịch vụ ngoài  
> │ └─ usecase/ lớp hiện thực use case  
> └─ adapter/  
> ├─ in/web/ controller, DTO  
> ├─ in/job/ scheduler  
> └─ out/persistence \| gemini \| storage \| push/

Quy tắc giao tiếp giữa các module: một module chỉ gọi module khác qua input port công khai của module đó, không truy cập trực tiếp repository hay entity của module khác.

## 3.5 Use case theo module

Bảng 3.3 trình bày các use case chính theo module Backend.

<span id="_heading=h.m94d17bc7km" class="anchor"></span>*Bảng 3.3. Use case chính theo module Backend*

| Module       | Use case chính                                                                                                                                                                                                                                                                                                  | UC / quy tắc SRS                      |
|--------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------|
| identity     | LoginWithLockout, CheckAccountStatus, RequestPasswordReset, VerifyResetOtp, ResetPassword, GetMyProfile, UpdateProfile, ChangeEmail, RequestAccountDeletion, SelectDisplayedBadges, SubmitAppReport                                                                                                             | UC-01, UC-04, UC-31, SEC-5, BR-22     |
| onboarding   | SubmitSurvey, StartFromBeginning                                                                                                                                                                                                                                                                                | UC-02, UC-03                          |
| assessment   | StartPlacementTest, SubmitPlacementTest, StartLevelUpTest, SubmitLevelUpTest, ChangeLevelDown                                                                                                                                                                                                                   | UC-03, UC-25, BR-19                   |
| roadmap      | GetRoadmap, StartLesson, CompleteLesson, StartFinalTest, SubmitFinalTest                                                                                                                                                                                                                                        | UC-06, UC-07, BR-20, BR-21            |
| srs          | GetDueReviewCards, GraduateTopicVocabulary, ApplyReview                                                                                                                                                                                                                                                         | BR-3, BR-4, BR-6, BR-26               |
| challenge    | GenerateDailyChallenge, GenerateWeeklyChallenge, SubmitChallengeAnswers                                                                                                                                                                                                                                         | UC-08, UC-09, UC-21, UC-22            |
| rag          | GenerateWritingPrompt, FindSimilarPrompts, BuildRagQuery, EmbedMissingPrompts                                                                                                                                                                                                                                   | UC-24, BR-7, BR-8, BR-24, BR-25, AS-7 |
| writing      | SaveDraft, SubmitWriting, GradeSubmission, RetryPendingGradings, AddSuggestedVocab                                                                                                                                                                                                                              | UC-10, UC-23, BR-9, BR-18             |
| listening    | ListListeningTopics, ListClips, GetClip, SubmitListeningSession                                                                                                                                                                                                                                                 | UC-11, BR-16, BR-36                   |
| gamification | AwardStars, UpdateStreak, RestoreStreak, EvaluateBadges, RecomputeLeaderboard                                                                                                                                                                                                                                   | UC-12, UC-13, BR-10, BR-11, BR-27     |
| social       | SendFriendRequest, RespondFriendRequest, BlockUser, ReportUser                                                                                                                                                                                                                                                  | UC-05, UC-26                          |
| notification | UpdateNotificationPreference, SendDailyReminders, NotifyStreakAtRisk                                                                                                                                                                                                                                            | UC-27, SI-4                           |
| sync         | SyncOfflineRecords                                                                                                                                                                                                                                                                                              | UC-14, BR-13, BR-23                   |
| admin        | SearchLearners, SuspendAccounts, UnsuspendAccounts, DeleteAccount, ImportRoadmapCsv, StartContentImport, ValidateListeningCsv, GenerateClipAudio, ProcessImportJob, SaveImportedContent, EditListeningClip, RetireQuestion, BackfillEmbeddings, BanFromReport, ResolveAppReport, GetDashboard, GetAdminActivity | UC-15 → UC-20, UC-29, UC-30, BR-35    |

Các quy tắc nghiệp vụ quan trọng nằm trong domain service thuần Java:

<span id="_heading=h.3636lusclt2u" class="anchor"></span>*Bảng 3.4. Các domain service và quy tắc nghiệp vụ tương ứng*

| Domain service          | Trách nhiệm                                                                                                                  | Quy tắc SRS                       |
|-------------------------|------------------------------------------------------------------------------------------------------------------------------|-----------------------------------|
| Sm2Calculator           | Tính hệ số dễ (EF), khoảng ôn, đánh dấu thẻ cần củng cố                                                                      | BR-26, AS-10, AS-13               |
| StarRatingPolicy        | Quy đổi tỉ lệ đúng hoặc điểm Writing thành Star; khi làm lại Lesson hoặc bài nghe chỉ cộng phần tăng so với kết quả tốt nhất | BR-12, BR-16, BR-17, BR-18, BR-36 |
| StreakPolicy            | Tăng, ngắt, khôi phục streak                                                                                                 | BR-11, BR-27                      |
| RuleBasedItemGenerator  | Sinh câu hỏi Challenge và Final Test từ từ vựng, không dùng AI                                                               | UC-21, UC-22                      |
| RagDecisionPolicy       | Chọn dùng cache, sinh mới hay dùng đề có sẵn                                                                                 | BR-7, BR-24                       |
| PlacementFallbackPolicy | Xếp cấp theo bảng ngưỡng khi không làm bài xếp lớp                                                                           | BR-19                             |
| BadgeEvaluator          | Xét điều kiện đạt huy hiệu theo cấp                                                                                          | UC-13                             |

## 3.6 Tích hợp AI và module RAG

Backend là thành phần duy nhất gọi Google Gemini. Các chức năng AI được tách thành port riêng để có thể thay nhà cung cấp hoặc dùng bản giả khi kiểm thử:

<span id="_heading=h.h3il57se0ork" class="anchor"></span>*Bảng 3.5. Các chức năng AI, port tương ứng và cách xử lý lỗi*

| Chức năng                    | Port                  | Module sử dụng | Hành vi khi lỗi                                                                                                                                    |
|------------------------------|-----------------------|----------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| Chấm bài Writing             | GradingPort           | writing        | Timeout 20 giây, thử lại 1 lần, sau đó đưa vào hàng đợi chấm lại; bài ở trạng thái “đang chấm”                                                      |
| Tạo đề Writing               | PromptGeneratorPort   | rag            | Ngân sách P95 4 giây; còn dưới rag.generation.min_llm_ms (2000 ms) thì không gọi AI (BUDGET_EXHAUSTED); lỗi thì trả một đề có sẵn trong kho (BR-7) |
| Tính embedding               | EmbeddingPort         | rag, admin     | Thử lại; đề chưa có embedding được bổ sung bởi EmbedMissingPromptsJob hoặc POST /admin/question-bank/embeddings/backfill                           |
| Tạo audio bài nghe (TTS)     | TtsPort               | admin          | Clip giữ trạng thái chưa có audio, quản trị viên bấm “Tạo lại audio”; không cho lưu khi audio không khớp lời thoại và giọng hiện tại (BR-37)       |
| Trích đề Writing từ tệp nhập | ContentExtractionPort | admin          | Job nhập nội dung chuyển sang trạng thái lỗi, quản trị viên bấm “Xử lý lại”. Đề Listening không dùng AI để trích: CSV được kiểm tra theo luật      |
| Lọc nội dung không phù hợp   | ContentFilterPort     | rag, writing   | Đề sinh bị chặn thì bỏ, trả đề có sẵn trong kho (BR-15, BR-7)                                                                                      |

RAG chỉ được dùng cho chức năng “Để AI tạo đề mới” của Writing (UC-24) và để phát hiện đề trùng khi quản trị viên nhập kho đề (UC-19). Module rag không phụ thuộc module writing: writing điều phối và tự lấy đề có sẵn (PickCuratedPrompt) khi rag trả về “không sinh được”.

> *[Hình: Hình 3.3. Thành phần của module RAG — xem bản .docx]*

<span id="_heading=h.ejch6g2svedn" class="anchor"></span>*Hình 3.3. Thành phần của module RAG*

Luồng tạo đề:

1.  Kiểm tra giới hạn lượt tạo đề trong ngày của người học. Dựng câu truy vấn từ chủ đề + cấp độ + sở thích (RagQueryBuilder), tính embedding, tìm trong cache những đề đã sinh có cùng chủ đề, cấp độ (loại bài là tuỳ chọn) với độ tương đồng ≥ 0.92. Nếu có đề người học chưa nhận, trả đề đó.

2.  Nếu không, tìm Top-5 đề mẫu trong kho đề, bắt buộc lọc theo chủ đề và cấp độ, ngưỡng tương đồng 0.65 (AS-7, đã đo xác nhận ngày 03/11/2026).

3.  Có đề mẫu đạt ngưỡng và còn đủ ngân sách thời gian (≥ 2000 ms): gửi Gemini sinh đề mới phỏng theo cấu trúc mẫu, lọc nội dung không phù hợp (BR-15), loại đề gần như sao chép đề mẫu (tương đồng ≥ 0.95, rag.generation.max_bank_similarity), lưu vào cache có thời hạn.

4.  Không có đề mẫu, hết ngân sách thời gian hoặc AI lỗi: trả một đề có sẵn trong kho. Mọi lần tạo đề đều ghi vào rag_generation_log (nguồn đề, độ tương đồng, thời gian) để đo và điều chỉnh ngưỡng.

Daily/Weekly Challenge **không** đi qua RAG mà dùng RuleBasedItemGenerator. Chấm Writing cũng không đi qua RAG.

## 3.7 Xử lý nền

Bảng 3.6 trình bày các công việc xử lý nền.

<span id="_heading=h.65oucjb5ltnz" class="anchor"></span>*Bảng 3.6. Các công việc xử lý nền*

| Công việc                              | Lịch chạy                              | Mô tả                                                                                                               |
|----------------------------------------|----------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| ProcessImportJob                       | Khi có job mới                         | CSV Listening: kiểm tra theo luật từng dòng, ghi lỗi theo số dòng; tệp Writing: trích đề bằng AI; ghi bản xem trước |
| RetryPendingGradings                   | Mỗi phút                               | Chấm lại các bài Writing chưa chấm được                                                                             |
| RecomputeLeaderboard                   | Mỗi 15 phút (BR-12)                    | Tính lại bảng xếp hạng tuần và toàn thời gian                                                                       |
| SendDailyReminders, NotifyStreakAtRisk | Theo giờ địa phương của người học      | Gửi nhắc học, cảnh báo sắp mất streak                                                                               |
| AutoUnsuspendJob                       | Mỗi 15 phút                            | Mở khoá tài khoản hết thời hạn tạm khoá                                                                             |
| Dọn cache RAG                          | Hằng ngày                              | Đánh dấu đề sinh đã hết hạn là expired, không trả cho người học nữa nhưng giữ lại để thống kê (BR-25)               |
| EmbedMissingPromptsJob                 | Hằng ngày và sau khi lưu nội dung nhập | Tính embedding cho đề trong kho chưa có vector                                                                      |
| Dọn mã đặt lại mật khẩu                | Hằng giờ                               | Xoá OTP và reset token đã hết hạn hoặc đã dùng                                                                      |

Các job đều idempotent: chạy lại không tạo dữ liệu trùng.

## 3.8 Vấn đề cắt ngang

**Bảo mật.**

- Bộ lọc xác thực kiểm tra JWT do Supabase Auth cấp (khoá công khai lấy từ JWKS) và tạo AuthenticatedUser (id, vai trò, trạng thái). Bộ lọc trạng thái chặn tài khoản bị tạm khoá (403 ACCOUNT_SUSPENDED) hoặc đang chờ xoá (403 ACCOUNT_PENDING_DELETION).

- RoleGuard chặn mọi đường dẫn /v1/admin/\*\* nếu vai trò không phải admin hoặc tài khoản không hoạt động (SEC-3).

- Use case luôn lấy userId từ token, không lấy từ nội dung yêu cầu (SEC-4).

- Đăng nhập đi qua Backend: sai 5 lần trong cửa sổ 15 phút thì khoá tài khoản 15 phút (SEC-5, 423 ACCOUNT_LOCKED). Khôi phục mật khẩu: OTP 6 số qua email, xác thực xong cấp reset token dùng một lần, hiệu lực 10 phút, lưu ở server.

**Transaction và idempotency.**

- Mỗi use case là một đơn vị transaction.

- Đáp án và bài nộp dùng id do client sinh, kèm ràng buộc duy nhất trong CSDL, nên gửi lại một yêu cầu không làm nhân đôi dữ liệu (BR-13, BR-23).

**Cấu hình.** Ngưỡng RAG, kích thước Challenge, số lượt chấm Writing mỗi ngày, giới hạn tệp nhập và prompt AI được đọc qua SettingsPort và PromptTemplatePort, không viết cứng trong mã (MNT-3, MNT-4).

**Nhật ký quản trị.** Mọi thao tác của quản trị viên ghi một dòng nhật ký trong cùng transaction với thao tác đó (BR-35).

**Xử lý lỗi.** Mọi lỗi được trả về theo một cấu trúc thống nhất (mục 6.1). Ngoại lệ nghiệp vụ mang mã lỗi riêng, ví dụ ALREADY_COMPLETED, COOLDOWN_ACTIVE, RATE_LIMITED.

## 3.9 Mã minh hoạ

Các đoạn mã dưới đây đã được biên dịch bằng Java 21.

**Domain — Sm2Calculator:**

> **package com**.**pela**.**srs**.**domain**;  
>   
> */\*\** BR*-3,* BR*-4,* BR*-26,* AS*-10* *—* thu*ầ*n Java*:* kh*ô*ng Spring*,* kh*ô*ng JDBC*. \*/*  
> **public** final **class** Sm2Calculator {  
> **public** static final double EF_FLOOR = 1.3;  
>   
> **public** **record** State(double easinessFactor, int intervalDays, int repetitionCount, int consecutiveIncorrect) {}  
> **public** **record** Result(State state, boolean needsReinforcement) {}  
>   
> */\*\** correct *→* q *=* *5,* incorrect *→* q *=* *2* *(*AS*-10). \*/*  
> **public** Result apply(State s, boolean correct) {  
> int q = correct ? 5 : 2;  
> double ef = s.easinessFactor() + (0.1 - (5 - q) \* (0.08 + (5 - q) \* 0.02));  
> ef = Math.max(EF_FLOOR, round2(ef));  
> **if** (!correct) {  
> int consecutive = s.consecutiveIncorrect() + 1;  
> boolean leech = consecutive \>= 3; *// BR-26*  
> **return** **new** Result(**new** State(leech ? EF_FLOOR : ef, 1, 0, consecutive), leech);  
> }  
> int interval = **switch** (s.repetitionCount()) {  
> **case** 0 -\> 1;  
> **case** 1 -\> 6;  
> **default** -\> (int) Math.round(s.intervalDays() \* ef);  
> };  
> **return** **new** Result(**new** State(ef, interval, s.repetitionCount() + 1, 0), **false**);  
> }  
> **private** static double round2(double x) { **return** Math.round(x \* 100.0) / 100.0; }  
> }

**Domain — StarRatingPolicy:**

> **package com**.**pela**.**gamification**.**domain**;  
>   
> **import** **java**.**util**.**List**;  
>   
> */\*\** BR*-16/17/18* *—* m*ố*c *%* *đọ*c t*ừ* system_setting *'*star*.*bands*'* *(*MNT*-3),* truy*ề*n v*à*o qua constructor*. \*/*  
> **public** final **class** StarRatingPolicy {  
> **public** **record** Band(int minPercent, int stars) {}  
> **private** final List\<Band\> bands; *// sắp giảm dần theo minPercent*  
>   
> **public** StarRatingPolicy(List\<Band\> bands) { **this**.bands = List.copyOf(bands); }  
>   
> **public** int rate(int correct, int total, boolean weekly) {  
> **if** (total \<= 0) **return** 0;  
> double pct = correct \* 100.0 / total;  
> int base = bands.stream().filter(b -\> pct \>= b.minPercent()).findFirst().map(Band::stars).orElse(0);  
> **return** weekly && correct == total ? base + 1 : base; *// BR-17: sao thưởng, tối đa 6*  
> }  
> }

**Application — input port và output port:**

> **package com**.**pela**.**challenge**.**application**.**port**.**in**;  
>   
> **import** **java**.**util**.**List**;  
> **import** **java**.**util**.**UUID**;  
>   
> */\*\** Input port *(*UC*-08/09)* *—* controller ch*ỉ* bi*ế*t interface n*à*y*. \*/*  
> **public** **interface** SubmitChallengeAnswers {  
> **record** Answer(UUID itemId, String userAnswer) {}  
> **record** Command(UUID userId, UUID challengeId, List\<Answer\> answers) {} *// userId lấy từ JWT (SEC-4)*  
> **record** Result(int stars, int correct, int total, int currentStreak) {}  
> Result submit(Command command);  
> }
>
> **package com**.**pela**.**challenge**.**application**.**port**.**out**;  
>   
> **import** **com**.**pela**.**srs**.**domain**.**Sm2Calculator**;  
> **import** **java**.**time**.**LocalDate**;  
> **import** **java**.**util**.**List**;  
> **import** **java**.**util**.**Optional**;  
> **import** **java**.**util**.**UUID**;  
>   
> */\*\** Output ports *—* Application khai b*á*o*,* adapter persistence*/*kh*á*c hi*ệ*n th*ự*c*. \*/*  
> **public** final **class** ChallengePorts {  
> **private** ChallengePorts() {}  
> **public** **record** Item(UUID itemId, UUID vocabId, String correctAnswer) {}  
> **public** **record** Session(UUID challengeId, UUID ownerId, boolean weekly, boolean completed, List\<Item\> items) {}  
>   
> **public** **interface** ChallengeRepository {  
> Optional\<Session\> findById(UUID challengeId);  
> void markCompleted(UUID challengeId, int stars);  
> }  
> **public** **interface** ReviewCardRepository {  
> Sm2Calculator.State load(UUID userId, UUID vocabId);  
> void save(UUID userId, UUID vocabId, Sm2Calculator.Result result, LocalDate nextReview);  
> }  
> **public** **interface** StreakPort { int recordActivity(UUID userId, LocalDate localDate); }  
> **public** **interface** ClockPort { LocalDate today(UUID userId); } *// theo users.timezone (BR-5)*  
> }

**Application — use case.** Lớp này không phụ thuộc Spring; adapter bên ngoài bọc nó bằng controller và transaction.

> **package com**.**pela**.**challenge**.**application**.**usecase**;  
>   
> **import** **com**.**pela**.**challenge**.**application**.**port**.**in**.**SubmitChallengeAnswers**;  
> **import** **com**.**pela**.**challenge**.**application**.**port**.**out**.**ChallengePorts**.\*;  
> **import** **com**.**pela**.**gamification**.**domain**.**StarRatingPolicy**;  
> **import** **com**.**pela**.**srs**.**domain**.**Sm2Calculator**;  
> **import** **java**.**time**.**LocalDate**;  
> **import** **java**.**util**.**Map**;  
> **import** **java**.**util**.**UUID**;  
> **import** **java**.**util**.**stream**.**Collectors**;  
>   
> */\*\** Use case*:* ch*ấ*m l*ạ*i ph*í*a server *(*BR*-23),* c*ậ*p nh*ậ*t SM*-2,* t*í*nh sao*,* c*ậ*p nh*ậ*t streak*.* M*ộ*t transaction*.* *\*/*  
> **public** final **class** SubmitChallengeAnswersService **implements** SubmitChallengeAnswers {  
> **private** final ChallengeRepository challenges;  
> **private** final ReviewCardRepository cards;  
> **private** final StreakPort streak;  
> **private** final ClockPort clock;  
> **private** final Sm2Calculator sm2;  
> **private** final StarRatingPolicy stars;  
>   
> **public** SubmitChallengeAnswersService(ChallengeRepository challenges, ReviewCardRepository cards,  
> StreakPort streak, ClockPort clock, Sm2Calculator sm2, StarRatingPolicy stars) {  
> **this**.challenges = challenges; **this**.cards = cards; **this**.streak = streak;  
> **this**.clock = clock; **this**.sm2 = sm2; **this**.stars = stars;  
> }  
>   
> @Override  
> **public** Result submit(Command cmd) {  
> Session s = challenges.findById(cmd.challengeId())  
> .filter(x -\> x.ownerId().equals(cmd.userId())) *// SEC-4*  
> .orElseThrow(() -\> **new** IllegalArgumentException("CHALLENGE_NOT_FOUND"));  
> **if** (s.completed()) **throw** **new** IllegalStateException("ALREADY_COMPLETED"); *// UC-08 E1*  
> Map\<UUID, String\> given = cmd.answers().stream()  
> .collect(Collectors.toMap(Answer::itemId, Answer::userAnswer, (a, b) -\> a));  
> LocalDate today = clock.today(cmd.userId());  
> int correct = 0;  
> **for** (Item item : s.items()) {  
> boolean ok = item.correctAnswer().equalsIgnoreCase(given.getOrDefault(item.itemId(), "").trim());  
> **if** (ok) correct++;  
> Sm2Calculator.Result r = sm2.apply(cards.load(cmd.userId(), item.vocabId()), ok);  
> cards.save(cmd.userId(), item.vocabId(), r, today.plusDays(r.state().intervalDays()));  
> }  
> int earned = stars.rate(correct, s.items().size(), s.weekly());  
> challenges.markCompleted(s.challengeId(), earned);  
> int current = streak.recordActivity(cmd.userId(), today);  
> **return** **new** Result(earned, correct, s.items().size(), current);  
> }  
> }

**Adapter vào — controller:**

> @RestController  
> @RequestMapping("/v1/challenge")  
> **class** ChallengeController {  
> **private** final SubmitChallengeAnswers submit; *// chỉ phụ thuộc input port*  
> ChallengeController(SubmitChallengeAnswers submit) { **this**.submit = submit; }  
>   
> @PostMapping("/{id}/complete")  
> SubmitChallengeAnswers.Result complete(@PathVariable UUID id,  
> @RequestBody CompleteRequest body,  
> @AuthenticationPrincipal AuthenticatedUser user) {  
> **return** submit.submit(**new** SubmitChallengeAnswers.Command(user.id(), id, body.toAnswers()));  
> }  
> }

# 4. Kiến trúc Mobile app

## 4.1 Lựa chọn công nghệ

Bảng 4.1 trình bày công nghệ sử dụng ở Mobile app.

<span id="_heading=h.rr7a3jin4b3d" class="anchor"></span>*Bảng 4.1. Công nghệ sử dụng ở Mobile app*

| Hạng mục                 | Lựa chọn                                                        | Lý do                                                                                           |
|--------------------------|-----------------------------------------------------------------|-------------------------------------------------------------------------------------------------|
| Ngôn ngữ                 | TypeScript ở chế độ strict                                      | Kiểu dữ liệu dùng chung với hợp đồng API; phát hiện lỗi sớm                                     |
| Runtime                  | React Native, Expo dev build                                    | Một mã nguồn cho Android và iOS (POR-1); dev build cho phép dùng native module của WatermelonDB |
| CSDL trên máy            | WatermelonDB (SQLite)                                           | Yêu cầu CO-2; đọc theo observable, đủ nhanh với vài nghìn thẻ                                   |
| Trạng thái giao diện     | Zustand                                                         | Nhẹ, ít mã khuôn mẫu                                                                            |
| Form và kiểm tra dữ liệu | React Hook Form + Zod                                           | Một schema dùng cho cả form và kiểm tra phản hồi API                                            |
| Điều hướng               | React Navigation                                                | Hỗ trợ điều hướng lồng nhau, khôi phục trạng thái                                               |
| Thiết bị                 | expo-audio, expo-sensors, expo-notifications, expo-secure-store | Phát audio, cảm biến lắc, thông báo, lưu token an toàn                                          |

## 4.2 Tổ chức tầng

> *[Hình: Hình 4.1. Các tầng của Mobile app và hướng phụ thuộc — xem bản .docx]*

<span id="_heading=h.e1l9rpbxj6jp" class="anchor"></span>*Hình 4.1. Các tầng của Mobile app và hướng phụ thuộc*

<span id="_heading=h.o12kxju0bep8" class="anchor"></span>*Bảng 4.2. Trách nhiệm và quy tắc của các tầng Mobile app*

| Tầng           | Nội dung                                                         | Quy tắc                                                          |
|----------------|------------------------------------------------------------------|------------------------------------------------------------------|
| Presentation   | Screen, component, ViewModel hook                                | Màn hình chỉ render; không gọi API, không đọc CSDL               |
| Application    | Use case, port                                                   | Chỉ phụ thuộc Domain và port của chính nó                        |
| Domain         | Entity, policy dùng chung (packages/domain)                      | Không import React, React Native, WatermelonDB hay thư viện mạng |
| Infrastructure | Repository WatermelonDB, ApiClient, SyncEngine, adapter thiết bị | Hiện thực port                                                   |

Mọi adapter được khởi tạo tại một điểm duy nhất là *composition root* (apps/mobile/src/app/container.ts), sau đó truyền vào use case qua hàm factory makeXxx(deps). Cách làm này thay cho DI container, giữ mã đơn giản và cho phép thay adapter bằng bản giả khi kiểm thử.

## 4.3 Cấu trúc mã nguồn

Frontend dùng monorepo pnpm gồm hai ứng dụng và ba gói dùng chung:

> pela-frontend/  
> ├─ packages/  
> │ ├─ domain/ logic thuần TypeScript: SM-2, quy đổi Star, sinh câu hỏi theo luật, đếm từ  
> │ ├─ api-contract/ DTO + schema Zod sinh từ OpenAPI của Backend  
> │ └─ fixtures/ bộ test vector JSON dùng chung với Backend  
> ├─ apps/  
> │ ├─ mobile/src/  
> │ │ ├─ app/ composition root, điều hướng, theme, i18n  
> │ │ ├─ core/infrastructure/ apiClient, db (schema, migration, model), sync, auth, device  
> │ │ └─ features/ auth, onboarding, level, roadmap, srs, challenge, writing,  
> │ │ listening, gamification, social, settings, sync  
> │ └─ admin-web/src/  
> │ ├─ app/ router (RoleGuard), queryClient, layout  
> │ ├─ core/ apiClient, auth  
> │ └─ features/ dashboard, accounts, admins, roadmap, question-bank,  
> │ reports, activity-log, profile  
> └─ .dependency-cruiser.cjs luật ranh giới tầng

Mỗi thư mục features/\<module\> chứa application/ (ports, use case), infrastructure/ và presentation/ (screen, hook, component).

Logic dùng chung được đặt trong packages/domain. Mobile dùng gói này để sinh challenge khi offline; Admin web dùng lại quy tắc đếm từ và các bộ kiểm tra dữ liệu. Backend viết bằng Java nên không dùng chung mã; thay vào đó hai bên chạy chung **bộ test vector JSON** (fixtures/sm2-cases.json, fixtures/star-cases.json), bảo đảm hai cài đặt luôn cho cùng kết quả (PER-1, PER-8).

**Quy tắc import:**

<span id="_heading=h.i3rdyeu80jef" class="anchor"></span>*Bảng 4.3. Quy tắc import giữa các phần mã nguồn*

| Mã nguồn                 | Được import                                   | Không được import                                  |
|--------------------------|-----------------------------------------------|----------------------------------------------------|
| packages/domain          | chỉ chính nó                                  | react\*, @nozbe/\*, @supabase/\*, expo-\*, apps/\* |
| features/\*/application  | domain, kiểu DTO trong api-contract, ./ports  | infrastructure, presentation, react                |
| features/\*/presentation | use case (qua container), kiểu trong domain   | infrastructure                                     |
| features/A/\*            | use case công khai của features/B/application | features/B/infrastructure, features/B/presentation |

## 4.4 Use case theo module

Cột *Offline* cho biết khả năng hoạt động khi không có mạng: **Có** — chạy hoàn toàn trên thiết bị; **Chờ gửi** — thực hiện được trên thiết bị, kết quả được gửi lên khi có mạng; **Không** — cần kết nối mạng.

<span id="_heading=h.qwoh5nq89s8n" class="anchor"></span>*Bảng 4.4. Use case của Mobile app theo module và khả năng hoạt động offline*

| Module       | Use case                                                                                                          | Endpoint                                                               | Offline                         |
|--------------|-------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------|---------------------------------|
| auth         | SignInWithPassword, SignInWithGoogle, Register, RecoverPassword (OTP → reset token), SignOut                      | /auth/\*                                                               | Không                           |
| onboarding   | SubmitSurvey, StartPlacementTest, SubmitPlacementTest, GetPlacementResult, StartFromBeginning                     | /onboarding/\*, /placement-test/\*                                     | Không                           |
| level        | GetLevelOptions, StartLevelUpTest, SubmitLevelUpTest, MoveDown                                                    | /level-change/\*, /level-up-tests/\*                                   | Không                           |
| roadmap      | GetRoadmap, StartLesson, AnswerLessonItem, SaveLessonProgress, CompleteLesson                                     | /roadmap\*, /lessons/\*                                                | Có / Chờ gửi                    |
| roadmap      | StartFinalTest, SubmitFinalTest, GetFinalTestHistory                                                              | /topics/{id}/final-test/\*                                             | Không                           |
| srs          | GetDueCount, ApplyLocalReview                                                                                     | /review-cards/due                                                      | Có                              |
| challenge    | GetPracticeHub, GetDailyChallenge, GetWeeklyChallenge, SubmitChallenge                                            | /practice/hub, /challenge/\*                                           | Có / Chờ gửi                    |
| writing      | ListPrompts, GenerateAiPrompt, SaveDraft, SubmitWriting, GetFeedback, AddSuggestedWord                            | /practice/writing/\*                                                   | Nháp: Có; còn lại: Không        |
| listening    | ListTopics, ListClips, GetClip, SubmitListeningSession                                                            | /practice/listening/\*                                                 | Có (audio đã tải) / Chờ gửi     |
| gamification | GetStreak, RestoreStreak, GetBadges, SelectDisplayedBadges, GetLeaderboard, GetPendingMilestones                  | /streak\*, /badges, /leaderboard, /milestones/pending                  | Xem: Có; ghi: Không             |
| social       | GetProfile, UpdateProfile, SearchFriends, RespondRequest, BlockUser, ReportUser, DeleteAccount                    | /profile/\*, /friends/\*, /users/\*, /reports                          | Không                           |
| settings     | UpdateNotificationSettings, ListNotifications, RateApp, ReportProblem, ToggleShakeToReport, SetTheme, SetLanguage | /settings/\*, /notifications\*, /devices/\*, /app-rating, /app-reports | Báo cáo: Chờ gửi; giao diện: Có |
| sync         | SyncNow, PrefetchContent                                                                                          | /sync/pull, /sync/push                                                 | —                               |

## 4.5 Offline-first và đồng bộ

**Dữ liệu trên thiết bị.** WatermelonDB lưu một phần của dữ liệu server, đủ để học khi không có mạng: từ vựng, Topic, Lesson, tiến độ học, thẻ ôn tập, phiên challenge và câu hỏi, bài nghe (kèm audio đã tải), nháp Writing, streak và thống kê người dùng (bản chỉ đọc). Ngoài ra có bảng outbox chứa các thao tác chờ gửi.

**Cấu trúc outbox:**

<span id="_heading=h.zdyuic66aiut" class="anchor"></span>*Bảng 4.5. Cấu trúc bảng outbox*

| Cột                              | Ý nghĩa                                                                          |
|----------------------------------|----------------------------------------------------------------------------------|
| id                               | UUID do client sinh; dùng làm id của đáp án hoặc báo cáo khi gửi lên server      |
| kind                             | Loại thao tác: lesson_answers, challenge_answers, listening_answers, app_report… |
| payload                          | Nội dung thao tác (JSON)                                                         |
| created_at, attempts, last_error | Thời điểm tạo, số lần gửi, lỗi gần nhất                                          |

Mọi thao tác ghi cập nhật dữ liệu hiển thị và thêm bản ghi outbox trong cùng một transaction, nên giao diện và hàng đợi không bao giờ lệch nhau.

> *[Hình: Hình 4.2. Làm Daily Challenge khi offline và đồng bộ qua outbox — xem bản .docx]*

<span id="_heading=h.gr7q1bbi7o8h" class="anchor"></span>*Hình 4.2. Làm Daily Challenge khi offline và đồng bộ qua outbox*

**Quy tắc đồng bộ:**

- Thời điểm chạy: khi có mạng trở lại, khi ứng dụng quay lại foreground, và định kỳ 5 phút khi đang online.

- Kéo thay đổi: ứng dụng gọi /sync/pull để nhận dữ liệu mới (nội dung học, trạng thái SM-2) kể từ lần đồng bộ trước.

- Gửi theo lô 20–50 bản ghi qua /sync/push. Server trả xác nhận (ACK) theo từng id; bản ghi chỉ bị xoá khỏi outbox sau khi có ACK (BR-13). Gửi lại cùng id thì server bỏ qua.

- Giá trị chuẩn: phản hồi đồng bộ chứa Star, streak và trạng thái SM-2 do server tính. Ứng dụng ghi đè giá trị tạm bằng các giá trị này (BR-23).

- Lỗi: 401 thì làm mới token rồi thử lại; 403 ACCOUNT_SUSPENDED thì dừng đồng bộ, giữ nguyên outbox và hiển thị lý do.

- Tải trước: khi có Wi-Fi, ứng dụng tải trước thẻ trong lịch ôn, từ vựng của Topic hiện tại và Topic kế tiếp, audio từ vựng và audio các bài nghe đã mở.

Khi sinh challenge offline, thẻ được sắp theo cùng thứ tự với server: thẻ cần củng cố → thẻ yếu → số ngày quá hạn. Hàm sắp xếp nằm trong packages/domain.

## 4.6 Quản lý trạng thái

Bảng 4.6 trình bày phân loại và nơi lưu trạng thái trên Mobile app.

<span id="_heading=h.o55jyte4cfv9" class="anchor"></span>*Bảng 4.6. Phân loại và nơi lưu trạng thái trên Mobile app*

| Loại trạng thái           | Nơi lưu                                                            | Cách đọc                                                              |
|---------------------------|--------------------------------------------------------------------|-----------------------------------------------------------------------|
| Dữ liệu học, dùng offline | WatermelonDB                                                       | Observable trong ViewModel hook; màn hình tự cập nhật khi dữ liệu đổi |
| Dữ liệu chỉ có online     | State của ViewModel hook                                           | Gọi use case khi mở màn hình                                          |
| Phiên đăng nhập           | Zustand + SecureStore (Keychain/Keystore)                          | Store toàn cục                                                        |
| Cài đặt trên máy          | Zustand + AsyncStorage: chế độ tối, ngôn ngữ, “Lắc máy để báo cáo” | Store toàn cục                                                        |
| Form                      | React Hook Form + Zod                                              | Trong màn hình                                                        |

## 4.7 Xử lý lỗi và trải nghiệm

- Lỗi API được chuẩn hoá thành ApiError(status, code). Tầng Presentation đổi code sang thông báo bằng i18n, ví dụ RATE_LIMITED → “Đã hết lượt chấm hôm nay, bài được lưu nháp”.

- Đa ngôn ngữ: tiếng Việt và tiếng Anh qua i18next; nội dung học từ server giữ nguyên.

- Chấm Writing bất đồng bộ: sau khi nộp, server trả 202; ứng dụng hiển thị “đang chấm” và thăm dò mỗi 3 giây (tối đa 60 giây), hoặc nhận thông báo đẩy khi người học đã rời màn hình.

- Lắc máy để báo cáo: adapter ShakeDetector chỉ lắng nghe khi ứng dụng ở foreground và công tắc đang bật. Khi phát hiện lắc, use case mở form báo cáo kèm ngữ cảnh: màn hình, phiên bản, thiết bị, câu hỏi hoặc bài nghe đang làm. Ảnh chụp màn hình là tuỳ chọn.

- Phát audio: port AudioPlayer (hiện thực bằng expo-audio; expo-av đã bị loại khỏi Expo SDK mới) hỗ trợ tốc độ 0.5×/1×/1.5× và giới hạn số lần phát lại; bộ đếm nằm trong use case.

## 4.8 Mã minh hoạ

Các đoạn mã dưới đây đã được kiểm tra kiểu bằng tsc --strict.

**Domain — SM-2:**

> *// packages/domain/src/srs/sm2.ts — thuần TypeScript, không import React/WatermelonDB/fetch*  
> **export type** Quality = 2 \| 5; *// AS-10: đúng → 5, sai → 2*  
> **export** **interface** Sm2State {  
> **readonly** easinessFactor: number; *// ≥ 1.3 (BR-4)*  
> **readonly** intervalDays: number;  
> **readonly** repetitionCount: number;  
> **readonly** consecutiveIncorrect: number;  
> }  
> **export** **interface** Sm2Result **extends** Sm2State {  
> **readonly** needsReinforcement: boolean; *// BR-26*  
> }  
> **export** **const** EF_FLOOR = 1.3;  
>   
> **export** **function** applyReview(s: Sm2State, q: Quality): Sm2Result {  
> **if** (q \< 3) {  
> **const** consecutive = s.consecutiveIncorrect + 1;  
> **const** leech = consecutive \>= 3; *// BR-26: 3 lần sai liên tiếp*  
> **const** ef = leech ? EF_FLOOR : Math.max(EF_FLOOR, s.easinessFactor - 0.32);  
> **return** { easinessFactor: round2(ef), intervalDays: 1, repetitionCount: 0,  
> consecutiveIncorrect: consecutive, needsReinforcement: leech };  
> }  
> **const** ef = Math.max(EF_FLOOR, s.easinessFactor + 0.1);  
> **const** interval = s.repetitionCount === 0 ? 1  
> : s.repetitionCount === 1 ? 6  
> : Math.round(s.intervalDays \* ef);  
> **return** { easinessFactor: round2(ef), intervalDays: interval, repetitionCount: s.repetitionCount + 1,  
> consecutiveIncorrect: 0, needsReinforcement: **false** };  
> }  
> **const** round2 = (x: number) **=\>** Math.round(x \* 100) / 100;

**Domain — sinh câu hỏi theo luật** (bộ sinh số ngẫu nhiên được truyền vào để kiểm thử cho kết quả cố định):

> *// packages/domain/src/challenge/ruleBasedItemGenerator.ts — không gọi AI, chạy được offline*  
> **export type** ExerciseType = 'mcq' \| 'fill_blank' \| 'spelling' \| 'listen_choose';  
> **export** **interface** VocabCard {  
> **readonly** vocabId: string; **readonly** word: string; **readonly** meaning: string;  
> **readonly** exampleSentence?: string; **readonly** audioUrl?: string;  
> **readonly** topic: string; **readonly** cefrLevel: string;  
> }  
> **export** **interface** ChallengeItem {  
> **readonly** vocabId: string; **readonly** type: ExerciseType; **readonly** prompt: string;  
> **readonly** options?: **readonly** string\[\]; **readonly** answer: string; **readonly** audioUrl?: string;  
> }  
> **export type** Rng = () **=\>** number; *// inject được → test tất định*  
>   
> **export** **function** buildItem(card: VocabCard, distractors: **readonly** VocabCard\[\], rng: Rng): ChallengeItem {  
> **const** allowed: ExerciseType\[\] = \['mcq', 'spelling'\];  
> **if** (card.exampleSentence?.toLowerCase().includes(card.word.toLowerCase())) allowed.push('fill_blank');  
> **if** (card.audioUrl) allowed.push('listen_choose');  
> **const** **type** = allowed\[Math.floor(rng() \* allowed.length)\] ?? 'mcq';  
> **const** options = shuffle(\[card.word, ...distractors.slice(0, 3).map(d **=\>** d.word)\], rng);  
> **switch** (**type**) {  
> **case** 'mcq':  
> **return** { vocabId: card.vocabId, **type**, prompt: card.meaning, options, answer: card.word };  
> **case** 'fill_blank':  
> **return** { vocabId: card.vocabId, **type**, options, answer: card.word,  
> prompt: card.exampleSentence!.replace(**new** RegExp(card.word, 'i'), '\_\_\_\_') };  
> **case** 'listen_choose':  
> **return** { vocabId: card.vocabId, **type**, prompt: 'Chọn từ bạn nghe được', options,  
> answer: card.word, audioUrl: card.audioUrl! };  
> **case** 'spelling':  
> **return** { vocabId: card.vocabId, **type**, prompt: shuffle(\[...card.word\], rng).join(' '), answer: card.word };  
> }  
> }  
> **function** shuffle\<T\>(xs: **readonly** T\[\], rng: Rng): T\[\] {  
> **const** a = \[...xs\];  
> **for** (**let** i = a.length - 1; i \> 0; i--) { **const** j = Math.floor(rng() \* (i + 1)); \[a\[i\], a\[j\]\] = \[a\[j\]!, a\[i\]!\]; }  
> **return** a;  
> }

**Application — port và use case** (online thì lấy từ server, offline thì sinh trên máy):

> *// apps/mobile/src/features/challenge/application/ports.ts — "cổng" do tầng Application định nghĩa*  
> **import** **type** { ChallengeItem, VocabCard } **from** '@pela/domain';  
>   
> **export type** LocalDate = string; *// 'YYYY-MM-DD' theo users.timezone (BR-5)*  
> **export** **interface** DailyChallenge { **readonly** id: string; **readonly** date: LocalDate; **readonly** items: **readonly** ChallengeItem\[\]; **readonly** origin: 'server' \| 'device' }  
>   
> **export** **interface** ChallengeRepository { *// hiện thực bằng WatermelonDB*  
> findByDate(date: LocalDate): Promise\<DailyChallenge \| null\>;  
> save(challenge: DailyChallenge): Promise\<void\>;  
> }  
> **export** **interface** ReviewCardRepository {  
> dueCards(date: LocalDate, limit: number): Promise\<VocabCard\[\]\>; *// cùng thứ tự SM2.DueList*  
> distractorsFor(card: VocabCard, n: number): Promise\<VocabCard\[\]\>;  
> }  
> **export** **interface** ChallengeApi { *// hiện thực bằng fetch + JWT*  
> getDaily(): Promise\<DailyChallenge\>;  
> }  
> **export** **interface** Connectivity { isOnline(): Promise\<boolean\> }  
> **export** **interface** Clock { today(): LocalDate }  
> **export** **interface** IdGenerator { uuid(): string }
>
> *// apps/mobile/src/features/challenge/application/getDailyChallenge.ts*  
> **import** { buildItem, **type** Rng } **from** '@pela/domain';  
> **import** **type** { ChallengeApi, ChallengeRepository, Clock, Connectivity, DailyChallenge,  
> IdGenerator, ReviewCardRepository } **from** './ports';  
>   
> **export** **interface** GetDailyChallengeDeps {  
> challenges: ChallengeRepository; cards: ReviewCardRepository; api: ChallengeApi;  
> net: Connectivity; clock: Clock; ids: IdGenerator; rng: Rng; size: number;  
> }  
>   
> */\*\* UC-08/UC-21: lấy challenge hôm nay; online → server sinh, offline → sinh trên máy bằng cùng luật. \*/*  
> **export** **function** makeGetDailyChallenge(d: GetDailyChallengeDeps) {  
> **return** **async** **function** getDailyChallenge(): Promise\<DailyChallenge\> {  
> **const** today = d.clock.today();  
> **const** cached = **await** d.challenges.findByDate(today);  
> **if** (cached) **return** cached; *// BR-5: tối đa 1 challenge/ngày*  
> **if** (**await** d.net.isOnline()) {  
> **const** fromServer = **await** d.api.getDaily();  
> **await** d.challenges.save(fromServer);  
> **return** fromServer;  
> }  
> **const** due = **await** d.cards.dueCards(today, d.size);  
> **const** items = **await** Promise.all(due.map(**async** c **=\>** buildItem(c, **await** d.cards.distractorsFor(c, 3), d.rng)));  
> **const** local: DailyChallenge = { id: d.ids.uuid(), date: today, items, origin: 'device' };  
> **await** d.challenges.save(local); *// đáp án vào outbox, server chấm lại (BR-23)*  
> **return** local;  
> };  
> }

**Infrastructure — ApiClient:**

> *// apps/mobile/src/core/infrastructure/http/apiClient.ts — lỗi chuẩn hoá theo {"error":{"code","message"}}*  
> **export** **class** ApiError **extends** Error {  
> **constructor**(**readonly** status: number, **readonly** code: string, message: string) { **super**(message); }  
> }  
> **export** **interface** TokenProvider { accessToken(): Promise\<string \| null\> }  
>   
> **export** **function** createApiClient(baseUrl: string, tokens: TokenProvider, fetchImpl: **typeof** fetch = fetch) {  
> **return** **async** **function** request\<T\>(method: string, path: string, body?: unknown): Promise\<T\> {  
> **const** token = **await** tokens.accessToken();  
> **const** headers: Record\<string, string\> = { 'Content-Type': 'application/json' };  
> **if** (token) headers\['Authorization'\] = \`Bearer \${token}\`;  
> **const** init: RequestInit = { method, headers };  
> **if** (body !== **undefined**) init.body = JSON.stringify(body);  
> **const** res = **await** fetchImpl(\`\${baseUrl}/v1\${path}\`, init);  
> **if** (!res.ok) {  
> **const** e = (**await** res.json().catch(() **=\>** ({}))) **as** { error?: { code?: string; message?: string } };  
> **throw** **new** ApiError(res.status, e.error?.code ?? 'UNKNOWN', e.error?.message ?? res.statusText);  
> }  
> **return** (res.status === 204 ? **undefined** : **await** res.json()) **as** T;  
> };  
> }

**Presentation — ViewModel hook:**

> *// apps/mobile/src/features/challenge/presentation/useDailyChallenge.ts — ViewModel (hook), màn hình chỉ render*  
> **import** **type** { DailyChallenge } **from** '../application/ports';  
>   
> **type** State = { status: 'loading' } \| { status: 'ready'; challenge: DailyChallenge }  
> \| { status: 'error'; message: string };  
>   
> *// React được truyền vào để file này type-check độc lập; trong app dùng import { useEffect, useState } from 'react'*  
> **export** **function** makeUseDailyChallenge(  
> react: { useState\<S\>(init: S): \[S, (s: S) **=\>** void\]; useEffect(fn: () **=\>** void, deps: unknown\[\]): void },  
> getDailyChallenge: () **=\>** Promise\<DailyChallenge\>,  
> toMessage: (e: unknown) **=\>** string,  
> ) {  
> **return** **function** useDailyChallenge(): State {  
> **const** \[state, setState\] = react.useState\<State\>({ status: 'loading' });  
> react.useEffect(() **=\>** {  
> getDailyChallenge()  
> .then(challenge **=\>** setState({ status: 'ready', challenge }))  
> .catch(e **=\>** setState({ status: 'error', message: toMessage(e) }));  
> }, \[\]);  
> **return** state;  
> };  
> }

# 5. Kiến trúc Admin web portal

## 5.1 Tổ chức tầng

Admin web áp dụng cùng bốn tầng nhưng đơn giản hơn Mobile app vì luôn hoạt động online, không có CSDL trên máy và outbox.

> *[Hình: Hình 5.1. Các tầng của Admin web portal — xem bản .docx]*

<span id="_heading=h.qf0tfqkas8tj" class="anchor"></span>*Hình 5.1. Các tầng của Admin web portal*

<span id="_heading=h.dwc6n1ne14qt" class="anchor"></span>*Bảng 5.1. Công nghệ sử dụng ở Admin web portal*

| Hạng mục             | Lựa chọn                                                              |
|----------------------|-----------------------------------------------------------------------|
| Framework            | React + TypeScript, build bằng Vite                                   |
| Dữ liệu từ server    | TanStack Query: cache, thử lại, thăm dò trạng thái job                |
| Trạng thái giao diện | Zustand (phiên đăng nhập, ngôn ngữ)                                   |
| Form                 | React Hook Form + Zod, dùng useFieldArray cho màn xem trước nhiều mục |
| Điều hướng           | React Router, có RoleGuard                                            |

## 5.2 Điều hướng và phân quyền

- Thanh bên có sáu mục cố định: Trang chủ, Quản lý tài khoản, Danh bạ Admin, Question Bank, Report, Lịch sử. “Hồ sơ của tôi” mở từ ảnh đại diện trên thanh trên cùng.

- RoleGuard chỉ cho vào khi tài khoản có vai trò admin và đang hoạt động. Backend kiểm tra lại cùng điều kiện cho mọi yêu cầu /v1/admin/\*\*.

- Ứng dụng không khai báo route cho các chức năng nằm ngoài phạm vi Release 1.0 (đổi mật khẩu, cấu hình hệ thống), nên không thể truy cập bằng URL.

## 5.3 Nhập nội dung

Nhập lộ trình (UC-18) và kho đề Listening/Writing (UC-19) đều là nhập tệp và dùng chung một luồng xem trước trước khi lưu:

1.  Ứng dụng tải tệp lên (CSV lộ trình, CSV đề Listening theo mẫu GET /admin/imports/templates/listening, tệp đề Writing). StartImport tạo job.

2.  Backend xử lý ở nền: CSV Listening được kiểm tra theo luật (mỗi dòng là một câu thoại hoặc một câu hỏi), lỗi báo theo số dòng (IMPORT_HAS_ERRORS); tệp Writing được trích đề bằng AI.

3.  Ứng dụng thăm dò trạng thái job mỗi 2 giây cho đến khi có bản xem trước hoặc lỗi.

4.  Màn xem trước hiển thị mỗi bài nghe hoặc đề thành một thẻ có thể sửa (PATCH /admin/imports/{job_id}/preview). Với bài nghe, quản trị viên chọn giọng cho từng người nói, bấm tạo audio (Gemini TTS) và nghe thử. Bộ kiểm tra trong Domain chạy trước khi lưu; Backend kiểm tra lại.

5.  SaveImport chỉ lưu khi mọi bài nghe có audio khớp lời thoại và giọng hiện tại (BR-37); sửa lời thoại hoặc giọng sau khi tạo audio thì phải tạo lại (AUDIO_OUT_OF_DATE). Nội dung có hiệu lực ngay.

Bản xem trước nằm trên server, nên rời trang không làm mất kết quả. Sửa nội dung đã lưu dùng lại đúng màn xem trước với dữ liệu cũ.

## Các màn hình khác

- Quản lý tài khoản: tìm và lọc theo tên, email, ngày đăng ký, trạng thái, cấp độ; thao tác hàng loạt (tạm khoá, mở khoá) chỉ bật khi đã chọn ít nhất một dòng.

- Report: hai tab — *User* (báo cáo người dùng, xử lý bằng Ban hoặc Bỏ qua) và *App* (báo cáo sự cố ứng dụng).

- Lịch sử: xem nhật ký thao tác quản trị; ô chọn Admin hỗ trợ tìm kiếm không dấu.

- Trang chủ: thẻ thống kê và biểu đồ lọc theo tuần, tháng, năm.

# 6. Giao tiếp client–server

## 6.1 Quy ước REST API

Mọi giao tiếp giữa client và Backend được thực hiện qua giao diện REST phiên bản 1. Các quy ước chung được tổng hợp trong Bảng 6.1.

<span id="_heading=h.cm6tuu90ax2e" class="anchor"></span>*Bảng 6.1. Quy ước chung của REST API*

| Quy ước              | Nội dung                                                                                                       |
|----------------------|----------------------------------------------------------------------------------------------------------------|
| Đường dẫn gốc        | /v1 (MNT-2)                                                                                                    |
| Định dạng dữ liệu    | JSON; tên trường viết theo snake_case; thời gian theo ISO 8601 có múi giờ                                      |
| Định danh tài nguyên | UUID (COM-2)                                                                                                   |
| Xác thực             | Header Authorization: Bearer \<access_token\>; token do Supabase Auth cấp và được làm mới qua /auth/refresh    |
| Phân trang           | Tham số page, limit; phản hồi gồm data và pagination (page, limit, total, has_more)                            |
| Cấu trúc lỗi         | {"error": {"code", "message", "details"}}                                                                      |
| Thao tác kéo dài     | Trả 202 Accepted kèm định danh để client thăm dò kết quả (chấm Writing, job nhập nội dung)                     |
| Ghi nhận kết quả học | Client gửi đáp án thô theo lô, kèm định danh do client sinh; Backend không nhận kết quả chấm từ client (BR-23) |

Mã trạng thái HTTP và mã lỗi nghiệp vụ được dùng thống nhất như trong Bảng 6.2.

<span id="_heading=h.hdn1g6dhezr3" class="anchor"></span>*Bảng 6.2. Mã trạng thái HTTP và mã lỗi nghiệp vụ*

| HTTP          | Mã lỗi tiêu biểu                                                                                                                                           | Ý nghĩa                                                                                                                                                              |
|---------------|------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 200, 201, 204 | —                                                                                                                                                          | Thành công; tạo mới thành công; thành công và không có nội dung trả về                                                                                               |
| 202           | —                                                                                                                                                          | Yêu cầu đã được nhận và đang xử lý bất đồng bộ                                                                                                                       |
| 400, 422      | VALIDATION_ERROR                                                                                                                                           | Dữ liệu đầu vào không hợp lệ                                                                                                                                         |
| 422           | IMPORT_HAS_ERRORS, LISTENING_CLIP_INVALID, VOICE_REQUIRED, NO_CLIPS, ANSWERS_MISMATCH, INVALID_ANSWER, QUESTION_NOT_IN_CLIP                                | Tệp nhập còn lỗi theo dòng; bài nghe thiếu dữ liệu hoặc chưa chọn giọng; đáp án gửi lên không khớp câu hỏi của bài nghe                                              |
| 401           | UNAUTHORIZED                                                                                                                                               | Thiếu token hoặc token hết hạn                                                                                                                                       |
| 403           | FORBIDDEN, ADMIN_REQUIRED, EMAIL_NOT_VERIFIED, ACCOUNT_SUSPENDED, ACCOUNT_PENDING_DELETION                                                                 | Không đủ quyền; email chưa xác minh; tài khoản đang bị tạm khoá hoặc đang chờ xoá                                                                                    |
| 404           | NOT_FOUND, CLIP_NOT_FOUND, IMPORT_JOB_NOT_FOUND                                                                                                            | Tài nguyên không tồn tại hoặc bị ẩn do quan hệ chặn                                                                                                                  |
| 409           | ALREADY_COMPLETED, COOLDOWN_ACTIVE, ATTEMPT_LOCKED, SESSION_ID_CONFLICT, IMPORT_NOT_EDITABLE, AUDIO_OUT_OF_DATE, AUDIO_REGENERATION_REQUIRED, CLIP_RETIRED | Xung đột trạng thái: đã nộp, đang chờ, hết lượt; mã phiên trùng nội dung khác; job không còn sửa được; audio không khớp lời thoại hoặc giọng; bài nghe đã ngừng dùng |
| 423           | ACCOUNT_LOCKED                                                                                                                                             | Tài khoản bị khoá tạm thời do đăng nhập sai nhiều lần (SEC-5)                                                                                                        |
| 429           | RATE_LIMITED                                                                                                                                               | Vượt giới hạn sử dụng, ví dụ số lượt chấm Writing trong ngày                                                                                                         |
| 500, 503      | SERVER_ERROR, AI_UNAVAILABLE                                                                                                                               | Lỗi máy chủ; dịch vụ AI tạm thời không phản hồi                                                                                                                      |

Hợp đồng API được mô tả bằng đặc tả OpenAPI sinh tự động từ controller của Backend. Gói api-contract ở Frontend sinh kiểu TypeScript và schema Zod từ đặc tả này, bảo đảm hai phía sử dụng cùng một định nghĩa dữ liệu.

## 6.2 Danh mục endpoint phía người học

Các endpoint được nhóm theo module nghiệp vụ, tương ứng với module của Backend (mục 3.4) và của Mobile app (mục 4.4). Cột UC chỉ use case trong SRS mà endpoint phục vụ.

### 6.2.1 Xác thực và tài khoản

Bảng 6.3 trình bày các endpoint xác thực và tài khoản.

<span id="_heading=h.cy899eq9pi32" class="anchor"></span>*Bảng 6.3. Endpoint xác thực và tài khoản*

| Phương thức | Endpoint                  | Chức năng                                                                                                                          | UC    |
|-------------|---------------------------|------------------------------------------------------------------------------------------------------------------------------------|-------|
| POST        | /auth/register            | Đăng ký bằng email; gửi email xác minh, không cấp token                                                                            | UC-01 |
| POST        | /auth/resend-verification | Gửi lại email xác minh                                                                                                             | UC-01 |
| POST        | /auth/login               | Đăng nhập bằng email và mật khẩu qua Backend; sai 5 lần trong 15 phút thì khoá 15 phút; trả access token ngắn hạn và refresh token | UC-01 |
| POST        | /auth/social-login        | Đăng nhập bằng tài khoản Google                                                                                                    | UC-01 |
| POST        | /auth/password/forgot     | Gửi mã OTP 6 số khôi phục mật khẩu                                                                                                 | UC-01 |
| POST        | /auth/password/verify-otp | Xác thực OTP, cấp reset token dùng một lần, hiệu lực 10 phút (lưu ở server)                                                        | UC-01 |
| POST        | /auth/password/reset      | Đặt mật khẩu mới bằng reset token; token bị huỷ sau khi dùng                                                                       | UC-01 |
| POST        | /auth/refresh             | Làm mới access token                                                                                                               | UC-01 |
| POST        | /auth/logout              | Đăng xuất khỏi thiết bị hiện tại hoặc mọi thiết bị                                                                                 | UC-01 |
| GET         | /me                       | Thông tin người dùng hiện tại từ token (id, vai trò, trạng thái)                                                                   | UC-01 |
| GET         | /account                  | Xem thông tin tài khoản                                                                                                            | UC-04 |
| PATCH       | /account                  | Cập nhật họ tên, tên người dùng (có thời gian chờ giữa hai lần đổi)                                                                | UC-04 |
| POST        | /account/avatar           | Tải ảnh đại diện (JPG/PNG, tối đa 5 MB)                                                                                            | UC-04 |
| POST        | /account/change-email     | Đổi email; gửi liên kết xác minh tới email mới                                                                                     | UC-04 |
| POST        | /account/change-password  | Đổi mật khẩu                                                                                                                       | UC-04 |
| DELETE      | /account                  | Yêu cầu xoá tài khoản (chuyển sang trạng thái chờ xoá)                                                                             | UC-04 |

### 6.2.2 Khảo sát, xếp lớp và đổi cấp độ

Bảng 6.4 trình bày các endpoint khảo sát, xếp lớp và đổi cấp độ.

<span id="_heading=h.2k6svqnnjqm7" class="anchor"></span>*Bảng 6.4. Endpoint khảo sát, xếp lớp và đổi cấp độ*

| Phương thức | Endpoint                             | Chức năng                                                          | UC    |
|-------------|--------------------------------------|--------------------------------------------------------------------|-------|
| GET         | /onboarding/survey                   | Lấy bộ câu hỏi khảo sát đầu vào                                    | UC-02 |
| POST        | /onboarding/survey                   | Lưu câu trả lời; trả về cấp độ định hướng và bước tiếp theo        | UC-02 |
| POST        | /placement-test/start                | Bắt đầu bài xếp lớp; trả toàn bộ đề (không kèm đáp án) và thời hạn | UC-03 |
| POST        | /placement-test/{attempt_id}/submit  | Nộp bài xếp lớp; Backend chấm và xếp cấp (BR-19)                   | UC-03 |
| GET         | /placement-test/{attempt_id}/result  | Xem kết quả xếp lớp                                                | UC-03 |
| POST        | /placement-test/start-from-beginning | Bỏ qua bài xếp lớp, bắt đầu từ cấp A1                              | UC-03 |
| GET         | /level-change/options                | Xem cấp hiện tại, các cấp có thể chọn và thời điểm được thi lại    | UC-25 |
| POST        | /level-change/down                   | Chuyển xuống cấp thấp hơn, không cần làm bài                       | UC-25 |
| POST        | /level-up-tests                      | Bắt đầu bài kiểm tra lên cấp                                       | UC-25 |
| POST        | /level-up-tests/{attempt_id}/submit  | Nộp bài kiểm tra lên cấp                                           | UC-25 |

### 6.2.3 Trang chủ, lộ trình, bài học và Final Test

Bảng 6.5 trình bày các endpoint trang chủ, lộ trình, bài học và Final Test.

<span id="_heading=h.hdjbu4qluzyk" class="anchor"></span>*Bảng 6.5. Endpoint trang chủ, lộ trình, bài học và Final Test*

| Phương thức | Endpoint                                          | Chức năng                                                                                   | UC           |
|-------------|---------------------------------------------------|---------------------------------------------------------------------------------------------|--------------|
| GET         | /home/summary                                     | Dữ liệu trang chủ: tổng Star, streak, tiến độ kỹ năng, số thẻ cần ôn, số thông báo chưa đọc | UC-06        |
| GET         | /roadmap                                          | Danh sách Topic theo lộ trình và trạng thái                                                 | UC-06        |
| GET         | /roadmap/{topic_id}                               | Chi tiết Topic: các Lesson và trạng thái Final Test                                         | UC-06, UC-07 |
| GET         | /lessons/{lesson_id}                              | Toàn bộ nội dung và câu hỏi của Lesson để học offline                                       | UC-06        |
| PUT         | /lessons/{lesson_id}/progress                     | Lưu vị trí đang học để tiếp tục sau                                                         | UC-06        |
| POST        | /lessons/{lesson_id}/complete                     | Nộp đáp án của Lesson; Backend chấm lại và tính Star (BR-16)                                | UC-06        |
| GET         | /lessons/{lesson_id}/review                       | Xem lại các câu trả lời sai                                                                 | UC-06        |
| POST        | /topics/{topic_id}/final-test/start               | Bắt đầu Final Test (chỉ khi online)                                                         | UC-07        |
| POST        | /topics/{topic_id}/final-test/{attempt_id}/submit | Nộp Final Test; trả kết quả và Lesson nên ôn lại                                            | UC-07        |
| GET         | /topics/{topic_id}/final-test/{attempt_id}/result | Xem kết quả chi tiết một lần làm                                                            | UC-07        |
| GET         | /topics/{topic_id}/final-test/attempts            | Lịch sử các lần làm và số lượt còn lại (BR-20)                                              | UC-07        |

### 6.2.4 Ôn tập và thử thách

Bảng 6.6 trình bày các endpoint ôn tập và thử thách.

<span id="_heading=h.ns1d2sa2vf2n" class="anchor"></span>*Bảng 6.6. Endpoint ôn tập và thử thách*

| Phương thức | Endpoint                         | Chức năng                                                                     | UC           |
|-------------|----------------------------------|-------------------------------------------------------------------------------|--------------|
| GET         | /practice/hub                    | Dữ liệu trung tâm luyện tập: trạng thái Daily/Weekly Challenge, số thẻ cần ôn | UC-08, UC-09 |
| GET         | /review-cards/due                | Danh sách thẻ đến hạn ôn trong ngày, có phân trang                            | UC-08        |
| GET         | /challenge/daily                 | Lấy hoặc sinh Daily Challenge của ngày (idempotent, BR-5)                     | UC-08, UC-21 |
| GET         | /challenge/weekly                | Lấy hoặc sinh Weekly Challenge của tuần                                       | UC-09, UC-22 |
| POST        | /challenge/{session_id}/complete | Nộp đáp án; cập nhật SM-2, Star và streak                                     | UC-08, UC-09 |

### 6.2.5 Luyện nghe

Bảng 6.7 trình bày các endpoint luyện nghe.

<span id="_heading=h.qn2h0cv7d04q" class="anchor"></span>*Bảng 6.7. Endpoint luyện nghe*

| Phương thức | Endpoint                                | Chức năng                                                                                                                                     | UC    |
|-------------|-----------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------|-------|
| GET         | /practice/listening/topics?level=       | Danh sách chủ đề luyện nghe theo cấp độ và tiến độ                                                                                            | UC-11 |
| GET         | /practice/listening/clips?topic=&level= | Danh sách bài nghe của một chủ đề, theo thứ tự                                                                                                | UC-11 |
| GET         | /practice/listening/clips/{clip_id}     | Nội dung bài nghe: signed URL audio có thời hạn, transcript và câu hỏi kèm đáp án, giải thích, câu căn cứ để giải thích ngay sau từng câu, kể cả offline (Listening.Answer.Explain); điểm vẫn do server chấm lại khi nộp (BR-23) | UC-11 |
| POST        | /practice/listening/sessions            | Nộp đáp án cả bài (session_id do client sinh, idempotent); trả giải thích, transcript và Star — chỉ cộng phần tăng khi làm lại (BR-16, BR-36) | UC-11 |

### 6.2.6 Luyện viết

Bảng 6.8 trình bày các endpoint luyện viết.

<span id="_heading=h.o4ju4crjcc0m" class="anchor"></span>*Bảng 6.8. Endpoint luyện viết*

| Phương thức | Endpoint                                                    | Chức năng                                                               | UC           |
|-------------|-------------------------------------------------------------|-------------------------------------------------------------------------|--------------|
| GET         | /practice/writing/prompts                                   | Đề gợi ý theo cấp độ và sở thích, kèm số lượt chấm còn lại trong ngày   | UC-10        |
| POST        | /practice/writing/prompts/generate                          | Để AI tạo đề mới bằng RAG; luôn trả về một đề                           | UC-24        |
| GET         | /practice/writing/drafts                                    | Danh sách bài nháp                                                      | UC-10        |
| POST        | /practice/writing/drafts                                    | Tạo bài nháp                                                            | UC-10        |
| PUT         | /practice/writing/drafts/{draft_id}                         | Cập nhật bài nháp                                                       | UC-10        |
| POST        | /practice/writing/submissions                               | Nộp bài; trả 202 và mã bài nộp                                          | UC-10, UC-23 |
| GET         | /practice/writing/submissions/{submission_id}               | Trạng thái và kết quả chấm: điểm, tiêu chí, lỗi, câu viết lại, từ gợi ý | UC-23        |
| GET         | /practice/writing/history                                   | Lịch sử bài đã nộp, có phân trang                                       | UC-10        |
| POST        | /practice/writing/vocab-suggestions/{suggestion_id}/add     | Thêm từ gợi ý vào danh sách ôn tập                                      | UC-23        |
| POST        | /practice/writing/vocab-suggestions/{suggestion_id}/dismiss | Bỏ qua từ gợi ý                                                         | UC-23        |

### 6.2.7 Bảng xếp hạng, huy hiệu và streak

Bảng 6.9 trình bày các endpoint bảng xếp hạng, huy hiệu và streak.

<span id="_heading=h.b5q8obi87u1b" class="anchor"></span>*Bảng 6.9. Endpoint bảng xếp hạng, huy hiệu và streak*

| Phương thức | Endpoint                 | Chức năng                                                                   | UC    |
|-------------|--------------------------|-----------------------------------------------------------------------------|-------|
| GET         | /leaderboard             | Bảng xếp hạng; tham số period (weekly, all_time) và scope (global, friends) | UC-12 |
| GET         | /badges                  | Danh sách huy hiệu theo nhóm, cấp và tiến độ                                | UC-13 |
| PUT         | /profile/featured-badges | Chọn tối đa 3 huy hiệu hiển thị trên hồ sơ (BR-22)                          | UC-13 |
| GET         | /streak                  | Streak hiện tại và khả năng khôi phục                                       | UC-13 |
| POST        | /streak/restore          | Khôi phục streak vừa bị ngắt (BR-27)                                        | UC-13 |
| GET         | /streak/history          | Lịch hoạt động theo tháng                                                   | UC-13 |
| GET         | /milestones/pending      | Các mốc mới đạt (huy hiệu, streak) để hiển thị thông báo chúc mừng          | UC-13 |

### 6.2.8 Hồ sơ, bạn bè, chặn và báo cáo người dùng

Bảng 6.10 trình bày các endpoint hồ sơ, bạn bè, chặn và báo cáo người dùng.

<span id="_heading=h.pscae9tjwn1e" class="anchor"></span>*Bảng 6.10. Endpoint hồ sơ, bạn bè, chặn và báo cáo người dùng*

| Phương thức | Endpoint                               | Chức năng                                                   | UC    |
|-------------|----------------------------------------|-------------------------------------------------------------|-------|
| GET         | /profile/me                            | Hồ sơ của người học                                         | UC-04 |
| GET         | /profile/{user_id}                     | Hồ sơ công khai của người khác; trả 404 nếu có quan hệ chặn | UC-05 |
| GET         | /friends                               | Danh sách bạn bè                                            | UC-05 |
| GET         | /friends/search                        | Tìm người dùng theo tên hoặc tên người dùng                 | UC-05 |
| GET         | /friends/requests                      | Lời mời kết bạn đang chờ                                    | UC-05 |
| POST        | /friends/requests                      | Gửi lời mời kết bạn                                         | UC-05 |
| POST        | /friends/requests/{request_id}/respond | Chấp nhận hoặc từ chối lời mời                              | UC-05 |
| DELETE      | /friends/{user_id}                     | Huỷ kết bạn                                                 | UC-05 |
| POST        | /users/{user_id}/block                 | Chặn người dùng                                             | UC-26 |
| DELETE      | /users/{user_id}/block                 | Bỏ chặn                                                     | UC-26 |
| GET         | /users/blocked                         | Danh sách người đã chặn                                     | UC-26 |
| GET         | /reports/reasons                       | Danh sách lý do báo cáo                                     | UC-26 |
| POST        | /reports                               | Báo cáo một người dùng                                      | UC-26 |

### 6.2.9 Cài đặt, thông báo và phản hồi

Bảng 6.11 trình bày các endpoint cài đặt, thông báo và phản hồi.

<span id="_heading=h.e3ahd4vzsg3p" class="anchor"></span>*Bảng 6.11. Endpoint cài đặt, thông báo và phản hồi*

| Phương thức | Endpoint                | Chức năng                                                                      | UC    |
|-------------|-------------------------|--------------------------------------------------------------------------------|-------|
| GET         | /settings/notifications | Xem cài đặt thông báo                                                          | UC-27 |
| PATCH       | /settings/notifications | Cập nhật cài đặt thông báo                                                     | UC-27 |
| PUT         | /devices/{device_id}    | Đăng ký hoặc cập nhật push token của thiết bị                                  | UC-27 |
| DELETE      | /devices/{device_id}    | Huỷ đăng ký thiết bị khi đăng xuất                                             | UC-27 |
| GET         | /notifications          | Hộp thông báo, có phân trang                                                   | UC-27 |
| POST        | /notifications/read     | Đánh dấu thông báo đã đọc                                                      | UC-27 |
| POST        | /app-rating             | Đánh giá ứng dụng (số sao và nhận xét)                                         | UC-28 |
| POST        | /app-reports            | Gửi báo cáo sự cố kèm ngữ cảnh và ảnh chụp tuỳ chọn; idempotent theo report_id | UC-31 |
| GET         | /settings/help          | Nội dung trợ giúp và câu hỏi thường gặp                                        | —     |
| GET         | /settings/about         | Thông tin phiên bản, điều khoản và chính sách                                  | —     |

### 6.2.10 Đồng bộ dữ liệu

Bảng 6.12 trình bày các endpoint đồng bộ dữ liệu; giao thức chi tiết được mô tả ở mục 6.4.

<span id="_heading=h.z5nat160zeo5" class="anchor"></span>*Bảng 6.12. Endpoint đồng bộ dữ liệu*

| Phương thức | Endpoint   | Chức năng                                                 | UC    |
|-------------|------------|-----------------------------------------------------------|-------|
| GET         | /sync/pull | Lấy các thay đổi kể từ lần đồng bộ trước (last_pulled_at) | UC-14 |
| POST        | /sync/push | Gửi lô bản ghi từ outbox; nhận xác nhận và giá trị chuẩn  | UC-14 |

## 6.3 Danh mục endpoint phía quản trị

Toàn bộ endpoint quản trị nằm dưới tiền tố /v1/admin và được bảo vệ bởi RoleGuard. Đăng nhập của quản trị viên dùng chung Supabase Auth; sau khi đăng nhập, Admin web gọi GET /admin/me để xác nhận vai trò và trạng thái tài khoản.

<span id="_heading=h.gkt1fkkaxau9" class="anchor"></span>*Bảng 6.13. Endpoint phía quản trị*

| Phương thức | Endpoint                                       | Chức năng                                                                                                  | UC           |
|-------------|------------------------------------------------|------------------------------------------------------------------------------------------------------------|--------------|
| GET         | /admin/me                                      | Thông tin và vai trò của quản trị viên đang đăng nhập                                                      | UC-15, UC-17 |
| PATCH       | /admin/me                                      | Cập nhật họ tên, ảnh đại diện                                                                              | UC-17        |
| GET         | /admin/admins                                  | Danh bạ quản trị viên                                                                                      | UC-17        |
| GET         | /admin/admins/{admin_id}                       | Hồ sơ và hoạt động gần đây của một quản trị viên                                                           | UC-17        |
| GET         | /admin/users                                   | Tìm kiếm, lọc tài khoản người học, có phân trang                                                           | UC-16        |
| GET         | /admin/users/{user_id}                         | Chi tiết tài khoản và hoạt động học tập                                                                    | UC-16        |
| POST        | /admin/users/suspend                           | Tạm khoá một hoặc nhiều tài khoản (có thời hạn hoặc vĩnh viễn)                                             | UC-16        |
| POST        | /admin/users/unsuspend                         | Mở khoá một hoặc nhiều tài khoản                                                                           | UC-16        |
| DELETE      | /admin/users/{user_id}                         | Xoá một tài khoản                                                                                          | UC-16        |
| POST        | /admin/uploads                                 | Cấp signed URL để tải tệp lớn (ảnh, tệp đề Writing) trực tiếp lên Storage                                  | UC-18, UC-19 |
| POST        | /admin/imports                                 | Tạo job nhập nội dung (roadmap_csv, listening_csv, writing_file); CSV Listening tải lên trực tiếp; trả 202 | UC-18, UC-19 |
| GET         | /admin/imports/templates/listening             | Tải tệp CSV mẫu cho đề Listening                                                                           | UC-19        |
| GET         | /admin/imports/{job_id}                        | Trạng thái job và bản xem trước                                                                            | UC-18, UC-19 |
| PATCH       | /admin/imports/{job_id}/preview                | Sửa bản xem trước (lời thoại, giọng, câu hỏi)                                                              | UC-19        |
| POST        | /admin/imports/{job_id}/clips/{clip_index}/tts | Tạo audio cho một bài nghe trong bản xem trước bằng Gemini TTS                                             | UC-19        |
| POST        | /admin/imports/{job_id}/reprocess              | Xử lý lại toàn bộ job hoặc một mục trong bản xem trước                                                     | UC-19        |
| POST        | /admin/imports/{job_id}/save                   | Lưu nội dung đã xem trước; bài nghe phải có audio khớp lời thoại và giọng hiện tại (BR-37)                 | UC-18, UC-19 |
| POST        | /admin/imports/{job_id}/cancel                 | Huỷ job                                                                                                    | UC-18, UC-19 |
| GET         | /admin/topics                                  | Danh sách Topic theo cấp độ                                                                                | UC-18        |
| GET         | /admin/topics/{topic_id}                       | Chi tiết Topic, Lesson và từ vựng                                                                          | UC-18        |
| PATCH       | /admin/topics/{topic_id}                       | Sửa nội dung Topic                                                                                         | UC-18        |
| POST        | /admin/topics/{topic_id}/publish               | Phát hành Topic tới người học                                                                              | UC-18        |
| GET         | /admin/question-bank                           | Danh sách đề Writing và câu hỏi Listening; lọc theo skill, trạng thái                                      | UC-19        |
| GET         | /admin/question-bank/{item_id}                 | Chi tiết một mục trong kho đề                                                                              | UC-19        |
| PATCH       | /admin/question-bank/{item_id}                 | Sửa một mục (dùng lại màn xem trước)                                                                       | UC-19        |
| POST        | /admin/question-bank/{item_id}/retire          | Ngừng sử dụng một mục                                                                                      | UC-19        |
| POST        | /admin/question-bank/embeddings/backfill       | Tính embedding cho các đề trong kho chưa có vector                                                         | UC-19        |
| GET         | /admin/listening/clips/{clip_id}               | Chi tiết bài nghe, transcript và câu hỏi                                                                   | UC-19        |
| PATCH       | /admin/listening/clips/{clip_id}               | Sửa bài nghe; đổi lời thoại hoặc giọng thì phải tạo lại audio trước khi lưu                                | UC-19        |
| POST        | /admin/listening/clips/{clip_id}/tts           | Tạo lại audio cho bài nghe đã lưu                                                                          | UC-19        |
| POST        | /admin/listening/clips/{clip_id}/retire        | Ngừng sử dụng bài nghe                                                                                     | UC-19        |
| GET         | /admin/reports                                 | Báo cáo người dùng; lọc status (open, closed)                                                              | UC-29        |
| GET         | /admin/reports/{report_id}                     | Chi tiết báo cáo                                                                                           | UC-29        |
| POST        | /admin/reports/{report_id}/ban                 | Khoá người bị báo cáo (N ngày hoặc vĩnh viễn)                                                              | UC-29        |
| POST        | /admin/reports/{report_id}/ignore              | Bỏ qua báo cáo                                                                                             | UC-29        |
| GET         | /admin/app-reports                             | Báo cáo sự cố ứng dụng; lọc status                                                                         | UC-29        |
| GET         | /admin/app-reports/{report_id}                 | Chi tiết báo cáo sự cố                                                                                     | UC-29        |
| POST        | /admin/app-reports/{report_id}/resolve         | Đánh dấu đã xử lý, kèm ghi chú                                                                             | UC-29        |
| POST        | /admin/app-reports/{report_id}/dismiss         | Đóng báo cáo không hợp lệ                                                                                  | UC-29        |
| GET         | /admin/dashboard                               | Số liệu tổng quan và biểu đồ; tham số range (week, month, year)                                            | UC-20        |
| GET         | /admin/app-ratings                             | Danh sách đánh giá ứng dụng                                                                                | UC-20        |
| GET         | /admin/activity-log                            | Nhật ký thao tác quản trị; lọc theo quản trị viên, hành động, thời gian                                    | UC-30        |

## 6.4 Giao thức đồng bộ

Đồng bộ dữ liệu offline gồm hai chiều, phù hợp với cơ chế đồng bộ của WatermelonDB.

**Chiều kéo (pull).** Mobile app gửi GET /v1/sync/pull?last_pulled_at=\<timestamp\>. Backend trả về các bản ghi đã tạo, sửa hoặc xoá kể từ thời điểm đó cho các bảng được lưu trên thiết bị, cùng mốc thời gian mới:

> {  
> "timestamp": "2026-10-14T08:00:00+07:00",  
> "changes": {  
> "review_card": { "created": \[\], "updated": \[ { "vocab_id": "…", "easiness_factor": 2.18, "interval_days": 1, "next_review_date": "2026-10-15" } \], "deleted": \[\] },  
> "topic_progress": { "created": \[\], "updated": \[\], "deleted": \[\] }  
> }  
> }

**Chiều đẩy (push).** Mobile app gửi POST /v1/sync/push với một lô 20–50 bản ghi lấy từ outbox:

> {  
> "device_id": "4f6b…",  
> "records": \[  
> { "id": "c1a2…", "kind": "challenge_answers", "created_at": "2026-10-14T07:31:05+07:00",  
> "payload": { "session_id": "9e1d…", "answers": \[ { "item_id": "…", "answer": "apple" } \] } }  
> \]  
> }

Phản hồi trả trạng thái của từng bản ghi và các giá trị chuẩn để ghi đè lên thiết bị:

> {  
> "results": \[ { "id": "c1a2…", "status": "accepted" } \],  
> "canonical": { "star_total": 1280, "streak": { "current": 12 } }  
> }

Trường status nhận một trong ba giá trị: accepted (đã ghi nhận), duplicate (đã ghi nhận ở lần gửi trước) hoặc rejected (bị từ chối, kèm mã lỗi). Bản ghi accepted và duplicate được xoá khỏi outbox; bản ghi rejected được giữ lại và hiển thị cho người học. Sau mỗi lần đẩy thành công, ứng dụng thực hiện một lần kéo để nhận trạng thái SM-2 mới nhất.

## 6.5 Phạm vi API ở Release 1.0

Một số chức năng có trong bản thiết kế giao diện ban đầu không được cung cấp qua API ở Release 1.0, theo phạm vi đã xác định trong SRS (Bảng 6.14).

<span id="_heading=h.z4ipfb8ehqhx" class="anchor"></span>*Bảng 6.14. Các chức năng không cung cấp qua API ở Release 1.0*

| Chức năng                                                                    | Cách xử lý ở Release 1.0                                                                          |
|------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------|
| Luyện nói (Speaking)                                                         | Không thuộc phạm vi Release 1.0                                                                   |
| Cửa hàng đổi Star, đóng băng streak bằng Star                                | Không triển khai; Star chỉ dùng để xếp hạng và mở khoá. Streak được khôi phục qua /streak/restore |
| Cài đặt giao diện (chế độ tối, ngôn ngữ)                                     | Lưu trên thiết bị, không cần API                                                                  |
| Trả lời từng câu trong Lesson, Challenge, Final Test                         | Thay bằng nộp cả bài theo lô để hỗ trợ offline và chấm lại phía server                            |
| Xuất báo cáo thống kê, cấu hình hệ thống và prompt AI qua giao diện quản trị | Không thuộc phạm vi Release 1.0; cấu hình được quản lý trực tiếp trong CSDL                       |

# 7. Thuộc tính chất lượng

Bảng 7.1 trình bày thuộc tính chất lượng và giải pháp kiến trúc.

<span id="_heading=h.mwiv01lhv6kw" class="anchor"></span>*Bảng 7.1. Thuộc tính chất lượng và giải pháp kiến trúc*

| Thuộc tính    | Mã SRS              | Giải pháp kiến trúc                                                                                                       |
|---------------|---------------------|---------------------------------------------------------------------------------------------------------------------------|
| Hiệu năng     | PER-6, USE-2        | Endpoint không gọi AI phản hồi dưới 500 ms; Daily Challenge sinh theo luật; mobile đọc từ CSDL trên máy                   |
| Hiệu năng AI  | SI-1.2              | Chấm Writing bất đồng bộ; tạo đề có ngân sách thời gian và phương án dự phòng                                             |
| Sẵn sàng      | AVL-1, OE-5         | Học, ôn tập, challenge chạy offline; outbox giữ dữ liệu đến khi đồng bộ                                                   |
| Toàn vẹn      | BR-13, BR-23, ROB-3 | Id do client sinh + ràng buộc duy nhất; server chấm lại và trả giá trị chuẩn                                              |
| Chịu lỗi      | ROB-1, ROB-2        | Thử lại có giới hạn, hàng đợi chấm lại, job nền idempotent, lưu vị trí bài học                                            |
| Bảo mật       | SEC-2 → SEC-5       | JWT Supabase, RoleGuard, userId từ token, khoá đăng nhập; token trên máy lưu trong SecureStore; khoá dịch vụ chỉ ở server |
| Khả chuyển    | POR-1, POR-2        | Một mã nguồn React Native; mã riêng nền tảng chỉ nằm trong adapter thiết bị                                               |
| Bảo trì       | CO-1, MNT-1         | Bốn tầng, chia module theo nghiệp vụ, kiểm tra ranh giới tự động                                                          |
| Cấu hình      | MNT-3, MNT-4        | Tham số và prompt đọc từ bảng cấu hình qua port                                                                           |
| Kiểm thử được | PER-7               | Domain và Application không phụ thuộc framework; port giả cho mọi phụ thuộc ngoài                                         |

# 8. Kiểm thử và bảo đảm kiến trúc

## 8.1 Chiến lược kiểm thử

Bảng 8.1 trình bày chiến lược kiểm thử theo mức.

<span id="_heading=h.y6t7e1kqwdt1" class="anchor"></span>*Bảng 8.1. Chiến lược kiểm thử theo mức*

| Mức                | Backend                                                          | Frontend                                                     | Tiêu chí                                             |
|--------------------|------------------------------------------------------------------|--------------------------------------------------------------|------------------------------------------------------|
| Unit — Domain      | JUnit 5 + bộ test vector JSON                                    | Vitest + cùng bộ test vector                                 | Toàn bộ test vector đạt (PER-1, PER-8)               |
| Unit — Application | JUnit với port giả                                               | Vitest với port giả (in-memory)                              | Độ phủ Domain + Application ≥ 70% (PER-7)            |
| Tích hợp           | Testcontainers với PostgreSQL + pgvector; mock server cho Gemini | WatermelonDB adapter chạy trong bộ nhớ cho outbox và đồng bộ | Truy vấn vector đúng; đồng bộ không mất, không trùng |
| Hợp đồng           | Sinh OpenAPI từ controller                                       | api-contract + Zod kiểm tra phản hồi                         | DTO hai phía khớp nhau                               |
| Đầu cuối (E2E)     | —                                                                | Detox (mobile), Playwright (web)                             | Chạy trước mỗi bản demo                              |
| Kiến trúc          | ArchUnit                                                         | dependency-cruiser                                           | Build thất bại khi vi phạm                           |

## 8.2 Kiểm tra ranh giới tầng

**Backend — ArchUnit:**

> @AnalyzeClasses(packages = "com.pela")  
> **class** ArchitectureTest {  
> @ArchTest static final ArchRule domainIsPure = noClasses().that().resideInAPackage("..domain..")  
> .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "java.sql..", "..adapter..");  
> @ArchTest static final ArchRule applicationNoAdapter = noClasses().that().resideInAPackage("..application..")  
> .should().dependOnClassesThat().resideInAPackage("..adapter..");  
> }

**Frontend — dependency-cruiser:**

> module.exports = { forbidden: \[  
> { name: 'domain-is-pure', severity: 'error',  
> from: { path: '^packages/domain' },  
> to: { path: '(react\|react-native\|@nozbe\|@supabase\|expo-\|apps/)' } },  
> { name: 'application-no-infra-ui', severity: 'error',  
> from: { path: 'features/\[^/\]+/application' },  
> to: { path: '(/infrastructure/\|/presentation/\|^react)' } },  
> { name: 'presentation-no-infra', severity: 'error',  
> from: { path: 'features/\[^/\]+/presentation' },  
> to: { path: '(/infrastructure/\|core/infrastructure)' } },  
> \]};

## 8.3 Tích hợp liên tục

Mỗi lần đẩy mã lên kho, quy trình CI chạy lần lượt: kiểm tra kiểu và lint → kiểm tra ranh giới tầng → unit test kèm ngưỡng độ phủ → test tích hợp → build ứng dụng. Bản build chỉ được triển khai lên staging khi mọi bước đều đạt.

# Phụ lục A. Truy vết yêu cầu

Bảng A.1 trình bày truy vết yêu cầu SRS tới các thành phần.

<span id="_heading=h.64tbmnx3v059" class="anchor"></span>*Bảng A.1. Truy vết yêu cầu SRS tới các thành phần*

| Yêu cầu SRS         | Backend                                                                                | Mobile app                                          | Admin web                                                                                        |
|---------------------|----------------------------------------------------------------------------------------|-----------------------------------------------------|--------------------------------------------------------------------------------------------------|
| CO-1, MNT-1         | 4 tầng, ArchUnit                                                                       | 4 tầng, dependency-cruiser                          | 4 tầng, dependency-cruiser                                                                       |
| CO-2, POR-1, POR-2  | —                                                                                      | WatermelonDB, một mã nguồn Android/iOS              | —                                                                                                |
| CO-3, SEC-2 → SEC-4 | Xác thực JWT, RoleGuard, userId từ token                                               | Token trong SecureStore                             | RoleGuard trên router                                                                            |
| CO-4                | Port GradingPort, PromptGeneratorPort, EmbeddingPort                                   | Không gọi AI trực tiếp                              | Không gọi AI trực tiếp                                                                           |
| OE-5, AVL-1, ROB-1  | Endpoint /sync/pull, /sync/push                                                        | Sinh challenge trên máy, outbox, lưu vị trí bài học | —                                                                                                |
| BR-5                | Ràng buộc một challenge mỗi ngày                                                       | Kiểm tra theo ngày trên máy                         | —                                                                                                |
| BR-13, BR-23, ROB-3 | Id do client sinh + ràng buộc duy nhất; tính lại Star, streak                          | Xoá outbox sau ACK; ghi đè giá trị tạm              | —                                                                                                |
| BR-35               | Ghi nhật ký trong cùng transaction                                                     | —                                                   | Màn Lịch sử                                                                                      |
| PER-6, USE-2        | API không gọi AI dưới 500 ms                                                           | Đọc dữ liệu từ máy                                  | —                                                                                                |
| PER-7               | JUnit, ngưỡng độ phủ trong CI                                                          | Vitest, ngưỡng độ phủ trong CI                      | Vitest, ngưỡng độ phủ trong CI                                                                   |
| MNT-3, MNT-4        | SettingsPort, PromptTemplatePort                                                       | Không viết cứng ngưỡng                              | Không viết cứng ngưỡng                                                                           |
| UC-19, UC-24        | Module rag (ngưỡng AS-7, rag_generation_log), job nhập CSV Listening + TtsPort (BR-37) | Màn “Để AI tạo đề mới”                              | Luồng nhập → xem trước → lưuMàn nhập CSV Listening: xem trước, chọn giọng, tạo và nghe thử audio |

# Phụ lục B. Mẫu request và response

Phụ lục này trình bày dữ liệu mẫu cho các endpoint tiêu biểu. Các giá trị định danh được rút gọn bằng dấu ….

**B.1 Đăng nhập — POST /v1/auth/login**

> *// Request*  
> { "email": "vana@gmail.com", "password": "\*\*\*\*\*\*\*\*" }  
> *// Response 200*  
> { "user_id": "8f21…", "is_onboarded": **true**, "access_token": "…", "refresh_token": "…", "expires_in": 3600 }  
> *// Response 423*  
> { "error": { "code": "ACCOUNT_LOCKED", "message": "Tài khoản tạm khoá", "details": { "locked_until": "2026-10-14T08:15:00+07:00" } } }

**B.2 Lưu khảo sát — POST /v1/onboarding/survey**

> *// Request*  
> { "answers": { "goal": "study_abroad", "daily_minutes": 20, "self_level": "B1", "interests": \["travel", "technology"\] } }  
> *// Response 200*  
> { "oriented_level": "B1", "next_step": "placement_test" }

**B.3 Nộp Lesson — POST /v1/lessons/{lesson_id}/complete**

> *// Request*  
> { "attempt_id": "a71c…", "answers": \[ { "answer_id": "e0b2…", "question_id": "…", "answer": "intersection" } \] }  
> *// Response 200*  
> { "correct": 9, "total": 10, "score_percent": 90, "stars_earned": 3, "new_review_cards": 6 }

**B.4 Lấy Daily Challenge — GET /v1/challenge/daily**

> *// Response 200*  
> { "session_id": "9e1d…", "challenge_date": "2026-10-14", "type": "daily",  
> "items": \[ { "item_id": "…", "exercise_type": "mcq", "prompt": "con đường", "options": \["road", "river", "roof", "rope"\] },  
> { "item_id": "…", "exercise_type": "listen_choose", "audio_url": "https://…", "options": \["…"\] } \] }

**B.5 Nộp challenge — POST /v1/challenge/{session_id}/complete**

> *// Request*  
> { "answers": \[ { "item_id": "…", "answer": "road" } \] }  
> *// Response 200*  
> { "correct": 9, "total": 10, "stars_earned": 4, "current_streak": 13 }  
> *// Response 409*  
> { "error": { "code": "ALREADY_COMPLETED", "message": "Thử thách hôm nay đã được nộp", "details": {} } }

**B.6 Để AI tạo đề Writing — POST /v1/practice/writing/prompts/generate**

> *// Request*  
> { "topic": "travel" }  
> *// Response 200*  
> { "prompt": "Write an email to a friend describing…", "task_type": "email", "min_words": 80, "max_words": 120,  
> "prompt_source": "ai_generated", "rag_cache_id": "c3d4…" }

**B.7 Nộp và xem kết quả Writing**

> *// POST /v1/practice/writing/submissions — Request*  
> { "submission_id": "ws88…", "prompt_source": "bank", "prompt_id": "…", "content": "Dear Mr. Smith, …" }  
> *// Response 202*  
> { "submission_id": "ws88…", "status": "pending" }  
> *// GET /v1/practice/writing/submissions/{submission_id} — Response 200*  
> { "status": "graded", "score": 78, "criteria_scores": { "task": 8, "coherence": 7, "lexical": 7, "grammar": 8 },  
> "issues": \[ { "start": 15, "end": 22, "type": "grammar", "suggestion": "have been" } \],  
> "rewrites": \[ "…" \], "vocab_suggestions": \[ { "suggestion_id": "…", "word": "itinerary" } \], "stars_earned": 3 }

**B.8 Tạo job nhập đề Listening — POST /v1/admin/imports**

> *// Request (multipart/form-data)  
> kind=listening_csv; file=listening-a2-travel.csv  
> // Mỗi dòng CSV: clip_code,title,topic,cefr_level,row_type,speaker,voice,text_en,text_vi,question_type,option_a..option_d,answer,explanation,evidence_line (không bắt buộc)  
> // Response 202  
> { "job_id": "j52a…", "status": "queued" }  
> // GET /v1/admin/imports/{job_id} — Response 200  
> { "job_id": "j52a…", "status": "preview_ready", "errors": \[\],  
> "preview": \[ { "clip_index": 0, "clip_code": "A2-TRV-01", "topic": "travel", "level": "A2",  
> "lines": \[ { "speaker": "A", "voice": "Kore", "text_en": "…" } \],  
> "questions": \[ { "question": "…", "options": \["…"\], "answer": "B" } \], "audio_status": "missing" } \] }  
> // POST /v1/admin/imports/{job_id}/clips/0/tts → audio_status "ready"; POST /v1/admin/imports/{job_id}/save*

**B.9 Tạm khoá tài khoản — POST /v1/admin/users/suspend**

> *// Request*  
> { "user_ids": \["…", "…"\], "days": 7, "reason": "Spam bảng xếp hạng" }  
> *// Response 200*  
> { "suspended": 2, "suspended_until": "2026-10-21T10:00:00+07:00" }
