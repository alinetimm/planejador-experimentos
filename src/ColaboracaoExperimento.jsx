import { useEffect, useState } from "react";
import { MessageSquare, History, Send, Trash2, Loader2 } from "lucide-react";
import * as cloud from "./cloud";

const quando = (t) => {
  const d = t?.toDate ? t.toDate() : t instanceof Date ? t : null;
  return d ? d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "agora";
};
const ROTULO_ACAO = {
  criou: "criou o experimento", salvou: "salvou", convite: "enviou o convite aos membros", convite_atualizado: "atualizou o convite",
  editor_add: "deu edição a", editor_rem: "tirou a edição de",
};

/** Comentários (qualquer membro) e histórico (só leitura) do experimento salvo. */
export function Comentarios({ expId, uid, podeModerar }) {
  const [lista, setLista] = useState(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => (expId ? cloud.watchComentarios(expId, setLista) : undefined), [expId]);

  const enviar = async () => {
    if (!texto.trim()) return;
    setEnviando(true); setErro("");
    // Offline o addDoc só resolve quando sobe; depois de 3 s já está na fila local.
    try { const p = cloud.comentar(expId, texto); p.catch(() => {}); await Promise.race([p, new Promise(r => setTimeout(r, 3000))]); setTexto(""); }
    catch { setErro("Não foi possível comentar (sua conta está na lista de membros?)"); }
    finally { setEnviando(false); }
  };
  const apagar = (c) => { if (window.confirm("Apagar este comentário?")) cloud.apagarComentario(expId, c.id).catch(() => setErro("Sem permissão para apagar")); };

  return (
    <section id="secao-comentarios" className="bg-white rounded-xl border border-slate-200 p-4">
      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5"><MessageSquare size={13} className="text-blue-700" /> Comentários {lista?.length ? `(${lista.length})` : ""}</h3>
      {!expId ? <p className="text-xs text-slate-500">Salve o experimento para abrir os comentários.</p> : (<>
        {lista === null ? <p className="text-xs text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> carregando…</p>
          : lista.length === 0 ? <p className="text-xs text-slate-500 mb-2">Nenhum comentário ainda. Use para dúvidas, combinados e observações do ensaio.</p>
          : (<ul className="space-y-2 mb-3 max-h-80 overflow-auto">{lista.map(c => (
            <li key={c.id} className="flex gap-2">
              {c.foto ? <img src={c.foto} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full shrink-0" /> : <span className="w-7 h-7 rounded-full bg-blue-100 shrink-0" />}
              <div className="flex-1 min-w-0 bg-slate-50 rounded-lg px-2.5 py-1.5">
                <div className="flex items-center gap-2 text-[11px] text-slate-500"><b className="text-slate-700">{c.quem}</b> {quando(c.quando)}
                  {(c.uid === uid || podeModerar) && <button onClick={() => apagar(c)} aria-label="Apagar comentário" className="ml-auto text-slate-300 hover:text-rose-500"><Trash2 size={12} /></button>}</div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{c.texto}</p>
              </div>
            </li>))}</ul>)}
        <div className="flex gap-2">
          <textarea value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) enviar(); }}
            placeholder="Escreva um comentário… (Ctrl+Enter envia)" rows={2} maxLength={2000}
            className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 resize-none" />
          <button onClick={enviar} disabled={enviando || !texto.trim()} aria-label="Enviar comentário" className="self-end bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg px-3 py-2">{enviando ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}</button>
        </div>
        {erro && <p className="text-xs text-rose-600 mt-1">{erro}</p>}
      </>)}
    </section>
  );
}

export function Historico({ expId }) {
  const [lista, setLista] = useState(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => (expId && aberto ? cloud.watchHistorico(expId, setLista) : undefined), [expId, aberto]);
  if (!expId) return null;
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4">
      <button onClick={() => setAberto(v => !v)} className="w-full text-left text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5"><History size={13} className="text-blue-700" /> Histórico de alterações <span className="ml-auto normal-case font-medium text-blue-700">{aberto ? "esconder" : "mostrar"}</span></button>
      {aberto && (lista === null ? <p className="text-xs text-slate-400 mt-2">carregando…</p>
        : lista.length === 0 ? <p className="text-xs text-slate-500 mt-2">Sem registros ainda — o histórico começa a partir desta versão do app.</p>
        : (<ol className="mt-2 border-l-2 border-slate-100 ml-1 space-y-2 max-h-96 overflow-auto">{lista.map(h => (
          <li key={h.id} className="pl-3 relative">
            <span className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-blue-600" />
            <div className="text-[11px] text-slate-400">{quando(h.quando)}</div>
            <div className="text-sm text-slate-700"><b>{h.quem}</b> {ROTULO_ACAO[h.acao] || h.acao}{h.acao?.startsWith("editor_") && h.resumo ? <> <b>{h.resumo}</b></> : null}</div>
            {h.resumo && !h.acao?.startsWith("editor_") && <div className="text-xs text-slate-500">{h.resumo}</div>}
          </li>))}</ol>))}
    </section>
  );
}
