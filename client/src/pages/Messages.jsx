import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  MessageSquare, Reply, Send, ArrowLeft, RefreshCw, Inbox as InboxIcon,
} from 'lucide-react'
import {
  Card, Button, Input, TextArea, EmptyState, Skeleton, PageHeader, Badge,
} from '../components/ui'
import {
  DirectorySearch, ErrorBanner, PersonAvatar,
} from '../components/directory'
import { messageAPI, apiErrorMessage } from '../api'
import { notifyError, notifySuccess } from '../utils/toast'
import { useAuthStore } from '../store'

const ROLE_LABEL = {
  ADMIN: 'Admin',
  TEACHER: 'Teacher',
  PARENT: 'Parent',
  STUDENT: 'Student',
  PLATFORM_ADMIN: 'Platform',
}
const ROLE_BADGE = {
  ADMIN: 'brand',
  TEACHER: 'success',
  PARENT: 'purple',
  STUDENT: 'warning',
  PLATFORM_ADMIN: 'gray',
}

const formatListDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString('en-KE', { day: '2-digit', month: 'short' })
}

const formatFullDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Messages() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'

  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)

  const [replySubject, setReplySubject] = useState('')
  const [replyText, setReplyText] = useState('')
  const [replyError, setReplyError] = useState('')
  const [sending, setSending] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setPageError('')
    try {
      const { data } = await messageAPI.getInbox()
      setMessages(data?.data ?? [])
    } catch (err) {
      setPageError(apiErrorMessage(err, 'Failed to load messages.'))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const selected = useMemo(
    () => messages.find(message => message.id === selectedId) ?? null,
    [messages, selectedId],
  )

  const selectedIsMine = selected?.sender?.id === user?.id
  const replyTarget = selected ? (selectedIsMine ? selected.recipient : selected.sender) : null
  const canReply = Boolean(replyTarget?.id && replyTarget.id !== user?.id)

  const counts = useMemo(() => ({
    all: messages.length,
    unread: messages.filter(message => !message.isRead).length,
    sent: messages.filter(message => message.sender?.id === user?.id).length,
  }), [messages, user?.id])

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase()
    return messages.filter(message => {
      if (filter === 'unread' && message.isRead) return false
      if (filter === 'sent' && message.sender?.id !== user?.id) return false
      if (!q) return true
      return [
        message.subject,
        message.content,
        message.sender?.fullName,
        message.recipient?.fullName,
      ].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [messages, search, filter, user?.id])

  const openMessage = async (message) => {
    setSelectedId(message.id)
    setReplyError('')
    setReplyText('')
    setReplySubject(message.subject ? `Re: ${message.subject}` : 'Re: Message')
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    if (!message.isRead) {
      setMessages(current => current.map(item => (
        item.id === message.id ? { ...item, isRead: true } : item
      )))
      try {
        await messageAPI.markRead(message.id)
      } catch (err) {
        setMessages(current => current.map(item => (
          item.id === message.id ? { ...item, isRead: message.isRead } : item
        )))
        notifyError(apiErrorMessage(err, 'Could not mark message as read.'))
      }
    }
  }

  const handleReply = async (event) => {
    event.preventDefault()
    if (!selected || !canReply) return
    const subject = replySubject.trim()
    const content = replyText.trim()
    if (!subject) {
      setReplyError('Subject is required.')
      return
    }
    if (!content) {
      setReplyError('Write a message before sending.')
      return
    }
    setSending(true)
    setReplyError('')
    try {
      await messageAPI.reply({ recipientId: replyTarget.id, subject, content })
      notifySuccess('Reply sent.')
      setReplyText('')
      await load({ silent: true })
    } catch (err) {
      setReplyError(apiErrorMessage(err, 'Could not send the reply.'))
    } finally {
      setSending(false)
    }
  }

  const filterPills = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'unread', label: 'Unread', count: counts.unread },
    ...(isAdmin ? [{ key: 'sent', label: 'Sent', count: counts.sent }] : []),
  ]

  return (
    <Layout>
    <div className="space-y-6">
      <PageHeader
        title="Messages"
        subtitle={`Inbox and school conversations${counts.unread ? ` · ${counts.unread} unread` : ''}`}
        actions={(
          <Button
            variant="secondary"
            className="inline-flex items-center gap-2"
            disabled={loading}
            onClick={() => load()}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        )}
      />

      <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <Card className="p-0 lg:col-span-2">
            <div className="space-y-4 p-4">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-6 w-2/3" />
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex gap-3 py-2">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="hidden p-0 lg:col-span-3 lg:block">
            <div className="space-y-4 p-5">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <Card className={`overflow-hidden p-0 lg:col-span-2 ${selected ? 'hidden lg:block' : ''}`}>
            <div className="space-y-3 border-b border-surface-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <InboxIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-800">Inbox</h2>
                    <p className="text-xs text-slate-400">
                      {counts.all} message{counts.all === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                {counts.unread > 0 && (
                  <Badge variant="brand">{counts.unread} unread</Badge>
                )}
              </div>

              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search sender, subject or content…"
                className=""
              />

              <div className="flex flex-wrap items-center gap-2">
                {filterPills.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      filter === item.key
                        ? 'border-brand-200 bg-brand-50 text-brand-700'
                        : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                    }`}
                  >
                    {item.label}
                    <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold text-slate-500">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {filteredMessages.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title={search.trim() || filter !== 'all' ? 'No messages match' : 'Your inbox is empty'}
                description={search.trim() || filter !== 'all'
                  ? 'Try a different search term or filter.'
                  : 'Messages from parents, staff and the school will appear here.'}
              />
            ) : (
              <div className="divide-y divide-surface-100 lg:max-h-[calc(100vh-19rem)] lg:overflow-y-auto">
                {filteredMessages.map(message => {
                  const active = selected?.id === message.id
                  return (
                    <button
                      key={message.id}
                      type="button"
                      onClick={() => openMessage(message)}
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                        active ? 'bg-brand-50/70' : 'hover:bg-surface-50'
                      }`}
                    >
                      <PersonAvatar name={message.sender?.fullName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`truncate text-sm ${
                            message.isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'
                          }`}>
                            {message.sender?.fullName || 'Unknown sender'}
                          </p>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatListDate(message.createdAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {!message.isRead && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />
                          )}
                          <p className={`truncate text-sm ${
                            message.isRead ? 'text-slate-600' : 'font-medium text-slate-800'
                          }`}>
                            {message.subject}
                          </p>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">{message.content}</p>
                        {message.sender?.role && (
                          <Badge
                            variant={ROLE_BADGE[message.sender.role] ?? 'gray'}
                            className="mt-1.5"
                          >
                            {ROLE_LABEL[message.sender.role] ?? message.sender.role}
                          </Badge>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>

          <div className={`lg:col-span-3 ${selected ? '' : 'hidden lg:block'}`}>
            {!selected ? (
              <Card className="flex min-h-[320px] items-center justify-center p-0">
                <EmptyState
                  icon={MessageSquare}
                  title="Select a message"
                  description="Choose a conversation from the inbox to read it and send a reply."
                />
              </Card>
            ) : (
              <Card className="overflow-hidden p-0">
                <div className="border-b border-surface-200 px-4 py-4 sm:px-5">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800 lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to inbox
                  </button>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900">{selected.subject}</h2>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <PersonAvatar name={selected.sender?.fullName} size="sm" />
                          <span className="font-medium text-slate-700">
                            {selected.sender?.fullName || 'Unknown sender'}
                          </span>
                        </span>
                        {selected.sender?.role && (
                          <Badge variant={ROLE_BADGE[selected.sender.role] ?? 'gray'}>
                            {ROLE_LABEL[selected.sender.role] ?? selected.sender.role}
                          </Badge>
                        )}
                        {(selected.recipient || selected.sender) && (
                          <span className="text-slate-400">
                            to {selectedIsMine
                              ? (selected.recipient?.fullName || '—')
                              : (selected.recipient?.fullName || 'you')}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {formatFullDate(selected.createdAt)}
                      </p>
                    </div>
                    <Badge variant={selected.isRead ? 'gray' : 'brand'} className="shrink-0">
                      {selected.isRead ? 'Read' : 'Unread'}
                    </Badge>
                  </div>
                </div>

                <div className="px-4 py-5 sm:px-5">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {selected.content}
                  </p>
                </div>

                <div className="border-t border-surface-200 bg-surface-50/60 px-4 py-4 sm:px-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Reply className="h-4 w-4 text-brand-600" />
                    <h3 className="text-sm font-semibold text-slate-800">Reply</h3>
                  </div>
                  {!canReply ? (
                    <p className="text-sm text-slate-500">
                      A reply recipient could not be determined for this message.
                    </p>
                  ) : (
                    <form onSubmit={handleReply} className="space-y-3">
                      <ErrorBanner onClose={() => setReplyError('')}>{replyError}</ErrorBanner>
                      <p className="text-xs text-slate-500">
                        Replying to{' '}
                        <span className="font-medium text-slate-700">
                          {replyTarget.fullName || 'recipient'}
                        </span>
                      </p>
                      <Input
                        label="Subject"
                        value={replySubject}
                        onChange={event => setReplySubject(event.target.value)}
                        placeholder="Reply subject"
                      />
                      <TextArea
                        label="Message"
                        rows={4}
                        value={replyText}
                        onChange={event => setReplyText(event.target.value)}
                        placeholder="Write your reply…"
                      />
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          className="inline-flex items-center gap-2"
                          disabled={sending}
                        >
                          <Send className="h-4 w-4" />
                          {sending ? 'Sending…' : 'Send Reply'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
    </Layout>
  )
}
