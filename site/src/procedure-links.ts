export function readProcedureLink(line: string) {
  const match = /^\s*\[([^\[\]]+)\]\((https:\/\/[^\s\\]+)\)\s*$/u.exec(line)
  if (!match) return null

  try {
    const url = new URL(match[2])
    const label = match[1].trim()
    if (!label || url.protocol !== 'https:' || url.username || url.password) return null
    return { label, href: url.href }
  } catch {
    return null
  }
}
