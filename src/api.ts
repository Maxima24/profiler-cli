import { loadCredentials, saveCredentials, clearCredentials } from './credentials';

const BACKEND_URL = process.env.INSIGHTA_API_URL || 'http://localhost:8080';

async function tryRefresh(refreshToken: string): Promise<boolean> {
  try {
    const res = await fetch(`${BACKEND_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data.access_token) return false;
    const creds = loadCredentials()!;
    saveCredentials({
      ...creds,
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    return true;
  } catch {
    return false;
  }
}

export async function apiRequest(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<any> {
  const creds = loadCredentials();
  if (!creds) {
    console.error('Not logged in. Run: insighta login');
    process.exit(1);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-API-Version': '1',
    Authorization: `Bearer ${creds.access_token}`,
    ...(options.headers as Record<string, string>),
  };

  const res = await fetch(`${BACKEND_URL}${path}`, { ...options, headers });

  if (res.status === 401 && retry) {
    const refreshed = await tryRefresh(creds.refresh_token);
    if (refreshed) return apiRequest(path, options, false);
    console.error('Session expired. Run: insighta login');
    clearCredentials();
    process.exit(1);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }

  // Handle CSV
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    return { __csv: true, data: await res.text(), headers: res.headers };
  }

  return res.json();
}

export const apiGet = (path: string, params?: Record<string, string>) => {
  const url = params ? `${path}?${new URLSearchParams(params).toString()}` : path;
  return apiRequest(url, { method: 'GET' });
};

export const apiPost = (path: string, body: any) =>
  apiRequest(path, { method: 'POST', body: JSON.stringify(body) });

export const apiDelete = (path: string) =>
  apiRequest(path, { method: 'DELETE' });