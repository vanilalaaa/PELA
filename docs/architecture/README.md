# Kiến trúc

Tài liệu đầy đủ: [Thiết kế Clean Architecture](Thiet_Ke_Clean_Architect-SRS4.3.md), theo SRS v4.3.2. Bản Word (`.docx`) giữ ngoài repo; sửa bản này thì cập nhật cả bản Word. Nguồn các hình: [`docs/diagrams/kien-truc/`](../diagrams/kien-truc/).

Tóm tắt nhanh (chi tiết xem tài liệu gốc):

- Backend: modular monolith, 16 module (gồm `shared`), mỗi module có `domain/`, `application/port/in`, `application/port/out`, `application/usecase`, `adapter/in/web`, `adapter/in/job`, `adapter/out/...`. Ranh giới được kiểm bằng ArchUnit (`backend/src/test/java/com/pela/ArchitectureTest.java`).
- Frontend: chia theo feature — `src/features/<module>/{application,infrastructure,presentation}`, hạ tầng chung ở `src/core/infrastructure`, composition root mobile ở `src/app/container.ts`. Ranh giới được kiểm bằng dependency-cruiser (`frontend/.dependency-cruiser.cjs`).
