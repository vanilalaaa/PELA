Quy tắc chung của repo nằm ở [`/AGENTS.md`](../../../AGENTS.md) và được ưu tiên hơn file này.

## Ngôn ngữ

- Tài liệu trong repo (AGENTS.md mobile/admin, `docs/ui/*`, `docs/api-requests.md`, báo cáo đánh giá) và câu trả lời cho người dùng: **tiếng Việt**.
- Code, tên biến, tên file, key i18n, tên nhánh, commit message: **tiếng Anh** (Conventional Commits).

## Lệnh

```bash
pnpm --filter admin-web dev          # VITE_DATA_SOURCE=mock pnpm --filter admin-web dev để ép dữ liệu mẫu
pnpm --filter admin-web build
pnpm --filter admin-web lint
pnpm --filter admin-web typecheck
pnpm --filter admin-web test         # vitest + Testing Library (jsdom)
pnpm depcruise                       # trong frontend/: kiểm ranh giới tầng
```

Test `noHardcodedText` và `viSpelling` quét mã nguồn bằng `import.meta.glob`; cache cục bộ của vitest (`frontend/node_modules/.vitest-cache`) giữ danh sách file cũ nên **có thể bỏ sót file mới thêm** (qua trên máy nhưng fail trên CI sạch). Thêm hoặc đổi tên file `.ts/.tsx` thì xóa thư mục cache đó rồi chạy lại `pnpm test` trước khi push. Chữ tiếng Việt dùng cho dữ liệu mẫu (demo, mock) đặt trong `@pela/fixtures`, không viết trong mã nguồn.

**Chuỗi lệnh kiểm tra trước khi commit phải nối bằng `&&`** (không dùng `;`), để lệnh nào fail thì dừng và không commit. **Không đặt `|` (tail, grep, tee…) sau lệnh kiểm tra**: pipe lấy mã thoát của lệnh cuối nên che lệnh hỏng (đã xảy ra hai lần: lần 1 do `;`, lần 2 do `| tail`). Cần lọc output thì chạy với `set -o pipefail` và kiểm tra mã thoát, hoặc ghi ra file rồi đọc file sau khi lệnh kiểm tra đã xong: `cd frontend && rm -rf node_modules/.vitest-cache && pnpm typecheck && pnpm lint && pnpm test && pnpm depcruise && pnpm --filter admin-web build && git commit …`.

Biến môi trường (xem `.env.example`, không đặt bí mật): `VITE_DATA_SOURCE=mock` ép mọi màn dùng mock (kể cả phiên Admin giả ở `@pela/fixtures`, bản build thật không chứa); `VITE_API_BASE_URL` là URL backend (tự thêm `/v1`), chưa đặt thì chạy mock.

## Cấu trúc

- Stack: React + Vite + TypeScript, react-router, TanStack Query, Zustand, react-hook-form + zod, Tailwind CSS v4 (token trong `core/ui/theme/index.css`), component kiểu shadcn/ui (mã chép vào `core/ui`, dùng `radix-ui`), icon `@phosphor-icons/react`, i18next (chỉ tiếng Việt).
- `src/app/`: khởi động app, router, provider, layout. Composition root duy nhất: `src/app/container.ts`. Chỉ nơi này khởi tạo infrastructure và chọn mock hay repository thật.
- `src/core/ui/`: theme token và component dùng chung. `src/core/infrastructure/`: hạ tầng chung (HTTP client, auth, i18n).
- Mỗi feature theo màn hình nghiệp vụ: `src/features/{auth, profile, dashboard (gồm Ratings), learners, admins, question-bank, reports, activity-log}/` (không có `roadmap`: UC-18 không làm ở admin-web, GAP-124). Một feature không import feature khác (luật `admin-features-no-cross-feature`): phần dùng chung giữa các feature (ví dụ nhật ký gần đây ở Dashboard và Danh bạ Admin) đặt ở `core` hoặc nối qua `app`.
  - `application/`: use case + interface repository (port). Không import React, infrastructure, presentation.
  - `infrastructure/`: hiện thực port (API client). Mock repository đặt ở `infrastructure/mock/`.
  - `presentation/`: page, component riêng của feature, hook ViewModel (TanStack Query gọi use case). Không import infrastructure.
- `src/core/format`: định dạng hiển thị dùng chung (ngày dd/mm/yyyy, giờ HH:mm theo Asia/Ho_Chi_Minh, số vi-VN như 1.250). Không tự định dạng ngày/số trong trang.
- `src/domain/`: tuỳ chọn, chỉ cho logic riêng của Admin; logic dùng chung ở `frontend/packages/domain`.
- Fixture dùng chung: `frontend/packages/fixtures`.
- Gọi API bằng `createPelaClient` của `@pela/api-contract` (dùng chung với mobile) trong Api repository; xem [README api-contract](../../packages/api-contract/README.md).

## Kiến trúc 4 tầng (Clean Architecture, tài liệu thiết kế của nhóm)

Phụ thuộc hướng vào trong: Presentation → Application → Domain; Infrastructure hiện thực port của Application.

- **Presentation**: route, `RoleGuard`, trang, hook TanStack Query gọi use case. Không chứa logic nghiệp vụ.
- **Application**: use case như `StartImport`, `SaveImport`, `RetireItem`, `SuspendAccounts`; port `AdminApi`, `FileUploader`, `Clock`.
- **Domain**: `packages/domain` và `packages/api-contract` dùng chung: validator (4 lựa chọn khác nhau, đáp án thuộc lựa chọn), Topic 20–30 từ… Không import React hay thư viện ngoài.
- **Infrastructure**: `ApiClient` gọi `/v1/admin/*` qua `createPelaClient` (không tự viết `fetch`, oxlint chặn), tải file thẳng lên Supabase Storage bằng signed upload URL.
- **Trạng thái**: Zustand chỉ cho phiên đăng nhập và ngôn ngữ; dữ liệu máy chủ do TanStack Query giữ. Form: react-hook-form + Zod (`useFieldArray` cho màn xem trước).
- **Sidebar** cố định 6 mục theo SRS (Admin.Navigation.Sidebar), bỏ "Lộ trình": Trang chủ, Tài khoản người học, Danh bạ Admin, Question Bank, Report, Nhật ký hoạt động; "Hồ sơ của tôi" mở từ avatar.
- **UC-18 Quản lý lộ trình không làm ở admin-web** (quyết định nhóm 22/12/2026, GAP-124): Topic, Lesson, từ vựng và bảng ánh xạ khảo sát được nạp bằng seed phía backend, không có bước phát hành. Không có route `/roadmap*` (đường dẫn cũ ra 404 chung). Nhật ký vẫn giữ nhãn `topic.publish`, `roadmap.import_save` (enum hợp đồng, backend có thể trả). SRS do nhóm cập nhật sau; agent không sửa SRS.
- Ranh giới được kiểm tự động bằng `frontend/.dependency-cruiser.cjs` (luật `admin-*` và ba luật chung). Không nới lỏng luật để code qua được.

## Phiên đăng nhập và xác thực (UC-15, SEC-3, SEC-5)

- Token lưu ở `localStorage` (khóa `pela.admin.session`, `core/infrastructure/storage/localStorageTokenStore.ts`), đọc lại mỗi lần để mọi tab dùng chung. **Rủi ro đã biết**: có XSS thì script đọc được token (backend dùng Bearer, không có cookie httpOnly). Giảm thiểu: không nhúng script bên thứ ba, CSP chặt ở bản triển khai, không lưu dữ liệu khác trong storage, `/admin/me` đọc role và trạng thái từ DB nên token bị đánh cắp vẫn bị chặn khi tài khoản bị đình chỉ.
- Phiên **luôn giữ** tới khi đăng xuất hoặc refresh token hết hạn. Không có "Ghi nhớ đăng nhập" (SRS UC-15 không có; Figma có thì bỏ).
- Làm mới token: `createAuthMiddleware` + `createRefreshCoordinator` (`@pela/api-contract`, một lần mỗi tab) cộng khóa Web Locks (`pela-admin-refresh`) giữa các tab: tab vào sau đọc lại storage và dùng refresh token mới thay vì gọi `/auth/refresh` lần hai (refresh token xoay vòng, gọi hai lần sẽ làm hỏng phiên).
- `RoleGuard` bọc nhóm route của `AdminLayout`; `GuestGuard` bọc `/login`. Chưa đăng nhập → `/login?redirect=<đường dẫn>` (chỉ nhận đường dẫn nội bộ, xem `safeRedirect`). Không phải Admin đang hoạt động → xóa phiên, `/403`. 401 giữa phiên (refresh cũng hỏng) → `/login` kèm "Phiên đăng nhập đã hết hạn"; 403 `ACCOUNT_SUSPENDED` / `ACCOUNT_PENDING_DELETION` → xóa phiên, `/login` kèm "Tài khoản không hoạt động"; 403 `ADMIN_REQUIRED` → `/403`.
- Đăng xuất: gọi `/auth/logout`, dù lỗi vẫn xóa token và cache QueryClient; tab khác thoát theo sự kiện `storage`. Không để dữ liệu của phiên cũ trong cache.
- Đếm lùi tạm khóa dùng độ lệch giờ server (header `Date`, `serverClock`); khác origin cần backend khai `Access-Control-Expose-Headers: Date, Retry-After` (API-29 trong `docs/api-requests.md`).
- Tài khoản mẫu cho dữ liệu mock nằm ở `@pela/fixtures/mock/admin-auth.json`, liệt kê ở `/dev`.

## Bảng dữ liệu dùng chung (`core/ui/data-table`)

- Dùng `DataTable` + `DataTableToolbar` + `useTableUrlState` + `useRowSelection` cho mọi danh sách. Bảng **chỉ hiển thị**: lọc, sắp xếp, phân trang làm ở server (`@tanstack/react-table` chỉ dựng cột/dòng). Mẫu đầy đủ: `app/pages/DevTablePage.tsx` (`/dev/table`).
- **Trạng thái nằm trên URL** (`q`, bộ lọc, `sort=trường:asc|desc`, `page`, `pageSize`, `from`/`to` dạng yyyy-mm-dd). Mặc định (trang 1, cỡ 20, sort mặc định) không ghi lên URL; giá trị sai bị bỏ. Schema của trang (`TableUrlSchema`) phải là hằng số ngoài component. Đổi bộ lọc, trang, sắp xếp, cỡ trang → đẩy lịch sử (Back quay lại); gõ tìm kiếm (debounce 300 ms) và clamp trang → `replace`. Đổi bộ lọc, ô tìm, sắp xếp, cỡ trang → về trang 1. `q` được trim; rỗng thì bỏ và không tính là bộ lọc.
- Sắp xếp: tăng → giảm → quay về `defaultSort` của trang (không phải "không thứ tự"). Chỉ cột `sortable` mới sắp xếp được; `id` cột là tên trường gửi server.
- **Trường sắp xếp theo hợp đồng** (`core/application/sortContract.ts`): danh sách `sortable` của mỗi bảng rút từ enum `sort` trong `schema.d.ts` (`SortFieldOf`, `sortFields` báo lỗi biên dịch khi thiếu/thừa trường). Openapi chỉ ghi trường trong mô tả (`/admin/users`, API-78) thì khai một lần ở `application/types.ts` kèm trích mô tả. Endpoint không có `sort` thì không cột nào `sortable` (trừ bảng tự sắp xếp ở client như Danh bạ Admin). Use case bỏ `sort` ngoài danh sách (`sanitizeSort`, link cũ) trước khi gọi repository; server giả trả 422 `VALIDATION_FAILED` `[{field: 'sort'}]` với trường lạ và giữ danh sách riêng (không dùng hằng của app) để test bắt được lệch.
- Trạng thái dữ liệu (trang truyền `status`): `loading` → skeleton; `error` (truy vấn của URL hiện tại lỗi) → `ErrorState` "Thử lại", **không hiện dữ liệu trang trước**; `ready` + 0 dòng → "chưa có dữ liệu" hoặc, khi có bộ lọc, "không có kết quả" + "Xóa bộ lọc". `keepPreviousData` chỉ dùng khi đang tải (`isFetching && isPlaceholderData` → làm mờ nhẹ, không nháy skeleton). Trang vượt trang cuối (dữ liệu đổi) tự về trang cuối bằng `replace`; tổng và trang cuối luôn tính từ cùng một `total` của server.
- Khoảng ngày: hai `<input type="date">`; `from` ≤ `to`, không chọn ngày tương lai (theo giờ Việt Nam). Khoảng sai chỉ báo lỗi dưới ô, **không ghi lên URL và không gọi API**; bảng giữ kết quả của bộ lọc hợp lệ gần nhất (không hiện "không có kết quả"). Khoảng sai có sẵn trên URL bị bỏ như giá trị sai khác. Gửi server bằng `toApiDateRange(from, to)` (`core/format`): `from` = 00:00 +07:00; `to` = 00:00 +07:00 của ngày hôm sau (loại trừ), để bao trọn ngày cuối.
- Tìm không phân biệt dấu (UC-30): `normalizeVi` (`core/format`) ở phía server giả lập/mock; server thật lo phần của mình.
- **Chọn nhiều**: `useRowSelection(rowIds, resetKey)`; `resetKey` gồm trang, cỡ trang, `q`, bộ lọc, sắp xếp → đổi là bỏ chọn. Sau mỗi lần có rows mới chỉ giữ id còn trong rows. "Chọn tất cả" chỉ chọn các dòng đang hiển thị. aria-label: checkbox đầu "Chọn tất cả trên trang này", checkbox dòng "Chọn {tên}", nút menu "Thao tác cho {tên}" (trang truyền `getRowLabel`).
- **Thao tác hàng loạt** (vd. Đình chỉ nhiều tài khoản): kết quả có thể thành công một phần. Toast báo đủ số thành công và số bỏ qua ("Đã đình chỉ {n} tài khoản. Bỏ qua {m} tài khoản đã bị đình chỉ."); sau đó tải lại bảng (`invalidateQueries`) và bỏ chọn (`selection.clear()`). Không đóng thanh hành động khi lỗi toàn bộ: giữ lựa chọn để thử lại.
- Dòng: `onRowOpen` mở chi tiết bằng bấm hoặc Enter/Space; checkbox, nút, liên kết và menu `RowActions` trong dòng không kích hoạt mở. Chữ dài dùng `truncate` + `titleText` (cột cần `width`).
- Bố cục 1366×768 (UI-4): đặt bảng ngay dưới `PageHeader` (cha `main` là `flex-col`, bảng chiếm phần còn lại); thanh lọc và chân trang cố định, thân bảng cuộn trong vùng của nó, tiêu đề cột dính khi cuộn dọc, cột checkbox, cột nhận diện (cột đầu, khai báo `pinned: 'left'`) và cột thao tác dính hai bên khi cuộn ngang, có bóng ở mép tiếp giáp chỉ khi bảng đang cuộn ngang. Dòng cao khoảng 52px; vùng bấm checkbox và nút menu ≥ 40px. Không để cả trang cuộn ngang.

## Tài khoản người học (UC-16, BR-33; P8 đợt 3)

- **Hợp đồng**: `/admin/users` theo openapi (PR #45): dòng lồng `{user: AdminUserRow, lessonsCompleted}`, lọc `from`/`to` dạng yyyy-mm-dd theo giờ Việt Nam tính cả hai đầu (C15), cỡ trang `limit` (C1), đình chỉ vĩnh viễn gửi `permanent: true`. Kiểu DTO ở `features/learners/infrastructure/learnersDtos.ts` (không còn trường tạm). `deletionGraceDays` (API-73) và `activity[].title`, `lessonOrder`, `passed` (API-76, PR #48) không bắt buộc: vắng thì hộp Xóa dùng câu không có số ngày, hoạt động chỉ ghi nhãn theo nguồn. Nguồn gồm Bài học, Daily Challenge, Weekly Challenge, Writing, Bài nghe, Final Test (Đạt / Chưa đạt thay cho sao); nguồn lạ hiện nhãn chung "Hoạt động học". Mock = server giả (`mockLearnersServer.ts`) dưới `ApiLearnersRepository` thật; dữ liệu `@pela/fixtures/mock/learners-admin.json`: 8 học viên seed của Văn (Khoa Demo đang bị đình chỉ 7 ngày) cộng 40 dòng **mẫu cố định** do FE tạo (không random, ghi rõ trong file), và một id Admin.
- **Trạng thái hiển thị đúng `status` server trả** (UC-16 A2): không suy từ `suspendedUntil`. Đang hoạt động / Đang bị đình chỉ kèm "Đến dd/mm/yyyy" hoặc "Vĩnh viễn" / Chờ xóa kèm "Xóa vĩnh viễn ngày dd/mm/yyyy".
- **Luật thao tác theo trạng thái** ở một chỗ `application/learnerActions.ts` (dùng cho menu dòng, thanh hàng loạt và use case): Đình chỉ chỉ cho tài khoản đang hoạt động (không rút ngắn đình chỉ vĩnh viễn); Gỡ đình chỉ chỉ cho tài khoản đang bị đình chỉ; Xóa cho hoạt động và đang bị đình chỉ; **Chờ xóa chỉ xem** (không menu, không nút). Hàng loạt chỉ có Đình chỉ và Gỡ đình chỉ, nút bật khi có ít nhất một dòng hợp lệ; use case chỉ gửi id hợp lệ, `skipped` = số chọn − số server xử lý (gồm cả dòng server bỏ qua thêm); toast "Đã đình chỉ {n} tài khoản. Bỏ qua {m} …". Lỗi giữ hộp và lựa chọn.
- **Hộp Đình chỉ dùng chung** ở `core/ui/suspend-dialog.tsx` (thuần giao diện: `count`, `defaultReason`, `note`, `error`, `onSubmit`; form dựng lại mỗi lần mở); đợt Report dùng lại, không import từ feature learners. Kiểm hợp lệ ở `core/ui/lib/suspension.ts` (lý do bắt buộc ≤ 255 ký tự, "Số ngày khác" là số nguyên ≥ 1).
- **Kỳ nhanh Ngày/Tuần/Tháng/Năm** chỉ đặt khoảng ngày (`periodRange` ở `core/format`: hôm nay, 7, 30, 365 ngày tính lùi, giờ Việt Nam); `useTableUrlState` thêm `period` (schema `period: true`) và bỏ kỳ khi khoảng ngày không còn khớp; server không có tham số kỳ.
- **Xóa** (từng tài khoản): hộp nêu hệ quả BR-33 với số ngày từ `deletionGraceDays` của server, ô "Nhập email {email} để xác nhận" (bỏ khoảng trắng hai đầu, không phân biệt hoa thường, chỉ kiểm ở client), nút khóa tới khi khớp.
- **UC-16 E1**: xem id của Admin và id không tồn tại cho cùng một lỗi 404 `USER_NOT_FOUND` (trang chi tiết "Không tìm thấy tài khoản", không lộ là Admin); đình chỉ, gỡ, xóa tài khoản Admin bị 403 `TARGET_IS_ADMIN`. Gửi một id thì server báo lỗi rõ (`ACCOUNT_ALREADY_SUSPENDED`, `ACCOUNT_PENDING_DELETION`, `NOT_SUSPENDED`); nhiều id thì trả `{succeeded, skipped[{userId, reason}]}` và toast đếm theo lý do (`countSkips`, `learners.skip.*`).
- Kịch bản `?mockScenario=empty|error|forbidden` (lần tải trang, chỉ bản mock) cũng áp cho server giả Tài khoản và Report.
- Test luồng: `app/learnersList.flow.test.tsx`, `learnersDetail.flow.test.tsx`, `learnersActions.flow.test.tsx`, `learnersDelete.flow.test.tsx` (dùng `createMockLearners`; giả đồng hồ bằng `vi.useFakeTimers({ toFake: ['Date'] })`).

## Báo lỗi và Report (UC-29, UC-31; P8 đợt 4)

- **Hợp đồng**: `/admin/reports` và `/admin/app-reports` theo openapi (PR #45): người bị report là `reported` (domain gọi `target`), ban gửi `{days}` hoặc `{permanent: true}` và nhận `ReportBanResult`, bỏ qua hàng loạt `POST /admin/reports/ignore-batch` (API-33) có ở cả chế độ API. Lọc `from`/`to` yyyy-mm-dd tính cả hai đầu, `limit`, luôn gửi `include=counts`; báo lỗi ứng dụng không có tham số sắp xếp nên bảng luôn mới nhất trước. Kiểu DTO ở `reportsDtos.ts` (không còn trường tạm). `ReportParty.suspendedUntil` (API-74, PR #48) không bắt buộc: vắng thì dòng bảng ghi "Đang bị đình chỉ", drawer lấy ngày hết hạn từ `GET /admin/users/{userId}` (`needsTargetLookup`, `targetAccount`); server giả thử đường này bằng `omitPending`. 409 `REPORTED_USER_DELETED` (UC-29 E1) tải lại như các xung đột trạng thái khác.
- **Luật thao tác** ở một chỗ `application/reportActions.ts` cho dòng, menu và drawer: Đình chỉ chỉ khi report còn mở **và** người bị report đang hoạt động (đang bị đình chỉ thì hiện "Đang bị đình chỉ đến …" thay nút, chờ xóa thì "Tài khoản đang chờ xóa"); Bỏ qua khi report còn mở; Xem tài khoản khi tài khoản còn tồn tại (đã xóa thì không có liên kết). Không có "Gỡ đình chỉ" ở Report (làm ở trang Tài khoản).
- **Hộp Đình chỉ** dùng lại `core/ui/suspend-dialog.tsx`: lý do điền sẵn từ report (sửa được), dòng "Đóng n report đang mở về người này". 409 vì trạng thái đổi giữa chừng (`isStaleConflict`): đóng hộp, tải lại, toast giải thích; lỗi khác giữ hộp. Lỗi dịch ở `reports.errors.*` qua `reportErrorText.ts`.
- **Mock nối Tài khoản**: `app/reportsWiring.ts` cho mock Report đọc và đình chỉ qua `LearnersUseCases` (`AccountDirectory`), nên đình chỉ ở Report thì trang Tài khoản thấy ngay. Người bị report đã xóa thì report tự đóng (E1).
- **Báo lỗi ứng dụng**: lọc Loại + Nguồn + ngày gửi, không có ô tìm; "Xử lý xong" có ghi chú không bắt buộc ≤ 500 ký tự; Bỏ qua không cần ghi chú; ảnh chụp bị xóa khi đóng (DI-7) nên drawer của báo lỗi đã đóng ghi "Ảnh chụp màn hình (nếu có) đã được xóa…"; `related.type` = `clip` mở trang bài nghe, `question` chưa có trang nên ẩn nút. Nút mở Question Bank chỉ khi `related.kind` có trang (`relatedItemPath`).
- **URL**: `?tab=app`, `?group=closed`, `?report=:id` (mở drawer đẩy lịch sử, đóng thì thay thế); đổi tab hoặc nhóm bỏ bộ lọc và drawer cũ. Drawer là hộp thoại modal: phần phía sau ẩn khỏi cây trợ năng khi mở.
- Test luồng: `app/reportsList`, `reportsDrawer`, `reportsBulk`, `reportsApp` `.flow.test.tsx` (dùng `createMockReports`, giả đồng hồ `vi.useFakeTimers({ toFake: ['Date'] })`).

## Nhật ký, Danh bạ Admin và Hồ sơ của tôi (UC-30, UC-17; A1)

- **Hợp đồng**: cả ba màn dùng endpoint đã có trong openapi (`/admin/activity-log`, `/admin/admins`, `/admin/admins/{id}`, `/admin/me`, `/account/avatar`), nên `auth`, `profile`, `admins`, `activityLog` đều `'api'`; không có `pendingContracts.ts`. Hợp đồng chờ backend: API-69 (lọc theo nhóm hành động) và API-70 (`detail` hình dạng cố định, `targetLabel`) ở `docs/api-requests.md`.
- **Một `fetch` giả cho xác thực và cả ba màn** (`app/mockApi.ts` ghép `features/auth/infrastructure/mock/mockAuthServer.ts` và `features/admins/infrastructure/mock/mockAdminDirectoryServer.ts`; nối ở `app/container.ts`, `app/adminDirectoryWiring.ts`): các `Api*Repository` thật chạy trên đó qua client thật (Bearer, làm mới phiên, chặn 403, đo lệch giờ từ header `Date`). Dữ liệu `@pela/fixtures/mock/admin-directory.json`: Admin chính theo dev seed (`ad000000-…0001`), 4 Admin và 60 dòng nhật ký là **mẫu cố định do FE tạo**. Thử trạng thái bằng `?mockScenario=empty|error|forbidden|noactivity` ở lần tải trang; tên `ERROR500`, `ERROR422` ở Hồ sơ thử lỗi lưu. Test multipart (ảnh) chạy ở môi trường `node` (`app/adminDirectoryMock.test.ts`) vì `FormData` của jsdom không đi qua `Request`.
- **Xác thực ở chế độ mock** (UC-15): `mockAuthServer` mô phỏng `POST /auth/login`, `/auth/refresh`, `/auth/logout` và `GET /admin/me` theo từng tài khoản của `@pela/fixtures/mock/admin-auth.json` (đúng, sai mật khẩu, người học → 403, tạm khóa kèm `lockedUntil`, không hoạt động, mất mạng, 503, 429 kèm `Retry-After`, phiên hết hạn). Không còn `MockAuthRepository`. Test luồng đăng nhập qua form: `app/login.flow.test.tsx`.
- **Bảng ánh xạ `actionType` ↔ nhóm ↔ nhãn** ở `core/application/adminActivity.ts` (có test): 24 `actionType` backend ghi, 9 nhóm theo ADMIN-FLOW-12. Server chỉ lọc **một** `actionType` (API-69), nên bộ lọc Hành động ở chế độ API liệt kê từng loại dưới 9 tiêu đề nhóm; "Cả nhóm …" chỉ có ở mock (`capabilities.actionGroupFilter`). `actionType` chưa biết (backend thêm sau) hiện nguyên chuỗi, không có trong bộ lọc.
- **Hộp Chi tiết** (`toDetailView`): đọc `before`/`after`/`reason` (hoặc `changes[{field,before,after}]` theo đề xuất API-70); không có thì hiện danh sách khóa–giá trị của `detail`. Cột Đối tượng = loại đối tượng + id rút gọn tới khi có `targetLabel`.
- **Ô Admin** ở Nhật ký: combobox (ô nhập `role=combobox` + `<select size>` làm danh sách gợi ý, `aria-activedescendant`) gõ để tìm, không phân biệt dấu (`filterAdminOptions`, dùng `normalizeVi`); `adminId` nằm trên URL (`TableUrlSchema.selects` nhận `RegExp` cho giá trị động).
- **Danh bạ**: không phân trang, tìm `q` ở server, sắp xếp họ tên/ngày tham gia ở client (`sortAdmins`); cột Vai trò cố định "Admin" (một vai trò, UC-17); "Thao tác 30 ngày" = `total` của `GET /admin/activity-log?adminId&from&limit=1`. Hồ sơ mở bằng `?admin=<id>`.
- **Hồ sơ của tôi**: họ tên (zod, ≤ 100) và ảnh; ngày tham gia và tài khoản đăng nhập (username, không thì email) đọc từ `GET /admin/admins/{id của mình}`. Giới hạn ảnh **không viết cứng**: hiện theo lỗi server (`AVATAR_TOO_LARGE` kèm `details.maxBytes`, `AVATAR_UNSUPPORTED_TYPE`). Lưu xong cập nhật Topbar (`useSession.patchMe`).

## Dashboard và Đánh giá app (UC-20; A2)

- **Hợp đồng**: `GET /admin/dashboard?range=week|month|year` và `GET /admin/app-ratings?range&stars&page&limit` theo openapi (PR #45 đã thêm `previous` API-71, `stars`, `range=week`, `reviewer` API-72); kiểu DTO ở `features/dashboard/infrastructure/dashboardDtos.ts`, không còn `pendingContracts.ts`. `previous` và `reviewer` là trường tùy chọn: vắng thì ẩn viên %, đường kỳ trước, cụm "so với …" (`noprevious`) và cột Học viên (`hasReviewerField`, `noreviewer`).
- **Biểu đồ cấp độ** là ảnh chụp người học đang hoạt động theo cấp tại thời điểm xem (openapi), một nhóm cột, không đổi theo kỳ (GAP-119); nhãn "A1 · Tập sự". "Thao tác gần đây" dẫn `/activity-log?highlight=<logId>`.
- **Biểu đồ tự vẽ SVG** ở `core/ui/charts` (`LineChart`, `BarChart`), không dùng thư viện: co giãn theo khung (`useElementWidth`, ResizeObserver), màu từ token, rê chuột hoặc Tab vào thanh trượt ẩn (`input type=range`, mũi tên/Home/End, `aria-valuetext`) để xem tooltip, bảng số liệu ẩn cho trình đọc màn hình. Chuỗi toàn 0 thì trang hiện trạng thái rỗng thay cho trục trống. Bộ chọn kỳ dùng chung: `core/ui/period-tabs.tsx`.
- **Tô sáng ở Nhật ký** (`?highlight=<logId>`, Figma 1002:88599): bỏ bộ lọc và về trang 1, tô dòng (`DataTable.highlightedRowId`: nền blue-50, `aria-current`, cuộn tới dòng theo `prefers-reduced-motion`), tự tắt sau 4 giây (Figma AFTER_DELAY 4 s, nhạt dần 300 ms) và bỏ tham số bằng `replace`; không thấy dòng thì thông báo "Không tìm thấy thao tác trong trang hiện tại…" đóng được.
- **Đổi kỳ, đổi trang** (`application/periodView.ts`, có test): nhãn khoảng ngày, "so với …", trục và tooltip theo kỳ của dữ liệu đang hiện (`DashboardData.range`, `RatingsPage.range`), không theo kỳ vừa chọn. Trong lúc tải kỳ mới: giữ số liệu cũ, làm mờ, nút kỳ mới báo đang tải (`PeriodTabs.pendingValue`). Lần tải sau lỗi thì giữ kết quả thành công gần nhất (`core/hooks/useLastSuccess.ts`): lỗi khi đổi kỳ chỉ báo ở khung biểu đồ; ở Đánh giá app, lỗi khi đổi trang hoặc lọc chỉ báo ở khung bảng; thẻ tổng hợp và bộ chọn kỳ vẫn dùng được.
- **Mock**: `features/dashboard/infrastructure/mock/mockDashboardServer.ts`, ghép vào `app/mockApi.ts`. Người học lấy từ CÙNG kho với trang Tài khoản người học (`learnerStore`, 48 = 8 seed + 40 mẫu FE) và thao tác gần đây từ nhật ký giả, nên các màn khớp nhau. Đánh giá: `@pela/fixtures/mock/app-ratings.json` (5 seed + 40 mẫu cố định của FE; bình luận chỉ ở 1–3 sao). Kịch bản `?mockScenario=empty|error|forbidden|authsync|noprevious|noreviewer|error-after-first` (`noprevious`, `noreviewer`: server không trả trường tùy chọn; `error-after-first` cho lần gọi thứ hai tới mỗi endpoint trả 500). Test luồng: `app/dashboard.flow.test.tsx`, server giả: `app/dashboardMock.test.ts`.

## Nguồn dữ liệu và quy tắc mock (toàn P8)

- **Hợp đồng API**: endpoint có trong `docs/api/openapi.yaml` thì theo openapi (kiểu sinh bằng `pnpm gen:api`). Endpoint chỉ có trong Bảng 6.13 của `docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md` thì theo đường dẫn đó và mẫu ở Phụ lục B, tên trường camelCase theo openapi; kiểu DTO tạm khai báo trong **một file duy nhất** `pendingContracts.ts` của feature (chú thích nguồn Bảng 6.13 / B.x); khi openapi có thì xóa file này và đổi import. Chức năng SRS cần mà tài liệu không có endpoint: dựng đầy đủ, chạy mock, **ẩn khi chạy API thật**, ghi một dòng vào `docs/api-requests.md`. Các giả định đang dùng nằm ở mục "Giả định đang dùng" của file đó.
- **Mock = server giả, không phải dữ liệu viết sẵn**: mock mô phỏng đúng endpoint bằng một `fetch` giả (mã trạng thái 202/409/422/429…, body lỗi `{"error":{code,message,details}}`) và `ApiRepository` thật chạy trên đó, nên mọi DTO đi qua **cùng hàm chuyển DTO → domain** với chế độ API (`createMockListening` là mẫu). Mock trả DTO đúng kiểu openapi (`components['schemas'][…]`, dùng `satisfies`); phân trang, lọc, sắp xếp theo tham số query của openapi. Chỗ mô phỏng endpoint chưa có trong openapi đánh dấu ở một nơi (`MOCK_PENDING_ENDPOINTS`).
- **Dữ liệu mẫu** ở `@pela/fixtures` theo dev seed của Văn (`db/seed/R__dev_seed*.sql`): Topic A1/A2/B1, 2 bài nghe seed chưa có audio (`pending://`, `voice_config` rỗng), tài khoản người học mẫu; Listening còn lại từ `docs/content/listening/PELA-Listening-Import.csv` (bản chép trong fixtures kèm test chặn lệch). Không có chuỗi dữ liệu tiếng Việt trong `src` (test `noHardcodedText` chặn, kể cả file dữ liệu test: dùng chữ không dấu hoặc để trong fixtures).
- **Test hợp đồng**: mỗi fixture JSON parse được bằng kiểu openapi và đi qua mapper không lỗi; test chặn lệch CSV mẫu; test luồng dùng mock nối hạ tầng vào giao diện đặt ở `src/app/*.flow.test.tsx` (presentation không import infrastructure).
- **Quy tắc đặt `dataSources` (thống nhất)**: màn nào có endpoint trong `docs/api/openapi.yaml` **hoặc** trong Bảng 6.13 / Phụ lục B của tài liệu kiến trúc thì được đặt `'api'` (gọi đúng đường dẫn thiết kế, DTO tạm ở `pendingContracts.ts`; có `VITE_API_BASE_URL` thì chạy API thật). Chỉ thao tác **không có trong thiết kế** (API-33 bỏ qua Report hàng loạt, nhập thủ công…) mới chạy mock và **ẩn ở chế độ API**. `learners` và `reports` đặt `'api'` theo quy tắc này. Màn Writing của nhánh đợt 2 đổi theo sau khi PR đó merge.
- **Độ trễ của server giả**: `latencyMs` (và `ttsMs` của Listening) mặc định 0; chỉ `container.ts` đặt giá trị để thấy trạng thái đang tải khi chạy dev. Test không đặt độ trễ, và không tăng `testTimeout` để che test chậm: tìm nguyên nhân.
- **Không trộn mock với API thật trong một luồng.** `listeningImport`, `listeningCatalog`, `writingImport`, `writingCatalog` đều `api` và theo openapi (PR #45): danh sách `GET /admin/question-bank`, giọng / topic / giới hạn `GET /admin/listening/options` (API-30), dải job `GET /admin/imports?kind=…&status=a,b` (API-31, mảng `explode: false`), tải tệp `POST /admin/uploads` (`{purpose: writing_file, filename, contentType, bytes}` → `path`). Từ PR #48 (API-77) chế độ API bật cả lọc loại bài, sắp xếp, thời lượng, trạng thái audio và đổi thứ tự (`orderIndex`); chỉ `clipReprocess` (kiểm lại một bài, không có trong thiết kế) vẫn tắt. Xử lý lại cả job và hủy chỉ trả trạng thái rút gọn nên repository đọc lại job. Trường sắp xếp ở `application/listSort.ts`, rút từ enum `sort` chung của openapi: Writing và Listening là hai tập con; repository gửi bằng `toSortParam` (kiểm, không ép kiểu), trường của kỹ năng kia không gửi. Server giả trả 422 với trường của kỹ năng kia, trường lạ, hoặc `taskType` khi skill=listening.

## Nhập Listening (UC-19, BR-37, AS-16, DE-5)

- Chữ trên giao diện là "bài nghe" (không viết "clip"). Không có Độ khó (DE-5); không có "Nhập thủ công" ở Listening (job lỗi do CSV sai thì sửa file và tải lại).
- Luật kiểm tra dùng chung `packages/domain/src/listeningImport.ts` (vector ở `@pela/fixtures/listening-import-cases.json`): client báo ngay, **server là nguồn đúng**; lỗi server gộp vào theo (bài, dòng, cột, mã). Trạng thái audio do server quyết (`audio.current`, `audio.status`), client không tự so dấu vân tay (riêng bài đã lưu: so lời thoại + giọng với bản gốc để biết cần tạo lại; server xác nhận bằng 409 `AUDIO_REGENERATION_REQUIRED`).
- Sửa xem trước **tự lưu** (`PATCH …/preview`, debounce 800 ms, tuần tự); xóa bài = gửi danh sách không còn bài đó. Trạng thái audio từng bài do server trả (`audioStatus`: `missing` / `ready` / `out_of_date`, API-39); dấu vân tay gồm lời thoại, giọng và cấp (AS-16, PR #45) nên job cũ có thể báo `out_of_date` hàng loạt: bản xem trước hiện hướng dẫn "Vui lòng bấm Tạo audio ở từng bài trước khi lưu". "Đang tạo" và lỗi tạo audio là trạng thái cục bộ của client. Tải lại trang thì lấy trạng thái thật từ GET job, không tự gọi lại. Bài có audio khớp nhưng thiếu `audioUrl` vẫn là "Đã có audio" và lưu được (trình phát tắt kèm ghi chú). `UnsavedChangesGuard` (router blocker + `beforeunload`) hỏi "Thay đổi chưa lưu sẽ mất." khi có thay đổi chưa đồng bộ.
- Bài đã lưu chưa có audio (`audio_url` dạng `pending://` hoặc rỗng, `voice_config` rỗng): danh sách hiện Badge "Chưa có audio"; trang sửa bắt buộc chọn giọng từng người nói rồi Tạo audio mới lưu được; **không đưa `pending://` vào `<audio>`** (mapper `isPlayableAudioUrl`). Topic và level của bài đã lưu chỉ xem (PATCH chưa nhận, API-40).
- Kéo thả thứ tự (`order_index`) chỉ bật khi đủ bốn điều kiện: 1 topic + 1 level, trạng thái Đang dùng, không có từ khóa tìm kiếm, tổng ≤ 50; thiếu điều kiện nào hiện đúng câu gợi ý (`reorderMode`), không tắt im lặng. Luôn có nút Lên/Xuống cho bàn phím; lưu ngay, lỗi thì trả thứ tự cũ.
- Thao tác thay đổi dữ liệu: nút đang xử lý (`LoadingButton`), phá hủy có `ConfirmDialog`, xong thì toast và `invalidateQueries` (danh sách, chi tiết, job).

## Nhập Writing (UC-19, BR-14, BR-25, BR-34, BR-35)

- Luồng: tải tệp `.doc/.docx/.txt/.pdf` lên bằng signed URL (`FileUploader`, port ở `core/application`; bản thật `core/infrastructure/http/signedUpload.ts`) → job nền → xem trước thẻ đề → "Lưu vào kho". Sửa thẻ **tự lưu** như Listening (`useJobDraft`); xóa thẻ = gửi danh sách không còn thẻ đó; "Xử lý lại" một thẻ chỉ kiểm lại đề trùng và giữ nội dung đã sửa nên chạy ngay, không hỏi, rồi đưa job mới vào cache để cảnh báo cả job (chưa kiểm trùng, trùng trong tệp) cập nhật (cờ `edited` do server tính).
- Trường của đề: nội dung, ghi chú chấm, topic (danh sách đóng 7 topic, API mode chỉ xem), level, loại bài (`paragraph|email|essay`, bắt buộc), khoảng từ 20 ≤ min ≤ max ≤ 300. Luật dùng chung ở `packages/domain/src/writingImport.ts` (vector `@pela/fixtures/writing-import-cases.json`); client báo ngay, **server là nguồn đúng**. Không kiểm độ dài nội dung/ghi chú ở client. Không có Độ khó (DE-5).
- Đề trùng chỉ **cảnh báo** (đề gần nhất + "và {n} đề khác"), không chặn lưu, client không tự đặt ngưỡng. Lưu lỗi `EMBEDFAIL`/`EMBEDDING_UNAVAILABLE` (503) giữ nguyên bản xem trước để thử lại. Thanh lưu tắt thì phải hiện lý do (`SaveBar`, `writingSaveReadiness`).
- Danh sách: cột trạng thái (`active|retired`, nhãn giống Listening), lọc topic/level/loại bài/trạng thái, tìm theo nội dung, phân trang ở server, URL giữ `tab=writing` cùng bộ lọc.
- **Ngừng sử dụng** (BR-25): `WritingRetireDialog` dùng ở trang sửa và hàng danh sách; hộp xác nhận phải nói rõ các đề AI đã sinh từ đề này (cache Writing AI) sẽ hết hạn. Đề đã ngừng chỉ xem.
- "Nhập thủ công" (`POST /admin/question-bank`, API-37) có ở cả chế độ API. Sửa đề đã lưu: `PATCH` chỉ nhận nội dung, ghi chú chấm (`rubricHint`) và khoảng số từ nên loại bài, topic, level chỉ xem (`classifyReadOnly`); min ≥ max là lỗi (PR #45). Cảnh báo không chặn lưu ở `application/writingWarnings.ts`: trùng trong tệp (`DUPLICATE_IN_FILE`, theo thẻ) và cảnh báo cả tệp (`DUPLICATE_CHECK_UNAVAILABLE`, `TOO_MANY_PROMPTS`, `PROMPT_TEXT_EMPTY`). 409 `IMPORT_PREVIEW_CHANGED` (lưu hoặc tự lưu khi bản xem trước vừa bị sửa ở nơi khác) khóa các thẻ và có nút Tải lại: đọc lại job rồi thay toàn bộ thẻ (`useJobDraft.reset`), không lần gửi nào mang bản nháp cũ; 409 `IMPORT_SOURCE_DELETED` gợi ý tải tệp lên lại. Mốc thử ở server giả: tên tệp chứa `previewchanged`, `sourcedeleted`, `dupcheckfail` (xử lý lại từng thẻ để kiểm), `extractblocked`, `noprompts`, `unsupportedfile`, `aiquota`, `ailimited`. Câu cho từng mã lỗi job và job chờ AI ở `application/writingJobNotice.ts`. Nhập thủ công trùng đề có sẵn: lưu xong ở lại trang, báo trùng kèm liên kết. Tải tệp: trình duyệt không biết loại thì suy `contentType` từ đuôi (`uploadContentType`).
- Mock là server giả chạy dưới `fetch` (`infrastructure/mock/mockWriting*.ts`); marker tên tệp `extractfail`/`embedfail` và chữ `EMBEDFAIL` chỉ để thử lỗi, không được lọt vào bản build thật (kiểm bằng grep `dist`).

## Quy tắc UI

- Figma là nguồn chuẩn cho hình thức (UI-1); `docs/srs/SRS_1.md` (SRS v4.3) là nguồn chuẩn cho nghiệp vụ.
- Trước khi dựng trang: lấy design context và ảnh chụp của node qua Figma MCP. Không đoán khoảng cách, màu hay nội dung chữ.
- Code Figma MCP trả về chỉ để tham khảo: chuyển sang stack, token và component của dự án, không dán nguyên.
- Ưu tiên desktop: dùng tốt ở 1366x768 trở lên (UI-4). Không cần responsive cho mobile ở R1.0. Bảng dài thì cuộn trong vùng nội dung, không cuộn ngang cả trang.
- Chỉ dùng theme token (`src/core/ui`, dạng CSS variable). Không mã hex, cỡ chữ hay số cứng trong trang.
- Dùng lại component trong `src/core/ui`; mở rộng component có sẵn thay vì tạo bản trùng.
- Mọi trang có đủ trạng thái loading, empty, error và mất kết nối.
- Form: react-hook-form + zod, báo lỗi ngay dưới trường (UI-2).
- Thao tác được bằng bàn phím (focus thấy rõ); phần tử tương tác có nhãn (`aria-label` hoặc label gắn với input) và role đúng. Mọi `aria-label` lấy từ `vi.json`.
- Mỗi trang đặt `document.title` theo mẫu "{Tiêu đề trang} · PELA Admin" (`AdminLayout` làm từ `handle` của route), đổi route thì focus về `h1` của `PageHeader`; đầu trang có liên kết "Bỏ qua tới nội dung chính".
- Hộp xác nhận mọi thao tác phá hủy dùng `ConfirmDialog` (nút phá hủy màu coral; khi đang xử lý khóa cả hai nút, chặn Esc và bấm ra ngoài).
- Trang demo component ở `/dev` (chỉ có khi chạy dev, nạp lazy; bản build thật không chứa mã và chữ của trang này).
- QueryClient mặc định: không retry lỗi 4xx; retry tối đa 1 lần với lỗi mạng hoặc 5xx; tắt `refetchOnWindowFocus`.
- Mọi chuỗi hiển thị qua i18next, nằm trong `core/infrastructure/i18n/locales/vi.json` (trang demo `/dev` có `dev.vi.json`). R1.0 chỉ cần tiếng Việt. Không viết chuỗi cứng trong JSX (test `noHardcodedText.test.ts` chặn).
- Trang chỉ gọi use case / interface repository; dữ liệu lấy từ mock repository cho đến khi có API thật.
- UI không tự tính Sao, streak hay quy tắc tiến độ (BR-23). Giá trị có thể chỉnh (MNT-3) không hard-code.
- Hỏi trước khi thêm bất kỳ dependency nào (bảng TanStack Table, biểu đồ…).
- Số liệu trên Figma chỉ là placeholder.

## Giọng văn và chính tả (chữ tiếng Việt trong giao diện)

- Giọng thông báo của ứng dụng: trung tính, không văn nói (bỏ "mình", "nha", "nhé", "!"), không emoji. Báo lỗi theo dạng "điều đã xảy ra + Vui lòng …", ví dụ "Không thể tải dữ liệu. Vui lòng thử lại."; đề nghị dạng "Vui lòng …".
- Dấu thanh **kiểu cũ**: với vần mở oa, oe, uy, dấu đặt trên nguyên âm đầu. Dùng: xóa, khóa, hòa, tọa · khỏe, lòe · hủy, thủy, lũy. Không dùng: xoá, khoá, hoà, toạ · khoẻ, loè · huỷ, thuỷ, luỹ. (Vần có âm cuối như "hoàn", "khoản", "thoát" giữ nguyên; "qu" là phụ âm nên "quý", "quà" giữ nguyên.) Test `viSpelling.test.ts` quét `vi.json` và `dev.vi.json`.
- Thuật ngữ đã chốt: **Đình chỉ / Gỡ đình chỉ** cho tài khoản và Report (trạng thái "Đang hoạt động" / "Đang bị đình chỉ"; "Tạm khóa" chỉ cho khóa đăng nhập do nhập sai), **Phát hành** ("Bản nháp" / "Đã phát hành"; ở admin-web chỉ còn trong nhãn Nhật ký vì UC-18 không làm), **Ngừng sử dụng** không có kích hoạt lại ở R1.0. Chi tiết: [`docs/ui/admin-flow-review.md`](../../../docs/ui/admin-flow-review.md).
- Nhãn trên Figma ghi kiểu mới hoặc tiếng Anh: theo quy tắc này và ghi vào `docs/ui/design-gaps.md`; Figma do nhóm tự cập nhật.

## Thiếu sót thiết kế

Đối chiếu mỗi trang với UC (luồng chính, luồng phụ, ngoại lệ) và BR trong SRS.

- Ghi từng chỗ thiếu vào [`docs/ui/design-gaps.md`](../../../docs/ui/design-gaps.md).
- **Thiếu nhỏ** (trạng thái lỗi/rỗng/khoá, thông báo, hộp xác nhận): dựng bằng component sẵn có, đánh dấu "cần duyệt".
- **Thiếu lớn** (trang mới, đổi luồng, thêm/bớt trường, hành vi khác SRS): dừng lại và hỏi người dùng.
- Figma trái SRS: làm theo SRS và báo lại. Không bao giờ sửa SRS.
