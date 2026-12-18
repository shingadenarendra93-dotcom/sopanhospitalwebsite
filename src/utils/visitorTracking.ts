import { isAdminLoggedIn } from './opdSlotUtils';

const VISITOR_ID_KEY = 'sopan_anonymous_visitor_id';
const SESSION_ID_KEY = 'sopan_visitor_session_id';

function createRandomIdentifier(prefix: string): string {
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
    return `${prefix}_${window.crypto.randomUUID().replace(/-/g, '')}`;
  }
  const randomPart = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getOrCreateAnonymousVisitorId(): string {
  if (typeof window === 'undefined') return 'v_ssr_fallback';
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = createRandomIdentifier('v');
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return createRandomIdentifier('v');
  }
}

export function getOrCreateVisitorSessionId(): string {
  if (typeof window === 'undefined') return 's_ssr_fallback';
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = createRandomIdentifier('s');
    sessionStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return createRandomIdentifier('s');
  }
}

export function sendVisitorLeaveBeacon(): void {
  if (typeof window === 'undefined') return;
  const sessionId = getOrCreateVisitorSessionId();
  const payload = JSON.stringify({ sessionId });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/visitors/leave', blob);
      return;
    }
  } catch {
    // fallback to fetch keepalive
  }

  fetch('/api/visitors/leave', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true
  }).catch(() => {});
}

export function startSilentVisitorTracking(getFirebaseIdToken?: () => Promise<string | null>): () => void {
  if (typeof window === 'undefined') return () => {};

  const visitorId = getOrCreateAnonymousVisitorId();
  const sessionId = getOrCreateVisitorSessionId();

  const buildHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (getFirebaseIdToken) {
      try {
        const token = await getFirebaseIdToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      } catch {
        // proceed without token
      }
    }
    return headers;
  };

  const trackVisit = async () => {
    if (isAdminLoggedIn()) {
      sendVisitorLeaveBeacon();
      return;
    }
    try {
      const headers = await buildHeaders();
      await fetch('/api/visitors/track', {
        method: 'POST',
        headers,
        body: JSON.stringify({ visitorId, sessionId })
      });
    } catch {
      // silent
    }
  };

  const sendHeartbeat = async () => {
    if (isAdminLoggedIn()) {
      sendVisitorLeaveBeacon();
      return;
    }
    if (document.visibilityState === 'hidden') return;
    try {
      const headers = await buildHeaders();
      await fetch('/api/visitors/heartbeat', {
        method: 'POST',
        headers,
        body: JSON.stringify({ visitorId, sessionId })
      });
    } catch {
      // silent
    }
  };

  // Track once on mount (deduplicated server-side across page refreshes)
  void trackVisit();

  // Periodic heartbeat for live active visitor presence
  const heartbeatInterval = window.setInterval(() => {
    void sendHeartbeat();
  }, 25000);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void sendHeartbeat();
    }
  };

  const handleAdminChange = () => {
    if (isAdminLoggedIn()) {
      sendVisitorLeaveBeacon();
    }
  };

  const handlePageHide = () => {
    sendVisitorLeaveBeacon();
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('sopan_admin_session_changed', handleAdminChange);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handlePageHide);

  return () => {
    window.clearInterval(heartbeatInterval);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('sopan_admin_session_changed', handleAdminChange);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
  };
}
