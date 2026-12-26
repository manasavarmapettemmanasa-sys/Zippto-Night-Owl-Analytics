// Dynamic column detection & city spelling normalization

export function pickColumn(headers: string[], candidates: string[]): string | null {
  const lowerMap = new Map<string, string>();
  for (const h of headers) {
    lowerMap.set(h.trim().toLowerCase(), h);
  }
  for (const c of candidates) {
    const exact = lowerMap.get(c.toLowerCase());
    if (exact) return exact;
  }
  for (const c of candidates) {
    const found = headers.find((h) => h.trim().toLowerCase().includes(c.toLowerCase()));
    if (found) return found;
  }
  return null;
}

const CITY_CANONICAL_RULES: { canonical: string; patterns: string[] }[] = [
  {
    canonical: 'Bengaluru',
    patterns: [
      'bengaluru', 'bangalore', 'banglore', 'bengluru', 'bengalor', 'blr',
      'bangaluru', 'bengalure', 'bglr', 'bangalor',
    ],
  },
  {
    canonical: 'Mumbai',
    patterns: [
      'mumbai', 'bombay', 'mum', 'mumbay', 'mubai', 'bom', 'mumabi', 'navimumbai',
      'navi mumbai',
    ],
  },
  {
    canonical: 'Gurugram',
    patterns: ['gurugram', 'gurgaon', 'ggn', 'gurugram city', 'gurgoan', 'gurgao'],
  },
  {
    canonical: 'Delhi NCR',
    patterns: [
      'delhi ncr', 'delhi-ncr', 'delhincr', 'new delhi', 'delhi', 'del', 'ncr',
      'dilli', 'dehli', 'noida',
    ],
  },
  {
    canonical: 'Hyderabad',
    patterns: ['hyderabad', 'hyd', 'hyderbad', 'hydrabad', 'hydrabd', 'cyberabad'],
  },
  {
    canonical: 'Pune',
    patterns: ['pune', 'poona', 'pnq', 'pune city'],
  },
  {
    canonical: 'Chennai',
    patterns: ['chennai', 'madras', 'maa', 'chenai', 'chn'],
  },
  {
    canonical: 'Kolkata',
    patterns: ['kolkata', 'calcutta', 'ccu', 'kol'],
  },
  {
    canonical: 'Ahmedabad',
    patterns: ['ahmedabad', 'amd', 'ahm', 'ahmadabad'],
  },
  {
    canonical: 'Jaipur',
    patterns: ['jaipur', 'jai', 'jp'],
  },
];

function titleCase(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

export function normalizeCity(raw: string | undefined | null): {
  city: string;
  changed: boolean;
  reason: string;
} {
  if (!raw || !raw.trim()) {
    return { city: 'Unknown', changed: false, reason: 'Missing city value' };
  }
  const trimmed = raw.trim();
  const compact = trimmed.toLowerCase().replace(/[_.,-]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Exact match against known canonical names and aliases
  for (const rule of CITY_CANONICAL_RULES) {
    // Keep New Delhi / Delhi distinct only if dataset actually uses Delhi vs Delhi NCR?
    // Wait: if raw is literally "Delhi", keep "Delhi" unless Delhi NCR exists — we refine in pipeline!
    if (rule.patterns.includes(compact)) {
      const canonical =
        rule.canonical === 'Delhi NCR' && (compact === 'delhi' || compact === 'del' || compact === 'dehli' || compact === 'dilli' || compact === 'new delhi')
          ? 'Delhi'
          : rule.canonical;
      return {
        city: canonical,
        changed: trimmed !== canonical,
        reason:
          trimmed.toLowerCase() === canonical.toLowerCase()
            ? 'Whitespace / casing standardization'
            : 'Spelling alias / typo standardization',
      };
    }
  }

  // Fuzzy match (edit distance <= 2) for longer names
  if (compact.length >= 4) {
    for (const rule of CITY_CANONICAL_RULES) {
      const target = rule.canonical === 'Delhi NCR' ? 'delhi' : rule.canonical.toLowerCase();
      if (levenshtein(compact, target) <= 2) {
        const canonical = rule.canonical === 'Delhi NCR' ? 'Delhi' : rule.canonical;
        return {
          city: canonical,
          changed: trimmed !== canonical,
          reason: `Fuzzy typo match (edit distance <= 2 to ${canonical})`,
        };
      }
    }
  }

  const tc = titleCase(compact);
  return {
    city: tc,
    changed: trimmed !== tc,
    reason: trimmed !== tc ? 'Whitespace / casing standardization' : 'Already canonical',
  };
}

export function normalizeExperimentGroup(raw: string | undefined | null): 'treatment' | 'control' | 'unassigned' {
  if (!raw) return 'unassigned';
  const v = raw.trim().toLowerCase();
  if (!v) return 'unassigned';
  if (
    v.includes('free') ||
    v.includes('treat') ||
    v.includes('test') ||
    v.includes('waiv') ||
    v.includes('variant') ||
    v === 't' ||
    v === '1' ||
    v === 'b'
  ) {
    return 'treatment';
  }
  if (v.includes('control') || v.includes('baseline') || v.includes('holdout') || v.includes('paid') || v === 'c' || v === '0' || v === 'a') {
    return 'control';
  }
  return 'unassigned';
}

export function parseBoolFlag(raw: string | undefined | null): boolean | null {
  if (raw === undefined || raw === null) return null;
  const v = String(raw).trim().toLowerCase();
  if (v === '') return null;
  if (['true', '1', 'yes', 'y', 't', 'on', 'enabled', 'on_time', 'ontime', 'delivered'].includes(v)) return true;
  if (['false', '0', 'no', 'n', 'f', 'off', 'disabled', 'late', 'delayed'].includes(v)) return false;
  return null;
}

export function parseNumber(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).replace(/[₹$,\s]/g, '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface ParsedTimestamp {
  valid: boolean;
  ms: number;
  hasExplicitTz: boolean;
  explicitTz: 'UTC' | 'IST' | 'OTHER' | null;
  rawHour: number;
}

export function parseTimestampRaw(raw: string | undefined | null): ParsedTimestamp {
  if (!raw || !raw.trim()) {
    return { valid: false, ms: 0, hasExplicitTz: false, explicitTz: null, rawHour: 0 };
  }
  let s = raw.trim();
  // Convert "YYYY-MM-DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS"
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s)) {
    s = s.replace(' ', 'T');
  }
  // Check explicit timezone suffix
  let hasExplicitTz = false;
  let explicitTz: 'UTC' | 'IST' | 'OTHER' | null = null;
  if (/[zZ]$/.test(s) || /[+-]00:?00$/.test(s) || /\bUTC\b/i.test(s)) {
    hasExplicitTz = true;
    explicitTz = 'UTC';
    s = s.replace(/\s*\bUTC\b/i, 'Z');
  } else if (/[+-]05:?30$/.test(s) || /\bIST\b/i.test(s)) {
    hasExplicitTz = true;
    explicitTz = 'IST';
    s = s.replace(/\s*\bIST\b/i, '+05:30');
  } else if (/[+-]\d{2}:?\d{2}$/.test(s)) {
    hasExplicitTz = true;
    explicitTz = 'OTHER';
  }

  // Handle DD/MM/YYYY HH:MM:SS or DD-MM-YYYY HH:MM:SS if ISO doesn't match
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    let day = Number(dmy[1]);
    let month = Number(dmy[2]);
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    const year = Number(dmy[3]);
    const hour = Number(dmy[4] || 0);
    const min = Number(dmy[5] || 0);
    const sec = Number(dmy[6] || 0);
    const ms = Date.UTC(year, month - 1, day, hour, min, sec);
    return { valid: Number.isFinite(ms), ms, hasExplicitTz, explicitTz, rawHour: hour };
  }

  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?/);
  if (!mIso) {
    const parsed = Date.parse(s);
    if (!Number.isFinite(parsed)) {
      return { valid: false, ms: 0, hasExplicitTz, explicitTz, rawHour: 0 };
    }
    const d = new Date(parsed);
    return { valid: true, ms: parsed, hasExplicitTz, explicitTz, rawHour: d.getUTCHours() };
  }

  const rawHour = Number(mIso[4] || 0);
  if (hasExplicitTz) {
    const parsed = Date.parse(s);
    if (!Number.isFinite(parsed)) {
      return { valid: false, ms: 0, hasExplicitTz, explicitTz, rawHour };
    }
    return { valid: true, ms: parsed, hasExplicitTz, explicitTz, rawHour };
  }

  // Naive timestamp: treat wall-clock digits as UTC epoch so caller decides offset cleanly
  const year = Number(mIso[1]);
  const month = Number(mIso[2]);
  const day = Number(mIso[3]);
  const min = Number(mIso[5] || 0);
  const sec = Number(mIso[6] || 0);
  const ms = Date.UTC(year, month - 1, day, rawHour, min, sec);
  return { valid: Number.isFinite(ms), ms, hasExplicitTz: false, explicitTz: null, rawHour };
}

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const LAUNCH_DATE_IST_ISO = '2026-09-28T00:00:00+05:30';
export const LAUNCH_DATE_IST_MS = Date.parse(LAUNCH_DATE_IST_ISO);

export function msToIstParts(utcMs: number): {
  dateStr: string;
  hour: number;
  minute: number;
  isoIst: string;
  dayOfWeek: number;
} {
  const istDate = new Date(utcMs + IST_OFFSET_MS);
  const y = istDate.getUTCFullYear();
  const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istDate.getUTCDate()).padStart(2, '0');
  const hh = String(istDate.getUTCHours()).padStart(2, '0');
  const mm = String(istDate.getUTCMinutes()).padStart(2, '0');
  const ss = String(istDate.getUTCSeconds()).padStart(2, '0');
  return {
    dateStr: `${y}-${m}-${d}`,
    hour: istDate.getUTCHours(),
    minute: istDate.getUTCMinutes(),
    isoIst: `${y}-${m}-${d} ${hh}:${mm}:${ss} IST`,
    dayOfWeek: istDate.getUTCDay(),
  };
}

export function getIstWeekStart(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  const wy = dt.getUTCFullYear();
  const wm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const wd = String(dt.getUTCDate()).padStart(2, '0');
  return `${wy}-${wm}-${wd}`;
}
