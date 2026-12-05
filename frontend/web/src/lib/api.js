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
