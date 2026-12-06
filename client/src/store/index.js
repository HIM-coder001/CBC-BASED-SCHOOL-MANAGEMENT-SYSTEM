import { create } from 'zustand'

const VALID_ROLES = ['ADMIN', 'TEACHER', 'STUDENT', 'PARENT']

export const useAuthStore = create((set) => {
  const clearSession = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    set({ user: null, token: null, isAuthenticated: false, isInitialized: true })
  }

  return {
    user: null,
    token: null,
    isAuthenticated: false,
    isInitialized: false,

    login: (user, token) => {
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
      set({
        user,
        token,
        isAuthenticated: true,
        isInitialized: true,
      })
    },

    logout: () => {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isInitialized: true,
      })
    },

    loadUser: () => {
      try {
        const userStr = localStorage.getItem('user')
        const token = localStorage.getItem('token')
        if (userStr && userStr !== 'undefined' && token && token !== 'undefined') {
          // Check token expiry
          try {
            const payload = JSON.parse(atob(token.split('.')[1]))
            if (payload.exp * 1000 < Date.now()) {
              clearSession()
              return
            }
          } catch {
            // If we can't decode the token, clear it
            clearSession()
            return
          }
          const user = JSON.parse(userStr)
          if (!VALID_ROLES.includes(user?.role)) {
            clearSession()
            return
          }
          set({ user, token, isAuthenticated: true, isInitialized: true })
        } else {
          clearSession()
        }
      } catch {
        clearSession()
      }
    },

    setUser: (user) => set({ user }),
  }
})

export const useStudentStore = create((set) => ({
  students: [],
  loading: false,
  setStudents: (students) => set({ students }),
  setLoading: (loading) => set({ loading }),
}))

export const useAttendanceStore = create((set) => ({
  attendance: [],
  loading: false,
  setAttendance: (attendance) => set({ attendance }),
  setLoading: (loading) => set({ loading }),
}))

export const useGradeStore = create((set) => ({
  grades: [],
  loading: false,
  setGrades: (grades) => set({ grades }),
  setLoading: (loading) => set({ loading }),
}))
