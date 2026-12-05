import { createBrowserRouter } from 'react-router'
import { GuestOnly, RequireAuth } from '../features/auth/guards'
import { LoginPage } from '../features/auth/LoginPage'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { SignupPage } from '../features/auth/SignupPage'
import { UpdatePasswordPage } from '../features/auth/UpdatePasswordPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { AppLayout } from './layouts/AppLayout'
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
          { path: '/', element: <PendingPage title="내 책장" milestone="M1" /> },
          { path: '/trips/new', element: <PendingPage title="새 여행" milestone="M1" /> },
          { path: '/trips/:id', element: <PendingPage title="여행 표지" milestone="M1" /> },
          {
            path: '/trips/:id/days/:date',
            element: <PendingPage title="날짜별 쪽" milestone="M1" />,
          },
          { path: '/trips/:id/map', element: <PendingPage title="지도" milestone="M3" /> },
          { path: '/trips/:id/expenses', element: <PendingPage title="경비" milestone="M4" /> },
          { path: '/trips/:id/checklist', element: <PendingPage title="준비물" milestone="M5" /> },
          { path: '/trips/:id/plans', element: <PendingPage title="일정" milestone="M5" /> },
          {
            path: '/trips/:id/settings',
            element: <PendingPage title="여행 설정" milestone="M1" />,
          },
          // 현재 여행 바로 가기: M1(1-9)에서 현재 여행 규칙으로 해당 화면으로 보냅니다
          { path: '/today', element: <PendingPage title="오늘 쪽" milestone="M1" /> },
          { path: '/current/:section', element: <PendingPage title="현재 여행" milestone="M1" /> },
          { path: '/search', element: <PendingPage title="검색" milestone="M6" /> },
          { path: '/stats', element: <PendingPage title="통계" milestone="M6" /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '*', element: <PendingPage title="찾을 수 없는 쪽" milestone="M7" /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
