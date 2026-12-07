// Análise dos CSVs da bancada de propulsão: empuxo, potência e eficiência em
// função do throttle, com ajuste polinomial de 2º grau (o "modelo paramétrico"
// citado no item BN-F2). Funções puras.

// Palpites de coluna pelo nome do cabeçalho do CSV (sem acento, minúsculo).
const PADROES = {
  throttle: /throttle|acelerac|pwm|setpoint|comando|duty|^thr/,
  empuxo: /empuxo|thrust|forca|kgf|tracao/,
  torque: /torque|n\.?m\b/,
  rpm: /rpm|rotac/,
  corrente: /corrente|current|\bamp(s|ere|eres)?\b|\(a\)|^i(_|\b)/,
  tensao: /tens[aã]o|voltage|volt|^v(_|\b)|vbat|bus/,
};
const semAcento = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Mapa grandeza → nome da coluna, adivinhado pelos cabeçalhos (só colunas numéricas). */
export function adivinharColunas(cabecalhos) {
  const usadas = new Set();
  const r = {};
  for (const [g, re] of Object.entries(PADROES)) {
    const c = cabecalhos.find(h => !usadas.has(h) && re.test(semAcento(h)) && !(g === "corrente" && /fase|phase/.test(semAcento(h))));
    if (c) { r[g] = c; usadas.add(c); }
  }
  return r;
}

const num = (v) => { const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

/**
 * Ajuste y = a + b·x + c·x² por mínimos quadrados (equações normais, 3×3).
 * Devolve { a, b, c, r2 } ou null com menos de 3 pontos ou sistema singular.
 */
export function ajustePolinomial2(pts) {
  const n = pts.length;
  if (n < 3) return null;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, sy = 0, sxy = 0, sx2y = 0;
  for (const { x, y } of pts) { const x2 = x * x; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; sy += y; sxy += x * y; sx2y += x2 * y; }
  const M = [[n, s1, s2, sy], [s1, s2, s3, sxy], [s2, s3, s4, sx2y]];
  // Eliminação de Gauss com pivoteamento parcial.
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    if (Math.abs(M[p][i]) < 1e-12) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < 3; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; }
  }
  const coef = [0, 0, 0];
  for (let i = 2; i >= 0; i--) { let s = M[i][3]; for (let j = i + 1; j < 3; j++) s -= M[i][j] * coef[j]; coef[i] = s / M[i][i]; }
  const [a, b, c] = coef;
  const media = sy / n;
  let ssRes = 0, ssTot = 0;
  for (const { x, y } of pts) { const f = a + b * x + c * x * x; ssRes += (y - f) ** 2; ssTot += (y - media) ** 2; }
  return { a, b, c, r2: ssTot > 0 ? 1 - ssRes / ssTot : 1 };
}

// Abaixo disso a eficiência explode (divide por quase zero): os pontos são
// filtrados na análise, não na coleta (ver BN-G8).
export const POTENCIA_MINIMA_W = 2;

/**
 * linhas: objetos do CSV; cols: { throttle, empuxo, corrente, tensao?, rpm?, torque? };
 * tensaoFixa: usada quando não há coluna de tensão. Empuxo em kgf.
 * Devolve pontos { throttle, empuxo, potencia, eficiencia (g/W), rpm } e o resumo.
 */
export function analisarCurva(linhas, cols, { tensaoFixa = null } = {}) {
  const pontos = [];
  for (const l of linhas) {
    const t = num(l[cols.throttle]); const e = num(l[cols.empuxo]);
    if (t === null || e === null) continue;
    const i = cols.corrente ? num(l[cols.corrente]) : null;
    const v = cols.tensao ? num(l[cols.tensao]) : (Number.isFinite(tensaoFixa) ? tensaoFixa : null);
    const potencia = i !== null && v !== null ? Math.abs(i * v) : null;
    const eficiencia = potencia !== null && potencia >= POTENCIA_MINIMA_W ? (Math.abs(e) * 1000) / potencia : null;
    pontos.push({ throttle: t, empuxo: e, potencia, eficiencia, rpm: cols.rpm ? num(l[cols.rpm]) : null });
  }
  const ajuste = ajustePolinomial2(pontos.map(p => ({ x: p.throttle, y: p.empuxo })));
  const efs = pontos.map(p => p.eficiencia).filter(x => x !== null);
  const ts = pontos.map(p => p.throttle);
  return {
    pontos,
    ajuste,
    n: pontos.length,
    empuxoMax: pontos.length ? Math.max(...pontos.map(p => p.empuxo)) : null,
    potenciaMax: pontos.some(p => p.potencia !== null) ? Math.max(...pontos.filter(p => p.potencia !== null).map(p => p.potencia)) : null,
    eficienciaMedia: efs.length ? efs.reduce((a, b) => a + b, 0) / efs.length : null,
    filtradosEficiencia: pontos.filter(p => p.potencia !== null && p.potencia < POTENCIA_MINIMA_W).length,
    faixa: ts.length ? [Math.min(...ts), Math.max(...ts)] : null,
  };
}

/** Pontos da curva ajustada, para desenhar a linha. */
export function curvaAjustada(ajuste, [x0, x1], passos = 40) {
  if (!ajuste) return [];
  return Array.from({ length: passos + 1 }, (_, k) => { const x = x0 + (x1 - x0) * k / passos; return { x, y: ajuste.a + ajuste.b * x + ajuste.c * x * x }; });
}

/** Reduz a no máximo `max` pontos, mantendo a forma (amostragem uniforme). */
export const amostrar = (pts, max = 1500) => (pts.length <= max ? pts : pts.filter((_, k) => k % Math.ceil(pts.length / max) === 0));
