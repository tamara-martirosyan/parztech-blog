export function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeXml(text: string) {
  return escapeHtml(text).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
