import { useState, useEffect, useCallback } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  PasswordField,
  PersonAvatar,
} from '../components/directory'
import { userAPI, authAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { notifySuccess } from '../utils/toast'
import { Plus, Edit2, Trash2, Key, Users as UsersIcon, Eye, CheckCircle } from 'lucide-react'

const PAGE_SIZE = 20
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

const ROLE_OPTIONS = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'PARENT', label: 'Parent' },
]

const ROLE_META = {
  ADMIN: { label: 'Admin', badge: 'danger', description: 'Full access to this school’s records, fees, staff, and settings.' },
  TEACHER: { label: 'Teacher', badge: 'info', description: 'Access to assigned classes, attendance, assessments, and report cards.' },
  STUDENT: { label: 'Student', badge: 'success', description: 'Learner account for viewing assignments, results, and timetable.' },
  PARENT: { label: 'Parent', badge: 'purple', description: 'Guardian account for following linked children’s progress and fees.' },
  PLATFORM_ADMIN: { label: 'Platform Admin', badge: 'gray', description: 'Platform-level administrator account.' },
}

const EMPTY_CREATE_FORM = { fullName: '', email: '', password: '', role: 'TEACHER' }
const EMPTY_EDIT_FORM = { fullName: '', email: '', role: 'TEACHER' }

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function Users() {
  const currentUser = useAuthStore(state => state.user)
  const setUser = useAuthStore(state => state.setUser)

  const [users, setUsers] = useState([])
  const [roleCounts, setRoleCounts] = useState({})
  const [pagination, setPagination] = useState({ total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [page, setPage] = useState(1)

  const [detailUserId, setDetailUserId] = useState(null)

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM)
  const [createError, setCreateError] = useState('')
  const [creating, setCreating] = useState(false)

  const [editUser, setEditUser] = useState(null)
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM)
  const [editError, setEditError] = useState('')
  const [editing, setEditing] = useState(false)

  const [resetUser, setResetUser] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetDone, setResetDone] = useState(false)
  const [resetting, setResetting] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timeout)
  }, [search])

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const params = { page, limit: PAGE_SIZE }
      if (debouncedSearch) params.search = debouncedSearch
      if (roleFilter) params.role = roleFilter
      const { data } = await userAPI.getAll(params)
      const payload = data.data ?? {}
      const records = payload.users ?? (Array.isArray(payload) ? payload : [])
      const total = Number(payload.total ?? records.length)
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

      setUsers(records)
      setPagination({ total })
      if (payload.roleCounts && typeof payload.roleCounts === 'object') {
        setRoleCounts(payload.roleCounts)
      }
      if (page > totalPages) setPage(totalPages)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load users.'))
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, roleFilter])

  useEffect(() => { fetchUsers() }, [fetchUsers])

  const totalAccounts = Object.values(roleCounts).reduce((sum, count) => sum + Number(count || 0), 0)
  const hasFilters = Boolean(debouncedSearch || roleFilter)

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setRoleFilter('')
    setPage(1)
  }

  const activeFilters = [
    ...(debouncedSearch ? [{ key: 'search', label: `Search: "${debouncedSearch}"`, onRemove: () => setSearch('') }] : []),
    ...(roleFilter ? [{
      key: 'role',
      label: `Role: ${ROLE_META[roleFilter]?.label ?? roleFilter}`,
      onRemove: () => { setRoleFilter(''); setPage(1) },
    }] : []),
  ]

  const detailUser = users.find(user => user.id === detailUserId) ?? null
  const isSelf = (user) => user && currentUser && user.id === currentUser.id

  const openCreate = () => {
    setCreateForm(EMPTY_CREATE_FORM)
    setCreateError('')
    setShowCreate(true)
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    if (creating) return
    setCreateError('')
    setCreating(true)
    try {
      await userAPI.create(createForm)
      notifySuccess('User created successfully.')
      setShowCreate(false)
      await fetchUsers()
    } catch (err) {
      setCreateError(apiErrorMessage(err, 'Failed to create user.'))
    } finally {
      setCreating(false)
    }
  }

  const openEdit = (user) => {
    if (user.role === 'PLATFORM_ADMIN' && currentUser?.role !== 'PLATFORM_ADMIN') {
      setError('Platform administrator accounts cannot be modified.')
      return
    }
    setEditUser(user)
    setEditForm({
      fullName: user.fullName ?? '',
      email: user.email ?? '',
      role: user.role ?? 'TEACHER',
    })
    setEditError('')
  }

  const closeEdit = () => {
    if (editing) return
    setEditUser(null)
    setEditError('')
  }

  const handleEdit = async (event) => {
    event.preventDefault()
    if (!editUser || editing) return
    setEditError('')
    setEditing(true)
    try {
      const payload = {
        fullName: editForm.fullName,
        email: editForm.email,
      }
      if (!isSelf(editUser) && editForm.role !== editUser.role) payload.role = editForm.role
      const { data } = await userAPI.update(editUser.id, payload)
      const updated = data?.data
      if (isSelf(editUser) && updated) {
        setUser({
          ...currentUser,
          ...(updated.fullName ? { fullName: updated.fullName } : {}),
          ...(updated.email ? { email: updated.email } : {}),
        })
      }
      notifySuccess('User updated successfully.')
      setEditUser(null)
      await fetchUsers()
    } catch (err) {
      setEditError(apiErrorMessage(err, 'Failed to update user.'))
    } finally {
      setEditing(false)
    }
  }

  const openReset = (user) => {
    setResetUser(user)
    setNewPassword('')
    setResetError('')
    setResetDone(false)
  }

  const closeReset = () => {
    if (resetting) return
    setResetUser(null)
    setNewPassword('')
    setResetError('')
    setResetDone(false)
  }

  const handleReset = async (event) => {
    event.preventDefault()
    if (!resetUser || resetting) return
    setResetError('')
    setResetting(true)
    try {
      await authAPI.adminResetPassword(resetUser.id, newPassword)
      setResetDone(true)
      setNewPassword('')
      notifySuccess(`Password reset for ${resetUser.fullName}.`)
    } catch (err) {
      setResetError(apiErrorMessage(err, 'Failed to reset password.'))
    } finally {
      setResetting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await userAPI.delete(deleteTarget.id)
      notifySuccess('User deleted successfully.')
      setDeleteTarget(null)
      if (detailUserId === deleteTarget.id) setDetailUserId(null)
      await fetchUsers()
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete user.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const renderActions = (user) => {
    const self = isSelf(user)
    const protectedAccount = user.role === 'PLATFORM_ADMIN' && currentUser?.role !== 'PLATFORM_ADMIN'
    return (
      <div className="flex items-center gap-1" onClick={event => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => setDetailUserId(user.id)}
          aria-label={`View ${user.fullName}`}
          title="View details"
          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
        >
          <Eye className="h-4 w-4" />
        </button>
        {!protectedAccount && (
          <button
            type="button"
            onClick={() => openEdit(user)}
            aria-label={`Edit ${user.fullName}`}
            title="Edit user"
            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
          >
            <Edit2 className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => openReset(user)}
          aria-label={`Reset password for ${user.fullName}`}
          title="Reset password"
          className={`${ICON_ACTION} hover:bg-amber-50 hover:text-amber-600`}
        >
          <Key className="h-4 w-4" />
        </button>
        {!self && !protectedAccount && (
          <button
            type="button"
            onClick={() => setDeleteTarget(user)}
            aria-label={`Delete ${user.fullName}`}
            title="Delete user"
            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    )
  }

  const renderRoleBadge = (role) => {
    const meta = ROLE_META[role] ?? { label: role, badge: 'gray' }
    return <Badge variant={meta.badge}>{meta.label}</Badge>
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Users"
          subtitle={`${pagination.total} ${hasFilters ? 'matching account' : 'system account'}${pagination.total === 1 ? '' : 's'}`}
          actions={<Button onClick={openCreate}><Plus className="h-4 w-4" />Add User</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name or email…"
              />
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter users by role">
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === ''}
                  onClick={() => { setRoleFilter(''); setPage(1) }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    roleFilter === '' ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-surface-200 bg-white text-slate-500 hover:border-brand-200 hover:text-slate-700'
                  }`}
                >
                  All
                  <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] tabular-nums">{totalAccounts}</span>
                </button>
                {ROLE_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={roleFilter === option.value}
                    onClick={() => { setRoleFilter(option.value); setPage(1) }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      roleFilter === option.value ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-surface-200 bg-white text-slate-500 hover:border-brand-200 hover:text-slate-700'
                    }`}
                  >
                    {option.label}
                    <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] tabular-nums">{Number(roleCounts[option.value] ?? 0)}</span>
                  </button>
                ))}
              </div>
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? <SkeletonTable rows={6} cols={5} /> : users.length === 0 ? (
            <EmptyState
              icon={UsersIcon}
              title="No users found"
              description={hasFilters ? 'Try changing or clearing your filters.' : 'Add a user account to get started.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : <Button onClick={openCreate}><Plus className="h-4 w-4" />Add User</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead><tr>
                    <th>User</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Created</th>
                    <th className="text-right">Actions</th>
                  </tr></thead>
                  <tbody>
                    {users.map(user => (
                      <tr key={user.id} className="cursor-pointer" onClick={() => setDetailUserId(user.id)}>
                        <td>
                          <div className="flex min-w-[180px] items-center gap-3">
                            <PersonAvatar name={user.fullName} />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">
                                {user.fullName}
                                {isSelf(user) && <span className="ml-1.5 text-xs font-normal text-brand-600">(You)</span>}
                              </p>
                              <p className="truncate text-xs text-slate-400">ID #{user.id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="text-slate-600">{user.email}</td>
                        <td>{renderRoleBadge(user.role)}</td>
                        <td className="text-xs text-slate-500">{formatDate(user.createdAt)}</td>
                        <td className="text-right">{renderActions(user)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {users.map(user => (
                  <div
                    key={user.id}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => setDetailUserId(user.id)}
                  >
                    <div className="flex items-start gap-3">
                      <PersonAvatar name={user.fullName} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-800">
                          {user.fullName}
                          {isSelf(user) && <span className="ml-1.5 text-xs font-normal text-brand-600">(You)</span>}
                        </p>
                        <p className="truncate text-xs text-slate-500">{user.email}</p>
                      </div>
                      {renderActions(user)}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                      {renderRoleBadge(user.role)}
                      <span className="text-xs text-slate-400">Joined {formatDate(user.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {!loading && users.length > 0 && (
            <Pagination
              totalItems={pagination.total}
              currentPage={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          )}
        </Card>
      </div>

      <Modal
        isOpen={showCreate}
        onClose={() => !creating && setShowCreate(false)}
        title="Add User"
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowCreate(false)} disabled={creating}>Cancel</Button>,
          <Button key="s" type="submit" form="user-create-form" disabled={creating}>{creating ? 'Creating…' : 'Create User'}</Button>,
        ]}
      >
        {createError && <div className="mb-4"><ErrorBanner onClose={() => setCreateError('')}>{createError}</ErrorBanner></div>}
        <form id="user-create-form" onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              value={createForm.fullName}
              onChange={event => setCreateForm({ ...createForm, fullName: event.target.value })}
              required
              placeholder="e.g. Jane Wanjiku"
            />
            <Input
              label="Email Address"
              type="email"
              value={createForm.email}
              onChange={event => setCreateForm({ ...createForm, email: event.target.value })}
              required
              placeholder="e.g. jane@school.ac.ke"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <PasswordField
              label="Password"
              value={createForm.password}
              onChange={event => setCreateForm({ ...createForm, password: event.target.value })}
              required
              minLength={10}
              placeholder="At least 10 characters"
              hint="Share this password securely with the user. They can change it later."
            />
            <div className="space-y-1.5">
              <Select
                label="Role"
                value={createForm.role}
                onChange={event => setCreateForm({ ...createForm, role: event.target.value })}
                required
                options={ROLE_OPTIONS}
                placeholder="Select role"
              />
              <p className="text-xs text-slate-400">{ROLE_META[createForm.role]?.description ?? 'Select a role for this account.'}</p>
            </div>
          </div>
          <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-xs text-slate-500">
            Accounts are scoped to your school only. Parents and teachers also need their profile records to access those modules.
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editUser)}
        onClose={closeEdit}
        title={editUser ? `Edit User — ${editUser.fullName}` : 'Edit User'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={closeEdit} disabled={editing}>Cancel</Button>,
          <Button key="s" type="submit" form="user-edit-form" disabled={editing}>{editing ? 'Saving…' : 'Update User'}</Button>,
        ]}
      >
        {editError && <div className="mb-4"><ErrorBanner onClose={() => setEditError('')}>{editError}</ErrorBanner></div>}
        <form id="user-edit-form" onSubmit={handleEdit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              value={editForm.fullName}
              onChange={event => setEditForm({ ...editForm, fullName: event.target.value })}
              required
            />
            <Input
              label="Email Address"
              type="email"
              value={editForm.email}
              onChange={event => setEditForm({ ...editForm, email: event.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Select
              label="Role"
              value={editForm.role}
              onChange={event => setEditForm({ ...editForm, role: event.target.value })}
              disabled={isSelf(editUser)}
              required
              options={ROLE_OPTIONS}
              placeholder="Select role"
            />
            {isSelf(editUser) ? (
              <p className="text-xs text-amber-600">You cannot change your own role.</p>
            ) : (
              <p className="text-xs text-slate-400">{ROLE_META[editForm.role]?.description ?? 'Select a role for this account.'}</p>
            )}
          </div>
          <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-xs text-slate-500">
            Use Reset Password to set a new password for this user.
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(resetUser)}
        onClose={closeReset}
        title="Reset Password"
        size="md"
        actions={resetDone ? [
          <Button key="d" onClick={closeReset}>Done</Button>,
        ] : [
          <Button key="c" variant="secondary" onClick={closeReset} disabled={resetting}>Cancel</Button>,
          <Button key="r" type="submit" form="user-reset-form" disabled={resetting}>{resetting ? 'Resetting…' : 'Reset Password'}</Button>,
        ]}
      >
        {resetDone ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Password reset successfully</p>
              <p className="mt-1 text-sm text-slate-500">
                The password for <strong>{resetUser?.fullName}</strong> has been updated. Any existing sessions will be signed out.
              </p>
            </div>
          </div>
        ) : (
          <form id="user-reset-form" onSubmit={handleReset} className="space-y-4">
            <p className="text-sm text-slate-600">
              Set a new password for <strong>{resetUser?.fullName}</strong> ({resetUser?.email}).
            </p>
            {isSelf(resetUser) && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
                You are resetting your own password. Existing sessions for this account will be signed out.
              </p>
            )}
            {resetError && <ErrorBanner onClose={() => setResetError('')}>{resetError}</ErrorBanner>}
            <PasswordField
              label="New Password"
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              required
              minLength={10}
              placeholder="At least 10 characters"
              hint="The user will sign in with this new password."
            />
          </form>
        )}
      </Modal>

      <DetailDrawer
        open={Boolean(detailUser)}
        onClose={() => setDetailUserId(null)}
        title={detailUser?.fullName ?? 'User details'}
        subtitle={detailUser?.email ?? null}
        leading={detailUser ? <PersonAvatar name={detailUser.fullName} size="lg" /> : null}
        footer={detailUser && (
          <>
            <Button variant="secondary" onClick={() => setDetailUserId(null)}>Close</Button>
            <Button variant="secondary" onClick={() => openReset(detailUser)}>
              <Key className="h-4 w-4" />Reset Password
            </Button>
            {!(detailUser.role === 'PLATFORM_ADMIN' && currentUser?.role !== 'PLATFORM_ADMIN') && (
              <Button onClick={() => { const target = detailUser; setDetailUserId(null); openEdit(target) }}>
                <Edit2 className="h-4 w-4" />Edit User
              </Button>
            )}
          </>
        )}
      >
        {detailUser && (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-surface-200 bg-surface-50 p-4">
              <InfoField label="Email">{detailUser.email}</InfoField>
              <InfoField label="Role">{renderRoleBadge(detailUser.role)}</InfoField>
              <InfoField label="Account ID">#{detailUser.id}</InfoField>
              <InfoField label="Created">{formatDate(detailUser.createdAt)}</InfoField>
            </div>

            <div className="rounded-xl border border-surface-200 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Role access</p>
              <p className="mt-1 text-sm text-slate-600">
                {ROLE_META[detailUser.role]?.description ?? 'School-scoped system account.'}
              </p>
            </div>

            <div className="space-y-1 text-xs text-slate-400">
              <p>Last updated: {formatDate(detailUser.updatedAt)}</p>
              {isSelf(detailUser) && <p className="text-brand-600">This is your own account.</p>}
            </div>
          </>
        )}
      </DetailDrawer>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete User"
        message={`This will permanently remove the login account for ${deleteTarget?.fullName ?? 'this user'}. Accounts linked to other records cannot be deleted until those records are removed.`}
        confirmLabel="Delete User"
      />
    </Layout>
  )
}
