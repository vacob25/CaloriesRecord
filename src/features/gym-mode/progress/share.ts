/** Condivide un testo (foglio di condivisione), altrimenti lo copia; se nemmeno gli appunti rispondono, lo restituisce da mostrare. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'manual' | 'cancelled'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'manual'
  }
}

/** Condivide un file (su iPhone scaricare dalla PWA è inaffidabile); senza foglio di condivisione prova il download, poi il testo. */
export async function shareFile(name: string, type: string, content: string): Promise<'shared' | 'downloaded' | 'manual' | 'cancelled'> {
  const file = new File([content], name, { type })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return 'downloaded'
  } catch {
    return 'manual'
  }
}
