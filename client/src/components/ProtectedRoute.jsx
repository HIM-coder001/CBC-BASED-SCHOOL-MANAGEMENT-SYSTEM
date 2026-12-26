import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../store'

export default function ProtectedRoute({ children, requiredRole = null, requiredRoles = null }) {
  const { isAuthenticated, isInitialized, checkingAuth, user } = useAuthStore()

  if (checkingAuth || !isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 text-slate-500">
        Checking session...
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }

  const allowed = requiredRoles ?? (requiredRole ? [requiredRole] : null)
  if (allowed && user?.role !== 'PLATFORM_ADMIN' && !allowed.includes(user?.role)) {
    return <Navigate to="/" replace />
  }

  return children
}
