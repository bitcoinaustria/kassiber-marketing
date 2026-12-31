// Some tablets report a desktop Mac user agent. Android also identifies as Linux.
export function desktopPlatform() {
  const ua = navigator.userAgent;
  if (/Android|Mobile|iPhone|iPad|iPod|CrOS/i.test(ua)) return;
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints <= 1) return "mac";
  if (/Windows NT/i.test(ua) && /Win64|x64|WOW64/i.test(ua) && !/ARM/i.test(ua)) return "win";
  if (/Linux (?:x86_64|amd64)/i.test(ua)) return "linux";
}
