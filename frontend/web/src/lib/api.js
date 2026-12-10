export async function fetchPublicPreview() {
  const res = await fetch('/v1/public/preview', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Preview HTTP ${res.status}`);
  return res.json();
}

export async function compileModel(payload) {
  const res = await fetch('/v1/compiler/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Compiler HTTP ${res.status}`);
  return body;
}

export async function runCopilotQuery(question) {
  const res = await fetch('/v1/public/copilot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ question }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Copilot HTTP ${res.status}`);
  return body;
}

export async function evaluateWatchdogStep(payload) {
  const res = await fetch('/v1/public/watchdog-step', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Watchdog HTTP ${res.status}`);
  return body;
}

export async function joinWaitlist(payload) {
  const res = await fetch('/api/waitlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Waitlist HTTP ${res.status}`);
  return body;
}

export async function fetchAuthSession() {
  try {
    const res = await fetch('/v1/auth/session', {
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data && data.authenticated && data.user) return data.user;
    return null;
  } catch {
    return null;
  }
}

export async function logoutSession() {
  try {
    await fetch('/v1/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {}
  try {
    ['np_user', 'mlops_user', 'mlops_token', 'token', 'np_token', 'np_api_key'].forEach((k) =>
      window.localStorage.removeItem(k)
    );
  } catch {}
}
