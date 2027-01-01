// Node tests execute the actual inline console code with lightweight DOM/network doubles.
// They complement (not replace) the browser Playwright suite.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const dashboard = fs.readFileSync(path.join(root, 'frontend/dashboard.html'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'frontend/admin.html'), 'utf8');
function section(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'source section missing');
  return source.slice(a, b);
}
function context(extra = {}) {
  const elements = new Map();
  return vm.createContext({
    URLSearchParams, AbortController, setTimeout, clearTimeout, FormData, console,
    document: { cookie: '', getElementById(id) {
      if (!elements.has(id)) elements.set(id, {value: '', textContent: '', innerHTML: '', disabled: false});
      return elements.get(id);
    } },
    window: {}, ...extra
  });
}

test('admin operator paging discards stale results and queries the server', async () => {
  const pending = [];
  const rendered = [];
  const ctx = context({
    API: '/v1', allUsers: [],
    authFetch: (url) => new Promise(resolve => pending.push({url, resolve})),
    renderUsers: (rows) => rendered.push(rows),
  });
  vm.runInContext(section(admin, 'const USER_PAGE_SIZE', '\nfunction renderUsers('), ctx);
  const first = vm.runInContext('loadUsers()', ctx);
  ctx.document.getElementById('user-search').value = 'new operator';
  const second = vm.runInContext('loadUsers()', ctx);
  assert.match(pending[1].url, /q=new\+operator/);
  pending[1].resolve({ok:true, json: async () => ({success:true, users:[{id:'new'}], total: 60})});
  await second;
  pending[0].resolve({ok:true, json: async () => ({success:true, users:[{id:'old'}], total: 1})});
  await first;
  assert.equal(rendered.length, 1);
  assert.equal(rendered[0][0].id, 'new');
  assert.equal(ctx.document.getElementById('users-next').disabled, false);
  const next = vm.runInContext('changeUserPage(1)', ctx);
  assert.match(pending[2].url, /offset=50/);
  pending[2].resolve({ok:true, json: async () => ({success:true, users:[{id:'page2'}], total: 60})});
  await next;
  assert.match(ctx.document.getElementById('users-page-status').textContent, /51–51 of 60/);
});

test('dashboard load-more follows cursor and offset pagination without cycling', async () => {
  const paths = [];
  const ctx = context({apiFetch: async (url) => {
    paths.push(url);
    if (url.includes('cursor=c1')) return {data:[{id:'second'}], has_more:false};
    if (url.includes('offset=1')) return {data:[{id:'v2'}], has_more:false};
    if (url.startsWith('/models')) return {data:[{id:'v1'}], has_more:true, next_offset:1};
    return {data:[{id:'first'}], has_more:true, next_cursor:'c1', total: 2};
  }});
  vm.runInContext(section(dashboard, 'const consolePages =', '\nasync function loadDevices('), ctx);
  const first = await vm.runInContext("readConsolePages('dev','/devices',1,false,false)", ctx);
  assert.equal(first.data.length, 1);
  const expanded = await vm.runInContext("readConsolePages('dev','/devices',1,false,true)", ctx);
  assert.equal(expanded.data.length, 2);
  assert.ok(paths.some(p => p.includes('cursor=c1')));
  await vm.runInContext("readConsolePages('models','/models',1,true,false)", ctx);
  const models = await vm.runInContext("readConsolePages('models','/models',1,true,true)", ctx);
  assert.equal(models.data.length, 2);
  assert.ok(paths.some(p => p.includes('offset=1')));
});

test('mutation invalidation prevents a late GET from poisoning the read cache', async () => {
  let lateResponse;
  let calls = 0;
  const ctx = context({
    API: '/v1',
    fetch: async (_url, options) => {
      calls++;
      if (calls === 1) return new Promise(resolve => { lateResponse = resolve; });
      return new Response(JSON.stringify({value: options.method === 'POST' ? 'written' : 'fresh'}), {status:200});
    },
  });
  vm.runInContext(section(dashboard, 'const _apiCache =', '\nfunction showToast('), ctx);
  const old = vm.runInContext("apiFetch('/devices')", ctx);
  await vm.runInContext("apiFetch('/devices', {method:'POST', body:'{}'})", ctx);
  lateResponse(new Response(JSON.stringify({value:'stale'}), {status:200}));
  await old;
  const fresh = await vm.runInContext("apiFetch('/devices')", ctx);
  assert.equal(fresh.value, 'fresh');
  assert.equal(calls, 3);
});

test('failed optimistic preference update restores confirmed settings', async () => {
  const notices = [];
  const initial = {drift_email: true, rollback_email:true, billing_email:true, slack_webhook:false, generic_webhook:false, marketing_email:false};
  const ctx = context({
    ST: {_lastNotifPrefs: initial},
    apiFetch: async () => {throw new Error('failed');},
    showToast: (msg) => notices.push(msg),
  });
  const checkbox = ctx.document.getElementById('pref-drift-email');
  checkbox.checked = false;
  vm.runInContext(section(dashboard, 'async function saveNotifPrefs()', '\nasync function loadScopedKeys()'), ctx);
  await vm.runInContext('saveNotifPrefs()', ctx);
  assert.equal(checkbox.checked, true);
  assert.equal(checkbox.disabled, false);
  assert.equal(ctx.ST._savingNotifPrefs, false);
  assert.match(notices[0], /could not be confirmed/i);
});
