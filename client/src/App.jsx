import { useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store'
import ProtectedRoute from './components/ProtectedRoute'
import RoleRoute from './components/RoleRoute'
import FeatureGate from './components/FeatureGate'
import ErrorBoundary from './components/ErrorBoundary'
import { SubscriptionProvider } from './context/SubscriptionContext'
import edulinkFull from './assets/edulink-full.png'

const Login = lazy(() => import('./pages/Login'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const Register = lazy(() => import('./pages/Register'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Students = lazy(() => import('./pages/Students'))
const Teachers = lazy(() => import('./pages/Teachers'))
const Classes = lazy(() => import('./pages/Classes'))
const LearningAreas = lazy(() => import('./pages/LearningAreas'))
const Attendance = lazy(() => import('./pages/Attendance'))
const Assignments = lazy(() => import('./pages/Assignments'))
const Grades = lazy(() => import('./pages/Grades'))
const Competencies = lazy(() => import('./pages/Competencies'))
const LearnerProfiles = lazy(() => import('./pages/LearnerProfiles'))
const ReportCards = lazy(() => import('./pages/ReportCards'))
const ParentPortal = lazy(() => import('./pages/ParentPortal'))
const Parents = lazy(() => import('./pages/Parents'))
const Messages = lazy(() => import('./pages/Messages'))
const Settings = lazy(() => import('./pages/Settings'))
const Fees = lazy(() => import('./pages/Fees'))
const Users = lazy(() => import('./pages/Users'))
const ImportData = lazy(() => import('./pages/ImportData'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Academic = lazy(() => import('./pages/Academic'))
const Billing = lazy(() => import('./pages/Billing'))
const Timetable = lazy(() => import('./pages/Timetable'))
const Transport = lazy(() => import('./pages/Transport'))
const Discipline = lazy(() => import('./pages/Discipline'))
const Library = lazy(() => import('./pages/Library'))
const Tpad = lazy(() => import('./pages/Tpad'))
const Exams = lazy(() => import('./pages/Exams'))
const Nemis = lazy(() => import('./pages/Nemis'))
const Landing = lazy(() => import('./pages/Landing'))
const NotFound = lazy(() => import('./pages/NotFound'))

function App() {
  const { login, logout, setInitialized, setCheckingAuth } = useAuthStore()
  useEffect(() => {
    let cancelled = false
    setCheckingAuth()
    ;(async () => {
      try {
        const { authAPI } = await import('./api')
        const { data } = await authAPI.me()
        if (!cancelled) login(data.data)
      } catch {
        if (!cancelled) logout()
      } finally {
        if (!cancelled) setInitialized()
      }
    })()
    return () => { cancelled = true }
  }, [login, logout, setInitialized, setCheckingAuth])

  const P = ({ children }) => <ProtectedRoute>{children}</ProtectedRoute>
  const R = ({ roles, children }) => <RoleRoute roles={roles}>{children}</RoleRoute>
  const F = ({ feature, children }) => <FeatureGate feature={feature}>{children}</FeatureGate>

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ErrorBoundary>
        <SubscriptionProvider>
        <Suspense fallback={
          <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-surface-50">
            <img src={edulinkFull} alt="EDU LINK School Management System" className="h-40 w-auto" />
            <span className="text-sm text-slate-500">Loading...</span>
          </div>
        }>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/register" element={<Register />} />
          <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />
          <Route path="/landing" element={<Landing />} />

          <Route path="/" element={<P><Dashboard /></P>} />

          <Route path="/students" element={<R roles={['ADMIN']}><Students /></R>} />
          <Route path="/teachers" element={<R roles={['ADMIN']}><Teachers /></R>} />
          <Route path="/classes" element={<R roles={['ADMIN']}><Classes /></R>} />
          <Route path="/learning-areas" element={<R roles={['ADMIN']}><LearningAreas /></R>} />
          <Route path="/parents" element={<R roles={['ADMIN']}><Parents /></R>} />
          <Route path="/users" element={<R roles={['ADMIN']}><Users /></R>} />
          <Route path="/import" element={<R roles={['ADMIN']}><ImportData /></R>} />

          <Route path="/attendance" element={<R roles={['ADMIN','TEACHER','STUDENT']}><Attendance /></R>} />
          <Route path="/assignments" element={<R roles={['ADMIN','TEACHER','STUDENT']}><Assignments /></R>} />
          <Route path="/grades" element={<R roles={['ADMIN','TEACHER','STUDENT']}><Grades /></R>} />
          <Route path="/competencies" element={<R roles={['ADMIN','TEACHER','STUDENT']}><Competencies /></R>} />
          <Route path="/learner-profiles" element={<R roles={['ADMIN','TEACHER','STUDENT']}><LearnerProfiles /></R>} />
          <Route path="/report-cards" element={<R roles={['ADMIN','TEACHER','STUDENT']}><ReportCards /></R>} />

          <Route path="/messages" element={<R roles={['ADMIN','TEACHER']}><F feature="messaging"><Messages /></F></R>} />
          <Route path="/fees" element={<R roles={['ADMIN']}><Fees /></R>} />
          <Route path="/settings" element={<R roles={['ADMIN']}><Settings /></R>} />
          <Route path="/analytics" element={<R roles={['ADMIN','TEACHER']}><Analytics /></R>} />
          <Route path="/academic" element={<R roles={['ADMIN']}><Academic /></R>} />
          <Route path="/billing" element={<R roles={['ADMIN']}><Billing /></R>} />
          <Route path="/timetable" element={<R roles={['ADMIN','TEACHER','STUDENT']}><F feature="timetable"><Timetable /></F></R>} />
          <Route path="/transport" element={<R roles={['ADMIN']}><F feature="transport"><Transport /></F></R>} />
          <Route path="/discipline" element={<R roles={['ADMIN','TEACHER']}><F feature="discipline"><Discipline /></F></R>} />
          <Route path="/library" element={<R roles={['ADMIN','TEACHER']}><F feature="library"><Library /></F></R>} />
          <Route path="/tpad" element={<R roles={['ADMIN','TEACHER']}><F feature="tpad"><Tpad /></F></R>} />
          <Route path="/exams" element={<R roles={['ADMIN','TEACHER']}><F feature="exams"><Exams /></F></R>} />
          <Route path="/nemis" element={<R roles={['ADMIN']}><F feature="nemis"><Nemis /></F></R>} />

          <Route path="/parent-portal" element={<R roles={['PARENT']}><ParentPortal /></R>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </SubscriptionProvider>
      </ErrorBoundary>
    </BrowserRouter>
  )
}

export default App
