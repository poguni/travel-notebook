import { createBrowserRouter, Navigate } from 'react-router'
import { GuestOnly, RequireAuth } from '../features/auth/guards'
import { LoginPage } from '../features/auth/LoginPage'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { SignupPage } from '../features/auth/SignupPage'
import { UpdatePasswordPage } from '../features/auth/UpdatePasswordPage'
import { BookshelfPage } from '../features/bookshelf/BookshelfPage'
import { CurrentTripRedirect } from '../features/trips/CurrentTripRedirect'
import { AppLayout } from './layouts/AppLayout'
import { prefetchDay, prefetchTrip } from './prefetch'

// 화면 주소 (PRD 5.2, 구현 계획 4.3)
// 로그인·책장처럼 처음 보는 화면만 바로 싣고, 나머지 화면은 들어갈 때 불러옵니다 (구현 계획 7-3)
export const routes = [
  // 로그인 전 화면: 로그인되면 원래 가려던 화면으로 이동
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  // 재설정 메일 링크로 들어와 새 비밀번호를 정하는 화면 (링크가 로그인 정보를 만들어 줌)
  { path: '/update-password', element: <UpdatePasswordPage /> },
  // 로그인한 사용자만
  {
    element: <RequireAuth />,
    // 지연 불러오는 화면 주소로 바로 들어오면 그 화면 파일을 받는 짧은 동안 아무것도 그리지 않습니다
    HydrateFallback: () => null,
    children: [
      // 수첩 인쇄 (PRD F-16): 사이드바·탭 바 없이 A5 종이만 늘어놓습니다
      {
        path: '/trips/:id/print',
        loader: prefetchTrip,
        lazy: () => import('../features/print/PrintPage').then((m) => ({ Component: m.PrintPage })),
      },
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <BookshelfPage /> },
          {
            path: '/trips/new',
            lazy: () =>
              import('../features/trips/NewTripPage').then((m) => ({ Component: m.NewTripPage })),
          },
          {
            path: '/trips/:id',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/trips/CoverPage').then((m) => ({ Component: m.CoverPage })),
          },
          {
            path: '/trips/:id/days/:date',
            loader: prefetchDay,
            lazy: () => import('../features/days/DayPage').then((m) => ({ Component: m.DayPage })),
          },
          {
            path: '/trips/:id/map',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/places/MapPage').then((m) => ({ Component: m.MapPage })),
          },
          {
            path: '/trips/:id/expenses',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/expenses/ExpensesPage').then((m) => ({
                Component: m.ExpensesPage,
              })),
          },
          {
            // 여행 한 장 요약: 대표 사진·동선·총 경비·날씨를 카드 이미지로
            path: '/trips/:id/summary',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/summary/SummaryPage').then((m) => ({ Component: m.SummaryPage })),
          },
          {
            path: '/trips/:id/checklist',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/checklist/ChecklistPage').then((m) => ({
                Component: m.ChecklistPage,
              })),
          },
          {
            path: '/trips/:id/plans',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/plans/PlansPage').then((m) => ({ Component: m.PlansPage })),
          },
          {
            path: '/trips/:id/settings',
            loader: prefetchTrip,
            lazy: () =>
              import('../features/trips/TripSettingsPage').then((m) => ({
                Component: m.TripSettingsPage,
              })),
          },
          // 현재 여행 바로 가기: 현재 여행 규칙(lib/currentTrip.ts)으로 해당 화면으로 보냅니다
          { path: '/today', element: <CurrentTripRedirect section="days" /> },
          { path: '/current/:section', element: <CurrentTripRedirect /> },
          // 여행기록: 모든 여행을 아우르는 다녀온 곳 지도 (PRD F-20)
          { path: '/records', element: <Navigate to="/records/seoul" replace /> },
          {
            path: '/records/:atlas',
            lazy: () =>
              import('../features/records/RecordsPage').then((m) => ({
                Component: m.RecordsPage,
              })),
          },
          {
            path: '/search',
            lazy: () =>
              import('../features/search/SearchPage').then((m) => ({ Component: m.SearchPage })),
          },
          {
            path: '/stats',
            lazy: () =>
              import('../features/stats/StatsPage').then((m) => ({ Component: m.StatsPage })),
          },
          {
            path: '/settings',
            lazy: () =>
              import('../features/settings/SettingsPage').then((m) => ({
                Component: m.SettingsPage,
              })),
          },
          {
            path: '*',
            lazy: () => import('./NotFoundPage').then((m) => ({ Component: m.NotFoundPage })),
          },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
