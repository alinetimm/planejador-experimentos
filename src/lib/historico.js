// Resumo legível do que mudou entre dois bundles salvos, para o histórico do
// experimento ("mudou local e data; +3 linhas na planilha; 12/40 verificados").

const CAMPOS_META = [
  ["nome", "nome"], ["descricao", "descrição"], ["responsavel", "responsável"], ["data", "data"],
  ["horaInicio", "hora"], ["duracaoMin", "duração"], ["equipamento", "equipamento"], ["local", "local"],
  ["orientacoes", "orientações"], ["modoEnsaio", "modo"], ["fases", "fases"],
];
const igual = (a, b) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
const preenchidos = (sv) => Object.values(sv || {}).filter(v => (v?.resultado || "").trim() || (v?.valor || "").trim()).length;
const juntar = (lista) => (lista.length <= 1 ? lista.join("") : `${lista.slice(0, -1).join(", ")} e ${lista.at(-1)}`);

/** `antes` null = primeiro salvamento. Devolve "" quando nada relevante mudou. */
export function resumoMudancas(antes, depois) {
  if (!depois) return "";
  const partes = [];
  if (!antes) {
    partes.push(`${(depois.selecionados || []).length} itens no checklist`);
    const n = (depois.ensaioRows || []).length;
    if (n) partes.push(`${n} ${n === 1 ? "linha" : "linhas"} na planilha`);
    return partes.join("; ");
  }
  const meta = CAMPOS_META.filter(([k]) => !igual(antes.meta?.[k], depois.meta?.[k])).map(([, r]) => r);
  if (meta.length) partes.push(`mudou ${juntar(meta)}`);
  if (antes.categoria !== depois.categoria) partes.push("trocou a categoria");

  const selA = new Set(antes.selecionados || []), selD = new Set(depois.selecionados || []);
  const add = [...selD].filter(x => !selA.has(x)).length, rem = [...selA].filter(x => !selD.has(x)).length;
  if (add || rem) partes.push(`checklist ${[add && `+${add}`, rem && `−${rem}`].filter(Boolean).join(" ")} ${add + rem === 1 ? "item" : "itens"}`);

  const pA = preenchidos(antes.sessaoValores), pD = preenchidos(depois.sessaoValores);
  if (pA !== pD || !igual(antes.sessaoValores, depois.sessaoValores)) partes.push(`checklist preenchido: ${pD} ${pD === 1 ? "resposta" : "respostas"}`);

  const lA = (antes.ensaioRows || []).length, lD = (depois.ensaioRows || []).length;
  if (lA !== lD) partes.push(`${lD > lA ? "+" : "−"}${Math.abs(lD - lA)} ${Math.abs(lD - lA) === 1 ? "linha" : "linhas"} na planilha`);
  else if (!igual(antes.ensaioRows, depois.ensaioRows)) partes.push("editou a planilha");

  if (!igual(antes.testeVacuo, depois.testeVacuo)) partes.push("atualizou o teste de vácuo");
  return partes.join("; ");
}
