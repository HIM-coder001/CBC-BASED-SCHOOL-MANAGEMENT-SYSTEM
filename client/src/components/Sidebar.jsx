import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import { parentAPI, messageAPI, authAPI, analyticsAPI } from '../api'
import { useSubscription } from '../context/SubscriptionContext'
import { EduLinkLogoWhite } from './EduLinkLogo'
import {
  LayoutDashboard, Users, GraduationCap, School, CalendarCheck,
  ClipboardList, BarChart3, Award, FileText, Heart, DollarSign, MessageSquare, Settings,
  ChevronLeft, ChevronRight, LogOut, Menu, X, Bell, Upload, LineChart, Calendar,
  Bus, Shield, BookOpen, ClipboardCheck, FileSpreadsheet, UserCog, CreditCard, Search, Layers,
} from 'lucide-react'

const ADMIN = ['PLATFORM_ADMIN', 'ADMIN']
const STAFF = ['PLATFORM_ADMIN', 'ADMIN', 'TEACHER']
const SCHOOL = ['PLATFORM_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT']

const SECTION_ORDER = ['Overview', 'Portal', 'People', 'Academics', 'Finance', 'Operations', 'Administration']

const NAV = [
  { path: '/',              label: 'Dashboard',    Icon: LayoutDashboard, roles: ['PLATFORM_ADMIN','ADMIN','TEACHER','STUDENT','PARENT'], section: 'Overview' },
  { path: '/analytics',     label: 'Analytics',    Icon: LineChart,       roles: STAFF, section: 'Overview' },
  { path: '/parent-portal', label: 'Parent Portal',Icon: Heart,           roles: ['PARENT'], section: 'Portal' },
  { path: '/students',      label: 'Students',     Icon: Users,           roles: ADMIN, section: 'People' },
  { path: '/teachers',      label: 'Teachers',     Icon: GraduationCap,   roles: ADMIN, section: 'People' },
  { path: '/parents',       label: 'Parents',      Icon: Heart,           roles: ADMIN, section: 'People' },
  { path: '/users',         label: 'Users',        Icon: UserCog,         roles: ADMIN, section: 'People' },
  { path: '/classes',       label: 'Classes',      Icon: School,          roles: ADMIN, section: 'Academics' },
  { path: '/learning-areas', label: 'Learning Areas', Icon: Layers,      roles: ADMIN, section: 'Academics' },
  { path: '/attendance',    label: 'Attendance',   Icon: CalendarCheck,   roles: SCHOOL, section: 'Academics' },
  { path: '/assignments',   label: 'Assignments',  Icon: ClipboardList,   roles: SCHOOL, section: 'Academics' },
  { path: '/grades',        label: 'Grades',       Icon: BarChart3,       roles: SCHOOL, section: 'Academics' },
  { path: '/competencies',  label: 'Competencies', Icon: Award,           roles: SCHOOL, section: 'Academics' },
  { path: '/learner-profiles', label: 'Learner Profiles', Icon: Users,    roles: SCHOOL, section: 'Academics' },
  { path: '/report-cards',  label: 'Report Cards', Icon: FileText,        roles: SCHOOL, section: 'Academics' },
  { path: '/timetable',     label: 'Timetable',    Icon: Calendar,        roles: SCHOOL, feature: 'timetable', section: 'Academics' },
  { path: '/exams',         label: 'KCSE Exams',   Icon: FileSpreadsheet, roles: STAFF, feature: 'exams', section: 'Academics' },
  { path: '/tpad',          label: 'TPAD',         Icon: ClipboardCheck,  roles: STAFF, feature: 'tpad', section: 'Academics' },
  { path: '/fees',          label: 'Fees',         Icon: DollarSign,      roles: ADMIN, section: 'Finance' },
  { path: '/billing',       label: 'Billing',      Icon: CreditCard,      roles: ['ADMIN'], section: 'Finance' },
  { path: '/transport',     label: 'Transport',    Icon: Bus,             roles: ADMIN, feature: 'transport', section: 'Operations' },
  { path: '/discipline',    label: 'Discipline',   Icon: Shield,          roles: STAFF, feature: 'discipline', section: 'Operations' },
  { path: '/library',       label: 'Library',      Icon: BookOpen,        roles: STAFF, feature: 'library', section: 'Operations' },
  { path: '/nemis',         label: 'UPI records',  Icon: FileSpreadsheet, roles: ADMIN, feature: 'nemis', section: 'Operations' },
  { path: '/messages',      label: 'Messages',     Icon: MessageSquare,   roles: STAFF, feature: 'messaging', section: 'Operations' },
  { path: '/import',        label: 'Import Data',  Icon: Upload,          roles: ADMIN, section: 'Operations' },
  { path: '/academic',      label: 'Academic Year',Icon: Calendar,        roles: ADMIN, section: 'Administration' },
  { path: '/settings',      label: 'Settings',     Icon: Settings,        roles: ADMIN, section: 'Administration' },
]

const ROLE_COLORS = {
  ADMIN:   'bg-brand-500/20 text-brand-300',
  TEACHER: 'bg-emerald-500/20 text-emerald-300',
  STUDENT: 'bg-amber-500/20 text-amber-300',
  PARENT:  'bg-rose-500/20 text-rose-300',
}

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [feesDueCount, setFeesDueCount] = useState(0)
  const [search, setSearch] = useState('')
  const { user, logout } = useAuthStore()
  const { subscription, hasFeature } = useSubscription()
  const location = useLocation()
  const navigate = useNavigate()

  let items = NAV.filter(n => n.roles.includes(user?.role))
  // For parents, inject a Fees quick link right after Parent Portal
  if (user?.role === 'PARENT') {
    const idx = items.findIndex(i => i.path === '/parent-portal')
    if (idx !== -1) {
      const feesItem = { path: '/parent-portal?tab=Fees', label: 'Fees', Icon: DollarSign, section: 'Portal' }
      items = [...items.slice(0, idx + 1), feesItem, ...items.slice(idx + 1)]
    }
  }
  const locked = Boolean(subscription?.isLocked) && user?.role !== 'PLATFORM_ADMIN'
  if (locked) {
    items = items.filter(n => user?.role === 'ADMIN' && n.path === '/billing')
  } else {
    items = items.filter(n => !n.feature || hasFeature(n.feature))
  }
  const messagingEnabled = hasFeature('messaging') && !locked
  const isActive = (path) => {
    const [p, q] = String(path).split('?')
    if (q) {
      return location.pathname === p && location.search === `?${q}`
    }
    if (location.pathname !== p) return false
    if (p === '/parent-portal' && new URLSearchParams(location.search).get('tab') === 'Fees') {
      return false
    }
    return true
  }

  const badgeFor = (path) => {
    if (path === '/messages') return unreadCount
    if (path === '/fees') return feesDueCount
    if (path === '/parent-portal' && user?.role === 'PARENT') return unreadCount
    return 0
  }

  const normalizedSearch = search.trim().toLowerCase()
  const visibleItems = normalizedSearch
    ? items.filter(item => `${item.label} ${item.section}`.toLowerCase().includes(normalizedSearch))
    : items
  const groupedItems = SECTION_ORDER
    .map(section => ({ section, items: visibleItems.filter(item => item.section === section) }))
    .filter(group => group.items.length > 0)

  const handleLogout = async () => {
    try { await authAPI.logout() } catch { /* cookies may already be gone */ }
    logout()
    navigate('/login')
  }

  // Fetch unread message count for PARENT and TEACHER/ADMIN roles
  useEffect(() => {
    const fetchUnread = async () => {
      try {
        if (user?.role === 'PARENT') {
          const { data } = await parentAPI.getMe()
          const parentId = data.data?.id
          if (!parentId) return
          const { data: msgData } = await parentAPI.getMessages(parentId)
          const msgs = msgData.data ?? []
          setUnreadCount(msgs.filter(m => !m.isRead && m.recipientId === user.id).length)
        } else if (user?.role === 'TEACHER' || user?.role === 'ADMIN' || user?.role === 'PLATFORM_ADMIN') {
          const { data } = await messageAPI.getInbox()
          const msgs = data.data ?? []
          setUnreadCount(msgs.filter(m => !m.isRead).length)
        }
      } catch (e) {
        // ignore unread counter failures silently
      }
    }
    if (user?.role && messagingEnabled) {
      fetchUnread()
      const interval = setInterval(fetchUnread, 60000)
      return () => clearInterval(interval)
    }
    if (!messagingEnabled) setUnreadCount(0)
  }, [user, messagingEnabled])

  useEffect(() => {
    if (user?.role !== 'ADMIN' || locked) {
      setFeesDueCount(0)
      return
    }
    let active = true
    const fetchFeesDue = async () => {
      try {
        const { data } = await analyticsAPI.summary()
        if (active) setFeesDueCount(Number(data.data?.fees?.unpaidInvoices ?? 0))
      } catch {
        // ignore badge failures silently
      }
    }
    fetchFeesDue()
    const interval = setInterval(fetchFeesDue, 60000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [user?.role, locked])

  const renderSidebarContent = (mobile = false) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`flex items-center gap-3 px-4 py-5 border-b border-white/10 ${collapsed && !mobile ? 'justify-center px-2' : ''}`}>
        <EduLinkLogoWhite size={36} variant="icon" />
        {(!collapsed || mobile) && (
          <div className="min-w-0">
            <p className="font-extrabold text-sm leading-tight tracking-wide text-white">EDU <span className="text-sky-400">LINK</span></p>
            <p className="text-slate-400 text-xs">School Management</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {(!collapsed || mobile) && (
          <div className="relative mb-3 px-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search menu…"
              aria-label="Search navigation menu"
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear menu search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {groupedItems.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-slate-500">
            No menu items match “{search.trim()}”
          </p>
        )}

        {groupedItems.map((group, groupIndex) => (
          <div key={group.section} className={groupIndex > 0 ? 'pt-2' : ''}>
            {(!collapsed || mobile) ? (
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.section}
              </p>
            ) : groupIndex > 0 && (
              <div className="mx-2 mb-2 border-t border-white/10" />
            )}
            <div className="space-y-0.5">
              {group.items.map(({ path, label, Icon }) => {
                const active = isActive(path)
                const badge = badgeFor(path)
                return (
                  <Link
                    key={path}
                    to={path}
                    onClick={() => {
                      setSearch('')
                      if (mobile) setMobileOpen(false)
                    }}
                    title={collapsed && !mobile ? label : undefined}
                    className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group
                      ${active
                        ? 'bg-brand-600 text-white shadow-lg shadow-brand-900/30'
                        : 'text-slate-400 hover:bg-white/8 hover:text-white'
                      }
                      ${collapsed && !mobile ? 'justify-center px-2' : ''}
                    `}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                    {(!collapsed || mobile) && <span className="truncate flex-1">{label}</span>}
                    {badge > 0 && ((!collapsed || mobile) ? (
                      <span className={`min-w-[18px] h-[18px] px-1 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none ${active ? 'bg-white/25' : 'bg-rose-500'}`}>
                        {badge > 99 ? '99+' : badge}
                      </span>
                    ) : (
                      <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full" />
                    ))}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User + Logout */}
      <div className="border-t border-white/10 p-3 space-y-1">
        {(!collapsed || mobile) && (
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/5 mb-2">
            <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center shrink-0">
              <span className="text-white text-xs font-bold">
                {user?.fullName?.[0] ?? user?.email?.[0] ?? '?'}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white text-xs font-semibold truncate">{user?.fullName ?? user?.email}</p>
              <span className={`text-xs px-1.5 py-0.5 rounded-md font-medium ${ROLE_COLORS[user?.role] ?? 'bg-white/10 text-slate-300'}`}>
                {user?.role}
              </span>
            </div>
            {/* Notification bell for PARENT → parent portal, TEACHER/ADMIN → messages */}
            {messagingEnabled && (user?.role === 'PARENT' || user?.role === 'TEACHER' || user?.role === 'ADMIN') && (
              <Link
                to={user?.role === 'PARENT' ? '/parent-portal' : '/messages'}
                onClick={() => mobile && setMobileOpen(false)}
                className="relative shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                title="Messages"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
            )}
          </div>
        )}
        {/* Collapsed bell */}
        {(collapsed && !mobile) && messagingEnabled && (user?.role === 'PARENT' || user?.role === 'TEACHER' || user?.role === 'ADMIN') && (
          <Link
            to={user?.role === 'PARENT' ? '/parent-portal' : '/messages'}
            className="relative w-full flex items-center justify-center px-2 py-2.5 rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition-all"
            title="Messages"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 bg-rose-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>
        )}
        <button
          onClick={handleLogout}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-all
            ${collapsed && !mobile ? 'justify-center px-2' : ''}
          `}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {(!collapsed || mobile) && <span>Sign out</span>}
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex flex-col fixed top-0 left-0 h-screen bg-sidebar border-r border-white/8 transition-all duration-300 z-30
          ${collapsed ? 'w-16' : 'w-60'}
        `}
      >
        {renderSidebarContent()}
        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute top-20 -right-3 w-6 h-6 bg-sidebar border border-white/20 rounded-full flex items-center justify-center text-slate-400 hover:text-white transition-colors z-10 hidden md:flex"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>
      </aside>

      {/* Desktop spacer so main content doesn't hide under the fixed sidebar */}
      <div className={`hidden md:block shrink-0 transition-all duration-300 ${collapsed ? 'w-16' : 'w-60'}`} />

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 bg-sidebar border-b border-white/10 flex items-center justify-between px-4 h-14">
        <div className="flex items-center gap-2">
          <EduLinkLogoWhite size={30} />
        </div>
        <div className="flex items-center gap-2">
          {user?.role === 'PARENT' && messagingEnabled && (
            <Link to="/parent-portal" className="relative p-1.5 text-slate-400 hover:text-white">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
          )}
          <button onClick={() => setMobileOpen(true)} className="text-slate-400 hover:text-white p-1" aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 bg-sidebar h-full shadow-2xl flex flex-col">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white" aria-label="Close menu">
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  )
}
