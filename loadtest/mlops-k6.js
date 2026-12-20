// Pre-launch k6 load test: 2,000 concurrent edge agents polling /v1/agent/heartbeat
// + 500 concurrent web users hitting /, /demo, and /benchmarks.
// Run: BASE_URL=https://mlopsde.me MLOPS_API_KEY=<mlops_dev_token> k6 run loadtest/mlops-k6.js
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = (__ENV.BASE_URL || 'https://mlopsde.me').replace(/\/$/, '');
const TOKEN = __ENV.MLOPS_API_KEY || 'demo';

export const options = {
  scenarios: {
    edge_agents_sync: {
      executor: 'ramping-vus',
      exec: 'edgeAgentSync',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 500 },
        { duration: '2m', target: 2000 },
        { duration: '3m', target: 2000 },
        { duration: '1m', target: 0 },
      ],
    },
    web_visitors: {
      executor: 'ramping-vus',
      exec: 'webBrowse',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 150 },
        { duration: '2m', target: 500 },
        { duration: '3m', target: 500 },
        { duration: '1m', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{scenario:edge_agents_sync}': ['p(99)<300'],
    'http_req_duration{scenario:web_visitors}': ['p(95)<500'],
  },
};

export function edgeAgentSync() {
  const deviceId = `k6-edge-${__VU}`;
  const res = http.post(
    `${BASE}/v1/agent/heartbeat`,
    JSON.stringify({
      device_id: deviceId,
      status: 'online',
      latency_ms: 4.2,
      drift_score: 0.03,
      manifest_hash: 'k6hash0001',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
      },
      timeout: '10s',
    }
  );
  check(res, {
    'heartbeat ok or quota/rate-limited': (r) => r.status === 200 || r.status === 429 || r.status === 402,
  });
  // ±18% jitter around 30s polling interval
  sleep(24.6 + Math.random() * 10.8);
}

export function webBrowse() {
  const routes = ['/', '/demo', '/benchmarks'];
  const path = routes[Math.floor(Math.random() * routes.length)];
  const res = http.get(`${BASE}${path}`, { timeout: '10s' });
  check(res, { 'page 200': (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);
}
