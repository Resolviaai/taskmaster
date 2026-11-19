/**
 * Browser & OS Notification Helper for Taskmaster (PWA & Desktop).
 *
 * Uses the Web Notifications API to trigger native Windows / macOS / Android / iOS
 * system notifications when the co-founder sends a message, assigns a task, or uploads a memo.
 */

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (!isBrowserNotificationSupported()) return 'denied';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isBrowserNotificationSupported()) return 'denied';

  try {
    if (Notification.permission === 'granted') {
      return 'granted';
    }
    const result = await Notification.requestPermission();
    return result;
  } catch (err) {
    console.warn('[browser-notifications] permission request failed:', err);
    return 'denied';
  }
}

export interface ShowNotificationOptions {
  body?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  data?: {
    url?: string;
    [key: string]: unknown;
  };
}

export function showBrowserNotification(
  title: string,
  options: ShowNotificationOptions = {},
): Notification | null {
  if (!isBrowserNotificationSupported()) return null;
  if (Notification.permission !== 'granted') return null;

  try {
    const notification = new Notification(title, {
      body: options.body,
      tag: options.tag,
      icon: options.icon ?? '/pwa-192x192.png',
      badge: options.badge ?? '/pwa-192x192.png',
      data: options.data,
    });

    notification.onclick = (event) => {
      event.preventDefault();
      window.focus();
      if (options.data?.url) {
        window.location.href = options.data.url;
      }
      notification.close();
    };

    return notification;
  } catch (err) {
    console.warn('[browser-notifications] failed to dispatch native notification:', err);
    return null;
  }
}
