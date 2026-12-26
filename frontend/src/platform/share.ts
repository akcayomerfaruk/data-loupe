/** Metni panoya yazar. Tarayıcı izin vermezse `false` döner. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Cihazın paylaşım menüsü var mı? Bazı masaüstü tarayıcılarda yoktur. */
export const canShare = () => typeof navigator.share === 'function'

/** Paylaşım menüsünü açar. Kullanıcının vazgeçmesi hata sayılmaz. */
export async function shareText(title: string, text: string) {
  try {
    await navigator.share({ title, text })
    return true
  } catch (reason) {
    return reason instanceof DOMException && reason.name === 'AbortError'
  }
}

/** Cihaz bu türde bir dosyayı paylaşım menüsüyle gönderebiliyor mu? */
export function canShareFile(type: string) {
  if (!canShare() || typeof navigator.canShare !== 'function') return false
  return navigator.canShare({ files: [new File([''], 'x.pdf', { type })] })
}

/** Dosyayı paylaşım menüsüyle açar. Kullanıcının vazgeçmesi hata sayılmaz. */
export async function shareFile(file: File) {
  try {
    await navigator.share({ files: [file], title: file.name })
    return true
  } catch (reason) {
    return reason instanceof DOMException && reason.name === 'AbortError'
  }
}

/** Dosyayı tarayıcının indirme klasörüne kaydeder. */
export function saveFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // Bazı tarayıcılar dosyayı tıklamadan sonra okur.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
