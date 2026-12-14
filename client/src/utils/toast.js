import { toast } from 'react-toastify'

function toastOptions(type, message, options) {
  const toastId = typeof message === 'string' ? `${type}-${message}` : undefined

  return {
    ...options,
    toastId: options.toastId ?? toastId,
    className: options.className ?? `app-toast app-toast--${type}`,
    progressClassName: options.progressClassName ?? `app-toast__progress app-toast__progress--${type}`,
  }
}

export function notifySuccess(message, options = {}) {
  return toast.success(message, toastOptions('success', message, options))
}

export function notifyError(message, options = {}) {
  return toast.error(message, toastOptions('error', message, options))
}
