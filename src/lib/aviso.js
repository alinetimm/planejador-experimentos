// Aviso ao time de que um ensaio foi planejado. Sai ANTES da execução, para quem
// quiser ir assistir ou acompanhar saber onde, quando e o que vai ser feito.
// O envio é um convite do Google Calendar (ver cloud.publicarAvisoNoCalendar):
// o Google manda o e-mail a cada membro e o ensaio entra na agenda de cada um.

export const DURACAO_PADRAO_MIN = 120;
export const FUSO = "America/Sao_Paulo";

/** Campos sem os quais o aviso não diz o essencial (onde, quando, o quê). */
export function camposFaltandoNoAviso(meta) {
  const falta = [];
  if (!(meta.nome || "").trim()) falta.push("nome do experimento");
  if (!(meta.descricao || "").trim()) falta.push("o que vai ser feito");
  if (!(meta.local || "").trim()) falta.push("local");
  if (!meta.data) falta.push("data");
  if (!meta.horaInicio) falta.push("hora de início");
  return falta;
}

const dataBr = (iso) => { const [a, m, d] = String(iso || "").split("-"); return a && m && d ? `${d}/${m}/${a}` : iso || ""; };

/** Soma minutos a "AAAA-MM-DD" + "HH:MM" sem passar por UTC (o fuso vai à parte, no evento). */
function somarMinutos(dataIso, hora, minutos) {
  const [a, m, d] = dataIso.split("-").map(Number);
  const [h, min] = hora.split(":").map(Number);
  const t = new Date(Date.UTC(a, m - 1, d, h, min) + minutos * 60_000);
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}T${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:00`;
}

/**
 * Conteúdo do aviso. `contexto`: { categoria, modo, responsavel, quemPublicou, link }.
 * Devolve título, local, texto e horários do evento.
 */
export function montarAviso(meta, contexto) {
  const duracao = Number(meta.duracaoMin) > 0 ? Number(meta.duracaoMin) : DURACAO_PADRAO_MIN;
  const hora = (meta.horaInicio || "").slice(0, 5);
  const linhas = [
    `Ensaio planejado — ${contexto.categoria}${contexto.modo ? ` (${contexto.modo})` : ""}`,
    "",
    `QUANDO: ${dataBr(meta.data)}, às ${hora} (duração prevista: ${duracao >= 60 ? `${Math.floor(duracao / 60)} h${duracao % 60 ? ` ${duracao % 60} min` : ""}` : `${duracao} min`})`,
    `ONDE: ${meta.local.trim()}`,
    "",
    "O QUE VAI SER FEITO:",
    meta.descricao.trim(),
  ];
  if ((meta.equipamento || "").trim()) linhas.push("", `EQUIPAMENTO / VEÍCULO: ${meta.equipamento.trim()}`);
  if ((meta.orientacoes || "").trim()) linhas.push("", "PARA QUEM FOR ACOMPANHAR:", meta.orientacoes.trim());
  linhas.push("", `Responsável: ${contexto.responsavel || contexto.quemPublicou}`);
  if (contexto.link) linhas.push("", `Planejador de Experimentos Hydrone: ${contexto.link}`);
  linhas.push("", "Você recebeu este aviso por fazer parte do projeto Hydrone. Não é preciso responder: o convite serve só para quem quiser ir assistir ou acompanhar.");
  return {
    titulo: `Ensaio Hydrone: ${meta.nome.trim()}`,
    local: meta.local.trim(),
    texto: linhas.join("\n"),
    inicio: `${meta.data}T${hora}:00`,
    fim: somarMinutos(meta.data, hora, duracao),
  };
}

/**
 * Impressão digital do que o aviso comunica. Se mudar depois do envio, a tela
 * oferece "Enviar atualização" (o Calendar avisa os convidados da mudança).
 */
export const assinaturaDoAviso = (meta) => JSON.stringify([
  (meta.nome || "").trim(), (meta.descricao || "").trim(), (meta.local || "").trim(), meta.data || "",
  (meta.horaInicio || "").slice(0, 5), Number(meta.duracaoMin) || DURACAO_PADRAO_MIN,
  (meta.equipamento || "").trim(), (meta.orientacoes || "").trim(),
]);

const RE_EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/**
 * Lê uma lista colada de e-mail/contatos, no formato de cópia do Gmail:
 *   Fulano <fulano@x.com>, "Beltrano K." <b@y.com>, ciclano@z.com
 * Aceita vírgula, ponto e vírgula ou quebra de linha como separador.
 * Devolve [{ email, nome }] sem repetidos (e-mail em minúsculas).
 */
export function lerListaDeMembros(texto) {
  const vistos = new Map();
  for (const pedaco of String(texto || "").split(/[,;\n]+/)) {
    const email = pedaco.match(RE_EMAIL)?.[0]?.toLowerCase();
    if (!email || vistos.has(email)) continue;
    const nome = pedaco.replace(/<[^>]*>/g, "").replace(RE_EMAIL, "").replace(/["']/g, "").trim();
    vistos.set(email, { email, nome });
  }
  return [...vistos.values()];
}
