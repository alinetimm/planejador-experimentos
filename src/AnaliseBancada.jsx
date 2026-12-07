import { useMemo, useRef, useState } from "react";
import { ComposedChart, Scatter, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Upload, X, Info } from "lucide-react";
import { adivinharColunas, analisarCurva, curvaAjustada, amostrar, POTENCIA_MINIMA_W } from "./lib/bancada";

// Até 3 CSVs da bancada (ex.: ML3508 no ar, T200 submerso), cada um uma série.
// Paleta categórica validada (dataviz/validate_palette, modo claro): passa em CVD;
// o aqua fica abaixo de 3:1 contra o fundo, por isso legenda + tabela sempre visíveis.
const SERIES = ["#2a78d6", "#eb6834", "#1baf7a"];
const MAX_ARQUIVOS = 3;
const EIXO = { fontSize: 11, fill: "#64748b" };
const GRANDEZAS = [
  ["throttle", "Throttle / comando", true],
  ["empuxo", "Empuxo (kgf)", true],
  ["corrente", "Corrente total (A)", false],
  ["tensao", "Tensão (V)", false],
  ["rpm", "RPM", false],
  ["torque", "Torque (N·m)", false],
];
const fmt = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: d }));

function GraficoCurvas({ titulo, explicacao, arquivos, campoY, rotuloY, comAjuste }) {
  const series = arquivos.filter(a => a.analise.pontos.some(p => p[campoY] !== null));
  if (!series.length) return null;
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-700">{titulo}</h3>
      <p className="text-xs text-slate-500 mb-2">{explicacao}</p>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#eef2f7" />
          <XAxis type="number" dataKey="x" name="Throttle" tick={EIXO} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} domain={["dataMin", "dataMax"]} label={{ value: "throttle", position: "insideBottomRight", offset: -2, style: EIXO }} />
          <YAxis type="number" dataKey="y" name={rotuloY} tick={EIXO} axisLine={false} tickLine={false} width={48} label={{ value: rotuloY, angle: -90, position: "insideLeft", offset: 12, style: EIXO }} />
          <Tooltip cursor={{ strokeDasharray: "3 3", stroke: "#94a3b8" }} content={({ active, payload }) => active && payload?.length ? (
            <div className="bg-white border border-slate-200 rounded-lg shadow px-2.5 py-1.5 text-xs">
              <div className="font-semibold text-slate-700">{payload[0].payload.serie}</div>
              <div className="text-slate-600">throttle {fmt(payload[0].payload.x, 1)} → {rotuloY} <b>{fmt(payload[0].payload.y, 3)}</b>{payload[0].payload.ajuste ? " (ajuste)" : ""}</div>
            </div>) : null} />
          <Legend wrapperStyle={{ fontSize: 12, color: "#334155" }} />
          {series.map((a, k) => (
            <Scatter key={a.nome} name={a.nome} data={amostrar(a.analise.pontos.filter(p => p[campoY] !== null)).map(p => ({ x: p.throttle, y: p[campoY], serie: a.nome }))}
              fill={SERIES[k]} fillOpacity={0.55} shape={(p) => <circle cx={p.cx} cy={p.cy} r={3} fill={SERIES[k]} fillOpacity={0.55} stroke="#fff" strokeWidth={0.5} />} isAnimationActive={false} />
          ))}
          {comAjuste && series.map((a, k) => a.analise.ajuste && (
            <Line key={`aj-${a.nome}`} name={`${a.nome} · ajuste 2º grau`} legendType="none" data={curvaAjustada(a.analise.ajuste, a.analise.faixa).map(p => ({ ...p, serie: a.nome, ajuste: true }))}
              dataKey="y" stroke={SERIES[k]} strokeWidth={2} dot={false} isAnimationActive={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function AnaliseBancada() {
  const [arquivos, setArquivos] = useState([]);   // { nome, linhas, cabecalhos, cols }
  const [tensaoFixa, setTensaoFixa] = useState("");
  const [erro, setErro] = useState("");
  const inputRef = useRef(null);

  // `files` precisa ser um array: limpar o input esvazia o FileList original.
  const carregar = async (files) => {
    setErro("");
    const Papa = (await import("papaparse")).default;
    const novos = [];
    for (const f of [...files].slice(0, MAX_ARQUIVOS - arquivos.length)) {
      const r = await new Promise(res => Papa.parse(f, { header: true, dynamicTyping: true, skipEmptyLines: true, complete: res, error: () => res(null) }));
      if (!r?.data?.length) { setErro(`Não deu para ler ${f.name}.`); continue; }
      const cabecalhos = r.meta.fields || Object.keys(r.data[0]);
      const numericos = cabecalhos.filter(c => r.data.slice(0, 50).some(l => typeof l[c] === "number"));
      novos.push({ nome: f.name.replace(/\.csv$/i, ""), linhas: r.data, cabecalhos: numericos, cols: adivinharColunas(numericos) });
    }
    if (files.length > MAX_ARQUIVOS - arquivos.length) setErro(`No máximo ${MAX_ARQUIVOS} arquivos por comparação.`);
    setArquivos(a => [...a, ...novos]);
  };
  const setCol = (idx, g, c) => setArquivos(as => as.map((a, i) => i === idx ? { ...a, cols: { ...a.cols, [g]: c || undefined } } : a));
  const renomear = (idx, nome) => setArquivos(as => as.map((a, i) => i === idx ? { ...a, nome } : a));
  const tirar = (idx) => setArquivos(as => as.filter((_, i) => i !== idx));

  const analisados = useMemo(() => arquivos
    .filter(a => a.cols.throttle && a.cols.empuxo)
    .map(a => ({ nome: a.nome, analise: analisarCurva(a.linhas, a.cols, { tensaoFixa: Number(String(tensaoFixa).replace(",", ".")) }) })),
  [arquivos, tensaoFixa]);
  const semTensao = arquivos.some(a => a.cols.corrente && !a.cols.tensao);

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-1">CSVs da bancada</h2>
        <p className="text-xs text-slate-500 mb-3">Carregue o CSV gravado no cartão SD (até {MAX_ARQUIVOS}, para comparar propulsores ou rotações). As colunas são reconhecidas pelo nome; confira e corrija abaixo se precisar.</p>
        <button onClick={() => inputRef.current?.click()} disabled={arquivos.length >= MAX_ARQUIVOS} className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2"><Upload size={15} /> Carregar CSV</button>
        <input ref={inputRef} type="file" accept=".csv,text/csv" multiple className="hidden" onChange={e => { const lista = [...e.target.files]; e.target.value = ""; carregar(lista); }} />
        {erro && <p className="text-sm text-rose-600 mt-2">{erro}</p>}

        {arquivos.length > 0 && (<div className="mt-4 space-y-3">
          {arquivos.map((a, idx) => (
            <div key={idx} className="border border-slate-200 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: SERIES[idx] }} />
                <input value={a.nome} onChange={e => renomear(idx, e.target.value)} aria-label="Nome da série" className="flex-1 min-w-0 text-sm font-semibold text-slate-800 border-b border-transparent hover:border-slate-200 focus:border-blue-400 outline-none" />
                <span className="text-xs text-slate-400">{a.linhas.length} linhas</span>
                <button onClick={() => tirar(idx)} aria-label={`Tirar ${a.nome}`} className="text-slate-400 hover:text-rose-500 p-1"><X size={14} /></button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {GRANDEZAS.map(([g, rotulo, obrig]) => (
                  <label key={g} className="text-[11px] text-slate-500">{rotulo}{obrig && <span className="text-rose-600"> *</span>}
                    <select value={a.cols[g] || ""} onChange={e => setCol(idx, g, e.target.value)} className={`w-full mt-0.5 px-2 py-1 text-xs border rounded bg-white outline-none focus:border-blue-400 ${obrig && !a.cols[g] ? "border-rose-300" : "border-slate-200"}`}>
                      <option value="">—</option>{a.cabecalhos.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {semTensao && (
            <label className="text-xs text-slate-600 flex items-center gap-2">Sem coluna de tensão: usar tensão fixa de
              <input value={tensaoFixa} onChange={e => setTensaoFixa(e.target.value)} placeholder="ex.: 14,8" className="w-20 px-2 py-1 text-xs border border-slate-200 rounded outline-none focus:border-blue-400" /> V
            </label>
          )}
        </div>)}
      </section>

      {analisados.length > 0 && (<>
        <section className="bg-white rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-700 mb-2">Resumo por arquivo</h3>
          <div className="overflow-auto rounded-lg border border-slate-200"><table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr>
              <th className="text-left px-2 py-1.5">Série</th><th className="text-right px-2 py-1.5">Pontos</th><th className="text-right px-2 py-1.5">Empuxo máx (kgf)</th><th className="text-right px-2 py-1.5">Potência máx (W)</th><th className="text-right px-2 py-1.5">Eficiência média (g/W)</th><th className="text-left px-2 py-1.5">Ajuste empuxo = a + b·t + c·t²</th><th className="text-right px-2 py-1.5">R²</th>
            </tr></thead>
            <tbody>{analisados.map((a, k) => (<tr key={a.nome} className="border-t border-slate-100">
              <td className="px-2 py-1.5"><span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: SERIES[k] }} /><span className="text-slate-800 font-medium">{a.nome}</span></span></td>
              <td className="px-2 py-1.5 text-right">{a.analise.n}</td>
              <td className="px-2 py-1.5 text-right">{fmt(a.analise.empuxoMax, 3)}</td>
              <td className="px-2 py-1.5 text-right">{fmt(a.analise.potenciaMax, 1)}</td>
              <td className="px-2 py-1.5 text-right">{fmt(a.analise.eficienciaMedia, 2)}</td>
              <td className="px-2 py-1.5 font-mono text-xs text-slate-600">{a.analise.ajuste ? `a=${fmt(a.analise.ajuste.a, 4)} b=${fmt(a.analise.ajuste.b, 5)} c=${fmt(a.analise.ajuste.c, 6)}` : "—"}</td>
              <td className="px-2 py-1.5 text-right">{a.analise.ajuste ? fmt(a.analise.ajuste.r2, 4) : "—"}</td>
            </tr>))}</tbody>
          </table></div>
          {analisados.some(a => a.analise.filtradosEficiencia > 0) && <p className="text-xs text-slate-500 mt-2 flex gap-1.5"><Info size={13} className="shrink-0 mt-0.5" /> Pontos com potência abaixo de {POTENCIA_MINIMA_W} W ficam fora da eficiência (a razão explode perto de zero): {analisados.map(a => `${a.nome}: ${a.analise.filtradosEficiencia}`).join(" · ")}.</p>}
        </section>

        <GraficoCurvas titulo="Empuxo × throttle" explicacao="Pontos medidos e a curva ajustada de 2º grau de cada série." arquivos={analisados} campoY="empuxo" rotuloY="kgf" comAjuste />
        <div className="grid lg:grid-cols-2 gap-6">
          <GraficoCurvas titulo="Potência elétrica × throttle" explicacao="Tensão × corrente total." arquivos={analisados} campoY="potencia" rotuloY="W" />
          <GraficoCurvas titulo="Eficiência × throttle" explicacao="Gramas de empuxo por watt elétrico consumido." arquivos={analisados} campoY="eficiencia" rotuloY="g/W" />
        </div>
        <GraficoCurvas titulo="RPM × throttle" explicacao="Mostra se a rotação acompanha o comando de forma linear." arquivos={analisados} campoY="rpm" rotuloY="rpm" />
      </>)}
    </div>
  );
}
