import { toast } from 'react-toastify'

function toastOptions(type, message, options) {
  const toastId = typeof message === 'string' ? `${type}-${message}` : undefined
  const colors = type === 'success'
    ? { backgroundColor: '#15803d', progressColor: '#bbf7d0' }
    : { backgroundColor: '#b91c1c', progressColor: '#fecaca' }

  return {
    ...options,
    toastId: options.toastId ?? toastId,
    style: { backgroundColor: colors.backgroundColor, color: '#fff' },
    progressStyle: { backgroundColor: colors.progressColor },
  }
}

export function notifySuccess(message, options = {}) {
  return toast.success(message, toastOptions('success', message, options))
}

export function notifyError(message, options = {}) {
  return toast.error(message, toastOptions('error', message, options))
}
