import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { sections, standalonePages } from './config/navigation'
import { RequireRole } from './features/auth/RequireRole'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SectionPlaceholderPage } from './pages/SectionPlaceholderPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        {sections.map((section) => {
          const Page = section.page
          return <Route key={section.path} path={`${section.path}/*`} element={Page ? <Page /> : <SectionPlaceholderPage title={section.title} description={section.description} />} />
        })}
        {standalonePages.map(({ path, title, page: Page, allowedRoles }) => (
          <Route
            key={path}
            path={allowedRoles ? `${path}/*` : path}
            element={allowedRoles ? <RequireRole allowed={allowedRoles} title={title}><Page /></RequireRole> : <Page />}
          />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </BrowserRouter>
  )
}
