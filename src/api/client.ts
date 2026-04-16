import { Platform } from 'react-native';
import { getApiRequestBases, setDevAndroidSuccessfulBase } from '../config/api';

export type ApiResult<T> =
  | { ok: true; data: T; message?: string }
  | { ok: false; message: string; status?: number };

function sanitizeUser(raw: Record<string, unknown>) {
  const { password: _p, ...rest } = raw;
  return rest as Record<string, unknown>;
}

function isNetworkErrorMessage(msg: string): boolean {
  return (
    msg === 'Network request failed' || msg.toLowerCase().includes('network')
  );
}

async function apiRequestOnce<T>(
  baseUrl: string,
  path: string,
  options: RequestInit & { token?: string | null },
): Promise<ApiResult<T>> {
  const { token, headers: hdr, ...rest } = options;
  const url = `${baseUrl.replace(/\/$/, '')}${path}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(typeof hdr === 'object' && hdr && !(hdr instanceof Headers)
      ? (hdr as Record<string, string>)
      : {}),
  };
  if (!(rest.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...rest, headers });
  const text = await res.text();
  let parsed: { success?: boolean; message?: string; data?: T } = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch {
      const admin404Hint =
        res.status === 404 && path.includes('/api/admin/')
          ? ' Stop Flask on the PC and start it again from backend/ (python app.py) so /api/admin/* routes exist, or fix RELEASE_API_BASE_URL / DEV API host in src/config/api.ts.'
          : '';
      return {
        ok: false,
        message: `Server returned non-JSON (${res.status}). Is the Flask API running on ${baseUrl}?${admin404Hint}`,
        status: res.status,
      };
    }
  }
  if (!res.ok || parsed.success === false) {
    let msg = parsed.message || res.statusText || 'Request failed';
    if (res.status === 404 && path.includes('/api/admin/')) {
      msg =
        `${msg} If this is a new feature: restart the Flask backend from backend/app.py (old process has no /api/admin routes), or point the app at the correct host.`;
    }
    return {
      ok: false,
      message: msg,
      status: res.status,
    };
  }
  return {
    ok: true,
    data: parsed.data as T,
    message: parsed.message,
  };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<ApiResult<T>> {
  const bases = getApiRequestBases();
  let lastNetworkMsg: string | null = null;

  let lastFailure: ApiResult<T> | null = null;
  for (const base of bases) {
    try {
      const result = await apiRequestOnce<T>(base, path, options);
      if (result.ok) {
        if (__DEV__ && Platform.OS === 'android') {
          setDevAndroidSuccessfulBase(base);
        }
        return result;
      }
      lastFailure = result;
      const retry404 =
        __DEV__ &&
        Platform.OS === 'android' &&
        bases.length > 1 &&
        result.status === 404;
      if (retry404) {
        continue;
      }
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Network error';
      if (isNetworkErrorMessage(msg)) {
        lastNetworkMsg = msg;
        continue;
      }
      return { ok: false, message: msg };
    }
  }

  if (lastFailure) {
    return lastFailure;
  }

  const tried = bases.join(', ');
  const hint =
    Platform.OS === 'android'
      ? __DEV__
        ? `\n\nTried: ${tried}\n• Emulator: run adb reverse tcp:5000 tcp:5000 then reload (uses 127.0.0.1 first).\n• Or set DEV_API_FALLBACK_HOSTS / DEV_API_HOST_OVERRIDE in src/config/api.ts to your PC IP (Flask “Running on http://…”).\n• Ensure Flask is running and Windows Firewall allows port 5000.`
        : `\n\nTried: ${tried}\n• Set RELEASE_API_BASE_URL in src/config/api.ts to Flask’s URL (same Wi‑Fi as the phone).\n• Ensure Flask is running and Windows Firewall allows port 5000.`
      : `\n\nOpen http://127.0.0.1:5000/api/health on your PC`;
  return {
    ok: false,
    message: `Cannot reach API (${lastNetworkMsg ?? 'failed'}).${hint}`,
  };
}

export type LoginResponse = {
  token: string;
  user: Record<string, unknown>;
};

export function loginRequest(username: string, password: string) {
  return apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  }).then(r => {
    if (r.ok && r.data.user) {
      return {
        ok: true as const,
        data: {
          token: r.data.token,
          user: sanitizeUser(r.data.user as Record<string, unknown>),
        },
      };
    }
    return r as ApiResult<LoginResponse>;
  });
}

export type InfraBySectionRow = {
  section_id: string;
  name: string;
  issued: number;
  returned: number;
};

export type InfraDashboard = {
  total_devices: number;
  available: number;
  in_repair: number;
  faulty: number;
  /** Devices AVAILABLE or ISSUED (operational pool). */
  in_service_devices: number;
  /** in_service_devices / total_devices × 100 */
  fleet_ready_pct: number;
  issued_today: number;
  returned_today: number;
  missing_today: number;
  /** issued + returned + missing for selected date (disjoint transaction statuses). */
  transactions_day_total: number;
  utilisation_pct: number;
  /** returned / (returned + missing) × 100 when denominator > 0. */
  return_rate_pct: number;
  /** missing / transactions_day_total × 100 */
  missing_share_day_pct: number;
  by_section: InfraBySectionRow[];
};

export type TransactionRow = {
  id: string;
  date: string;
  shift: string;
  device_id: string;
  employee_id: string;
  section_id: string;
  status: string;
  issue_time: string;
  return_time?: string | null;
  device_no: string;
  emp_name: string;
  emp_code: string;
  section_name: string;
  issue_bin_code?: string | null;
  return_bin_code?: string | null;
};

export type TlDashboard = {
  allocated: number;
  issued: number;
  returned: number;
  missing: number;
  free: number;
};

export type AlertSummary = {
  critical: number;
  warning: number;
  info: number;
  resolved: number;
  total_unread: number;
};

export function fetchInfraDashboard(token: string, date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<InfraDashboard>(`/api/dashboard/infra${q}`, { token });
}

export function fetchTlDashboard(token: string) {
  return apiRequest<TlDashboard>('/api/dashboard/tl', { token });
}

export function fetchAlertSummary(token: string) {
  return apiRequest<AlertSummary>('/api/alerts/summary', { token });
}

export type AlertRow = {
  id: string;
  type: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  message: string;
  entity_id?: string | null;
  section_id?: string | null;
  resolved: number;
  created_at: string;
  resolved_at?: string | null;
};

export function fetchAlerts(
  token: string,
  params?: { type?: string; resolved?: 0 | 1 },
) {
  const q = new URLSearchParams();
  q.set('resolved', String(params?.resolved ?? 0));
  if (params?.type) {
    q.set('type', params.type);
  }
  return apiRequest<AlertRow[]>(`/api/alerts?${q.toString()}`, { token });
}

export function resolveAlert(token: string, alertId: string) {
  const enc = encodeURIComponent(alertId);
  return apiRequest<unknown>(`/api/alerts/${enc}/resolve`, {
    method: 'PATCH',
    token,
  });
}

export type SectionRow = {
  id: string;
  name: string;
  floor?: string | null;
  team_lead_id?: string | null;
  tl_name?: string | null;
};

export type DeviceRow = {
  id: string;
  device_no: string;
  barcode: string;
  status: string;
  section_id?: string | null;
};

export type AllocationCreateResult = {
  doc_no: string;
  allocation_id: string;
  tl_name: string;
  section: string;
  shift: string;
  qty: number;
  allocated_at: string;
  allocated_by_username: string;
  bin_code: string;
};

export function fetchSections(token: string) {
  return apiRequest<SectionRow[]>('/api/sections', { token });
}

export type EmployeeRow = {
  id: string;
  emp_code: string;
  name: string;
  section_id: string;
  active?: number;
  section_name?: string | null;
};

export function fetchEmployees(
  token: string,
  params?: { section_id?: string },
) {
  const q = new URLSearchParams();
  if (params?.section_id) {
    q.set('section_id', params.section_id);
  }
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return apiRequest<EmployeeRow[]>(`/api/employees${suffix}`, { token });
}

export type IssueHhtResult = {
  doc_no: string;
  transaction_id: string;
  device_no: string;
  employee_name: string;
  emp_code: string;
  section_name: string;
  /** Business date YYYY-MM-DD (matches app date picker / transactions.date). */
  issue_date: string;
  issue_time: string;
  shift: string;
  issue_bin_code: string;
  device_id?: string;
  employee_id?: string;
  section_id?: string;
};

export function createIssueHht(
  token: string,
  body: {
    device_id: string;
    employee_id: string;
    section_id: string;
    shift: string;
    date?: string;
    issue_bin_code: string;
  },
) {
  return apiRequest<IssueHhtResult>('/api/transactions/issue', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

/** TL / Infra — preview before POST /api/transactions/return */
export type EmployeeReturnPreview = {
  device_no: string;
  employee_name: string;
  emp_code: string;
  section_name: string;
  issue_time: string;
  shift: string;
  duration: string;
};

export type EmployeeReturnResult = {
  doc_no: string;
  transaction_id: string;
  device_no: string;
  employee_name: string;
  emp_code: string;
  section_id: string;
  section_name: string;
  issue_time: string;
  return_time: string;
  duration: string;
  condition: string;
  recorded_by_username: string;
  progress_returned: number;
  progress_total: number;
  progress_pending: number;
  return_bin_code: string;
};

export function fetchEmployeeReturnPreview(token: string, raw: string) {
  const enc = encodeURIComponent(raw.trim());
  return apiRequest<EmployeeReturnPreview>(
    `/api/transactions/return-preview/${enc}`,
    { token },
  );
}

export function createEmployeeReturn(
  token: string,
  body: {
    device_no: string;
    condition?: string;
    remarks?: string;
    return_bin_code: string;
  },
) {
  return apiRequest<EmployeeReturnResult>('/api/transactions/return', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

export function fetchDevices(
  token: string,
  params?: { status?: string; section_id?: string },
) {
  const q = new URLSearchParams();
  if (params?.status) {
    q.set('status', params.status);
  }
  if (params?.section_id) {
    q.set('section_id', params.section_id);
  }
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return apiRequest<DeviceRow[]>(`/api/devices${suffix}`, { token });
}

export function fetchTransactions(
  token: string,
  params?: { date?: string; section_id?: string; status?: string },
) {
  const q = new URLSearchParams();
  if (params?.date) {
    q.set('date', params.date);
  }
  if (params?.section_id) {
    q.set('section_id', params.section_id);
  }
  if (params?.status) {
    q.set('status', params.status);
  }
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return apiRequest<TransactionRow[]>(`/api/transactions${suffix}`, { token });
}

/** Barcode path first, then device number (e.g. HHT-0023). */
export async function fetchDeviceByScanOrLookup(
  token: string,
  raw: string,
): Promise<ApiResult<DeviceRow>> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter barcode or HHT number' };
  }
  const enc = encodeURIComponent(trimmed);
  const scan = await apiRequest<DeviceRow>(`/api/devices/scan/${enc}`, { token });
  if (scan.ok) {
    return scan;
  }
  return apiRequest<DeviceRow>(`/api/devices/lookup/${enc}`, { token });
}

export function createAllocation(
  token: string,
  body: {
    section_id: string;
    team_lead_id: string;
    shift: string;
    qty: number;
    device_ids: string[];
    /** YYYY-MM-DD; optional — server defaults to today */
    date?: string;
    bin_code: string;
  },
) {
  return apiRequest<AllocationCreateResult>('/api/allocations', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

export type TlReturnSummary = {
  issued: number;
  returned: number;
  pending: number;
};

export type TlReturnPreview = {
  device_no: string;
  barcode: string;
  device_status: string;
  allocated_at: string;
  tl_name: string;
  tl_username: string;
  section_name: string;
  team_lead_id: string;
  section_id: string;
};

export type TlReturnRecordResult = {
  doc_no: string;
  device_no: string;
  tl_name: string;
  section_name: string;
  condition: string;
  return_time: string;
  received_by: string;
  received_by_username: string;
  progress_returned: number;
  progress_total: number;
  progress_pending: number;
  bin_code: string;
};

export function fetchTlReturnSummary(token: string, date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<TlReturnSummary>(`/api/tl-returns/summary${q}`, {
    token,
  });
}

export function fetchTlReturnPreview(token: string, raw: string) {
  const enc = encodeURIComponent(raw.trim());
  return apiRequest<TlReturnPreview>(`/api/tl-returns/preview/${enc}`, {
    token,
  });
}

export function createTlReturn(
  token: string,
  body: { device_no: string; condition: string; shift: string; bin_code: string },
) {
  return apiRequest<TlReturnRecordResult>('/api/tl-returns', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

/** ─── Admin API (role ADMIN) ─────────────────────────────────────────── */

/**
 * Tries the primary `/api/admin/...` URL, then the alias URL if the server
 * returns 404 (e.g. old server binary, or proxy blocking paths containing `/admin/`).
 */
async function apiRequestAdminPaths<T>(
  primaryPath: string,
  aliasPath: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<ApiResult<T>> {
  const first = await apiRequest<T>(primaryPath, options);
  if (first.ok || first.status !== 404 || primaryPath === aliasPath) {
    return first;
  }
  return apiRequest<T>(aliasPath, options);
}

export type AdminDashboard = {
  users_total: number;
  employees: number;
  team_leads: number;
  devices: number;
  sections: number;
};

export function fetchAdminDashboard(token: string) {
  return apiRequestAdminPaths<AdminDashboard>(
    '/api/admin/dashboard',
    '/api/metrics/admin',
    { token },
  );
}

export function adminCreateEmployee(
  token: string,
  body: { emp_code: string; name: string; section_id: string },
) {
  const opts = {
    method: 'POST' as const,
    token,
    body: JSON.stringify(body),
  };
  return apiRequestAdminPaths<{ id: string } & typeof body>(
    '/api/admin/employees',
    '/api/employee-registry',
    opts,
  );
}

export function adminPatchEmployee(
  token: string,
  id: string,
  body: { section_id?: string; name?: string; emp_code?: string },
) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/employees/${enc}`,
    `/api/employee-registry/${enc}`,
    { method: 'PATCH', token, body: JSON.stringify(body) },
  );
}

export function adminDeleteEmployee(token: string, id: string) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/employees/${enc}`,
    `/api/employee-registry/${enc}`,
    { method: 'DELETE', token },
  );
}

export type AdminTlRow = {
  id: string;
  username: string;
  name: string;
  /** HR / SAP employee id for this user (optional). */
  employee_code?: string | null;
  section_id?: string | null;
  active?: number;
  section_name?: string | null;
};

/**
 * Lists team leads via admin API when available; if both URLs 404 (old server),
 * derives TL rows from `GET /api/sections` (ship‑original endpoint).
 */
export async function fetchAdminTeamLeads(
  token: string,
): Promise<ApiResult<AdminTlRow[]>> {
  const r = await apiRequestAdminPaths<AdminTlRow[]>(
    '/api/admin/team-leads',
    '/api/tl-accounts',
    { token },
  );
  if (r.ok) {
    return r;
  }
  if (r.status !== 404) {
    return r;
  }
  const sec = await fetchSections(token);
  if (!sec.ok) {
    return r;
  }
  const map = new Map<string, AdminTlRow>();
  for (const s of sec.data) {
    const tid = s.team_lead_id;
    if (!tid || !s.tl_name) {
      continue;
    }
    if (!map.has(tid)) {
      map.set(tid, {
        id: tid,
        username: '—',
        name: s.tl_name,
        employee_code: null,
        section_id: s.id,
        section_name: s.name,
        active: 1,
      });
    }
  }
  return { ok: true, data: Array.from(map.values()) };
}

export function adminCreateTeamLead(
  token: string,
  body: {
    username: string;
    password: string;
    name: string;
    employee_code?: string | null;
    section_id?: string | null;
  },
) {
  return apiRequestAdminPaths<
    { id: string; username: string; name: string; employee_code?: string | null }
  >(
    '/api/admin/team-leads',
    '/api/tl-accounts',
    { method: 'POST', token, body: JSON.stringify(body) },
  );
}

/**
 * POST assign/clear TL↔section (fallback when section-registry PATCH is unavailable).
 * Tries several paths so older proxies / typos / deploy mismatches still hit the server.
 */
async function postTlAssignSection(
  token: string,
  tlId: string,
  sectionId: string | null,
): Promise<ApiResult<unknown>> {
  const body = JSON.stringify({ tl_id: tlId, section_id: sectionId });
  const opts = { method: 'POST' as const, token, body };
  const paths = [
    '/api/tl-assign-section',
    '/api/assign-tl-section',
    '/api/admin/tl-assign-section',
    '/api/tl/assign-section',
  ];
  let last: ApiResult<unknown> | null = null;
  for (const path of paths) {
    const r = await apiRequest<unknown>(path, opts);
    if (r.ok || r.status !== 404) {
      return r;
    }
    last = r;
  }
  return last ?? { ok: false, message: 'Section assign failed', status: 404 };
}

function sameTeamLeadId(
  row: string | null | undefined,
  tlId: string,
): boolean {
  if (row == null || row === '') {
    return false;
  }
  return String(row) === String(tlId);
}

async function patchTeamLeadSectionViaSection(
  token: string,
  tlId: string,
  sectionId: string | null,
): Promise<ApiResult<unknown>> {
  const secs = await fetchSections(token);
  if (!secs.ok) {
    return secs;
  }
  for (const s of secs.data) {
    if (!sameTeamLeadId(s.team_lead_id, tlId)) {
      continue;
    }
    const cleared = await adminPatchSection(token, s.id, { team_lead_id: '' });
    if (!cleared.ok) {
      return cleared;
    }
  }
  if (sectionId == null || sectionId === '') {
    return { ok: true, data: undefined, message: 'Section updated' };
  }
  return adminPatchSection(token, sectionId, { team_lead_id: tlId });
}

export async function adminPatchTeamLead(
  token: string,
  id: string,
  body: { section_id?: string | null; name?: string; employee_code?: string | null },
): Promise<ApiResult<unknown>> {
  const enc = encodeURIComponent(id);
  const opts = {
    method: 'PATCH' as const,
    token,
    body: JSON.stringify(body),
  };
  const sectionOnly =
    body.section_id !== undefined &&
    body.name === undefined &&
    body.employee_code === undefined;

  /**
   * Section-only: update via `PATCH section-registry` first — matches older backends
   * that never added POST `/api/tl-assign-section` (Flask would JSON‑404 that path).
   */
  if (sectionOnly) {
    const viaSection = await patchTeamLeadSectionViaSection(
      token,
      id,
      body.section_id ?? null,
    );
    if (viaSection.ok) {
      return viaSection;
    }
    if (viaSection.status !== 404) {
      return viaSection;
    }

    const posted = await postTlAssignSection(
      token,
      id,
      body.section_id ?? null,
    );
    if (posted.ok) {
      return posted;
    }
    if (posted.status != null && posted.status !== 404) {
      return posted;
    }
  }

  const direct = await apiRequestAdminPaths<unknown>(
    `/api/admin/team-leads/${enc}`,
    `/api/tl-accounts/${enc}`,
    opts,
  );
  if (direct.ok) {
    return direct;
  }
  if (direct.status !== 404) {
    return direct;
  }
  if (!sectionOnly) {
    return direct;
  }
  return {
    ok: false,
    message:
      `${direct.message} Tried section registry, assign POST, and team-lead PATCH; restart Flask from backend/ or set the app API URL to your PC.`,
    status: direct.status,
  };
}

export function adminDeleteTeamLead(token: string, id: string) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/team-leads/${enc}`,
    `/api/tl-accounts/${enc}`,
    { method: 'DELETE', token },
  );
}

export type AdminDeviceRow = DeviceRow & {
  active?: number;
  holder_type?: string | null;
  holder_id?: string | null;
  holder_employee_name?: string | null;
  holder_tl_name?: string | null;
};

/**
 * Full device registry when admin routes exist; otherwise `GET /api/devices`.
 */
export async function fetchAdminDevices(
  token: string,
): Promise<ApiResult<AdminDeviceRow[]>> {
  const r = await apiRequestAdminPaths<AdminDeviceRow[]>(
    '/api/admin/devices',
    '/api/device-registry',
    { token },
  );
  if (r.ok) {
    return r;
  }
  if (r.status !== 404) {
    return r;
  }
  const d = await fetchDevices(token);
  if (!d.ok) {
    return r;
  }
  return { ok: true, data: d.data as AdminDeviceRow[] };
}

export function adminCreateDevice(
  token: string,
  body: { device_no: string; barcode: string; section_id?: string | null },
) {
  return apiRequestAdminPaths<{ id: string; device_no: string; barcode: string }>(
    '/api/admin/devices',
    '/api/device-registry',
    { method: 'POST', token, body: JSON.stringify(body) },
  );
}

export function adminDeleteDevice(token: string, id: string) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/devices/${enc}`,
    `/api/device-registry/${enc}`,
    { method: 'DELETE', token },
  );
}

export function adminAssignDevice(
  token: string,
  id: string,
  body: { holder_type: 'EMPLOYEE' | 'TEAM_LEAD' | null; holder_id?: string | null },
) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/devices/${enc}/assign`,
    `/api/device-registry/${enc}/assign`,
    { method: 'PATCH', token, body: JSON.stringify(body) },
  );
}

export type AdminSectionRow = SectionRow & {
  slug?: string | null;
  active?: number;
};

/**
 * Full section list (incl. inactive) when admin routes exist; else `GET /api/sections`.
 */
export async function fetchAdminSections(
  token: string,
): Promise<ApiResult<AdminSectionRow[]>> {
  const r = await apiRequestAdminPaths<AdminSectionRow[]>(
    '/api/admin/sections',
    '/api/section-registry',
    { token },
  );
  if (r.ok) {
    return r;
  }
  if (r.status !== 404) {
    return r;
  }
  const s = await fetchSections(token);
  if (!s.ok) {
    return r;
  }
  return { ok: true, data: s.data as AdminSectionRow[] };
}

export function adminCreateSection(
  token: string,
  body: { name: string; floor?: string | null; slug?: string | null },
) {
  return apiRequestAdminPaths<{ id: string; name: string }>(
    '/api/admin/sections',
    '/api/section-registry',
    { method: 'POST', token, body: JSON.stringify(body) },
  );
}

export function adminPatchSection(
  token: string,
  id: string,
  body: {
    name?: string;
    floor?: string | null;
    slug?: string | null;
    team_lead_id?: string | null;
  },
) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/sections/${enc}`,
    `/api/section-registry/${enc}`,
    { method: 'PATCH', token, body: JSON.stringify(body) },
  );
}

export function adminDeleteSection(token: string, id: string) {
  const enc = encodeURIComponent(id);
  return apiRequestAdminPaths<unknown>(
    `/api/admin/sections/${enc}`,
    `/api/section-registry/${enc}`,
    { method: 'DELETE', token },
  );
}
