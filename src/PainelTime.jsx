import { useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import * as cloud from "./cloud";
import { resumirTime } from "./lib/painel";
import { categoriaMeta } from "./lib/requisitos";

// Painel do time: lido dos experimentos já salvos. Gráficos de série única (uma
// cor, sem legenda: o título nomeia a série); tabela ao lado para leitura exata.
const COR_SERIE = "#2a78d6";
const EIXO = { fontSize: 11, fill: "#64748b" };
const mesBr = (m) => { const [a, mm] = m.split("-"); return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(mm) - 1]}/${a.slice(2)}`; };
// Categorias diferentes podem cair no mesmo rótulo (id antigo ou ausente → padrão): soma pelo rótulo.
const porRotulo = (porCategoria) => {
  const m = new Map();
  for (const [c, n] of Object.entries(porCategoria)) { const r = categoriaMeta(c).label; m.set(r, (m.get(r) || 0) + n); }
  return [...m].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r}: ${n}`).join(" · ");
};
const dataBr = (iso) => { const [a, m, d] = String(iso || "").split("-"); return a ? `${d}/${m}/${a}` : ""; };

function Tile({ rotulo, valor, detalhe }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3">
      <div className="text-xs text-slate-500">{rotulo}</div>
      <div className="text-2xl font-bold text-slate-800 leading-tight">{valor}</div>
      {detalhe && <div className="text-[11px] text-slate-400 mt-0.5">{detalhe}</div>}
    </div>
  );
}

function DicaBarra({ active, payload, label, rotulo }) {
  if (!active || !payload?.length) return null;
  return <div className="bg-white border border-slate-200 rounded-lg shadow px-2.5 py-1.5 text-xs"><div className="font-semibold text-slate-700">{label}</div><div className="text-slate-600">{rotulo}: <b>{payload[0].value}</b></div></div>;
}

/** `blocos`: biblioteca atual, para dar nome aos itens de checklist. */
export default function PainelTime({ blocos }) {
  const [exps, setExps] = useState(null);
  const [erro, setErro] = useState("");
  const [verTabela, setVerTabela] = useState(false);

  const carregar = () => {
    setErro(""); setExps(null);
    cloud.listarExperimentosCompletos().then(setExps).catch(() => setErro("Não foi possível ler os experimentos do time."));
  };
  useEffect(carregar, []);

  const nomes = useMemo(() => new Map(blocos.flatMap(b => b.itens.map(i => [i.id, i.titulo]))), [blocos]);
  const resumo = useMemo(() => exps && resumirTime(exps, (id, bundle) =>
    nomes.get(id) || bundle?.itensSnapshot?.find(x => x.item?.id === id)?.item?.titulo || id), [exps, nomes]);

  if (erro) return <p className="text-sm text-rose-600 bg-rose-50 rounded-lg p-4">{erro} <button onClick={carregar} className="underline ml-1">Tentar de novo</button></p>;
  if (!resumo) return <p className="text-sm text-slate-500 flex items-center gap-2 p-4"><Loader2 size={16} className="animate-spin" /> Lendo os experimentos do time…</p>;

  const topFalhas = resumo.falhas.slice(0, 8).map(f => ({ ...f, rotulo: f.titulo.length > 42 ? f.titulo.slice(0, 40) + "…" : f.titulo }));
  const maiorMes = Math.max(...resumo.porMes.map(m => m.ensaios));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">Tudo aqui vem dos experimentos já salvos no app ({resumo.total}). Nada precisa ser digitado de novo.</p>
        <button onClick={carregar} className="text-xs text-blue-700 font-medium flex items-center gap-1 shrink-0"><RefreshCw size={12} /> Atualizar</button>
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Tile rotulo="Experimentos" valor={resumo.total} detalhe={porRotulo(resumo.porCategoria)} />
        <Tile rotulo="Verificações de checklist" valor={resumo.totalVerificacoes} />
        <Tile rotulo="Falhas registradas" valor={resumo.totalFalhas} detalhe={resumo.totalVerificacoes ? `${(100 * resumo.totalFalhas / resumo.totalVerificacoes).toFixed(1)}% das verificações` : null} />
        <Tile rotulo="Próximos ensaios" valor={resumo.proximos.length} detalhe="com convite enviado" />
      </section>

      {resumo.proximos.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5"><CalendarClock size={15} className="text-blue-700" /> Próximos ensaios</h2>
          <ul className="divide-y divide-slate-100">
            {resumo.proximos.map(p => (<li key={p.id} className="py-1.5 flex flex-wrap items-baseline gap-x-3 text-sm">
              <span className="font-semibold text-slate-800 w-24 shrink-0">{dataBr(p.data)} {p.hora}</span>
              <span className="text-slate-700">{p.title}</span>
              <span className="text-xs text-slate-400">{categoriaMeta(p.modo).label}{p.local ? ` · ${p.local}` : ""}</span>
            </li>))}
          </ul>
        </section>
      )}

      <section className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-0.5">Ensaios por mês</h2>
          <p className="text-xs text-slate-500 mb-2">Pela data do ensaio, últimos 12 meses.</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={resumo.porMes} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="#eef2f7" />
              <XAxis dataKey="mes" tickFormatter={mesBr} tick={EIXO} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} interval={0} angle={-35} textAnchor="end" height={40} />
              <YAxis allowDecimals={false} tick={EIXO} axisLine={false} tickLine={false} domain={[0, Math.max(2, maiorMes)]} />
              <Tooltip cursor={{ fill: "#f1f5f9" }} content={<DicaBarra rotulo="ensaios" />} labelFormatter={mesBr} />
              <Bar dataKey="ensaios" fill={COR_SERIE} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-0.5">Itens que mais falham</h2>
          <p className="text-xs text-slate-500 mb-2">Respostas Falhou / Não / Refazer no checklist, somadas entre experimentos.</p>
          {topFalhas.length === 0 ? (
            <p className="text-sm text-slate-500 bg-slate-50 rounded-lg p-6 text-center flex items-center justify-center gap-2"><CheckCircle2 size={16} className="text-emerald-600" /> Nenhuma falha registrada até agora.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(160, topFalhas.length * 30 + 30)}>
              <BarChart data={topFalhas} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }} barCategoryGap={2}>
                <CartesianGrid horizontal={false} stroke="#eef2f7" />
                <XAxis type="number" allowDecimals={false} tick={EIXO} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="rotulo" width={190} tick={{ ...EIXO, fill: "#334155" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} content={({ active, payload }) => active && payload?.length ? (
                  <div className="bg-white border border-slate-200 rounded-lg shadow px-2.5 py-1.5 text-xs max-w-xs">
                    <div className="font-semibold text-slate-700">{payload[0].payload.titulo}</div>
                    <div className="text-slate-600">{payload[0].payload.falhas} falhas em {payload[0].payload.verificacoes} verificações ({(100 * payload[0].payload.taxa).toFixed(0)}%)</div>
                    <div className="text-slate-400 mt-0.5">{payload[0].payload.experimentos.slice(0, 4).join(", ")}{payload[0].payload.experimentos.length > 4 ? "…" : ""}</div>
                  </div>) : null} />
                <Bar dataKey="falhas" fill={COR_SERIE} radius={[0, 4, 4, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {resumo.falhas.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 p-4">
          <button onClick={() => setVerTabela(v => !v)} className="text-sm font-semibold text-blue-700">{verTabela ? "Esconder" : "Ver"} a tabela de falhas ({resumo.falhas.length} itens)</button>
          {verTabela && (<div className="overflow-auto mt-2 rounded-lg border border-slate-200"><table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="text-left px-2 py-1.5">Item</th><th className="text-right px-2 py-1.5">Falhas</th><th className="text-right px-2 py-1.5">Verificações</th><th className="text-right px-2 py-1.5">Taxa</th><th className="text-left px-2 py-1.5">Experimentos</th></tr></thead>
            <tbody>{resumo.falhas.map(f => (<tr key={f.id} className="border-t border-slate-100"><td className="px-2 py-1.5 text-slate-700">{f.titulo}</td><td className="px-2 py-1.5 text-right font-semibold">{f.falhas}</td><td className="px-2 py-1.5 text-right">{f.verificacoes}</td><td className="px-2 py-1.5 text-right">{(100 * f.taxa).toFixed(0)}%</td><td className="px-2 py-1.5 text-xs text-slate-500">{f.experimentos.join(", ")}</td></tr>))}</tbody>
          </table></div>)}
        </section>
      )}

      <section className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5"><ShieldAlert size={15} className="text-blue-700" /> Teste de vácuo da cápsula</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 px-3 py-1.5"><CheckCircle2 size={14} /> Aprovado: <b>{resumo.vacuo.aprovado}</b></span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 px-3 py-1.5"><AlertTriangle size={14} /> Reprovado: <b>{resumo.vacuo.reprovado}</b></span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-1.5"><AlertTriangle size={14} /> Suspeito: <b>{resumo.vacuo.suspeito}</b></span>
        </div>
      </section>
    </div>
  );
}
