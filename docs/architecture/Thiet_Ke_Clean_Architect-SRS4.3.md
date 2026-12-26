> Bản Markdown của tài liệu Thiết kế Clean Architecture — PELA, cập nhật theo SRS v4.3.2 (26/12/2026) và code hiện tại. Nguồn của các hình ở `docs/diagrams/kien-truc/`.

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

| Tài liệu                                                                  | Phiên bản          |
|---------------------------------------------------------------------------|--------------------|
| Đặc tả yêu cầu phần mềm (SRS) — Personalized English Learning Application | 4.3.2 (26/12/2026) |

# 2. Tổng quan kiến trúc

## 2.1 Động lực kiến trúc

Các yêu cầu sau có ảnh hưởng lớn nhất đến thiết kế:

<span id="_heading=h.mtqnh0ygocus" class="anchor"></span>*Bảng 2.1. Các yêu cầu có ảnh hưởng chính đến kiến trúc*

| Mã SRS            | Yêu cầu                               | Hệ quả kiến trúc                                                                                              |
|-------------------|---------------------------------------|---------------------------------------------------------------------------------------------------------------|
| CO-1, MNT-1       | Áp dụng Clean Architecture            | Backend chia bốn tầng (hai loại adapter), client chia bốn tầng; ranh giới tầng được kiểm tra tự động trong CI |
| OE-5, CO-2, AVL-1 | Học được khi không có mạng            | Mobile dùng CSDL trên máy (WatermelonDB) làm nguồn dữ liệu học, ghi qua outbox                                |
| BR-23, ROB-3      | Không tin kết quả do client gửi       | Server chấm lại từ đáp án thô; Star, streak, kết quả bài thi chỉ do server quyết định                         |
| BR-13             | Không mất dữ liệu offline             | Bản ghi chỉ rời outbox khi server xác nhận; mọi thao tác ghi có id do client sinh để gửi lại an toàn          |
| CO-4, SI-1        | Tích hợp Google Gemini                | AI nằm sau port ở Backend; client không gọi AI trực tiếp                                                      |
| PER-6, USE-2      | Phản hồi nhanh                        | Daily Challenge sinh theo luật, không gọi AI; mobile đọc dữ liệu từ máy                                       |
| MNT-3, MNT-4      | Cấu hình thay đổi không cần build lại | Ngưỡng, giới hạn và prompt AI đọc từ bảng cấu hình qua port                                                   |
| PER-7             | Độ phủ test tầng nghiệp vụ ≥ 70%      | Domain và Application không phụ thuộc framework, test được bằng port giả                                      |

## 2.2 Sơ đồ ngữ cảnh và thành phần

Nguồn: `docs/diagrams/kien-truc/2.1_flow_thanh-phan.mmd`

```mermaid
flowchart LR
    subgraph CL["Client"]
        M["Mobile app<br/>React Native + WatermelonDB<br/>(offline-first)"]
        W["Admin web portal<br/>React + TypeScript"]
    end
    subgraph BE["Backend: Java 21, Spring Boot 3 (modular monolith)"]
        API["REST API /v1<br/>kiểm tra JWT, trạng thái tài khoản, quyền Admin"]
        MOD["Module nghiệp vụ<br/>identity, onboarding, assessment, roadmap, srs,<br/>challenge, writing, rag, listening, gamification,<br/>social, notification, sync, admin, platform"]
        JOB["Job nền<br/>chấm Writing, nhập nội dung, bảng xếp hạng,<br/>nhắc học, tự mở khoá, dọn dữ liệu"]
    end
    subgraph EXT["Dịch vụ ngoài"]
        SB[("Supabase<br/>PostgreSQL + pgvector, Auth, Storage")]
        G["Google Gemini<br/>Flash, Embedding, TTS"]
        F["FCM (Android)"]
        E["Email (SMTP)"]
    end
    M -->|"HTTPS + JWT<br/>(gồm cả đăng nhập)"| API
    W -->|"HTTPS + JWT<br/>(gồm cả đăng nhập)"| API
    API --> MOD
    JOB --> MOD
    MOD --> SB
    MOD --> G
    MOD --> F
    MOD --> E
    M -.->|"tải audio, ảnh"| SB
    W -.->|"tải tệp lên (signed URL)"| SB
```

<span id="_heading=h.orwzc9wo1h70" class="anchor"></span>*Hình 2.1. Các thành phần của PELA và hướng giao tiếp*

<span id="_heading=h.jxm3xmc59u8g" class="anchor"></span>*Bảng 2.2. Thành phần của hệ thống và trách nhiệm*

| Thành phần       | Công nghệ                                                                                             | Trách nhiệm                                                                                                                                           |
|------------------|-------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------|
| Mobile app       | React Native (Expo dev build), TypeScript, WatermelonDB                                               | Học bài, ôn tập, Daily/Weekly Challenge, Writing, Listening, hồ sơ, bạn bè; hoạt động offline                                                         |
| Admin web portal | React, TypeScript, TanStack Query                                                                     | Quản lý tài khoản, kho đề, báo cáo, dashboard, nhật ký hoạt động. Quản lý lộ trình trên portal (UC-18) để bản sau |
| Backend          | Java 21, Spring Boot 3, JdbcTemplate                                                                  | Toàn bộ nghiệp vụ; nơi duy nhất ghi dữ liệu chính thức và chấm điểm                                                                                   |
| Supabase         | PostgreSQL 17 + pgvector 0.8, Auth, Storage                                                           | Lưu trữ dữ liệu, xác thực, lưu tệp, tìm kiếm vector                                                                                                   |
| Google Gemini    | gemini-3.8-flash (thinking LOW), gemini-embedding-001 (768 chiều, chuẩn hoá L2), gemini-3.8-flash-tts | Chấm Writing, tạo đề Writing, trích đề Writing từ tệp nhập, tạo audio bài nghe từ CSV (TTS, tối đa 2 giọng mỗi yêu cầu)                               |
| FCM              | Firebase Cloud Messaging                                                                              | Gửi thông báo đẩy cho Android; APNs (iOS) để bản sau                                                                                                  |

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

Nguồn: `docs/diagrams/kien-truc/2.2_flow_trien-khai.mmd`

```mermaid
flowchart LR
    subgraph U["Thiết bị người dùng"]
        M["Mobile app (Android)<br/>SQLite trên máy, outbox"]
        W["Trình duyệt desktop<br/>Admin web portal (SPA)"]
    end
    subgraph S["Máy chủ ứng dụng"]
        ST["Static hosting<br/>bản build Admin web"]
        B["Google Cloud Run, 1 instance<br/>Docker image pela-backend<br/>REST /v1 + job nền"]
    end
    subgraph SB["Supabase (dịch vụ quản lý)"]
        DB[("PostgreSQL 17<br/>+ pgvector")]
        AU["Supabase Auth<br/>(JWT, Google)"]
        SG["Supabase Storage<br/>(audio, ảnh, tệp nhập)"]
    end
    subgraph X["Dịch vụ bên ngoài"]
        G["Google Gemini API"]
        F["FCM"]
        E["Máy chủ SMTP"]
    end
    W -.->|"tải SPA"| ST
    W -->|"HTTPS + JWT<br/>/v1/auth, /v1/admin"| B
    M -->|"HTTPS + JWT<br/>/v1, /v1/sync"| B
    B -->|"JDBC"| DB
    B -->|"REST, JWKS"| AU
    B -->|"REST"| SG
    B -->|"HTTPS"| G
    B -->|"HTTPS"| F
    B -->|"SMTP"| E
    W -.->|"tải lên (signed URL)"| SG
    M -.->|"tải audio, ảnh"| SG
```

<span id="_heading=h.3s1fzkwsyk4f" class="anchor"></span>*Hình 2.2. Mô hình triển khai*

- Backend được đóng gói thành một Docker image (tệp JAR bên trong) và chạy như một dịch vụ duy nhất (OE-3, POR-3). Bộ lập lịch công việc nền chạy trong cùng tiến trình.

- Admin web là ứng dụng một trang (SPA), được build tĩnh và phục vụ qua static hosting.

- Backend kết nối PostgreSQL của Supabase bằng tài khoản service role (SI-2.1). Client không truy cập CSDL trực tiếp.

- Client đăng nhập qua các endpoint /auth/\* của Backend. Backend gọi Supabase Auth, trả access token (JWT) và refresh token; client gửi JWT kèm mọi yêu cầu (SI-2.3).

- Tệp lớn (đề Writing, ảnh từ vựng, ảnh báo lỗi) đi thẳng giữa client và Supabase Storage bằng signed URL do Backend cấp, để không đi qua máy chủ ứng dụng. Riêng audio bài nghe do Backend tạo bằng Gemini TTS từ lời thoại trong tệp CSV, lưu vào Storage; ứng dụng chỉ phát qua signed URL có thời hạn. Tệp CSV nhập đề Listening được tải lên trực tiếp qua POST /admin/imports (giới hạn import.max_csv_mb).

- Thông báo đẩy được Backend gửi qua FCM tới thiết bị Android đã đăng ký; khi chưa cấu hình FCM, Backend chỉ ghi log.

<span id="_heading=h.dutqhre8zp0u" class="anchor"></span>*Bảng 2.3. Các môi trường triển khai*

| Môi trường    | Mục đích                     | Cấu hình                                                                                                                             |
|---------------|------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|
| Local         | Phát triển, kiểm thử tự động | Backend chạy trên máy với một project Supabase; test tích hợp dùng PostgreSQL + pgvector trong Docker (Testcontainers) và Gemini giả |
| Demo, staging | Kiểm thử tích hợp, demo      | Backend chạy trên Google Cloud Run (một instance); có thể dùng chung project Supabase với môi trường phát triển, kèm dữ liệu mẫu     |
| Production    | Bản phát hành                | Project Supabase riêng, không nạp dữ liệu mẫu; khoá Gemini, Supabase, SMTP và FCM lưu trong Secret Manager                           |

Khoá dịch vụ (Gemini, Supabase service role, FCM) chỉ nằm trên máy chủ, không đóng gói vào ứng dụng client.

# 3. Kiến trúc Backend

## 3.1 Lựa chọn công nghệ

Bảng 3.1 trình bày công nghệ sử dụng ở Backend.

<span id="_heading=h.n1b3cn36ytjf" class="anchor"></span>*Bảng 3.1. Công nghệ sử dụng ở Backend*

| Hạng mục           | Lựa chọn                                    | Lý do                                                                       |
|--------------------|---------------------------------------------|-----------------------------------------------------------------------------|
| Ngôn ngữ, runtime  | Java 21                                     | Yêu cầu của SRS; record và sealed type giúp mô hình hoá miền gọn            |
| Framework          | Spring Boot 3                               | Hệ sinh thái đầy đủ cho REST, bảo mật, lập lịch, transaction                |
| Truy cập dữ liệu   | JdbcTemplate                                | Viết SQL tường minh; ORM không hỗ trợ tốt toán tử vector \<=\> của pgvector |
| Kiểm tra kiến trúc | ArchUnit                                    | Kiểm tra ranh giới tầng bằng unit test                                      |
| Kiểm thử           | JUnit 5, Testcontainers (pgvector/pgvector) | Test Domain thuần và test adapter trên CSDL thật                            |

## 3.2 Tổ chức tầng

Nguồn: `docs/diagrams/kien-truc/3.1_flow_tang-backend.mmd`

```mermaid
flowchart TB
    subgraph IN["Adapter vào"]
        C["REST controller /v1<br/>DTO, @CurrentUserId"]
        J["Job nền<br/>chấm Writing, nhập nội dung,<br/>bảng xếp hạng, nhắc học, dọn dữ liệu"]
    end
    subgraph APP["Application"]
        IP["Input port<br/>(interface XxxUseCase)"]
        UC["Use case (XxxService)<br/>ChallengeService, SubmitWritingService,<br/>GenerateWritingPromptService…"]
        OP["Output port<br/>repository, LlmPort, EmbeddingPort, TtsPort,<br/>StoragePort, ClockPort, SettingsPort…"]
    end
    subgraph DOM["Domain (thuần Java)"]
        DS["Domain service<br/>Sm2Calculator, StarRatingPolicy, StreakPolicy,<br/>RuleBasedItemGenerator, RagDecisionPolicy"]
        EN["Entity, value object"]
    end
    subgraph OUT["Adapter ra"]
        PG["JdbcTemplate<br/>PostgreSQL + pgvector"]
        GM["Gemini<br/>LLM, embedding, TTS"]
        SU["Supabase Auth, Storage"]
        PU["FCM, email"]
    end
    C --> IP
    J --> IP
    IP --> UC
    UC --> OP
    UC --> DS
    UC --> EN
    OUT -.->|"hiện thực (implements)"| OP
```

<span id="_heading=h.mw1t71ezjgnr" class="anchor"></span>*Hình 3.1. Các tầng của Backend và hướng phụ thuộc*

<span id="_heading=h.syrn4s44j9u" class="anchor"></span>*Bảng 3.2. Trách nhiệm và phụ thuộc của các tầng Backend*

| Tầng        | Nội dung                                                                  | Được phụ thuộc vào                           |
|-------------|---------------------------------------------------------------------------|----------------------------------------------|
| Domain      | Entity, value object, domain service, domain event                        | Không phụ thuộc gì ngoài thư viện chuẩn Java |
| Application | Input port (interface use case), output port, lớp hiện thực use case      | Domain                                       |
| Adapter vào | REST controller, DTO request/response, scheduler                          | Application (input port)                     |
| Adapter ra  | Repository PostgreSQL, adapter Gemini, Storage, Supabase Auth, email, FCM | Application (output port), Domain            |

Mô hình lưu trữ được tách khỏi entity miền: Domain không chứa annotation persistence, adapter có mapper riêng. Nhờ vậy thay đổi lược đồ không lan vào quy tắc nghiệp vụ.

## 3.3 Luồng xử lý một yêu cầu

Hình 3.2 minh hoạ yêu cầu nộp Daily Challenge (UC-08) đi qua các tầng.

Nguồn: `docs/diagrams/kien-truc/3.2_seq_nop-challenge.mmd`

```mermaid
sequenceDiagram
    autonumber
    participant M as Mobile app
    participant C as ChallengeController<br/>(adapter vào)
    participant U as ChallengeService<br/>(application)
    participant D as Sm2Calculator, StarRatingPolicy<br/>(domain)
    participant R as Repository, module khác<br/>(qua port)
    participant P as PostgreSQL
    M->>C: POST /v1/challenge/{sessionId}/complete (đáp án thô)
    Note over C: JWT đã được kiểm tra, userId lấy từ token (SEC-4)
    C->>U: complete(userId, sessionId, answers)
    U->>R: Tải phiên, kiểm tra chủ sở hữu và trạng thái
    R->>P: SELECT challenge_session, challenge_item
    P-->>U: Phiên và câu hỏi
    U->>U: Chấm lại từng câu (BR-23)
    loop Mỗi thẻ
        U->>D: Tính SM-2 (đúng q = 5, sai q = 2)
        U->>R: Lưu review_card
    end
    U->>D: Quy đổi Star
    U->>R: Hoàn thành phiên, ghi Star và streak
    R->>P: Ghi trong một transaction
    U-->>C: Kết quả
    C-->>M: 200 {correctCount, totalCount, starsEarned, currentStreak}
```

<span id="_heading=h.h4d1mzu2uj6h" class="anchor"></span>*Hình 3.2. Yêu cầu nộp Daily Challenge đi qua các tầng Backend*

1.  Controller xác thực JWT, lấy userId từ token (SEC-4), chuyển request thành Command.

2.  Use case tải phiên challenge, kiểm tra quyền sở hữu và trạng thái.

3.  Use case chấm lại từng câu từ đáp án thô (BR-23), gọi Sm2Calculator cho từng thẻ và StarRatingPolicy cho cả phiên.

4.  Kết quả, Star và streak được ghi trong cùng một transaction.

## 3.4 Module nghiệp vụ

Backend là một modular monolith gồm 15 module nghiệp vụ và module dùng chung shared:

> com.pela  
> ├─ shared CefrLevel, ngoại lệ, sinh câu hỏi theo luật, port dùng chung (LlmPort, SettingsPort, ClockPort…), xử lý lỗi  
> ├─ identity đăng ký, đăng nhập (khoá sau 5 lần sai), xác thực lại, tài khoản, xoá tài khoản, kiểm tra quyền Admin  
> ├─ onboarding khảo sát, sở thích và mục tiêu của người học, bảng ánh xạ khảo sát  
> ├─ assessment bài xếp lớp (BR-19), kiểm tra lên cấp, đổi cấp  
> ├─ roadmap Topic, Lesson, tiến độ học, Final Test và mở khoá (BR-20), trang chủ  
> ├─ srs ReviewCard, Sm2Calculator, danh sách thẻ đến hạn  
> ├─ challenge Daily/Weekly Challenge: sinh theo luật, nộp bài  
> ├─ rag tạo đề Writing bằng RAG, tìm đề tương tự  
> ├─ writing nháp, nộp, chấm bằng AI, thử lại, từ gợi ý  
> ├─ listening bài nghe, câu hỏi, kết quả  
> ├─ gamification Star, streak, huy hiệu, bảng xếp hạng  
> ├─ social bạn bè, hồ sơ công khai, chặn, báo cáo người dùng  
> ├─ notification cài đặt, hộp thông báo, push, nhắc học  
> ├─ sync đồng bộ dữ liệu offline  
> ├─ admin tài khoản, nhập nội dung, kho đề, dashboard, nhật ký  
> └─ platform cấu hình bảo mật (JWT), CORS, lập lịch, đánh giá và báo lỗi ứng dụng, trợ giúp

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

Bảng 3.3 trình bày các use case chính theo module Backend. Trong mã, mỗi mục là một interface có hậu tố UseCase ở application/port/in; một interface có thể gồm nhiều thao tác.

<span id="_heading=h.m94d17bc7km" class="anchor"></span>*Bảng 3.3. Use case chính theo module Backend*

| Module       | Use case chính                                                                                                                                                                                           | UC / quy tắc SRS                                 |
|--------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------|
| identity     | Register, Login, SocialLogin, RefreshSession, Logout, PasswordRecovery, Reauth, Account, AccountSecurity, DeleteAccount, UserAdministration, AdminAccess, ReleaseExpiredSuspension, PurgeDeletedAccounts | UC-01, UC-04, UC-15 → UC-17, SEC-5, BR-32, BR-33 |
| onboarding   | Survey, SurveyMappingAdmin, OnboardingStatus, LearnerInterests, LearnerPreferences                                                                                                                       | UC-02, AS-3                                      |
| assessment   | PlacementTest, LevelChange                                                                                                                                                                               | UC-03, UC-25, BR-19, BR-28                       |
| roadmap      | Roadmap, Lesson, FinalTest, LevelProgress, HomeSummary, AccumulateFinalTestUnlockStars, RoadmapImport, TopicAdmin                                                                                        | UC-06, UC-07, UC-18, BR-20, BR-21                |
| srs          | GetDueReviewCards, ApplyReviewAnswers, ReviewQueue, RecordLessonErrors, GraduateTopicVocabulary, PromoteMisusedWords                                                                                     | BR-3, BR-4, BR-6, BR-26                          |
| challenge    | Challenge, PracticeHub, ChallengeStatus                                                                                                                                                                  | UC-08, UC-09, UC-21, UC-22                       |
| rag          | GenerateWritingPrompt, FindDuplicateWritingPrompts, EmbedWritingPrompt, BackfillPromptEmbeddings, ExpireRagCache                                                                                         | UC-24, BR-7, BR-8, BR-24, BR-25, AS-7            |
| writing      | WritingPrompt, PickCuratedPrompt, WritingDraft, SubmitWriting, GradeWriting, WritingQuery, AddSuggestedWord, WritingPromptAdmin                                                                          | UC-10, UC-23, BR-9, BR-18, BR-29, BR-30          |
| listening    | ListeningPractice, ListeningProgress, ListeningImport, ListeningClipAdmin                                                                                                                                | UC-11, UC-19, BR-16, BR-36, BR-37                |
| gamification | RecordSessionCompleted, Streak, Badge, Milestone, LearnerStats, Leaderboard, RecomputeLeaderboard                                                                                                        | UC-12, UC-13, BR-10, BR-11, BR-22, BR-27         |
| social       | Friendship, SocialProfile, Block, UserReport, UserReportAdmin                                                                                                                                            | UC-05, UC-26, UC-29                              |
| notification | NotificationSettings, NotificationInbox, Device, Notify, SendReminders                                                                                                                                   | UC-27, SI-4                                      |
| sync         | SyncPull, SyncPush, RecordSyncConflict                                                                                                                                                                   | UC-14, BR-13, BR-23                              |
| admin        | AdminUserManagement, AdminTopic, AdminUpload, RoadmapImportJob, ListeningImportJob, WritingImportJob, ProcessImportJob, QuestionBankAdmin, AdminDashboard, AdminActivityLog                              | UC-16 → UC-20, UC-30, BR-34, BR-35               |
| platform     | AppFeedback, AppFeedbackAdmin, AppInfo                                                                                                                                                                   | UC-28, UC-29, UC-31                              |

Các quy tắc nghiệp vụ quan trọng nằm trong domain service thuần Java:

<span id="_heading=h.3636lusclt2u" class="anchor"></span>*Bảng 3.4. Các domain service và quy tắc nghiệp vụ tương ứng*

| Domain service                     | Trách nhiệm                                                                                                                  | Quy tắc SRS                       |
|------------------------------------|------------------------------------------------------------------------------------------------------------------------------|-----------------------------------|
| Sm2Calculator                      | Tính hệ số dễ (EF), khoảng ôn, đánh dấu thẻ cần củng cố                                                                      | BR-26, AS-10, AS-13               |
| StarRatingPolicy                   | Quy đổi tỉ lệ đúng hoặc điểm Writing thành Star; khi làm lại Lesson hoặc bài nghe chỉ cộng phần tăng so với kết quả tốt nhất | BR-12, BR-16, BR-17, BR-18, BR-36 |
| StreakPolicy                       | Tăng, ngắt, khôi phục streak                                                                                                 | BR-11, BR-27                      |
| RuleBasedItemGenerator             | Sinh câu hỏi Challenge, Lesson và Final Test từ từ vựng, không dùng AI (shared)                                              | UC-06 → UC-09, UC-21, UC-22       |
| ChallengeComposer                  | Chọn và sắp từ cho phiên Challenge, dùng chung luật với mobile (shared)                                                      | UC-21, UC-22, BR-9                |
| RagDecisionPolicy                  | Chọn dùng cache, sinh mới hay dùng đề có sẵn                                                                                 | BR-7, BR-24                       |
| PlacementFallbackPolicy            | Xếp cấp theo bảng ngưỡng điểm khi bài xếp lớp không đạt                                                                      | BR-19                             |
| BadgeEvaluator                     | Xét điều kiện đạt huy hiệu theo cấp                                                                                          | UC-13                             |
| RoadmapPolicy                      | Mở khoá Topic, Final Test và cấp kế tiếp                                                                                     | BR-20                             |
| SurveyMappingRules                 | Đổi câu trả lời khảo sát thành cấp định hướng                                                                                | AS-3                              |
| LockoutPolicy, ProfileChangePolicy | Khoá đăng nhập; thời gian chờ giữa hai lần đổi tên                                                                           | SEC-5, BR-32                      |
| ReminderPolicy                     | Quyết định gửi nhắc học và cảnh báo sắp mất streak                                                                           | UC-27, CI-2                       |

## 3.6 Tích hợp AI và module RAG

Backend là thành phần duy nhất gọi Google Gemini. Các chức năng AI đi qua port dùng chung trong shared để có thể thay nhà cung cấp hoặc dùng bản giả khi kiểm thử. Prompt lấy qua PromptTemplatePort, tên model và giới hạn lấy qua SettingsPort:

<span id="_heading=h.h3il57se0ork" class="anchor"></span>*Bảng 3.5. Các chức năng AI, port tương ứng và cách xử lý lỗi*

| Chức năng                    | Port              | Module sử dụng   | Hành vi khi lỗi                                                                                                                                                                                            |
|------------------------------|-------------------|------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Chấm bài Writing             | LlmPort           | writing          | Timeout 20 giây, thử lại 1 lần, sau đó đưa vào hàng đợi chấm lại; bài ở trạng thái “đang chấm”                                                                                                             |
| Tạo đề Writing               | LlmPort           | rag              | Ngân sách P95 4 giây; còn dưới rag.generation.min_llm_ms (2000 ms) thì không gọi AI (BUDGET_EXHAUSTED); lỗi thì trả một đề có sẵn trong kho (BR-7)                                                         |
| Tính embedding               | EmbeddingPort     | rag              | Embedding được tính trong cùng thao tác lưu đề, lỗi thì không lưu; đề seed chưa có vector được bổ sung bằng POST /admin/question-bank/embeddings/backfill. Khi tạo đề cho người học, lỗi thì trả đề có sẵn |
| Tạo audio bài nghe (TTS)     | TtsPort           | admin, listening | Clip giữ trạng thái chưa có audio, quản trị viên bấm “Tạo lại audio”; không cho lưu khi audio không khớp lời thoại và giọng hiện tại (BR-37)                                                               |
| Trích đề Writing từ tệp nhập | LlmPort           | admin            | Job nhập nội dung chuyển sang trạng thái lỗi, quản trị viên bấm “Xử lý lại”. Đề Listening không dùng AI để trích: CSV được kiểm tra theo luật                                                              |
| Lọc nội dung không phù hợp   | ContentFilterPort | rag, writing     | Đề sinh bị chặn thì bỏ, trả đề có sẵn trong kho (BR-15, BR-7)                                                                                                                                              |

RAG chỉ được dùng cho chức năng “Để AI tạo đề mới” của Writing (UC-24) và để phát hiện đề trùng khi quản trị viên nhập kho đề (UC-19). Module rag không phụ thuộc module writing: writing điều phối và tự lấy đề có sẵn (PickCuratedPrompt) khi rag trả về “không sinh được”.

Nguồn: `docs/diagrams/kien-truc/3.3_flow_module-rag.mmd`

```mermaid
flowchart LR
    WR["module writing<br/>POST /practice/writing/prompts/generate (UC-10)"] --> G["GenerateWritingPrompt<br/>(UC-24)"]
    AD["module admin<br/>nhập đề Writing (UC-19)"] --> F["FindDuplicateWritingPrompts,<br/>EmbedWritingPrompt"]
    WR -->|"không sinh được (BR-7)"| CP["PickCuratedPrompt<br/>đề có sẵn"]
    G --> P["RagDecisionPolicy (domain)<br/>cache, sinh mới hay đề có sẵn"]
    G --> V["WritingPromptVectorPort<br/>Top-5"]
    F --> V
    G --> EM["EmbeddingPort"]
    F --> EM
    G --> CA["PromptCachePort"]
    G --> LL["LlmPort"]
    G --> CF["ContentFilterPort<br/>(BR-15)"]
    G --> LO["GenerationLogPort"]
    G --> SE["SettingsPort,<br/>PromptTemplatePort"]
    V -.-> DB[("PostgreSQL + pgvector")]
    CA -.-> DB
    LO -.-> DB
    SE -.-> DB
    EM -.-> GE["Gemini"]
    LL -.-> GE
```

<span id="_heading=h.ejch6g2svedn" class="anchor"></span>*Hình 3.3. Thành phần của module RAG*

Luồng tạo đề:

1.  Kiểm tra giới hạn lượt tạo đề trong ngày của người học; hết lượt thì trả đề có sẵn. Dựng câu truy vấn từ chủ đề + cấp độ + sở thích (RagQueryBuilder), tính embedding, tìm trong cache những đề đã sinh có cùng chủ đề, cấp độ (loại bài là tuỳ chọn) với độ tương đồng ≥ 0.92. Nếu có đề người học chưa nhận, trả đề đó.

2.  Nếu không, tìm Top-5 đề mẫu trong kho đề, bắt buộc lọc theo chủ đề và cấp độ, ngưỡng tương đồng 0.65 (AS-7, đã đo xác nhận ngày 03/11/2026).

3.  Có đề mẫu đạt ngưỡng và còn đủ ngân sách thời gian (≥ 2000 ms): gửi Gemini sinh đề mới phỏng theo cấu trúc mẫu, lọc nội dung không phù hợp (BR-15), loại đề gần như sao chép đề mẫu (tương đồng ≥ 0.95, rag.generation.max_bank_similarity), lưu vào cache có thời hạn.

4.  Mọi trường hợp còn lại (hết lượt trong ngày, lỗi embedding, không có đề mẫu đạt ngưỡng, hết ngân sách thời gian, AI lỗi, đề không hợp lệ, bị lọc hoặc gần như sao chép): trả một đề có sẵn trong kho, ưu tiên đề người học chưa làm. Mọi lần tạo đề đều ghi vào rag_generation_log (kết quả, lý do, độ tương đồng, thời gian) để đo và điều chỉnh ngưỡng.

Daily/Weekly Challenge **không** đi qua RAG mà dùng RuleBasedItemGenerator. Chấm Writing cũng không đi qua RAG.

## 3.7 Xử lý nền

Bảng 3.6 trình bày các công việc xử lý nền.

<span id="_heading=h.65oucjb5ltnz" class="anchor"></span>*Bảng 3.6. Các công việc xử lý nền*

| Công việc                                      | Lịch chạy                                      | Mô tả                                                                                                       |
|------------------------------------------------|------------------------------------------------|-------------------------------------------------------------------------------------------------------------|
| ImportJobRunner                                | Khi có job mới; quét lại mỗi phút              | CSV Listening, CSV lộ trình: kiểm tra theo luật từng dòng; tệp Writing: trích đề bằng AI; ghi bản xem trước |
| WritingGradingJob                              | Ngay sau khi nộp; quét lại mỗi 60 giây         | Chấm bài Writing đang chờ và chấm lại các bài chưa chấm được                                                |
| LeaderboardRecomputeJob                        | Mỗi 15 phút (BR-12)                            | Tính lại bảng xếp hạng tuần và toàn thời gian                                                               |
| ReminderJob                                    | Mỗi 15 phút, theo giờ địa phương của người học | Gửi nhắc học, cảnh báo sắp mất streak                                                                       |
| SuspensionReleaseJob                           | Mỗi 15 phút                                    | Mở khoá tài khoản hết thời hạn tạm khoá                                                                     |
| AuthBanSyncJob                                 | Mỗi phút                                       | Áp trạng thái khoá, mở khoá còn chờ sang Supabase Auth                                                      |
| PasswordResetCleanupJob                        | Mỗi phút                                       | Xoá OTP và reset token đã hết hạn hoặc đã dùng                                                              |
| AccountPurgeJob                                | Hằng ngày                                      | Xoá vĩnh viễn tài khoản hết hạn chờ xoá (DI-3)                                                              |
| RagCacheExpiryJob                              | Hằng ngày                                      | Đánh dấu đề sinh đã hết hạn là expired, không trả cho người học nữa nhưng giữ lại để thống kê (BR-25)       |
| SyncConflictPurgeJob, SyncLogPurgeJob          | Hằng ngày                                      | Xoá bản ghi xung đột sau 30 ngày (DI-4) và nhật ký đồng bộ sau 90 ngày (DI-2)                               |
| NotificationPurgeJob                           | Hằng ngày                                      | Xoá thông báo quá 90 ngày (DI-6)                                                                            |
| ImportSourcePurgeJob                           | Hằng ngày; audio nháp mỗi 15 phút              | Xoá tệp nguồn quá 90 ngày và audio nháp không được lưu (DI-9)                                               |
| UserReportPurgeJob, AppReportPurgeJob          | Hằng ngày                                      | Xoá báo cáo đã đóng quá 12 tháng (DI-7)                                                                     |
| ScreenshotCleanupJob, UnusedScreenshotPurgeJob | Mỗi 15 phút; hằng ngày                         | Xoá ảnh của báo cáo đã đóng và ảnh tải lên nhưng không gửi (DI-7)                                           |

Các job đều idempotent: chạy lại không tạo dữ liệu trùng.

## 3.8 Vấn đề cắt ngang

**Bảo mật.**

- Bộ lọc xác thực kiểm tra JWT do Supabase Auth cấp (khoá công khai lấy từ JWKS); controller nhận userId từ claim sub qua @CurrentUserId. Bộ lọc trạng thái chặn tài khoản bị tạm khoá (403 ACCOUNT_SUSPENDED) hoặc đang chờ xoá (403 ACCOUNT_PENDING_DELETION).

- AdminAccessInterceptor chặn mọi đường dẫn /v1/admin/\*\* nếu vai trò không phải admin hoặc tài khoản không hoạt động (SEC-3).

- Use case luôn lấy userId từ token, không lấy từ nội dung yêu cầu (SEC-4).

- Đăng nhập đi qua Backend: sai 5 lần trong cửa sổ 15 phút thì khoá tài khoản 15 phút (SEC-5, 423 ACCOUNT_LOCKED). Khôi phục mật khẩu: OTP 6 số qua email, xác thực xong cấp reset token dùng một lần, hiệu lực 10 phút, lưu ở server. Đổi email, đổi mật khẩu và xoá tài khoản cần reauthToken lấy từ POST /me/reauth (mật khẩu, hoặc OTP qua email với tài khoản chỉ đăng nhập Google).

**Transaction và idempotency.**

- Mỗi use case là một đơn vị transaction.

- Đáp án và bài nộp dùng id do client sinh, kèm ràng buộc duy nhất trong CSDL, nên gửi lại một yêu cầu không làm nhân đôi dữ liệu (BR-13, BR-23).

**Cấu hình.** Ngưỡng RAG, kích thước Challenge, số lượt chấm Writing mỗi ngày, giới hạn tệp nhập và prompt AI được đọc qua SettingsPort và PromptTemplatePort, không viết cứng trong mã (MNT-3, MNT-4).

**Nhật ký quản trị.** Mọi thao tác của quản trị viên ghi một dòng nhật ký trong cùng transaction với thao tác đó (BR-35).

**Xử lý lỗi.** Mọi lỗi được trả về theo một cấu trúc thống nhất (mục 6.1). Ngoại lệ nghiệp vụ mang mã lỗi riêng, ví dụ ALREADY_COMPLETED, COOLDOWN_ACTIVE, WRITING_QUOTA_EXCEEDED.

## 3.9 Mã minh hoạ

Các đoạn mã dưới đây là bản rút gọn để minh hoạ cách chia tầng, đã được biên dịch bằng Java 21. Mã trong kho chia lớp khác ở vài chỗ: ChallengeUseCase và ChallengeService gồm cả lấy và nộp bài; nộp lại phiên đã hoàn thành trả kết quả đã lưu (alreadyCompleted = true), 409 ALREADY_COMPLETED chỉ khi cùng ngày đã hoàn thành phiên khác.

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

| Hạng mục                 | Lựa chọn                                                                 | Lý do                                                                                           |
|--------------------------|--------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------|
| Ngôn ngữ                 | TypeScript ở chế độ strict                                               | Kiểu dữ liệu dùng chung với hợp đồng API; phát hiện lỗi sớm                                     |
| Runtime                  | React Native, Expo dev build                                             | Một mã nguồn cho Android và iOS (POR-1); dev build cho phép dùng native module của WatermelonDB |
| CSDL trên máy            | WatermelonDB (SQLite)                                                    | Yêu cầu CO-2; đọc theo observable, đủ nhanh với vài nghìn thẻ                                   |
| Trạng thái giao diện     | Zustand (phiên đăng nhập)                                                | Nhẹ, ít mã khuôn mẫu                                                                            |
| Dữ liệu từ server        | TanStack Query                                                           | Cache, thử lại, làm mới dữ liệu chỉ có online                                                   |
| Form và kiểm tra dữ liệu | React Hook Form + Zod                                                    | Một schema dùng cho cả form và thông báo lỗi                                                    |
| Điều hướng               | React Navigation                                                         | Hỗ trợ điều hướng lồng nhau, khôi phục trạng thái                                               |
| Thiết bị                 | expo-audio, expo-file-system, expo-secure-store, NetInfo, Google Sign-In | Phát và lưu audio, lưu token an toàn, theo dõi kết nối, đăng nhập Google                        |

## 4.2 Tổ chức tầng

Nguồn: `docs/diagrams/kien-truc/4.1_flow_tang-mobile.mmd`

```mermaid
flowchart TB
    subgraph PR["Presentation"]
        SC["Screen, component<br/>chỉ render"]
        VM["ViewModel hook<br/>TanStack Query, Zustand"]
    end
    subgraph AP["Application"]
        UC["Use case<br/>lấy và nộp Challenge, nộp Writing,<br/>đồng bộ, báo cáo sự cố…"]
        PO["Port<br/>repository, nguồn API, kết nối mạng,<br/>đồng hồ, phát audio…"]
    end
    subgraph DO["Domain: packages/domain"]
        EN["Kiểu dữ liệu"]
        PL["SM-2, quy đổi Star,<br/>sinh câu hỏi theo luật, đếm từ"]
    end
    subgraph INF["Infrastructure"]
        WM["WatermelonDB<br/>+ outbox"]
        AC["ApiClient<br/>/v1, kiểu từ api-contract"]
        SY["Nguồn đồng bộ<br/>/sync/push, /sync/pull"]
        DV["Thiết bị: expo-audio, SecureStore,<br/>NetInfo, Google Sign-In"]
    end
    SC --> VM
    VM --> UC
    UC --> PO
    UC --> EN
    UC --> PL
    INF -.->|"hiện thực (implements)"| PO
```

<span id="_heading=h.e1l9rpbxj6jp" class="anchor"></span>*Hình 4.1. Các tầng của Mobile app và hướng phụ thuộc*

<span id="_heading=h.o12kxju0bep8" class="anchor"></span>*Bảng 4.2. Trách nhiệm và quy tắc của các tầng Mobile app*

| Tầng           | Nội dung                                                            | Quy tắc                                                          |
|----------------|---------------------------------------------------------------------|------------------------------------------------------------------|
| Presentation   | Screen, component, ViewModel hook                                   | Màn hình chỉ render; không gọi API, không đọc CSDL               |
| Application    | Use case, port                                                      | Chỉ phụ thuộc Domain và port của chính nó                        |
| Domain         | Entity, policy dùng chung (packages/domain)                         | Không import React, React Native, WatermelonDB hay thư viện mạng |
| Infrastructure | Repository WatermelonDB, ApiClient, nguồn đồng bộ, adapter thiết bị | Hiện thực port                                                   |

Mọi adapter được khởi tạo tại một điểm duy nhất là *composition root* (apps/mobile/src/app/container.ts), sau đó truyền vào use case qua hàm factory makeXxx(deps). Cách làm này thay cho DI container, giữ mã đơn giản và cho phép thay adapter bằng bản giả khi kiểm thử.

## 4.3 Cấu trúc mã nguồn

Frontend dùng monorepo pnpm gồm hai ứng dụng và ba gói dùng chung:

> frontend/  
> ├─ packages/  
> │ ├─ domain/ logic thuần TypeScript: SM-2, quy đổi Star, sinh câu hỏi theo luật, đếm từ  
> │ ├─ api-contract/ kiểu TypeScript sinh từ docs/api/openapi.yaml, client HTTP  
> │ └─ fixtures/ bộ test vector JSON dùng chung với Backend  
> ├─ apps/  
> │ ├─ mobile/src/  
> │ │ ├─ app/ composition root (container.ts), điều hướng, phiên đăng nhập  
> │ │ ├─ core/ application, infrastructure (audio, database, http, i18n, storage…), ui  
> │ │ └─ features/ auth, onboarding, placement, level, home, roadmap, lesson, finalTest,  
> │ │ practice, challenge, writing, listening, gamification, streak, social, profile,  
> │ │ settings, sync  
> │ └─ admin-web/src/  
> │ ├─ app/ composition root, router (RoleGuard), queryClient, layout  
> │ ├─ core/ application, infrastructure, ui  
> │ └─ features/ auth, dashboard, learners, admins, question-bank, reports,  
> │ activity-log, profile  
> └─ .dependency-cruiser.cjs luật ranh giới tầng

Mỗi thư mục features/\<module\> chứa application/ (ports, use case), infrastructure/ và presentation/ (screen, hook, component).

Logic dùng chung được đặt trong packages/domain. Mobile dùng gói này để sinh challenge khi offline; Admin web dùng lại quy tắc đếm từ và các bộ kiểm tra dữ liệu. Backend viết bằng Java nên không dùng chung mã; thay vào đó hai bên chạy chung **bộ test vector JSON** (ví dụ fixtures/sm2-cases.json, stars-cases.json, item-generator-cases.json, challenge-compose-cases.json), bảo đảm hai cài đặt luôn cho cùng kết quả (PER-1, PER-8).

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

| Module       | Use case                                                                                         | Endpoint                                                               | Offline                          |
|--------------|--------------------------------------------------------------------------------------------------|------------------------------------------------------------------------|----------------------------------|
| auth         | SignInWithPassword, SignInWithGoogle, Register, RecoverPassword (OTP → reset token), SignOut     | /auth/\*                                                               | Không                            |
| onboarding   | SubmitSurvey, StartPlacementTest, SubmitPlacementTest, GetPlacementResult, StartFromBeginning    | /onboarding/\*, /placement-test/\*                                     | Không                            |
| level        | GetLevelOptions, StartLevelUpTest, SubmitLevelUpTest, MoveDown                                   | /level-change/\*, /level-up-tests/\*                                   | Không                            |
| roadmap      | GetRoadmap, StartLesson, AnswerLessonItem, SaveLessonProgress, CompleteLesson                    | /roadmap\*, /lessons/\*                                                | Có / Chờ gửi                     |
| roadmap      | StartFinalTest, SubmitFinalTest, GetFinalTestHistory                                             | /topics/{topicId}/final-test/\*                                        | Không                            |
| srs          | GetDueCount, ApplyLocalReview                                                                    | /review-cards/due                                                      | Có                               |
| challenge    | GetPracticeHub, GetDailyChallenge, GetWeeklyChallenge, SubmitChallenge                           | /practice/hub, /challenge/\*                                           | Có / Chờ gửi                     |
| writing      | ListPrompts, GenerateAiPrompt, SaveDraft, SubmitWriting, GetFeedback, AddSuggestedWord           | /practice/writing/\*                                                   | Nháp: Có; còn lại: Không         |
| listening    | ListTopics, ListClips, GetClip, SubmitListeningSession                                           | /practice/listening/\*                                                 | Có (audio đã tải) / Chờ gửi      |
| gamification | GetStreak, RestoreStreak, GetBadges, SelectDisplayedBadges, GetLeaderboard, GetPendingMilestones | /streak\*, /badges, /leaderboard, /milestones/\*                       | Xem: Có; ghi: Không              |
| social       | GetProfile, UpdateProfile, SearchFriends, RespondRequest, BlockUser, ReportUser, DeleteAccount   | /profile/\*, /friends/\*, /users/\*, /reports                          | Không                            |
| settings     | UpdateNotificationSettings, ListNotifications, RateApp, ReportProblem                            | /settings/\*, /notifications\*, /devices/\*, /app-rating, /app-reports | Báo cáo: Chờ gửi; còn lại: Không |
| sync         | SyncPull, SyncPush, PrefetchLessons                                                              | /sync/pull, /sync/push, /lessons/{lessonId}                            | —                                |

## 4.5 Offline-first và đồng bộ

**Dữ liệu trên thiết bị.** WatermelonDB lưu một phần của dữ liệu server, đủ để học khi không có mạng: từ vựng, Topic, Lesson, tiến độ học, thẻ ôn tập, phiên challenge và câu hỏi, bài nghe (kèm audio đã tải), nháp Writing, streak và thống kê người dùng (bản chỉ đọc). Ngoài ra có bảng outbox chứa các thao tác chờ gửi.

**Cấu trúc outbox:**

<span id="_heading=h.zdyuic66aiut" class="anchor"></span>*Bảng 4.5. Cấu trúc bảng outbox*

| Cột                                               | Ý nghĩa                                                                                                                                                                                 |
|---------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| id                                                | UUID do client sinh; khoá chống trùng khi gửi lại                                                                                                                                       |
| user_id                                           | Tài khoản tạo bản ghi, để không gửi nhầm khi đổi tài khoản                                                                                                                              |
| entity_table, entity_id                           | Loại dữ liệu và id của phiên học, nháp hoặc báo cáo; được đổi sang kind khi gửi (lesson_answers, challenge_answers, listening_answers, writing_draft, writing_draft_delete, app_report) |
| operation                                         | create, update hoặc delete                                                                                                                                                              |
| payload                                           | Nội dung thao tác (JSON)                                                                                                                                                                |
| status                                            | pending, syncing, synced hoặc failed                                                                                                                                                    |
| retry_count, error_message, created_at, synced_at | Số lần gửi, lỗi gần nhất, thời điểm tạo và thời điểm server xác nhận                                                                                                                    |

Mọi thao tác ghi cập nhật dữ liệu hiển thị và thêm bản ghi outbox trong cùng một transaction, nên giao diện và hàng đợi không bao giờ lệch nhau.

Nguồn: `docs/diagrams/kien-truc/4.2_seq_challenge-offline.mmd`

```mermaid
sequenceDiagram
    autonumber
    actor L as Người học
    participant V as ViewModel hook
    participant U as Use case challenge
    participant D as packages/domain
    participant W as WatermelonDB (+ outbox)
    participant S as Đồng bộ
    participant B as Backend /v1
    L->>V: Mở thử thách (đang offline)
    V->>U: Lấy Challenge hôm nay
    U->>W: Đã có phiên hôm nay? (BR-5)
    W-->>U: Chưa có
    U->>W: Thẻ đến hạn theo thứ tự SM2.DueList
    U->>D: Sinh câu hỏi theo luật
    U->>W: Lưu phiên do máy tạo
    V-->>L: Hiển thị 10-15 câu
    L->>V: Nộp bài
    V->>U: Nộp đáp án
    U->>D: Tính Star tạm
    U->>W: Lưu kết quả tạm và bản ghi outbox trong một transaction
    V-->>L: Kết quả tạm, chờ đồng bộ
    Note over S: Có mạng trở lại
    S->>W: Đọc outbox (tối đa 50 bản ghi)
    S->>B: POST /v1/sync/push
    B-->>S: Kết quả từng bản ghi, Star và streak chuẩn (BR-23)
    S->>W: Ghi giá trị chuẩn, xoá bản ghi đã nhận (BR-13)
    S->>B: GET /v1/sync/pull
    B-->>S: Thay đổi mới, gồm trạng thái SM-2
    S->>W: Áp dụng thay đổi, lưu cursor
```

<span id="_heading=h.gr7q1bbi7o8h" class="anchor"></span>*Hình 4.2. Làm Daily Challenge khi offline và đồng bộ qua outbox*

**Quy tắc đồng bộ:**

- Thời điểm chạy: khi có mạng trở lại, khi ứng dụng quay lại foreground, và định kỳ 5 phút khi đang online.

- Kéo thay đổi: ứng dụng gọi /sync/pull với con trỏ since để nhận dữ liệu mới (nội dung học, trạng thái SM-2, cấu hình) kể từ lần đồng bộ trước.

- Gửi theo lô tối đa 50 bản ghi qua /sync/push. Server trả kết quả theo từng id; bản ghi chỉ rời outbox sau khi có kết quả (BR-13). Gửi lại cùng id thì server bỏ qua.

- Giá trị chuẩn: phản hồi đẩy chứa Star và streak, phản hồi kéo chứa trạng thái SM-2 do server tính. Ứng dụng ghi đè giá trị tạm bằng các giá trị này (BR-23).

- Lỗi: 401 thì làm mới token rồi thử lại; 403 ACCOUNT_SUSPENDED thì dừng đồng bộ, giữ nguyên outbox và hiển thị lý do.

- Tải trước: sau mỗi lần kéo, ứng dụng tải nội dung các Lesson chưa học của Topic hiện tại và Topic kế tiếp (tối đa 8 bài mỗi lần); thẻ ôn và từ vựng đến qua /sync/pull. Audio đã phát được lưu trên máy.

- Hạn: phiên Lesson và Challenge làm khi offline chỉ được server nhận trong 3 ngày kể từ lúc hoàn thành (sync.offline_max_age_days). Bài nghe không có hạn này và được ghi theo giờ server nhận.

Khi sinh challenge offline, thẻ được sắp theo cùng thứ tự với server: thẻ cần củng cố → thẻ yếu → số ngày quá hạn. Hàm sắp xếp nằm trong packages/domain.

## 4.6 Quản lý trạng thái

Bảng 4.6 trình bày phân loại và nơi lưu trạng thái trên Mobile app.

<span id="_heading=h.o55jyte4cfv9" class="anchor"></span>*Bảng 4.6. Phân loại và nơi lưu trạng thái trên Mobile app*

| Loại trạng thái           | Nơi lưu                                   | Cách đọc                                                              |
|---------------------------|-------------------------------------------|-----------------------------------------------------------------------|
| Dữ liệu học, dùng offline | WatermelonDB                              | Observable trong ViewModel hook; màn hình tự cập nhật khi dữ liệu đổi |
| Dữ liệu chỉ có online     | TanStack Query                            | Query trong ViewModel hook, gọi use case khi mở màn hình              |
| Phiên đăng nhập           | Zustand + SecureStore (Keychain/Keystore) | Store toàn cục                                                        |
| Form                      | React Hook Form + Zod                     | Trong màn hình                                                        |

## 4.7 Xử lý lỗi và trải nghiệm

- Lỗi API được chuẩn hoá thành ApiError(status, code). Tầng Presentation đổi code sang thông báo bằng i18n, ví dụ WRITING_QUOTA_EXCEEDED → “Đã hết lượt chấm hôm nay, bài được lưu nháp”.

- Đa ngôn ngữ: chuỗi tiếng Việt và tiếng Anh đi qua i18next; nội dung học từ server giữ nguyên. Màn chọn ngôn ngữ và chế độ tối chưa có trong ứng dụng.

- Chấm Writing bất đồng bộ: sau khi nộp, server trả 202; ứng dụng hiển thị “đang chấm” và thăm dò mỗi 2 giây (tối đa 60 giây), hoặc nhận thông báo khi người học đã rời màn hình.

- Báo cáo sự cố: mở từ Cài đặt, form kèm ngữ cảnh (màn hình, phiên bản, thiết bị, câu hỏi hoặc bài nghe đang làm) và ảnh chụp tuỳ chọn; offline thì vào outbox. "Lắc máy để báo cáo" và nhận thông báo đẩy trên thiết bị chưa có trong ứng dụng; Backend đã hỗ trợ source = shake và gửi FCM.

- Phát audio: port AudioPlayer (hiện thực bằng expo-audio; expo-av đã bị loại khỏi Expo SDK mới) hỗ trợ tốc độ 0.5×/1×/1.5× và giới hạn số lần phát lại; bộ đếm nằm trong use case.

## 4.8 Mã minh hoạ

Các đoạn mã dưới đây là bản rút gọn để minh hoạ cách chia tầng, đã được kiểm tra kiểu bằng tsc --strict.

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

Nguồn: `docs/diagrams/kien-truc/5.1_flow_tang-admin-web.mmd`

```mermaid
flowchart TB
    subgraph PR["Presentation"]
        RT["Route + RoleGuard<br/>role = admin, status = active"]
        PG["Trang: Dashboard, Learner Accounts, Admin Directory,<br/>Question Bank, Report, Activity Log, My Profile"]
        HK["Hook<br/>(TanStack Query)"]
    end
    subgraph AP["Application"]
        UC["Use case<br/>nhập và lưu nội dung, khoá tài khoản,<br/>xử lý báo cáo…"]
        PO["Port"]
    end
    subgraph DO["Domain: packages/domain"]
        VA["Bộ kiểm tra dữ liệu nhập:<br/>bài nghe, đề Writing, khoảng số từ"]
    end
    subgraph INF["Infrastructure"]
        AC["ApiClient<br/>/v1/auth, /v1/admin"]
        UP["Tải tệp lên Supabase Storage<br/>(signed URL)"]
    end
    RT --> PG
    PG --> HK
    HK --> UC
    UC --> PO
    UC --> VA
    INF -.->|"hiện thực (implements)"| PO
```

<span id="_heading=h.qf0tfqkas8tj" class="anchor"></span>*Hình 5.1. Các tầng của Admin web portal*

<span id="_heading=h.dwc6n1ne14qt" class="anchor"></span>*Bảng 5.1. Công nghệ sử dụng ở Admin web portal*

| Hạng mục                     | Lựa chọn                                                              |
|------------------------------|-----------------------------------------------------------------------|
| Framework                    | React + TypeScript, build bằng Vite                                   |
| Dữ liệu từ server            | TanStack Query: cache, thử lại, thăm dò trạng thái job                |
| Trạng thái giao diện         | Zustand (phiên đăng nhập, ngôn ngữ)                                   |
| Form                         | React Hook Form + Zod, dùng useFieldArray cho màn xem trước nhiều mục |
| Điều hướng                   | React Router, có RoleGuard                                            |
| Bảng, kéo thả, thành phần UI | TanStack Table, dnd-kit (đổi thứ tự bài nghe), Radix UI               |

## 5.2 Điều hướng và phân quyền

- Thanh bên có sáu mục cố định: Trang chủ, Quản lý tài khoản, Danh bạ Admin, Question Bank, Report, Lịch sử. “Hồ sơ của tôi” mở từ ảnh đại diện trên thanh trên cùng.

- RoleGuard chỉ cho vào khi tài khoản có vai trò admin và đang hoạt động. Backend kiểm tra lại cùng điều kiện cho mọi yêu cầu /v1/admin/\*\*.

- Ứng dụng không khai báo route cho các chức năng nằm ngoài phạm vi Release 1.0 (đổi mật khẩu, cấu hình hệ thống), nên không thể truy cập bằng URL.

## 5.3 Nhập nội dung

Kho đề Listening và Writing (UC-19) được nhập từ tệp và dùng chung một luồng xem trước trước khi lưu. Quản lý lộ trình trên portal (UC-18) là tính năng của bản sau; ở Release 1.0, nhóm phát triển nạp và phát hành lộ trình bằng công cụ tools/content/import_roadmap.py qua các API /admin/imports và /admin/topics.

1.  Ứng dụng tải tệp lên: CSV Listening theo mẫu GET /admin/imports/templates/listening gửi thẳng tới POST /admin/imports; tệp đề Writing (docx, txt, pdf) tải lên Storage bằng signed URL từ POST /admin/uploads rồi gửi đường dẫn tới POST /admin/imports. Backend tạo job.

2.  Backend xử lý ở nền: CSV Listening được kiểm tra theo luật (mỗi dòng là một câu thoại hoặc một câu hỏi), lỗi báo theo số dòng (IMPORT_HAS_ERRORS); tệp Writing được trích đề bằng AI.

3.  Ứng dụng thăm dò trạng thái job mỗi 2 giây cho đến khi có bản xem trước hoặc lỗi.

4.  Màn xem trước hiển thị mỗi bài nghe hoặc đề thành một thẻ có thể sửa (PATCH /admin/imports/{jobId}/preview). Với bài nghe, quản trị viên chọn giọng cho từng người nói, bấm tạo audio (Gemini TTS) và nghe thử. Bộ kiểm tra trong Domain chạy trước khi lưu; Backend kiểm tra lại.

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

| Quy ước              | Nội dung                                                                                                                |
|----------------------|-------------------------------------------------------------------------------------------------------------------------|
| Đường dẫn gốc        | /v1 (MNT-2)                                                                                                             |
| Định dạng dữ liệu    | JSON; tên trường viết theo camelCase (giá trị enum và khoá cấu hình giữ snake_case); thời gian theo ISO 8601 có múi giờ |
| Định danh tài nguyên | UUID (COM-2)                                                                                                            |
| Xác thực             | Header Authorization: Bearer \<accessToken\>; token do Supabase Auth cấp qua Backend và được làm mới qua /auth/refresh  |
| Phân trang           | Tham số page, limit; phản hồi gồm items, page, limit, total                                                             |
| Cấu trúc lỗi         | {"error": {"code", "message", "details"}}                                                                               |
| Thao tác kéo dài     | Trả 202 Accepted kèm định danh để client thăm dò kết quả (chấm Writing, job nhập nội dung)                              |
| Ghi nhận kết quả học | Client gửi đáp án thô theo lô, kèm định danh do client sinh; Backend không nhận kết quả chấm từ client (BR-23)          |

Mã trạng thái HTTP và mã lỗi nghiệp vụ được dùng thống nhất như trong Bảng 6.2.

<span id="_heading=h.hdn1g6dhezr3" class="anchor"></span>*Bảng 6.2. Mã trạng thái HTTP và mã lỗi nghiệp vụ*

| HTTP          | Mã lỗi tiêu biểu                                                                                                                                                                                                | Ý nghĩa                                                                                                                                                              |
|---------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 200, 201, 204 | —                                                                                                                                                                                                               | Thành công; tạo mới thành công; thành công và không có nội dung trả về                                                                                               |
| 202           | —                                                                                                                                                                                                               | Yêu cầu đã được nhận và đang xử lý bất đồng bộ                                                                                                                       |
| 400, 422      | BAD_REQUEST, MALFORMED_REQUEST, VALIDATION_FAILED                                                                                                                                                               | Dữ liệu đầu vào không hợp lệ                                                                                                                                         |
| 422           | IMPORT_HAS_ERRORS, LISTENING_CLIP_INVALID, VOICE_REQUIRED, NO_CLIPS, ANSWERS_MISMATCH, INVALID_ANSWER, QUESTION_NOT_IN_CLIP, OFFLINE_SESSION_EXPIRED                                                            | Tệp nhập còn lỗi theo dòng; bài nghe thiếu dữ liệu hoặc chưa chọn giọng; đáp án gửi lên không khớp câu hỏi của bài nghe; phiên offline quá hạn                       |
| 401           | UNAUTHENTICATED, INVALID_TOKEN, INVALID_CREDENTIALS, REAUTH_REQUIRED                                                                                                                                            | Thiếu token, token hết hạn, sai thông tin đăng nhập hoặc chưa xác thực lại                                                                                           |
| 403           | FORBIDDEN, ADMIN_REQUIRED, EMAIL_NOT_VERIFIED, ACCOUNT_SUSPENDED, ACCOUNT_PENDING_DELETION                                                                                                                      | Không đủ quyền; email chưa xác minh; tài khoản đang bị tạm khoá hoặc đang chờ xoá                                                                                    |
| 404           | NOT_FOUND, CLIP_NOT_FOUND, IMPORT_JOB_NOT_FOUND                                                                                                                                                                 | Tài nguyên không tồn tại hoặc bị ẩn do quan hệ chặn                                                                                                                  |
| 409           | ALREADY_COMPLETED, COOLDOWN_ACTIVE, FINAL_TEST_LOCKED, WEEKLY_TODAY, WEEKLY_NOT_TODAY, PASSWORD_NOT_SET, SESSION_ID_CONFLICT, IMPORT_NOT_EDITABLE, AUDIO_OUT_OF_DATE, AUDIO_REGENERATION_REQUIRED, CLIP_RETIRED | Xung đột trạng thái: đã nộp, đang chờ, hết lượt; mã phiên trùng nội dung khác; job không còn sửa được; audio không khớp lời thoại hoặc giọng; bài nghe đã ngừng dùng |
| 423           | ACCOUNT_LOCKED                                                                                                                                                                                                  | Tài khoản bị khoá tạm thời do đăng nhập sai nhiều lần (SEC-5)                                                                                                        |
| 429           | WRITING_QUOTA_EXCEEDED, OTP_RESEND_TOO_SOON, AI_RATE_LIMITED                                                                                                                                                    | Vượt giới hạn sử dụng, ví dụ số lượt chấm Writing trong ngày, gửi lại mã quá sớm                                                                                     |
| 500, 503      | INTERNAL_ERROR, STORAGE_UNAVAILABLE, EMAIL_UNAVAILABLE                                                                                                                                     | Lỗi máy chủ; dịch vụ ngoài tạm thời không phản hồi                                                                                                                   |

Hợp đồng API được viết tay trong docs/api/openapi.yaml và cập nhật trước khi sửa mã (contract-first). Gói api-contract ở Frontend sinh kiểu TypeScript từ đặc tả này bằng lệnh pnpm gen:api, bảo đảm hai phía sử dụng cùng một định nghĩa dữ liệu.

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
| POST        | /me/reauth                | Xác thực lại bằng mật khẩu hoặc OTP; trả reauthToken dùng một lần                                                                  | UC-04 |
| POST        | /me/reauth/otp            | Gửi OTP 6 số để xác thực lại (tài khoản chỉ đăng nhập Google)                                                                      | UC-04 |
| GET         | /account                  | Xem thông tin tài khoản                                                                                                            | UC-04 |
| GET         | /account/profile-rules    | Quy tắc và thời gian chờ khi sửa hồ sơ                                                                                             | UC-04 |
| PATCH       | /account                  | Cập nhật họ tên, tên người dùng (có thời gian chờ giữa hai lần đổi)                                                                | UC-04 |
| POST        | /account/avatar           | Tải ảnh đại diện (JPG/PNG, tối đa 5 MB)                                                                                            | UC-04 |
| POST        | /account/change-email     | Đổi email (cần reauthToken); gửi liên kết xác minh tới email mới                                                                   | UC-04 |
| POST        | /account/change-password  | Đổi mật khẩu (cần reauthToken)                                                                                                     | UC-04 |
| DELETE      | /account                  | Yêu cầu xoá tài khoản (cần reauthToken); chuyển sang trạng thái chờ xoá                                                            | UC-04 |

### 6.2.2 Khảo sát, xếp lớp và đổi cấp độ

Bảng 6.4 trình bày các endpoint khảo sát, xếp lớp và đổi cấp độ.

<span id="_heading=h.2k6svqnnjqm7" class="anchor"></span>*Bảng 6.4. Endpoint khảo sát, xếp lớp và đổi cấp độ*

| Phương thức | Endpoint                             | Chức năng                                                          | UC    |
|-------------|--------------------------------------|--------------------------------------------------------------------|-------|
| GET         | /onboarding/survey                   | Lấy bộ câu hỏi khảo sát đầu vào                                    | UC-02 |
| POST        | /onboarding/survey                   | Lưu câu trả lời; trả về cấp độ định hướng và bước tiếp theo        | UC-02 |
| POST        | /placement-test/start                | Bắt đầu bài xếp lớp; trả toàn bộ đề (không kèm đáp án) và thời hạn | UC-03 |
| POST        | /placement-test/{attemptId}/submit   | Nộp bài xếp lớp; Backend chấm và xếp cấp (BR-19)                   | UC-03 |
| GET         | /placement-test/{attemptId}/result   | Xem kết quả xếp lớp                                                | UC-03 |
| POST        | /placement-test/start-from-beginning | Bỏ qua bài xếp lớp, bắt đầu từ cấp A1                              | UC-03 |
| GET         | /level-change/options                | Xem cấp hiện tại, các cấp có thể chọn và thời điểm được thi lại    | UC-25 |
| POST        | /level-change/down                   | Chuyển xuống cấp thấp hơn, không cần làm bài                       | UC-25 |
| POST        | /level-up-tests                      | Bắt đầu bài kiểm tra lên cấp                                       | UC-25 |
| POST        | /level-up-tests/{attemptId}/submit   | Nộp bài kiểm tra lên cấp                                           | UC-25 |

### 6.2.3 Trang chủ, lộ trình, bài học và Final Test

Bảng 6.5 trình bày các endpoint trang chủ, lộ trình, bài học và Final Test.

<span id="_heading=h.hdjbu4qluzyk" class="anchor"></span>*Bảng 6.5. Endpoint trang chủ, lộ trình, bài học và Final Test*

| Phương thức | Endpoint                                        | Chức năng                                                                                   | UC           |
|-------------|-------------------------------------------------|---------------------------------------------------------------------------------------------|--------------|
| GET         | /home/summary                                   | Dữ liệu trang chủ: tổng Star, streak, tiến độ kỹ năng, số thẻ cần ôn, số thông báo chưa đọc | UC-06        |
| GET         | /roadmap                                        | Danh sách Topic theo lộ trình và trạng thái                                                 | UC-06        |
| GET         | /roadmap/{topicId}                              | Chi tiết Topic: các Lesson và trạng thái Final Test                                         | UC-06, UC-07 |
| GET         | /lessons/{lessonId}                             | Toàn bộ nội dung và câu hỏi của Lesson để học offline                                       | UC-06        |
| PUT         | /lessons/{lessonId}/progress                    | Lưu vị trí đang học để tiếp tục sau                                                         | UC-06        |
| POST        | /lessons/{lessonId}/complete                    | Nộp đáp án của Lesson; Backend chấm lại và tính Star (BR-16)                                | UC-06        |
| GET         | /lessons/{lessonId}/review                      | Xem lại các câu trả lời sai                                                                 | UC-06        |
| POST        | /topics/{topicId}/final-test/start              | Bắt đầu Final Test (chỉ khi online)                                                         | UC-07        |
| POST        | /topics/{topicId}/final-test/{attemptId}/submit | Nộp Final Test; trả kết quả và Lesson nên ôn lại                                            | UC-07        |
| GET         | /topics/{topicId}/final-test/{attemptId}/result | Xem kết quả chi tiết một lần làm                                                            | UC-07        |
| GET         | /topics/{topicId}/final-test/attempts           | Lịch sử các lần làm và số lượt còn lại (BR-20)                                              | UC-07        |

### 6.2.4 Ôn tập và thử thách

Bảng 6.6 trình bày các endpoint ôn tập và thử thách.

<span id="_heading=h.ns1d2sa2vf2n" class="anchor"></span>*Bảng 6.6. Endpoint ôn tập và thử thách*

| Phương thức | Endpoint                        | Chức năng                                                                          | UC           |
|-------------|---------------------------------|------------------------------------------------------------------------------------|--------------|
| GET         | /practice/hub                   | Dữ liệu trung tâm luyện tập: trạng thái Daily/Weekly Challenge, số thẻ cần ôn      | UC-08, UC-09 |
| GET         | /review-cards/due               | Danh sách thẻ đến hạn ôn trong ngày, có phân trang                                 | UC-08        |
| GET         | /challenge/daily                | Lấy hoặc sinh Daily Challenge của ngày (idempotent, BR-5)                          | UC-08, UC-21 |
| GET         | /challenge/weekly               | Lấy hoặc sinh Weekly Challenge của Chủ Nhật; chưa đủ 10 từ khác nhau thì trả Daily | UC-09, UC-22 |
| POST        | /challenge/{sessionId}/complete | Nộp đáp án; cập nhật SM-2, Star và streak                                          | UC-08, UC-09 |

### 6.2.5 Luyện nghe

Bảng 6.7 trình bày các endpoint luyện nghe.

<span id="_heading=h.qn2h0cv7d04q" class="anchor"></span>*Bảng 6.7. Endpoint luyện nghe*

| Phương thức | Endpoint                                | Chức năng                                                                                                                                                                                                                        | UC    |
|-------------|-----------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------|
| GET         | /practice/listening/topics?level=       | Danh sách chủ đề luyện nghe theo cấp độ và tiến độ                                                                                                                                                                               | UC-11 |
| GET         | /practice/listening/clips?topic=&level= | Danh sách bài nghe của một chủ đề, theo thứ tự                                                                                                                                                                                   | UC-11 |
| GET         | /practice/listening/clips/{clipId}      | Nội dung bài nghe: signed URL audio có thời hạn, transcript và câu hỏi kèm đáp án, giải thích, câu căn cứ để giải thích ngay sau từng câu, kể cả offline (Listening.Answer.Explain); điểm vẫn do server chấm lại khi nộp (BR-23) | UC-11 |
| POST        | /practice/listening/sessions            | Nộp đáp án cả bài (sessionId do client sinh, idempotent); trả giải thích, transcript và Star — chỉ cộng phần tăng khi làm lại (BR-16, BR-36)                                                                                     | UC-11 |

### 6.2.6 Luyện viết

Bảng 6.8 trình bày các endpoint luyện viết.

<span id="_heading=h.o4ju4crjcc0m" class="anchor"></span>*Bảng 6.8. Endpoint luyện viết*

| Phương thức | Endpoint                                                   | Chức năng                                                               | UC           |
|-------------|------------------------------------------------------------|-------------------------------------------------------------------------|--------------|
| GET         | /practice/writing/prompts                                  | Đề gợi ý theo cấp độ và sở thích, kèm số lượt chấm còn lại trong ngày   | UC-10        |
| GET         | /practice/writing/topics                                   | Danh sách chủ đề có đề ở trình độ hiện tại                              | UC-10        |
| POST        | /practice/writing/prompts/generate                         | Để AI tạo đề mới bằng RAG; luôn trả về một đề                           | UC-24        |
| GET         | /practice/writing/drafts                                   | Danh sách bài nháp                                                      | UC-10        |
| POST        | /practice/writing/drafts                                   | Tạo bài nháp                                                            | UC-10        |
| PUT         | /practice/writing/drafts/{draftId}                         | Cập nhật bài nháp                                                       | UC-10        |
| DELETE      | /practice/writing/drafts/{draftId}                         | Xoá bài nháp                                                            | UC-10        |
| POST        | /practice/writing/submissions                              | Nộp bài; trả 202 và mã bài nộp                                          | UC-10, UC-23 |
| GET         | /practice/writing/submissions                              | Lịch sử bài viết, bản cũ; thay bằng /practice/writing/history           | UC-10        |
| GET         | /practice/writing/submissions/{submissionId}               | Trạng thái và kết quả chấm: điểm, tiêu chí, lỗi, câu viết lại, từ gợi ý | UC-23        |
| GET         | /practice/writing/history                                  | Lịch sử bài đã nộp, có phân trang                                       | UC-10        |
| GET         | /practice/writing/quota                                    | Số lượt chấm còn lại trong ngày (BR-29)                                 | UC-10        |
| POST        | /practice/writing/vocab-suggestions/{suggestionId}/add     | Thêm từ gợi ý vào danh sách ôn tập                                      | UC-23        |
| POST        | /practice/writing/vocab-suggestions/{suggestionId}/dismiss | Bỏ qua từ gợi ý                                                         | UC-23        |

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
| POST        | /milestones/seen         | Đánh dấu các mốc đã xem                                                     | UC-13 |

### 6.2.8 Hồ sơ, bạn bè, chặn và báo cáo người dùng

Bảng 6.10 trình bày các endpoint hồ sơ, bạn bè, chặn và báo cáo người dùng.

<span id="_heading=h.pscae9tjwn1e" class="anchor"></span>*Bảng 6.10. Endpoint hồ sơ, bạn bè, chặn và báo cáo người dùng*

| Phương thức | Endpoint                              | Chức năng                                                   | UC    |
|-------------|---------------------------------------|-------------------------------------------------------------|-------|
| GET         | /profile/me                           | Hồ sơ của người học                                         | UC-04 |
| GET         | /profile/{userId}                     | Hồ sơ công khai của người khác; trả 404 nếu có quan hệ chặn | UC-05 |
| GET         | /friends                              | Danh sách bạn bè                                            | UC-05 |
| GET         | /friends/search                       | Tìm người dùng theo tên hoặc tên người dùng                 | UC-05 |
| GET         | /friends/requests                     | Lời mời kết bạn đang chờ                                    | UC-05 |
| POST        | /friends/requests                     | Gửi lời mời kết bạn                                         | UC-05 |
| POST        | /friends/requests/{requestId}/respond | Chấp nhận hoặc từ chối lời mời                              | UC-05 |
| DELETE      | /friends/{userId}                     | Huỷ kết bạn                                                 | UC-05 |
| POST        | /users/{userId}/block                 | Chặn người dùng                                             | UC-26 |
| DELETE      | /users/{userId}/block                 | Bỏ chặn                                                     | UC-26 |
| GET         | /users/blocked                        | Danh sách người đã chặn                                     | UC-26 |
| GET         | /reports/reasons                      | Danh sách lý do báo cáo                                     | UC-26 |
| POST        | /reports                              | Báo cáo một người dùng                                      | UC-26 |

### 6.2.9 Cài đặt, thông báo và phản hồi

Bảng 6.11 trình bày các endpoint cài đặt, thông báo và phản hồi.

<span id="_heading=h.e3ahd4vzsg3p" class="anchor"></span>*Bảng 6.11. Endpoint cài đặt, thông báo và phản hồi*

| Phương thức | Endpoint                       | Chức năng                                                                     | UC    |
|-------------|--------------------------------|-------------------------------------------------------------------------------|-------|
| GET         | /settings/notifications        | Xem cài đặt thông báo                                                         | UC-27 |
| PATCH       | /settings/notifications        | Cập nhật cài đặt thông báo                                                    | UC-27 |
| PUT         | /devices/{deviceId}            | Đăng ký hoặc cập nhật push token của thiết bị                                 | UC-27 |
| DELETE      | /devices/{deviceId}            | Huỷ đăng ký thiết bị khi đăng xuất                                            | UC-27 |
| GET         | /notifications                 | Hộp thông báo, có phân trang                                                  | UC-27 |
| POST        | /notifications/read            | Đánh dấu thông báo đã đọc                                                     | UC-27 |
| POST        | /app-rating                    | Đánh giá ứng dụng (số sao và nhận xét)                                        | UC-28 |
| POST        | /app-reports                   | Gửi báo cáo sự cố kèm ngữ cảnh và ảnh chụp tuỳ chọn; idempotent theo reportId | UC-31 |
| POST        | /app-reports/screenshot-upload | Cấp signed URL để tải ảnh chụp của báo cáo                                    | UC-31 |
| GET         | /settings/help                 | Nội dung trợ giúp và câu hỏi thường gặp                                       | —     |
| GET         | /settings/about                | Thông tin phiên bản, điều khoản và chính sách                                 | —     |
| GET         | /health                        | Kiểm tra trạng thái dịch vụ                                                   | —     |

### 6.2.10 Đồng bộ dữ liệu

Bảng 6.12 trình bày các endpoint đồng bộ dữ liệu; giao thức chi tiết được mô tả ở mục 6.4.

<span id="_heading=h.z5nat160zeo5" class="anchor"></span>*Bảng 6.12. Endpoint đồng bộ dữ liệu*

| Phương thức | Endpoint   | Chức năng                                                  | UC    |
|-------------|------------|------------------------------------------------------------|-------|
| GET         | /sync/pull | Lấy các thay đổi kể từ con trỏ since của lần đồng bộ trước | UC-14 |
| POST        | /sync/push | Gửi lô bản ghi từ outbox; nhận xác nhận và giá trị chuẩn   | UC-14 |

## 6.3 Danh mục endpoint phía quản trị

Toàn bộ endpoint quản trị nằm dưới tiền tố /v1/admin và được bảo vệ bởi AdminAccessInterceptor. Đăng nhập của quản trị viên dùng chung Supabase Auth; sau khi đăng nhập, Admin web gọi GET /admin/me để xác nhận vai trò và trạng thái tài khoản.

<span id="_heading=h.gkt1fkkaxau9" class="anchor"></span>*Bảng 6.13. Endpoint phía quản trị*

| Phương thức | Endpoint                                     | Chức năng                                                                                                                             | UC           |
|-------------|----------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------|--------------|
| GET         | /admin/me                                    | Thông tin và vai trò của quản trị viên đang đăng nhập                                                                                 | UC-15, UC-17 |
| PATCH       | /admin/me                                    | Cập nhật họ tên, ảnh đại diện                                                                                                         | UC-17        |
| GET         | /admin/admins                                | Danh bạ quản trị viên                                                                                                                 | UC-17        |
| GET         | /admin/admins/{adminId}                      | Hồ sơ và hoạt động gần đây của một quản trị viên                                                                                      | UC-17        |
| GET         | /admin/users                                 | Tìm kiếm, lọc tài khoản người học, có phân trang                                                                                      | UC-16        |
| GET         | /admin/users/{userId}                        | Chi tiết tài khoản và hoạt động học tập                                                                                               | UC-16        |
| POST        | /admin/users/suspend                         | Tạm khoá một hoặc nhiều tài khoản (có thời hạn hoặc vĩnh viễn)                                                                        | UC-16        |
| POST        | /admin/users/unsuspend                       | Mở khoá một hoặc nhiều tài khoản                                                                                                      | UC-16        |
| DELETE      | /admin/users/{userId}                        | Xoá một tài khoản                                                                                                                     | UC-16        |
| POST        | /admin/uploads                               | Cấp signed URL để tải tệp lớn (ảnh, tệp đề Writing) trực tiếp lên Storage                                                             | UC-18, UC-19 |
| POST        | /admin/imports                               | Tạo job nhập nội dung; CSV Listening và CSV lộ trình gửi trực tiếp (multipart), tệp Writing gửi đường dẫn đã tải lên Storage; trả 202 | UC-18, UC-19 |
| GET         | /admin/imports                               | Danh sách job nhập                                                                                                                    | UC-19        |
| GET         | /admin/imports/templates/listening           | Tải tệp CSV mẫu cho đề Listening                                                                                                      | UC-19        |
| GET         | /admin/imports/templates/roadmap             | Tải tệp CSV mẫu cho lộ trình                                                                                                          | UC-18        |
| GET         | /admin/imports/{jobId}                       | Trạng thái job và bản xem trước                                                                                                       | UC-18, UC-19 |
| PATCH       | /admin/imports/{jobId}/preview               | Sửa bản xem trước (lời thoại, giọng, câu hỏi)                                                                                         | UC-19        |
| POST        | /admin/imports/{jobId}/clips/{clipIndex}/tts | Tạo audio cho một bài nghe trong bản xem trước bằng Gemini TTS                                                                        | UC-19        |
| POST        | /admin/imports/{jobId}/reprocess             | Xử lý lại toàn bộ job hoặc một mục trong bản xem trước                                                                                | UC-19        |
| POST        | /admin/imports/{jobId}/save                  | Lưu nội dung đã xem trước; bài nghe phải có audio khớp lời thoại và giọng hiện tại (BR-37)                                            | UC-18, UC-19 |
| POST        | /admin/imports/{jobId}/cancel                | Huỷ job                                                                                                                               | UC-18, UC-19 |
| GET         | /admin/imports/{jobId}/roadmap               | Bản xem trước lộ trình theo Topic, Lesson                                                                                             | UC-18        |
| PUT         | /admin/imports/{jobId}/roadmap               | Thay bản xem trước lộ trình sau khi sửa; kiểm tra lại toàn bộ                                                                         | UC-18        |
| POST        | /admin/imports/{jobId}/roadmap/save          | Lưu bản xem trước thành các Topic nháp                                                                                                | UC-18        |
| GET         | /admin/topics                                | Danh sách Topic theo cấp độ                                                                                                           | UC-18        |
| GET         | /admin/topics/{topicId}                      | Chi tiết Topic, Lesson và từ vựng                                                                                                     | UC-18        |
| PATCH       | /admin/topics/{topicId}                      | Sửa nội dung Topic                                                                                                                    | UC-18        |
| POST        | /admin/topics/{topicId}/publish              | Phát hành Topic tới người học                                                                                                         | UC-18        |
| DELETE      | /admin/topics/{topicId}                      | Xoá Topic nháp                                                                                                                        | UC-18        |
| GET         | /admin/survey-mapping                        | Bảng ánh xạ câu trả lời khảo sát sang cấp CEFR                                                                                        | UC-18        |
| PUT         | /admin/survey-mapping                        | Thay bảng ánh xạ khảo sát                                                                                                             | UC-18        |
| GET         | /admin/question-bank                         | Danh sách đề Writing và câu hỏi Listening; lọc theo skill, trạng thái                                                                 | UC-19        |
| POST        | /admin/question-bank                         | Tạo đề Writing thủ công                                                                                                               | UC-19        |
| GET         | /admin/question-bank/{itemId}                | Chi tiết một mục trong kho đề                                                                                                         | UC-19        |
| PATCH       | /admin/question-bank/{itemId}                | Sửa một mục (dùng lại màn xem trước)                                                                                                  | UC-19        |
| POST        | /admin/question-bank/{itemId}/retire         | Ngừng sử dụng một mục                                                                                                                 | UC-19        |
| POST        | /admin/question-bank/embeddings/backfill     | Tính embedding cho các đề trong kho chưa có vector                                                                                    | UC-19        |
| GET         | /admin/listening/options                     | Giọng đọc, chủ đề và giới hạn cho màn nhập bài nghe                                                                                   | UC-19        |
| PATCH       | /admin/listening/clips/order                 | Đổi thứ tự bài nghe trong một chủ đề và cấp độ                                                                                        | UC-19        |
| GET         | /admin/listening/clips/{clipId}              | Chi tiết bài nghe, transcript và câu hỏi                                                                                              | UC-19        |
| PATCH       | /admin/listening/clips/{clipId}              | Sửa bài nghe; đổi lời thoại hoặc giọng thì phải tạo lại audio trước khi lưu                                                           | UC-19        |
| POST        | /admin/listening/clips/{clipId}/tts          | Tạo lại audio cho bài nghe đã lưu                                                                                                     | UC-19        |
| POST        | /admin/listening/clips/{clipId}/retire       | Ngừng sử dụng bài nghe                                                                                                                | UC-19        |
| GET         | /admin/reports                               | Báo cáo người dùng; lọc status (open, closed)                                                                                         | UC-29        |
| GET         | /admin/reports/{reportId}                    | Chi tiết báo cáo                                                                                                                      | UC-29        |
| POST        | /admin/reports/{reportId}/ban                | Khoá người bị báo cáo (N ngày hoặc vĩnh viễn)                                                                                         | UC-29        |
| POST        | /admin/reports/{reportId}/ignore             | Bỏ qua báo cáo                                                                                                                        | UC-29        |
| POST        | /admin/reports/ignore-batch                  | Bỏ qua nhiều báo cáo                                                                                                                  | UC-29        |
| GET         | /admin/app-reports                           | Báo cáo sự cố ứng dụng; lọc status                                                                                                    | UC-29        |
| GET         | /admin/app-reports/{reportId}                | Chi tiết báo cáo sự cố                                                                                                                | UC-29        |
| POST        | /admin/app-reports/{reportId}/resolve        | Đánh dấu đã xử lý, kèm ghi chú                                                                                                        | UC-29        |
| POST        | /admin/app-reports/{reportId}/dismiss        | Đóng báo cáo không hợp lệ                                                                                                             | UC-29        |
| GET         | /admin/dashboard                             | Số liệu tổng quan và biểu đồ; tham số range (week, month, year)                                                                       | UC-20        |
| GET         | /admin/app-ratings                           | Danh sách đánh giá ứng dụng                                                                                                           | UC-20        |
| GET         | /admin/activity-log                          | Nhật ký thao tác quản trị; lọc theo quản trị viên, hành động, thời gian                                                               | UC-30        |

## 6.4 Giao thức đồng bộ

Đồng bộ dữ liệu offline gồm hai chiều, phù hợp với cơ chế đồng bộ của WatermelonDB.

**Chiều kéo (pull).** Mobile app gửi GET /v1/sync/pull?since=\<cursor\>&limit=500 (tối đa 1000 bản ghi mỗi trang). Lần đầu không gửi since. Backend trả về các bản ghi đã tạo, sửa hoặc xoá kể từ con trỏ đó cho các bảng được lưu trên thiết bị, cùng con trỏ mới:

> {  
> "cursor": "…", "hasMore": false, "reset": false, "config": { … },  
> "changes": {  
> "reviewCard": { "created": \[\], "updated": \[ { "vocabId": "…", "easinessFactor": 2.18, "intervalDays": 1, "nextReviewDate": "2026-10-15" } \], "deleted": \[\] },  
> "topicProgress": { "created": \[\], "updated": \[\], "deleted": \[\] }  
> }  
> }

Ứng dụng áp dụng changes và lưu cursor trong cùng một transaction; hasMore = true thì kéo tiếp, reset = true (con trỏ quá cũ hoặc người học đã đổi cấp độ) thì xoá các bảng có trong changes trước khi áp dụng, không đụng tới outbox.

**Chiều đẩy (push).** Mobile app gửi POST /v1/sync/push với một lô tối đa 50 bản ghi lấy từ outbox:

> {  
> "deviceId": "4f6b…", "hasMore": false,  
> "records": \[  
> { "id": "c1a2…", "kind": "challenge_answers", "createdAt": "2026-10-14T07:31:05+07:00",  
> "payload": { "sessionId": "9e1d…", "answers": \[ { "itemId": "…", "answer": "apple" } \] } }  
> \]  
> }

Trường kind nhận: lesson_answers, challenge_answers, listening_answers, writing_draft, writing_draft_delete, app_report. Phản hồi trả kết quả của từng bản ghi và các giá trị chuẩn để ghi đè lên thiết bị:

> {  
> "syncId": "…", "status": "success", "recordsSynced": 1, "syncStartedAt": "…", "syncCompletedAt": "…",  
> "results": \[ { "id": "c1a2…", "kind": "challenge_answers", "status": "accepted", "outcome": { "starsEarned": 4 }, "error": null } \],  
> "canonical": { "starTotal": 1280, "currentStreak": 12, "longestStreak": 20, "lastActiveDate": "2026-10-14" }  
> }

Trường status của từng bản ghi nhận một trong bốn giá trị: accepted (đã ghi nhận), duplicate (đã ghi nhận ở lần gửi trước), conflict (đã ghi, bản thua được giữ 30 ngày) hoặc rejected (bị từ chối, kèm mã lỗi). Bản ghi accepted, duplicate và conflict được xoá khỏi outbox. Bản ghi rejected có error.retryable = true được giữ lại để gửi sau; ngược lại bị xoá khỏi outbox và ứng dụng báo lý do cho người học. Sau mỗi lần đẩy, ứng dụng thực hiện một lần kéo để nhận trạng thái SM-2 mới nhất.

## 6.5 Phạm vi API ở Release 1.0

Một số chức năng có trong bản thiết kế giao diện ban đầu không được cung cấp hoặc chưa có giao diện ở Release 1.0, theo phạm vi đã xác định trong SRS (Bảng 6.14).

<span id="_heading=h.z4ipfb8ehqhx" class="anchor"></span>*Bảng 6.14. Các chức năng không cung cấp qua API ở Release 1.0*

| Chức năng                                                                    | Cách xử lý ở Release 1.0                                                                          |
|------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------|
| Luyện nói (Speaking)                                                         | Không thuộc phạm vi Release 1.0                                                                   |
| Cửa hàng đổi Star, đóng băng streak bằng Star                                | Không triển khai; Star chỉ dùng để xếp hạng và mở khoá. Streak được khôi phục qua /streak/restore |
| Cài đặt giao diện (chế độ tối, ngôn ngữ)                                     | Lưu trên thiết bị, không cần API; chưa có màn hình trong ứng dụng                                 |
| Trả lời từng câu trong Lesson, Challenge, Final Test                         | Thay bằng nộp cả bài theo lô để hỗ trợ offline và chấm lại phía server                            |
| Xuất báo cáo thống kê, cấu hình hệ thống và prompt AI qua giao diện quản trị | Không thuộc phạm vi Release 1.0; cấu hình được quản lý trực tiếp trong CSDL                       |
| Quản lý lộ trình và ánh xạ khảo sát trên Admin web (UC-18)                   | Để bản sau; API đã có, hiện chỉ công cụ nạp lộ trình dùng                                         |

# 7. Thuộc tính chất lượng

Bảng 7.1 trình bày thuộc tính chất lượng và giải pháp kiến trúc.

<span id="_heading=h.mwiv01lhv6kw" class="anchor"></span>*Bảng 7.1. Thuộc tính chất lượng và giải pháp kiến trúc*

| Thuộc tính    | Mã SRS              | Giải pháp kiến trúc                                                                                                                                                        |
|---------------|---------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Hiệu năng     | PER-6, USE-2        | Endpoint không gọi AI phản hồi dưới 500 ms; Daily Challenge sinh theo luật; mobile đọc từ CSDL trên máy                                                                    |
| Hiệu năng AI  | SI-1.2              | Chấm Writing bất đồng bộ; tạo đề có ngân sách thời gian và phương án dự phòng                                                                                              |
| Sẵn sàng      | AVL-1, OE-5         | Học, ôn tập, challenge chạy offline; outbox giữ dữ liệu đến khi đồng bộ                                                                                                    |
| Toàn vẹn      | BR-13, BR-23, ROB-3 | Id do client sinh + ràng buộc duy nhất; server chấm lại và trả giá trị chuẩn                                                                                               |
| Chịu lỗi      | ROB-1, ROB-2        | Thử lại có giới hạn, hàng đợi chấm lại, job nền idempotent, lưu vị trí bài học                                                                                             |
| Bảo mật       | SEC-2 → SEC-5       | JWT Supabase, kiểm tra quyền Admin, userId từ token, khoá đăng nhập, xác thực lại trước thao tác nhạy cảm; token trên máy lưu trong SecureStore; khoá dịch vụ chỉ ở server |
| Khả chuyển    | POR-1, POR-2        | Một mã nguồn React Native; mã riêng nền tảng chỉ nằm trong adapter thiết bị                                                                                                |
| Bảo trì       | CO-1, MNT-1         | Bốn tầng, chia module theo nghiệp vụ, kiểm tra ranh giới tự động                                                                                                           |
| Cấu hình      | MNT-3, MNT-4        | Tham số và prompt đọc từ bảng cấu hình qua port                                                                                                                            |
| Kiểm thử được | PER-7               | Domain và Application không phụ thuộc framework; port giả cho mọi phụ thuộc ngoài                                                                                          |

# 8. Kiểm thử và bảo đảm kiến trúc

## 8.1 Chiến lược kiểm thử

Bảng 8.1 trình bày chiến lược kiểm thử theo mức.

<span id="_heading=h.y6t7e1kqwdt1" class="anchor"></span>*Bảng 8.1. Chiến lược kiểm thử theo mức*

| Mức                | Backend                                                          | Frontend                                                                               | Tiêu chí                                             |
|--------------------|------------------------------------------------------------------|----------------------------------------------------------------------------------------|------------------------------------------------------|
| Unit — Domain      | JUnit 5 + bộ test vector JSON                                    | Vitest + cùng bộ test vector                                                           | Toàn bộ test vector đạt (PER-1, PER-8)               |
| Unit — Application | JUnit với port giả                                               | Vitest với port giả (in-memory)                                                        | Độ phủ Domain + Application ≥ 70% (PER-7)            |
| Tích hợp           | Testcontainers với PostgreSQL + pgvector; mock server cho Gemini | WatermelonDB adapter chạy trong bộ nhớ cho outbox và đồng bộ                           | Truy vấn vector đúng; đồng bộ không mất, không trùng |
| Hợp đồng           | Test controller theo docs/api/openapi.yaml                       | Kiểu TypeScript sinh từ OpenAPI, kiểm bằng tsc                                         | DTO hai phía khớp nhau                               |
| Đầu cuối (E2E)     | Smoke test qua API (tools/content/smoke_roadmap.py)              | Thử thủ công trên thiết bị và trình duyệt; test luồng màn hình bằng Vitest (admin-web) | Chạy trước mỗi bản demo                              |
| Kiến trúc          | ArchUnit                                                         | dependency-cruiser                                                                     | Build thất bại khi vi phạm                           |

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

Quy trình CI (GitHub Actions) chạy hai nhánh song song. Backend: ./gradlew build, gồm biên dịch, unit test, test tích hợp, ArchUnit và báo cáo độ phủ JaCoCo. Frontend: cài đặt → kiểm tra kiểu → lint → test → kiểm tra ranh giới tầng → build Admin web. CI chưa đặt ngưỡng độ phủ và chưa tự triển khai; triển khai Backend lên Cloud Run được chạy tay theo docs/deploy.md.

# Phụ lục A. Truy vết yêu cầu

Bảng A.1 trình bày truy vết yêu cầu SRS tới các thành phần.

<span id="_heading=h.64tbmnx3v059" class="anchor"></span>*Bảng A.1. Truy vết yêu cầu SRS tới các thành phần*

| Yêu cầu SRS         | Backend                                                                                | Mobile app                                          | Admin web                                                                                          |
|---------------------|----------------------------------------------------------------------------------------|-----------------------------------------------------|----------------------------------------------------------------------------------------------------|
| CO-1, MNT-1         | 4 tầng, ArchUnit                                                                       | 4 tầng, dependency-cruiser                          | 4 tầng, dependency-cruiser                                                                         |
| CO-2, POR-1, POR-2  | —                                                                                      | WatermelonDB, một mã nguồn Android/iOS              | —                                                                                                  |
| CO-3, SEC-2 → SEC-4 | Xác thực JWT, AdminAccessInterceptor, userId từ token                                  | Token trong SecureStore                             | RoleGuard trên router                                                                              |
| CO-4                | LlmPort, EmbeddingPort, TtsPort                                                        | Không gọi AI trực tiếp                              | Không gọi AI trực tiếp                                                                             |
| OE-5, AVL-1, ROB-1  | Endpoint /sync/pull, /sync/push                                                        | Sinh challenge trên máy, outbox, lưu vị trí bài học | —                                                                                                  |
| BR-5                | Ràng buộc một challenge mỗi ngày                                                       | Kiểm tra theo ngày trên máy                         | —                                                                                                  |
| BR-13, BR-23, ROB-3 | Id do client sinh + ràng buộc duy nhất; tính lại Star, streak                          | Xoá outbox sau ACK; ghi đè giá trị tạm              | —                                                                                                  |
| BR-35               | Ghi nhật ký trong cùng transaction                                                     | —                                                   | Màn Lịch sử                                                                                        |
| PER-6, USE-2        | API không gọi AI dưới 500 ms                                                           | Đọc dữ liệu từ máy                                  | —                                                                                                  |
| PER-7               | JUnit, báo cáo JaCoCo                                                                  | Vitest, đo độ phủ khi cần                           | Vitest, đo độ phủ khi cần                                                                          |
| MNT-3, MNT-4        | SettingsPort, PromptTemplatePort                                                       | Không viết cứng ngưỡng                              | Không viết cứng ngưỡng                                                                             |
| UC-19, UC-24        | Module rag (ngưỡng AS-7, rag_generation_log), job nhập CSV Listening + TtsPort (BR-37) | Màn “Để AI tạo đề mới”                              | Luồng nhập → xem trước → lưu. Màn nhập CSV Listening: xem trước, chọn giọng, tạo và nghe thử audio |

# Phụ lục B. Mẫu request và response

Phụ lục này trình bày dữ liệu mẫu cho các endpoint tiêu biểu. Các giá trị định danh được rút gọn bằng dấu ….

**B.1 Đăng nhập — POST /v1/auth/login**

> // Request  
> { "email": "hocvien@example.com", "password": "…" }  
> // Response 200  
> { "accessToken": "…", "refreshToken": "…", "expiresIn": 3600, "tokenType": "bearer" }  
> // Response 423  
> { "error": { "code": "ACCOUNT_LOCKED", "message": "…", "details": { "lockedUntil": "2026-10-14T01:15:00Z" } } }

**B.2 Lưu khảo sát — POST /v1/onboarding/survey**

> // Request  
> { "occupation": "university", "learningGoals": \["work", "travel"\], "interests": \["travel", "technology"\],  
> "dailyGoalMinutes": 20, "selfAssessedLevel": "B1" }  
> // Response 200  
> { "orientedLevel": "B1", "nextStep": "placement",  
> "status": { "onboardingStatus": "placementPending", "orientedLevel": "B1", "cefrLevel": null } }

**B.3 Nộp Lesson — POST /v1/lessons/{lessonId}/complete**

> // Request  
> { "sessionId": "a71c…", "answers": \[ { "questionId": "…", "answer": "intersection", "attemptNo": 1 } \] }  
> // Response 200  
> { "sessionId": "a71c…", "lessonId": "…", "correctCount": 9, "totalCount": 10, "starsEarned": 4, "previousBest": 3,  
> "starsAdded": 1, "errorWordCount": 1, "currentStreak": 13, "newBadgeIds": \[\], "unlockedTopicIds": \[\], "duplicate": false }

**B.4 Lấy Daily Challenge — GET /v1/challenge/daily**

> // Response 200  
> { "sessionId": "9e1d…", "type": "daily", "challengeDate": "2026-10-14", "status": "in_progress", "maxStars": 5, "totalCount": 15,  
> "items": \[ { "itemId": "…", "position": 1, "vocabId": "…", "type": "mcq", "source": "due_review", "prompt": "con đường",  
> "options": \["road", "river", "roof", "rope"\], "correctAnswer": "road", "word": { "word": "road", "meaning": "con đường" } } \] }

**B.5 Nộp challenge — POST /v1/challenge/{sessionId}/complete**

> // Request  
> { "answers": \[ { "itemId": "…", "answer": "road" } \] }  
> // Response 200 (gửi lại cùng phiên: kết quả đã lưu, alreadyCompleted = true)  
> { "sessionId": "9e1d…", "type": "daily", "correctCount": 12, "totalCount": 15, "starsEarned": 4, "maxStars": 5,  
> "currentStreak": 13, "reviewCardsUpdated": 15, "alreadyCompleted": false }  
> // Response 409 (cùng ngày đã hoàn thành một phiên khác)  
> { "error": { "code": "ALREADY_COMPLETED", "message": "…" } }

**B.6 Để AI tạo đề Writing — POST /v1/practice/writing/prompts/generate**

> // Request  
> { "topic": "travel" }  
> // Response 200  
> { "promptSource": "ai_generated", "ragCacheId": "c3d4…", "questionId": null, "promptText": "Write an email to a friend describing…",  
> "taskType": "email", "minWords": 80, "maxWords": 120, "cacheHit": false, "fallbackReason": null }

**B.7 Nộp và xem kết quả Writing**

> // POST /v1/practice/writing/submissions — Request  
> { "submissionId": "5b88…", "promptSource": "bank", "promptQuestionId": "…", "text": "Dear Mr. Smith, …" }  
> // Response 202  
> { "submissionId": "5b88…", "status": "pending" }  
> // GET /v1/practice/writing/submissions/{submissionId} — Response 200 (rút gọn)  
> { "submissionId": "5b88…", "status": "graded", "score": 78, "starsEarned": 4,  
> "criteria": { "task_achievement": 20, "coherence": 19, "vocabulary": 19, "grammar": 20 },  
> "issues": \[ { "issueId": "…", "startOffset": 15, "endOffset": 22, "original": "has been", "suggestion": "have been",  
> "category": "grammar", "severity": "error", "explanationVi": "…" } \],  
> "rewrites": \[ "…" \], "vocabSuggestions": \[ { "suggestionId": "…", "word": "itinerary", "status": "suggested" } \] }

**B.8 Tạo job nhập đề Listening — POST /v1/admin/imports**

> // Request (multipart/form-data)  
> kind=listening_csv; file=listening-a2-travel.csv  
> // Mỗi dòng CSV: clip_code,title,topic,cefr_level,row_type,speaker,voice,text_en,text_vi,question_type,option_a..option_d,answer,explanation,evidence_line (không bắt buộc)  
> // Response 202  
> { "jobId": "52ac…", "kind": "listening_csv", "status": "queued" }  
> // GET /v1/admin/imports/{jobId} — Response 200 (rút gọn)  
> { "jobId": "52ac…", "status": "preview_ready", "warnings": \[\], "clips": \[ { "clip": { … }, "audioStatus": "missing", "audio": null } \] }  
> // POST /v1/admin/imports/{jobId}/clips/0/tts, rồi POST /v1/admin/imports/{jobId}/save

**B.9 Tạm khoá tài khoản — POST /v1/admin/users/suspend**

> // Request  
> { "userIds": \["…", "…"\], "days": 7, "reason": "Spam bảng xếp hạng" }  
> // Response 200  
> { "succeeded": \[ { "userId": "…", "before": "active", "after": "suspended", "suspendedUntil": "2026-10-21T03:00:00Z", "authSync": "done" } \],  
> "skipped": \[ { "userId": "…", "reason": "already_suspended" } \] }
