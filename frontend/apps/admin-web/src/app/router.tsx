import { createBrowserRouter, type RouteObject } from 'react-router'
import { LoginPage } from '@/features/auth/presentation/LoginPage'
import { DashboardPage } from '@/features/dashboard/presentation/DashboardPage'
import { RatingsPage } from '@/features/dashboard/presentation/RatingsPage'
import { LearnersPage } from '@/features/learners/presentation/LearnersPage'
import { LearnerDetailPage } from '@/features/learners/presentation/LearnerDetailPage'
import { AdminsPage } from '@/features/admins/presentation/AdminsPage'
import { ProfilePage } from '@/features/profile/presentation/ProfilePage'
import { RoadmapPage } from '@/features/roadmap/presentation/RoadmapPage'
import { RoadmapImportPage } from '@/features/roadmap/presentation/RoadmapImportPage'
import { TopicDetailPage } from '@/features/roadmap/presentation/TopicDetailPage'
import { SurveyMappingPage } from '@/features/roadmap/presentation/SurveyMappingPage'
import { QuestionBankPage } from '@/features/question-bank/presentation/QuestionBankPage'
import { QuestionBankNewPage } from '@/features/question-bank/presentation/QuestionBankNewPage'
import { ListeningClipEditPage } from '@/features/question-bank/presentation/ListeningClipEditPage'
import { ListeningImportPage } from '@/features/question-bank/presentation/ListeningImportPage'
import { WritingItemEditPage } from '@/features/question-bank/presentation/WritingItemEditPage'
import { WritingImportPage } from '@/features/question-bank/presentation/WritingImportPage'
import { WritingManualPage } from '@/features/question-bank/presentation/WritingManualPage'
import { QuestionBankItemPage } from '@/features/question-bank/presentation/QuestionBankItemPage'
import { ReportsPage } from '@/features/reports/presentation/ReportsPage'
import { ActivityLogPage } from '@/features/activity-log/presentation/ActivityLogPage'
import { AdminLayout } from './layout/AdminLayout'
import { GuestGuard, RoleGuard } from './session/guards'
import type { RouteHandle } from './layout/routeHandle'
import { ForbiddenPage } from './pages/ForbiddenPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RouteErrorPage } from './pages/RouteErrorPage'

const h = (handle: RouteHandle): RouteHandle => handle

/**
 * Bảng route (docs/ui/admin-flow-review.md, mục Route đề xuất). Mọi trang trong AdminLayout; /login đứng ngoài.
 * RoleGuard (chưa đăng nhập → /login?redirect=…, không phải Admin → /403) bọc nhóm route của AdminLayout.
 */
/**
 * /dev chỉ đăng ký khi chạy dev; `import.meta.env.DEV` là hằng số lúc build nên bản build thật loại bỏ cả
 * nhánh này và chunk của trang demo.
 */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: 'dev',
        lazy: async () => ({ Component: (await import('./pages/DevComponentsPage')).default }),
        handle: h({ titleKey: 'dev.page' }),
      },
      {
        path: 'dev/table',
        lazy: async () => ({ Component: (await import('./pages/DevTablePage')).default }),
        handle: h({ titleKey: 'dev.tablePage' }),
      },
    ]
  : []

export const appRoutes: RouteObject[] = [
  // Đã đăng nhập mà mở /login thì chuyển về đích (GuestGuard).
  { element: <GuestGuard />, errorElement: <RouteErrorPage />, children: [{ path: '/login', element: <LoginPage /> }] },
  // 403 đứng ngoài layout như /login: chỉ dành cho tài khoản không phải Admin (UC-15 E2), không có Sidebar.
  { path: '/403', element: <ForbiddenPage />, errorElement: <RouteErrorPage /> },
  {
    element: <RoleGuard />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <DashboardPage />, handle: h({ titleKey: 'pages.dashboard', nav: 'home' }) },
          { path: 'ratings', element: <RatingsPage />, handle: h({ titleKey: 'pages.ratings', nav: 'home', child: true }) },
          { path: 'learners', element: <LearnersPage />, handle: h({ titleKey: 'pages.learners', nav: 'learners' }) },
          { path: 'learners/:userId', element: <LearnerDetailPage />, handle: h({ titleKey: 'pages.learnerDetail', nav: 'learners', child: true }) },
          { path: 'admins', element: <AdminsPage />, handle: h({ titleKey: 'pages.admins', nav: 'admins' }) },
          { path: 'profile', element: <ProfilePage />, handle: h({ titleKey: 'pages.profile' }) },
          { path: 'roadmap', element: <RoadmapPage />, handle: h({ titleKey: 'pages.roadmap', nav: 'roadmap' }) },
          { path: 'roadmap/import', element: <RoadmapImportPage />, handle: h({ titleKey: 'pages.roadmapImport', nav: 'roadmap', child: true }) },
          { path: 'roadmap/topics/:topicId', element: <TopicDetailPage />, handle: h({ titleKey: 'pages.topicDetail', nav: 'roadmap', child: true }) },
          { path: 'roadmap/survey-mapping', element: <SurveyMappingPage />, handle: h({ titleKey: 'pages.surveyMapping', nav: 'roadmap', child: true }) },
          { path: 'question-bank', element: <QuestionBankPage />, handle: h({ titleKey: 'pages.questionBank', nav: 'questionBank' }) },
          { path: 'question-bank/new/listening', element: <ListeningImportPage />, handle: h({ titleKey: 'listening.newTitle', nav: 'questionBank', child: true }) },
          { path: 'question-bank/listening/:itemId', element: <ListeningClipEditPage />, handle: h({ titleKey: 'listening.edit.title', nav: 'questionBank', child: true }) },
          { path: 'question-bank/new/writing', element: <WritingImportPage />, handle: h({ titleKey: 'writing.newTitle', nav: 'questionBank', child: true }) },
          { path: 'question-bank/new/writing/manual', element: <WritingManualPage />, handle: h({ titleKey: 'writing.manual.title', nav: 'questionBank', child: true }) },
          { path: 'question-bank/writing/:itemId', element: <WritingItemEditPage />, handle: h({ titleKey: 'writing.edit.title', nav: 'questionBank', child: true }) },
          { path: 'question-bank/new/:kind', element: <QuestionBankNewPage />, handle: h({ titleKey: 'pages.questionBankNew', nav: 'questionBank', child: true }) },
          { path: 'question-bank/:kind/:itemId', element: <QuestionBankItemPage />, handle: h({ titleKey: 'pages.questionBankItem', nav: 'questionBank', child: true }) },
          { path: 'reports', element: <ReportsPage />, handle: h({ titleKey: 'pages.reports', nav: 'reports' }) },
          { path: 'activity-log', element: <ActivityLogPage />, handle: h({ titleKey: 'pages.activityLog', nav: 'activityLog' }) },
          ...devRoutes,
          { path: '*', element: <NotFoundPage />, handle: h({ titleKey: 'pages.notFound' }) },
        ],
      },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(appRoutes)
