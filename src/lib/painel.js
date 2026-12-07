// Cálculos do painel do time: o que já está nos experimentos salvos (bundles do
// Firestore), sem digitar nada de novo. Funções puras, para testar fora da tela.

export const RESULTADOS_FALHA = ["Falhou", "Não", "Refazer"];

const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const mesDe = (iso) => (/^\d{4}-\d{2}/.test(iso || "") ? iso.slice(0, 7) : null);

/** Os últimos `n` meses como "AAAA-MM", do mais antigo ao atual. */
export function ultimosMeses(n = 12, hoje = new Date()) {
  const r = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    r.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return r;
}

/**
 * exps: [{ id, title, modo (categoria), equipe, data, statusEstanqueidade, aviso, bundle }]
 * nomeDoItem(id, bundle) → título legível do item de checklist.
 */
export function resumirTime(exps, nomeDoItem, { hoje = hojeIso(), meses = ultimosMeses() } = {}) {
  const porCategoria = {};
  const porMes = Object.fromEntries(meses.map(m => [m, 0]));
  const itens = new Map();   // id → { id, titulo, verificacoes, falhas, experimentos:Set }
  const vacuo = { aprovado: 0, reprovado: 0, suspeito: 0 };
  const proximos = [];

  for (const x of exps) {
    const b = x.bundle || {};
    const data = b.meta?.data || x.data || "";
    porCategoria[x.modo] = (porCategoria[x.modo] || 0) + 1;
    const m = mesDe(data);
    if (m && m in porMes) porMes[m]++;
    if (x.statusEstanqueidade && x.statusEstanqueidade in vacuo) vacuo[x.statusEstanqueidade]++;
    if (x.aviso?.data && x.aviso.data >= hoje) proximos.push({ id: x.id, title: x.title, data: x.aviso.data, hora: x.aviso.horaInicio || "", local: x.local || b.meta?.local || "", modo: x.modo });

    for (const [itemId, v] of Object.entries(b.sessaoValores || {})) {
      if (!v?.resultado) continue;
      if (!itens.has(itemId)) itens.set(itemId, { id: itemId, titulo: nomeDoItem(itemId, b), verificacoes: 0, falhas: 0, experimentos: new Set() });
      const reg = itens.get(itemId);
      reg.verificacoes++;
      if (RESULTADOS_FALHA.includes(v.resultado)) { reg.falhas++; reg.experimentos.add(x.title); }
    }
  }

  const falhas = [...itens.values()]
    .filter(i => i.falhas > 0)
    .map(i => ({ id: i.id, titulo: i.titulo, falhas: i.falhas, verificacoes: i.verificacoes, taxa: i.falhas / i.verificacoes, experimentos: [...i.experimentos] }))
    .sort((a, b) => b.falhas - a.falhas || b.taxa - a.taxa);
  const totalVerificacoes = [...itens.values()].reduce((n, i) => n + i.verificacoes, 0);
  const totalFalhas = [...itens.values()].reduce((n, i) => n + i.falhas, 0);

  return {
    total: exps.length,
    porCategoria,
    porMes: meses.map(m => ({ mes: m, ensaios: porMes[m] })),
    falhas,
    totalVerificacoes, totalFalhas,
    vacuo,
    proximos: proximos.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)),
  };
}
