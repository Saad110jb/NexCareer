import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // Ramp-up to 50 users
    { duration: '1m', target: 200 },    // Ramp-up to 200 concurrent VUs
    { duration: '2m', target: 200 },    // Sustained load at 200 VUs
    { duration: '30s', target: 0 },     // Ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<800'],  // 95% of requests must complete below 800ms
    http_req_failed: ['rate<0.01'],    // Failure rate under 1%
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';

export default function () {
  const headers = {
    'Accept': 'application/json',
    'User-Agent': 'k6-load-test/2.0.0',
  };

  // 1. Health check read endpoint
  const healthRes = http.get(`${BASE_URL}/api/v1/health/live`, { headers });
  check(healthRes, {
    'health check status is 200': (r) => r.status === 200,
    'has security headers': (r) =>
      r.headers['X-Content-Type-Options'] === 'nosniff' &&
      r.headers['X-Frame-Options'] === 'DENY',
  });

  // 2. Public / Catalog read endpoint
  const coursesRes = http.get(`${BASE_URL}/api/v1/catalog/courses?page=1&page_size=20`, { headers });
  check(coursesRes, {
    'catalog courses status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });

  // 3. Market overview read endpoint
  const marketRes = http.get(`${BASE_URL}/api/v1/market/trends`, { headers });
  check(marketRes, {
    'market trends status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });

  sleep(1);
}
