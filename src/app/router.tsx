import { createBrowserRouter } from 'react-router'
import { GuestOnly, RequireAuth } from '../features/auth/guards'
import { LoginPage } from '../features/auth/LoginPage'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { SignupPage } from '../features/auth/SignupPage'
import { UpdatePasswordPage } from '../features/auth/UpdatePasswordPage'
import { BookshelfPage } from '../features/bookshelf/BookshelfPage'
import { DayPage } from '../features/days/DayPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { CoverPage } from '../features/trips/CoverPage'
import { CurrentTripRedirect } from '../features/trips/CurrentTripRedirect'
import { NewTripPage } from '../features/trips/NewTripPage'
import { TripSettingsPage } from '../features/trips/TripSettingsPage'
import { AppLayout } from './layouts/AppLayout'
import { MapPage } from '../features/places/MapPage'
import { ExpensesPage } from '../features/expenses/ExpensesPage'
import { ChecklistPage } from '../features/checklist/ChecklistPage'
import { PlansPage } from '../features/plans/PlansPage'
import { SearchPage } from '../features/search/SearchPage'
import { StatsPage } from '../features/stats/StatsPage'
import { PendingPage } from './PendingPage'

// 화면 주소 (PRD 5.2, 구현 계획 4.3)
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
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <BookshelfPage /> },
          { path: '/trips/new', element: <NewTripPage /> },
          { path: '/trips/:id', element: <CoverPage /> },
          { path: '/trips/:id/days/:date', element: <DayPage /> },
          { path: '/trips/:id/map', element: <MapPage /> },
          { path: '/trips/:id/expenses', element: <ExpensesPage /> },
          { path: '/trips/:id/checklist', element: <ChecklistPage /> },
          { path: '/trips/:id/plans', element: <PlansPage /> },
          { path: '/trips/:id/settings', element: <TripSettingsPage /> },
          // 현재 여행 바로 가기: 현재 여행 규칙(lib/currentTrip.ts)으로 해당 화면으로 보냅니다
          { path: '/today', element: <CurrentTripRedirect section="days" /> },
          { path: '/current/:section', element: <CurrentTripRedirect /> },
          { path: '/search', element: <SearchPage /> },
          { path: '/stats', element: <StatsPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '*', element: <PendingPage title="찾을 수 없는 쪽" milestone="M7" /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
