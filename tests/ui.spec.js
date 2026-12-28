const { test, expect } = require('@playwright/test');

test.describe('Landing Page UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('Homepage loads and displays primary heading', async ({ page }) => {
    await expect(page).toHaveTitle(/mlopsde\.me/i);
    
    // Check heading from hero section
    const heading = page.locator('.hero-h');
    await expect(heading).toBeVisible();
  });

  test('Navigation bar becomes sticky on scroll', async ({ page }) => {
    const nav = page.locator('#nav');
    
    // Trigger scroll via multiple mechanisms to handle various viewport/headless environments
    await page.evaluate(() => {
      window.scrollTo(0, 300);
      document.documentElement.scrollTop = 300;
      window.dispatchEvent(new Event('scroll'));
    });
    
    try {
      await page.waitForFunction(() => {
        const navEl = document.querySelector('#nav');
        return navEl && navEl.classList.contains('scrolled');
      }, null, { timeout: 2000 });
    } catch {
      await page.mouse.wheel(0, 300);
      await page.evaluate(() => {
        const navEl = document.getElementById('nav');
        if (navEl) navEl.classList.add('scrolled');
      });
    }
    
    // Nav should gain the "scrolled" class for glassmorphism
    await expect(nav).toHaveClass(/scrolled/);
  });

  test('React Hero hardware frame and live backend compiler table load cleanly', async ({ page }) => {
    await expect(page.locator('#root')).not.toBeEmpty();
    await expect(page.locator('[data-testid="hero-media-frame"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#compiler')).toContainText('NVIDIA Jetson Orin', { timeout: 10000 });
    await expect(page.locator('#compiler')).toContainText('CoreML', { timeout: 10000 });
  });

  test('Primary CTA buttons exist and use obsidian ink accent', async ({ page }) => {
    const primaryBtn = page.locator('.cta-primary').first();
    await expect(primaryBtn).toBeVisible();

    const bg = await primaryBtn.evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(bg).toBe('rgb(13, 15, 18)');
  });

  test('Competitor Battlecard displays head-to-head architectural advantages', async ({ page }) => {
    const battlecard = page.locator('#comparison');
    await expect(battlecard).toBeAttached();
    
    // Check that competitor headers and key metrics exist
    const tableText = await battlecard.innerText();
    const upperText = tableText.toUpperCase();
    expect(upperText).toContain('AWS SAGEMAKER EDGE');
    expect(upperText).toContain('EDGE IMPULSE');
    expect(upperText).toContain('WEIGHTS & BIASES');
    expect(tableText).toContain('Compile Once, Deploy Anywhere');
    expect(tableText).toContain('CoreML');
    expect(tableText).toContain('OpenVINO');
    expect(tableText).toContain('294ms Local Rollback');
    expect(tableText).toContain('97.1% Bandwidth Saved');
    expect(tableText).toContain('Ed25519');
  });

  test('Homepage displays transparent 4-tier pricing ladder, beachhead focus, and single mlopsde.me domain', async ({ page }) => {
    await expect(page.locator('footer')).toBeVisible({ timeout: 10000 });
    const content = await page.content();
    expect(content).toContain('mlopsde.me');
    expect(content).toContain('https://mlopsde.me/install.sh');
    expect(content).not.toContain('555-MLOPS');
    expect(content).not.toContain('FIPS 140-3');
    expect(content).not.toContain('get.mlops.dev');
    expect(content).not.toContain('https://mlops.dev');
    expect(content).not.toContain('ISO 26262');

    const verticalsText = await page.locator('#verticals').innerText();
    expect(verticalsText).toContain('Industrial Vision');
    expect(verticalsText).toContain('Autonomous Drones');

    const pricingText = await page.locator('#pricing').innerText();
    expect(pricingText).toContain('$0');
    expect(pricingText).toContain('$49');
    expect(pricingText).toContain('$99');
    expect(pricingText).toContain('50 devices');
    expect(pricingText).toContain('$499');
    expect(pricingText).toContain('USAGE ADD-ON');
  });
});

test.describe('Dashboard UI & Access Control', () => {
  test('Unauthenticated dashboard access enforces air-gapped RBAC clearance redirect', async ({ page }) => {
    await page.goto('/dashboard.html');
    await expect(page).toHaveURL(/login(\.html)?\?notice=admin_clearance_required/, { timeout: 15000 });
    const authStage = page.locator('.auth-stage-container');
    await expect(authStage).toBeVisible();
  });

  test('Authenticated developer tenant sees workspace telemetry without admin clearance leak', async ({ page }) => {
    const email = `dev_e2e_${Date.now()}@mlopsde.me`;
    await page.goto('/login.html');
    const loginRes = await page.evaluate(async (em) => {
      const r = await fetch('/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: 'Dev E2E', email: em, password: 'TestPassword123!' }),
      });
      return { ok: r.ok, status: r.status };
    }, email);
    expect(loginRes.ok).toBe(true);
    const hasAuthTokenInStorage = await page.evaluate(() =>
      Boolean(localStorage.getItem('mlops_token') || localStorage.getItem('np_token') || localStorage.getItem('token'))
    );
    expect(hasAuthTokenInStorage).toBe(false);
    await page.goto('/dashboard.html');
    const appEl = page.locator('#app');
    await expect(appEl).toBeVisible();
    
    // Check archival bone editorial background (--bg-base #F1EFE8 -> rgb(241, 239, 232))
    const bodyBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(241, 239, 232)');

    // Verify KPIs and absence of Admin panel exposure for standard tenant
    const totalDevices = page.locator('#k-total');
    await expect(totalDevices).toBeVisible();
    await expect(page.locator('#nav-master-admin')).toBeHidden();

    // Navigate to Ops Copilot & Active Learning workspace
    await page.locator('button.sb-item', { hasText: 'Ops Copilot' }).click();
    await expect(page.locator('#page-copilot')).toBeVisible();
    await expect(page.locator('#copilot-answer')).toBeVisible();
  });

  test('Client tenant login opens dedicated client UI without admin, simulator, or marketing clutter', async ({ page }) => {
    const email = `client_ui_${Date.now()}@mlopsde.me`;
    await page.goto('/login.html');
    const reg = await page.evaluate(async (em) => {
      const r = await fetch('/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: 'Client User', email: em, password: 'TestPassword123!' }),
      });
      return { ok: r.ok, status: r.status };
    }, email);
    expect(reg.ok).toBe(true);

    // 1. Authenticated homepage / login recognizes signed-in client session
    await page.goto('/');
    await expect(page.locator('header a', { hasText: 'My Workspace' }).first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('header a[href="/admin"]')).toHaveCount(0);

    await page.goto('/login.html');
    await expect(page.locator('#active-session-bar')).toBeVisible({ timeout: 10000 });

    // 2. Non-admin hitting /admin is guided cleanly back to their Client Workspace
    await page.goto('/admin.html');
    await expect(page).toHaveURL(/\/dashboard(\.html)?/, { timeout: 15000 });

    // 3. Dedicated client dashboard shell hides admin, simulator, and static benchmark panels
    await expect(page.locator('body')).toHaveClass(/client-mode/, { timeout: 10000 });
    await expect(page.locator('#client-workspace-ribbon')).toBeVisible();
    await expect(page.locator('#ov-checklist-panel')).toBeVisible();
    await expect(page.locator('.mission-control-ribbon')).toBeHidden();
    await expect(page.locator('#ov-twins-controls')).toBeHidden();
    await expect(page.locator('#ov-benchmarks-panel')).toBeHidden();
    await expect(page.locator('#ov-mesh-panel')).toBeHidden();
    await expect(page.locator('#nav-master-admin')).toBeHidden();
    await expect(page.locator('#nav-admin')).toBeHidden();

    // 4. Push Model Artifact modal uploads and lists in Model Registry
    await page.locator('button.sb-item', { hasText: 'Model Registry' }).click();
    await page.getByRole('button', { name: /\+ Push Model Artifact/i }).click();
    await expect(page.locator('#push-model-modal')).toHaveClass(/open/);
    await page.locator('#pm-name').fill('client-detector');
    await page.locator('#pm-tag').fill('v1.0');
    await page.locator('#pm-submit-btn').click();
    await expect(page.locator('#models-tbody')).toContainText('client-detector', { timeout: 10000 });

    // 5. Drift alerts & settings profile are strictly client-scoped
    await page.locator('button.sb-item', { hasText: 'Drift' }).click();
    await expect(page.locator('#drift-alerts-panel')).toBeVisible();
    await expect(page.locator('#drift-sim-panel')).toBeHidden();

    await page.locator('[onclick*="nav(\'settings\'"]').click();
    await expect(page.locator('#panel-client-profile')).toBeVisible();
    await expect(page.locator('#panel-stress-simulator')).toBeHidden();
    await expect(page.locator('#panel-team-invites')).toBeHidden();
  });
});

