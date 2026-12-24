/**
 * Facebook, Messenger, Instagram and similar apps open links in a small browser of their own.
 * Google refuses to log people in there, so they have to move to a real browser.
 */
export function inAppBrowser(): 'android' | 'ios' | null {
  if (typeof navigator === 'undefined') return null;
  const agent = navigator.userAgent;
  if (!/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat|LinkedInApp|; wv\)/i.test(agent)) return null;
  return /android/i.test(agent) ? 'android' : 'ios';
}

/** Opens this page in Chrome on Android. */
export const chromeLink = () =>
  `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.href)};end`;
