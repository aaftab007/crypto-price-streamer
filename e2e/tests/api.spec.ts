import { test, expect } from '@playwright/test';

test.describe('Health API', () => {
  test('GET /health returns metrics with registry and bus', async ({ request }) => {
    const res = await request.get('http://localhost:8080/health');
    expect(res.ok()).toBeTruthy();
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.registry).toBeTruthy();
    expect(json.bus).toBeTruthy();
    expect(Array.isArray(json.registry.tickers)).toBeTruthy();
  });
});


