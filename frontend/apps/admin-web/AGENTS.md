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

Biến môi trường (xem `.env.example`, không đặt bí mật): `VITE_DATA_SOURCE=mock` ép mọi màn dùng mock (kể cả phiên Admin giả ở `@pela/fixtures`, bản build thật không chứa); `VITE_API_BASE_URL` là URL backend (tự thêm `/v1`), chưa đặt thì chạy mock.

## Cấu trúc

- Stack: React + Vite + TypeScript, react-router, TanStack Query, Zustand, react-hook-form + zod, Tailwind CSS v4 (token trong `core/ui/theme/index.css`), component kiểu shadcn/ui (mã chép vào `core/ui`, dùng `radix-ui`), icon `@phosphor-icons/react`, i18next (chỉ tiếng Việt).
- `src/app/`: khởi động app, router, provider, layout. Composition root duy nhất: `src/app/container.ts`. Chỉ nơi này khởi tạo infrastructure và chọn mock hay repository thật.
- `src/core/ui/`: theme token và component dùng chung. `src/core/infrastructure/`: hạ tầng chung (HTTP client, auth, i18n).
- Mỗi feature theo màn hình nghiệp vụ: `src/features/{auth, profile, dashboard (gồm Ratings), learners, admins, roadmap, question-bank, reports, activity-log}/`. Một feature không import feature khác (luật `admin-features-no-cross-feature`): phần dùng chung giữa các feature (ví dụ nhật ký gần đây ở Dashboard và Danh bạ Admin) đặt ở `core` hoặc nối qua `app`.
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
- **Sidebar** cố định 7 mục theo SRS (Admin.Navigation.Sidebar): Trang chủ, Tài khoản người học, Danh bạ Admin, Lộ trình, Question Bank, Report, Nhật ký hoạt động; "Hồ sơ của tôi" mở từ avatar. Bản PDF ghi 6 mục là bản cũ.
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
- Trạng thái dữ liệu (trang truyền `status`): `loading` → skeleton; `error` (truy vấn của URL hiện tại lỗi) → `ErrorState` "Thử lại", **không hiện dữ liệu trang trước**; `ready` + 0 dòng → "chưa có dữ liệu" hoặc, khi có bộ lọc, "không có kết quả" + "Xóa bộ lọc". `keepPreviousData` chỉ dùng khi đang tải (`isFetching && isPlaceholderData` → làm mờ nhẹ, không nháy skeleton). Trang vượt trang cuối (dữ liệu đổi) tự về trang cuối bằng `replace`; tổng và trang cuối luôn tính từ cùng một `total` của server.
- Khoảng ngày: hai `<input type="date">`; `from` ≤ `to`, không chọn ngày tương lai (theo giờ Việt Nam). Khoảng sai chỉ báo lỗi dưới ô, **không ghi lên URL và không gọi API**; bảng giữ kết quả của bộ lọc hợp lệ gần nhất (không hiện "không có kết quả"). Khoảng sai có sẵn trên URL bị bỏ như giá trị sai khác. Gửi server bằng `toApiDateRange(from, to)` (`core/format`): `from` = 00:00 +07:00; `to` = 00:00 +07:00 của ngày hôm sau (loại trừ), để bao trọn ngày cuối.
- Tìm không phân biệt dấu (UC-30): `normalizeVi` (`core/format`) ở phía server giả lập/mock; server thật lo phần của mình.
- **Chọn nhiều**: `useRowSelection(rowIds, resetKey)`; `resetKey` gồm trang, cỡ trang, `q`, bộ lọc, sắp xếp → đổi là bỏ chọn. Sau mỗi lần có rows mới chỉ giữ id còn trong rows. "Chọn tất cả" chỉ chọn các dòng đang hiển thị. aria-label: checkbox đầu "Chọn tất cả trên trang này", checkbox dòng "Chọn {tên}", nút menu "Thao tác cho {tên}" (trang truyền `getRowLabel`).
- **Thao tác hàng loạt** (vd. Đình chỉ nhiều tài khoản): kết quả có thể thành công một phần. Toast báo đủ số thành công và số bỏ qua ("Đã đình chỉ {n} tài khoản. Bỏ qua {m} tài khoản đã bị đình chỉ."); sau đó tải lại bảng (`invalidateQueries`) và bỏ chọn (`selection.clear()`). Không đóng thanh hành động khi lỗi toàn bộ: giữ lựa chọn để thử lại.
- Dòng: `onRowOpen` mở chi tiết bằng bấm hoặc Enter/Space; checkbox, nút, liên kết và menu `RowActions` trong dòng không kích hoạt mở. Chữ dài dùng `truncate` + `titleText` (cột cần `width`).
- Bố cục 1366×768 (UI-4): đặt bảng ngay dưới `PageHeader` (cha `main` là `flex-col`, bảng chiếm phần còn lại); thanh lọc và chân trang cố định, thân bảng cuộn trong vùng của nó, tiêu đề cột dính khi cuộn dọc, cột checkbox, cột nhận diện (cột đầu, khai báo `pinned: 'left'`) và cột thao tác dính hai bên khi cuộn ngang, có bóng ở mép tiếp giáp chỉ khi bảng đang cuộn ngang. Dòng cao khoảng 52px; vùng bấm checkbox và nút menu ≥ 40px. Không để cả trang cuộn ngang.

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
- Thuật ngữ đã chốt: **Đình chỉ / Gỡ đình chỉ** cho tài khoản và Report (trạng thái "Đang hoạt động" / "Đang bị đình chỉ"; "Tạm khóa" chỉ cho khóa đăng nhập do nhập sai), **Phát hành** ("Bản nháp" / "Đã phát hành"), **Ngừng sử dụng** không có kích hoạt lại ở R1.0. Chi tiết: [`docs/ui/admin-flow-review.md`](../../../docs/ui/admin-flow-review.md).
- Nhãn trên Figma ghi kiểu mới hoặc tiếng Anh: theo quy tắc này và ghi vào `docs/ui/design-gaps.md`; Figma do nhóm tự cập nhật.

## Thiếu sót thiết kế

Đối chiếu mỗi trang với UC (luồng chính, luồng phụ, ngoại lệ) và BR trong SRS.

- Ghi từng chỗ thiếu vào [`docs/ui/design-gaps.md`](../../../docs/ui/design-gaps.md).
- **Thiếu nhỏ** (trạng thái lỗi/rỗng/khoá, thông báo, hộp xác nhận): dựng bằng component sẵn có, đánh dấu "cần duyệt".
- **Thiếu lớn** (trang mới, đổi luồng, thêm/bớt trường, hành vi khác SRS): dừng lại và hỏi người dùng.
- Figma trái SRS: làm theo SRS và báo lại. Không bao giờ sửa SRS.
