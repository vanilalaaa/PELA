/**
 * Ranh giới tầng frontend (xem CONTRIBUTING.md).
 * Cấu trúc mỗi app (chia theo feature):
 *   src/features/<module>/{application,infrastructure,presentation}
 *   src/core/infrastructure   hạ tầng dùng chung
 *   src/domain                logic riêng của app
 *   src/app/container.ts      composition root (mobile)
 * packages/domain được coi là tầng domain.
 */
const DOMAIN = '^(packages/domain/src|apps/[^/]+/src/domain)/';
const INFRASTRUCTURE = '^apps/[^/]+/src/(core/infrastructure|features/[^/]+/infrastructure)/';
const ADMIN = '^apps/admin-web/src/';
const MOBILE = '^apps/mobile/src/';
/** Mã chỉ dành cho chế độ mock của mobile: mock cũ, server giả, handler của nó và fixture mock. */
const MOBILE_MOCK_CODE = [
  MOBILE + 'core/infrastructure/mock/',
  MOBILE + 'core/infrastructure/fakeServer/',
  MOBILE + 'features/[^/]+/infrastructure/(Mock[^/]*$|mock/)',
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-is-pure',
      comment:
        'Domain là TypeScript thuần: không import thư viện ngoài (React, React Native, Expo, WatermelonDB, Supabase...) và không import tầng khác. Riêng file test được dùng vitest và fixtures.',
      severity: 'error',
      from: { path: DOMAIN, pathNot: '\\.test\\.ts$' },
      to: { pathNot: DOMAIN },
    },
    {
      name: 'application-no-infrastructure-presentation-react',
      comment: 'Application không import infrastructure, presentation hay React.',
      severity: 'error',
      from: { path: '^apps/[^/]+/src/features/[^/]+/application/' },
      to: {
        path: [
          INFRASTRUCTURE,
          '^apps/[^/]+/src/features/[^/]+/presentation/',
          '(^|/)node_modules/(react|react-native|react-dom)/',
        ],
      },
    },
    {
      name: 'presentation-no-infrastructure',
      comment: 'Presentation không import infrastructure; phụ thuộc được tiêm qua composition root.',
      severity: 'error',
      from: { path: '^apps/[^/]+/src/features/[^/]+/presentation/' },
      to: { path: INFRASTRUCTURE },
    },
    {
      name: 'admin-core-no-features-or-app',
      comment: 'admin-web: core (ui, hooks, infrastructure) là tầng dùng chung, không import features hay app.',
      severity: 'error',
      from: { path: ADMIN + 'core/' },
      to: { path: [ADMIN + 'features/', ADMIN + 'app/'] },
    },
    {
      name: 'admin-ui-no-infrastructure',
      comment: 'admin-web: core/ui chỉ là giao diện thuần, không import hạ tầng (API, i18n khởi tạo, router).',
      severity: 'error',
      from: { path: ADMIN + 'core/ui/' },
      to: { path: ADMIN + 'core/infrastructure/' },
    },
    {
      name: 'admin-features-no-cross-feature',
      comment: 'admin-web: một feature không import feature khác; phần dùng chung đặt ở core hoặc nối qua app.',
      severity: 'error',
      from: { path: ADMIN + 'features/([^/]+)/' },
      to: { path: ADMIN + 'features/([^/]+)/', pathNot: ADMIN + 'features/$1/' },
    },
    {
      name: 'admin-infrastructure-wired-in-app-only',
      comment: 'admin-web: chỉ app/ (composition root) được import features/*/infrastructure.',
      severity: 'error',
      from: { path: ADMIN, pathNot: [ADMIN + 'app/', ADMIN + 'main\\.tsx$', ADMIN + 'features/([^/]+)/infrastructure/'] },
      to: { path: ADMIN + 'features/[^/]+/infrastructure/' },
    },
    {
      name: 'mobile-mock-only-via-mock-wiring',
      comment:
        'mobile: chỉ app/mockWiring.ts (bản dev; metro.config.js thay bằng mockWiring.stub.ts khi build production), app/legacyMocks.ts (mock kiểu cũ, tạm thời) và test được import mock, server giả và @pela/fixtures/mock. Các module mock được import lẫn nhau.',
      severity: 'error',
      from: {
        path: MOBILE,
        pathNot: [MOBILE + 'app/mockWiring\\.ts$', MOBILE + 'app/legacyMocks\\.ts$', '\\.test\\.tsx?$', ...MOBILE_MOCK_CODE],
      },
      to: { path: [...MOBILE_MOCK_CODE, '^packages/fixtures/mock/'] },
    },
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.depcruise.json' },
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|coverage|\\.expo)/' },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
  },
};
