// Statistical functions: Welch's t-test, two-proportion z-test, chi-square test, OLS regression

function lgamma(x: number): number {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1.0;
  const qam = a - 1.0;
  let c = 1.0;
  let d = 1.0 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1.0 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1.0 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1.0 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1.0 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1.0 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1.0 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1.0 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1.0) <= EPS) break;
  }
  return h;
}

function betai(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-ax * ax));
  return sign * y;
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function gser(a: number, x: number): number {
  const gln = lgamma(a);
  if (x <= 0) return 0;
  let ap = a;
  let sum = 1 / a;
  let del = sum;
  for (let n = 1; n <= 200; n++) {
    ap += 1;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * 3e-12) {
      return sum * Math.exp(-x + a * Math.log(x) - gln);
    }
  }
  return sum * Math.exp(-x + a * Math.log(x) - gln);
}

function gcf(a: number, x: number): number {
  const gln = lgamma(a);
  const FPMIN = 1e-30;
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) <= 3e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}

export function chiSquarePValue(chiSq: number, df: number): number {
  if (chiSq <= 0 || df <= 0) return 1;
  const a = df / 2;
  const x = chiSq / 2;
  if (x < a + 1) return Math.max(0, Math.min(1, 1 - gser(a, x)));
  return Math.max(0, Math.min(1, gcf(a, x)));
}

export function welchTTest(
  mean1: number,
  var1: number,
  n1: number,
  mean2: number,
  var2: number,
  n2: number
) {
  const diff = mean1 - mean2;
  if (n1 < 2 || n2 < 2) {
    return { t: 0, df: 0, pValue: 1, se: 0, ci95Low: diff, ci95High: diff, diff };
  }
  const v1 = var1 / n1;
  const v2 = var2 / n2;
  const se = Math.sqrt(Math.max(v1 + v2, 0));
  if (se === 0) {
    return {
      t: diff === 0 ? 0 : diff > 0 ? Infinity : -Infinity,
      df: n1 + n2 - 2,
      pValue: diff === 0 ? 1 : 0,
      se: 0,
      ci95Low: diff,
      ci95High: diff,
      diff,
    };
  }
  const t = diff / se;
  const denom = (v1 * v1) / (n1 - 1) + (v2 * v2) / (n2 - 1);
  const df = denom > 0 ? ((v1 + v2) * (v1 + v2)) / denom : n1 + n2 - 2;
  const x = df / (df + t * t);
  const pValue = Math.max(0, Math.min(1, betai(df / 2, 0.5, x)));
  // For large df (>30), t_0.975 is very close to 1.96; refine gently for smaller df
  const tCrit =
    df >= 120
      ? 1.96
      : df >= 60
      ? 2.0
      : df >= 30
      ? 2.042
      : df >= 20
      ? 2.086
      : df >= 10
      ? 2.228
      : 2.571;
  return {
    t,
    df,
    pValue,
    se,
    ci95Low: diff - tCrit * se,
    ci95High: diff + tCrit * se,
    diff,
  };
}

export function twoProportionZTest(k1: number, n1: number, k2: number, n2: number) {
  if (n1 <= 0 || n2 <= 0) {
    return { z: 0, pValue: 1, diff: 0, ci95Low: 0, ci95High: 0 };
  }
  const p1 = k1 / n1;
  const p2 = k2 / n2;
  const diff = p1 - p2;
  const pPool = (k1 + k2) / (n1 + n2);
  const sePool = Math.sqrt(Math.max(pPool * (1 - pPool) * (1 / n1 + 1 / n2), 0));
  const z = sePool > 0 ? diff / sePool : 0;
  const pValue = Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
  const seUnpooled = Math.sqrt(
    Math.max((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2, 0)
  );
  return {
    z,
    pValue,
    diff,
    ci95Low: diff - 1.96 * seUnpooled,
    ci95High: diff + 1.96 * seUnpooled,
  };
}

export function olsLinearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  if (n < 2) {
    const y0 = points[0]?.y ?? 0;
    return {
      slope: 0,
      intercept: y0,
      r2: 0,
      sErr: Math.abs(y0) * 0.1,
      predict: (_x: number) => ({ mean: y0, low: y0 * 0.9, high: y0 * 1.1 }),
    };
  }
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) * (p.x - meanX);
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  let sst = 0;
  for (const p of points) {
    const pred = intercept + slope * p.x;
    sse += (p.y - pred) * (p.y - pred);
    sst += (p.y - meanY) * (p.y - meanY);
  }
  const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 0;
  const sErr = n > 2 ? Math.sqrt(sse / (n - 2)) : Math.sqrt(sse / Math.max(n, 1));
  const tCrit = n > 12 ? 1.96 : n > 6 ? 2.262 : 2.571;

  return {
    slope,
    intercept,
    r2,
    sErr,
    predict: (x: number) => {
      const mean = intercept + slope * x;
      const sePred =
        den > 0
          ? sErr * Math.sqrt(1 + 1 / n + ((x - meanX) * (x - meanX)) / den)
          : sErr;
      return {
        mean: Math.max(0, mean),
        low: Math.max(0, mean - tCrit * sePred),
        high: Math.max(0, mean + tCrit * sePred),
      };
    },
  };
}
