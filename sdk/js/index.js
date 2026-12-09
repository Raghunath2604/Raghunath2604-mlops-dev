/**
 * mlopsde.me JavaScript SDK
 */

export class MLOpsClient {
  constructor(apiKey, baseUrl = 'https://mlopsde.me/v1') {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async _request(method, endpoint, body = null, params = null) {
    const url = new URL(`${this.baseUrl}${endpoint}`);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) url.searchParams.append(key, value);
      });
    }

    const headers = {
      'Authorization': `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json'
    };

    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);

    const res = await fetch(url.toString(), options);
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`MLOps API Error ${res.status}: ${errorText}`);
    }
    return res.json();
  }

  async status() {
    return this._request('GET', '/status');
  }

  async audit(options = {}) {
    return this._request('GET', '/audit', null, options);
  }

  async deploy(modelName, tag, target, options = {}) {
    return this._request('POST', '/deployments', {
      model_name: modelName,
      model_tag: tag,
      target,
      ...options
    });
  }
}

export class MLOpsAgent {
  constructor(apiKey, deviceName, hwClass, baseUrl = 'http://localhost:8000/v1') {
    this.apiKey = apiKey;
    this.deviceName = deviceName;
    this.hwClass = hwClass;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.deviceId = `dev_${Math.random().toString(16).slice(2, 14)}`;
    this.running = false;
    this.driftScore = 0;
    this.inferenceCount = 0;
  }

  async start() {
    console.log(`[MLOps] Starting Agent for ${this.deviceName} (${this.deviceId})...`);
    this.running = true;
    this.confs = [];

    // Register the device and store the authoritative server-assigned device ID
    try {
      const regRes = await fetch(`${this.baseUrl}/devices/register`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: this.deviceName,
          hw_class: this.hwClass
        })
      });
      if (regRes.ok) {
        const regJson = await regRes.json();
        const assigned = regJson.device_id || (regJson.data && regJson.data.id);
        if (assigned) this.deviceId = assigned;
      }
    } catch (e) {
      console.error(`[MLOps] Failed to register device: ${e}`);
    }

    this._heartbeatLoop();
  }

  stop() {
    this.running = false;
  }

  logInference(inputData, outputData) {
    this.inferenceCount++;
    const conf = (outputData && typeof outputData.confidence === 'number') ? outputData.confidence : 1.0;
    this.confs = this.confs || [];
    this.confs.push(conf);
    if (this.confs.length > 100) this.confs.shift();
    const lowConfRatio = this.confs.filter((c) => c < 0.6).length / this.confs.length;
    this.driftScore = Number((lowConfRatio * 0.85).toFixed(4));
  }

  async _heartbeatLoop() {
    const os = typeof process !== 'undefined' && process.versions?.node ? await import('node:os') : null;
    while (this.running) {
      try {
        let ramMb = 0;
        let cpuPct = 0;
        if (os) {
          const total = os.totalmem();
          const free = os.freemem();
          ramMb = Math.round((total - free) / (1024 * 1024));
          const load1 = (os.loadavg && os.loadavg()[0]) || 0;
          const cores = (os.cpus && os.cpus().length) || 1;
          cpuPct = Math.min(100, Number(((load1 / cores) * 100).toFixed(1)));
        }
        const payload = {
          ram_mb: ramMb,
          cpu_pct: cpuPct,
          temp_c: -1.0,
          drift_score: this.driftScore,
          inferences_since_last: this.inferenceCount,
          model_name: this.activeModel,
          model_tag: this.activeTag
        };

        const res = await fetch(`${this.baseUrl}/devices/${this.deviceId}/ping`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          const data = await res.json();
          this.inferenceCount = 0;
          // the ping endpoint doesn't currently return deployment in the response in the new API
        }
      } catch (e) {
        // Silent fail for offline-first resilience
      }
      // Wait 10 seconds (in real world, 60 seconds)
      await new Promise(r => setTimeout(r, 10000));
    }
  }
}
