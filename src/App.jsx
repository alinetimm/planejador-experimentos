import { useState, useMemo, useEffect, useRef } from "react";
import {
  Waves, Gauge, Rocket, ClipboardList, ClipboardCheck, Plus, Trash2, ChevronDown,
  User, LogOut, Save, FolderOpen, RotateCcw, AlertTriangle, X, FileText,
  DownloadCloud, FunctionSquare, Pencil, ArrowLeft, LogIn, Users, Share2, Lock, Copy, CloudUpload, Menu,
  Megaphone, CalendarClock, ExternalLink, UserPlus, Loader2, Send, CheckCircle2, Circle,
  Monitor, Cpu, Bot, Crosshair, ScanSearch, Link2, MessageSquare, ShieldOff,
} from "lucide-react";
import * as cloud from "./cloud";
import { download, toCSV } from "./lib/stats";
import { montarBiblioteca, ehBlocoPadrao, personalizacoesLocais, esquecerBibliotecaLocal, novoItemVazio, novoBlocoVazio, ORDEM_SUGERIDA, RESPOSTAS, respostaDe, opcoesDe, CATEGORIAS, CATEGORIA_PADRAO, CATEGORIA_LEGADA_SEM_ID, categoriaMeta, EQUIPES, equipeMeta, equipeDaCategoria, FASES_MISSAO, novaLinhaPlanilha } from "./lib/requisitos";
import { camposFaltandoNoAviso, montarAviso, assinaturaDoAviso, lerListaDeMembros, DURACAO_PADRAO_MIN, FUSO } from "./lib/aviso";
import AnalisarDados from "./AnalisarDados";
import TesteVacuo from "./TesteVacuo";
import { Comentarios, Historico } from "./ColaboracaoExperimento";
import { resumoMudancas } from "./lib/historico";
import Finalizar from "./Finalizar";
import { gerarPdfFolha } from "./lib/folhaPdf";
import PlanilhaCampo, { CampoHora } from "./PlanilhaCampo";
import { VACUO_DEF, exigeTesteVacuo, migrarCategoria, statusEstanqueidade, quedaPressao, ROTULO_STATUS, UNIDADE_PRESSAO, num } from "./lib/vacuo";

// Data local: toISOString é UTC e, depois das 21h no Brasil, já devolve o dia seguinte.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const META_DEF = { nome: "", descricao: "", responsavel: "", data: today(), horaInicio: "", duracaoMin: DURACAO_PADRAO_MIN, equipamento: "", local: "", orientacoes: "", notas: "", modoEnsaio: "os_dois", fases: [] };
const ICONES_CATEGORIA = { Waves, Gauge, Rocket, Monitor, Cpu, Bot, Crosshair, ScanSearch };
const quandoFoi = (t) => { const d = t?.toDate ? t.toDate() : t instanceof Date ? t : null; return d ? d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""; };
// Campos que o convite exige: [rótulo de camposFaltandoNoAviso, id do campo na tela].
const CAMPOS_CONVITE = [["nome do experimento", "campo-nome-experimento"], ["o que vai ser feito", "campo-descricao"], ["local", "campo-local"], ["data", "campo-data"], ["hora de início", "campo-hora"]];
const dataBr = (iso) => { const [a, m, d] = String(iso || "").split("-"); return a && m && d ? `${d}/${m}` : ""; };
const MODOS_ENSAIO = [{ id: "voo", label: "Voo" }, { id: "sub", label: "Subaquático" }, { id: "os_dois", label: "Os dois" }];
const modoMeta = (id) => MODOS_ENSAIO.find(m => m.id === id) || MODOS_ENSAIO[2];
// Conjunto de meios (voo/sub) ativos: para o Hydrone-J vem das fases marcadas (vazio = missão
// completa = tudo); para as outras categorias vem do seletor de modo de sempre.
const meiosDeFases = (fases) => (!fases || !fases.length) ? ["voo", "sub"] : [...new Set(FASES_MISSAO.filter(f => fases.includes(f.id)).flatMap(f => f.meios))];
const meiosAtivosDe = (categoria, meta) => categoria === "veiculo" ? meiosDeFases(meta.fases) : (meta.modoEnsaio === "os_dois" ? ["voo", "sub"] : [meta.modoEnsaio]);
const itemAplicaAosMeios = (item, meios) => !(item.modos && item.modos.length) || item.modos.some(m => meios.includes(m));
const resumoModoFases = (categoria, meta) => {
  if (categoria !== "veiculo") return modoMeta(meta.modoEnsaio).label;
  if (!meta.fases || !meta.fases.length || meta.fases.length === FASES_MISSAO.length) return "Missão completa";
  if (meta.fases.length <= 2) return meta.fases.map(id => FASES_MISSAO.find(f => f.id === id)?.label || id).join(" + ");
  return `${meta.fases.length} fases`;
};

// Linha compacta de um item: [left] título [right] "?" — explicação simples fica escondida
// atrás do "?"; "detalhe técnico" é um nível a mais dentro do painel que o "?" abre.
function ItemCompacto({ item, aberto, tecAberto, onToggleExplicacao, onToggleDetalhe, left, right, abaixo, onClickRow, className = "" }) {
  return (
    <div className={`rounded-lg border ${className}`}>
      <div className={`flex items-center gap-2 px-2.5 py-2 ${onClickRow ? "cursor-pointer" : ""}`} onClick={onClickRow}>
        {left}
        <span className="flex-1 min-w-0 text-sm font-medium text-slate-800 truncate">{item.titulo || <span className="text-slate-300">(sem título)</span>}</span>
        {right}
        <button onClick={e => { e.stopPropagation(); onToggleExplicacao(); }} title="O que é isso?" className="w-5 h-5 rounded-full border border-slate-300 text-slate-400 hover:border-blue-400 hover:text-blue-600 text-[11px] font-bold flex items-center justify-center shrink-0">?</button>
      </div>
      {abaixo && <div className="px-2.5 pb-2.5" onClick={e => e.stopPropagation()}>{abaixo}</div>}
      {aberto && (<div className="px-2.5 pb-2.5" onClick={e => e.stopPropagation()}>
        <div className="text-xs bg-slate-50 border border-slate-100 rounded-lg p-2 space-y-1.5">
          <p className="text-slate-600">{item.simples || "—"}</p>
          <button onClick={onToggleDetalhe} className="text-[11px] text-blue-700 font-medium flex items-center gap-1"><ChevronDown size={12} className={`transition-transform ${tecAberto ? "rotate-180" : ""}`} /> detalhe técnico</button>
          {tecAberto && (<div className="pt-1 space-y-1">
            <p><b className="text-slate-600">O que isso gera:</b> <span className="text-slate-500">{item.gera || "—"}</span></p>
            <p><b className="text-slate-600">Por que isso é importante?</b> <span className="text-slate-500">{item.porque || "—"}</span></p>
          </div>)}
        </div>
      </div>)}
    </div>
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cloudList, setCloudList] = useState([]);
  // Leitura só para membros: quem não está na lista (nem é gestor) cai numa tela explicativa.
  const [semAcesso, setSemAcesso] = useState(false);
  // Último bundle salvo/aberto: base do resumo "o que mudou" no histórico.
  const ultimoSalvo = useRef(null);
  const [linkAberto, setLinkAberto] = useState(false);
  const [currentExp, setCurrentExp] = useState(null);
  const [profilesList, setProfilesList] = useState([]);
  const [membros, setMembros] = useState([]);
  // null = lida sem erro; senão o código do erro do Firestore (ex.: "permission-denied").
  const [erroMembros, setErroMembros] = useState(null);
  const [showMembros, setShowMembros] = useState(false);
  const [gestorMembros, setGestorMembros] = useState(false);
  const [listaColada, setListaColada] = useState("");
  const [showAviso, setShowAviso] = useState(false);
  const [publicandoAviso, setPublicandoAviso] = useState(false);
  const [emailTeste, setEmailTeste] = useState("");
  const [enviandoTeste, setEnviandoTeste] = useState(false);
  const [testeEnviado, setTesteEnviado] = useState(null);   // { email, link }
  const [busy, setBusy] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  useEffect(() => {
    if (!menuAberto) return;
    const fechar = (e) => { if (e.key === "Escape") setMenuAberto(false); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [menuAberto]);
  const [listFilter, setListFilter] = useState("todos");
  const [showSaves, setShowSaves] = useState(false);
  const [showSaveDlg, setShowSaveDlg] = useState(false);
  const [saveTitle, setSaveTitle] = useState("");
  const [showAnalise, setShowAnalise] = useState(false);
  const [toast, setToast] = useState("");
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  const [deferred, setDeferred] = useState(null);

  const [step, setStep] = useState(1);
  const [meta, setMeta] = useState({ ...META_DEF });
  const [categoriaAtiva, setCategoriaAtiva] = useState(CATEGORIA_PADRAO);

  // Biblioteca do time: padrão do código + edições do time no Firestore (biblioteca/).
  const [docsBiblioteca, setDocsBiblioteca] = useState([]);
  const blocos = useMemo(() => montarBiblioteca(docsBiblioteca), [docsBiblioteca]);
  const [itensSnapshot, setItensSnapshot] = useState([]);
  const [locaisPendentes, setLocaisPendentes] = useState(() => personalizacoesLocais());
  const [selecionados, setSelecionados] = useState(() => new Set());
  const [ensaioRows, setEnsaioRows] = useState([]);
  const [sessaoValores, setSessaoValores] = useState({});
  const [testeVacuo, setTesteVacuo] = useState({ ...VACUO_DEF });
  // Fotos/vídeos e logs escolhidos na Etapa 3 e ainda não enviados ao Drive. São
  // objetos File, que não sobrevivem a recarregar a página nem vão para o bundle.
  const [pendentes, setPendentes] = useState({ fotos: [], logs: [] });
  const [detalheAbertos, setDetalheAbertos] = useState(() => new Set());
  const [explicacaoAbertos, setExplicacaoAbertos] = useState(() => new Set());
  const [gruposAlternados, setGruposAlternados] = useState(() => new Set());
  const [ordemAberta, setOrdemAberta] = useState(false);
  const [libEditMode, setLibEditMode] = useState(false);
  const [itemDraft, setItemDraft] = useState(null);
  const [blocoDraft, setBlocoDraft] = useState(null);


  // itensSnapshot: cópia dos itens marcados como estavam ao salvar. Se a biblioteca
  // do time mudar depois (item editado ou apagado), o experimento continua íntegro.
  const bundle = () => ({ meta, categoria: categoriaAtiva, selecionados: [...selecionados], ensaioRows, sessaoValores, testeVacuo,
    itensSnapshot: selectedFlat.map(({ blocoId, blocoTitulo, blocoFonte, ...item }) => ({ blocoId, blocoTitulo, blocoFonte, item })) });
  const applyBundle = (b) => {
    setMeta(b?.meta ? { ...META_DEF, ...b.meta } : { ...META_DEF });
    // migrarCategoria mantém compatíveis os bundles salvos antes da renomeação.
    setCategoriaAtiva(migrarCategoria(b?.categoria) || (b ? CATEGORIA_LEGADA_SEM_ID : CATEGORIA_PADRAO));
    setSelecionados(new Set(b?.selecionados || []));
    setEnsaioRows(b?.ensaioRows || []);
    setSessaoValores(b?.sessaoValores || {});
    setTesteVacuo({ ...VACUO_DEF, ...(b?.testeVacuo || {}) });
    setItensSnapshot(Array.isArray(b?.itensSnapshot) ? b.itensSnapshot : []);
    setPendentes({ fotos: [], logs: [] });
  };
  const toastTimer = useRef(null);
  const flash = (m, ms = 2200) => { clearTimeout(toastTimer.current); setToast(m); toastTimer.current = setTimeout(() => setToast(""), ms); };

  useEffect(() => { const h = (e) => { e.preventDefault(); setDeferred(e); }; window.addEventListener("beforeinstallprompt", h); return () => window.removeEventListener("beforeinstallprompt", h); }, []);
  const installApp = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; setDeferred(null); };

  // ── AUTH (Google via Firebase) ──
  useEffect(() => {
    const unsub = cloud.watchAuth(async (user) => {
      if (user) {
        setCurrentUser({ uid: user.uid, name: user.displayName || (user.email || "").split("@")[0] || "Sem nome", email: user.email || "", photoURL: user.photoURL || "" });
        // Gestor = custom claim admin ou role "admin" no perfil — o mesmo critério das regras.
        try { const g = await cloud.podeGerenciarMembros(); setIsAdmin(g); setGestorMembros(g); } catch { setIsAdmin(false); setGestorMembros(false); }
      } else { setCurrentUser(null); setIsAdmin(false); setGestorMembros(false); setCurrentExp(null); }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!currentUser) { setCloudList([]); setProfilesList([]); return; }
    setSemAcesso(false);
    const unsub = cloud.watchExperiments((l) => { setCloudList(l); setSemAcesso(false); }, (e) => { if (e?.code === "permission-denied") setSemAcesso(true); });
    cloud.listProfiles().then(setProfilesList).catch(() => {});
    return unsub;
  }, [currentUser]);
  useEffect(() => {
    if (!currentUser) { setDocsBiblioteca([]); return; }
    return cloud.watchBiblioteca(setDocsBiblioteca, () => flash("Não foi possível carregar a biblioteca do time; usando o padrão", 5000));
  }, [currentUser]);
  // Assina de novo quando a pessoa vira gestora: um listener recusado pelas regras não volta sozinho.
  useEffect(() => {
    if (!currentUser) { setMembros([]); return; }
    setErroMembros(null);
    return cloud.watchMembros((lista) => { setMembros(lista); if (lista.length) setErroMembros(null); }, (e) => setErroMembros(e?.code || "erro"));
  }, [currentUser, gestorMembros]);

  const doLogin = async () => { setBusy(true); try { await cloud.signInGoogle(); } catch { flash("Falha no login com Google"); } setBusy(false); };
  const switchUser = async () => { try { await cloud.signOutUser(); } catch {} setCurrentExp(null); applyBundle(null); setStep(1); };
  const resetForm = () => { definirLink(null); ultimoSalvo.current = null; setCurrentExp(null); applyBundle({ meta: { ...META_DEF, responsavel: currentUser?.name || "" }, categoria: CATEGORIA_PADRAO }); setStep(1); flash("Novo rascunho"); };

  // ── Persistência na nuvem (Firestore), por pessoa ──
  const canEditCurrent = currentExp ? cloud.canEdit(currentExp, currentUser?.uid, isAdmin) : true;
  const readOnly = !!currentExp && !canEditCurrent;
  const isOwnerCurrent = currentExp ? (isAdmin || currentExp.ownerId === currentUser?.uid) : true;

  // O nome é obrigatório: é o título na lista do time e o nome da pasta do
  // experimento no Drive. O campo "Nome do experimento" é a única fonte dele.
  const [nomeFaltando, setNomeFaltando] = useState(false);
  const pedirNome = () => {
    setNomeFaltando(true); setStep(1);
    flash("Dê um nome ao experimento antes de salvar", 4000);
    setTimeout(() => document.getElementById("campo-nome-experimento")?.focus(), 50);
  };
  const persist = async (nomeInformado) => {
    if (!currentUser) return null;
    const t = (nomeInformado ?? meta.nome ?? "").toString().trim().slice(0, 120);
    if (!t) { pedirNome(); return null; }
    if (t !== meta.nome) setMeta(m => ({ ...m, nome: t }));
    setBusy(true);
    try {
      const b = bundle();
      const novo = !currentExp?.id;
      const { id, pendente } = await cloud.saveExperiment({ id: currentExp?.id, title: t, modo: categoriaAtiva, kind: "protocolo", responsavel: meta.responsavel || "", data: meta.data || "", resumoModo: resumoModoFases(categoriaAtiva, meta), equipe: equipeDaCategoria(categoriaAtiva), horaInicio: meta.horaInicio || "", local: (meta.local || "").trim(), bundle: { ...b, meta: { ...b.meta, nome: t } } });
      const salvoAgora = { ...b, meta: { ...b.meta, nome: t } };
      const mudancas = resumoMudancas(novo ? null : ultimoSalvo.current, salvoAgora);
      if (novo || mudancas) cloud.registrarHistorico(id, novo ? "criou" : "salvou", mudancas);
      ultimoSalvo.current = salvoAgora;
      setCurrentExp(prev => ({ id, title: t, ownerId: prev?.ownerId || currentUser.uid, ownerName: prev?.ownerName || currentUser.name, editors: prev?.editors || [], editoresEmail: prev?.editoresEmail || [], folhaPdf: prev?.id === id ? prev.folhaPdf : undefined, aviso: prev?.id === id ? prev.aviso : undefined }));
      if (novo) definirLink(id);
      flash(pendente ? "Salvo no aparelho — sobe para a nuvem sozinho quando a conexão voltar" : "Salvo na nuvem", pendente ? 5000 : 2200);
      return { id, title: t, pendente };
    } catch { flash("Não foi possível salvar (sem permissão?)"); return null; }
    finally { setBusy(false); setShowSaveDlg(false); setSaveTitle(""); }
  };
  const onSaveClick = () => { if ((meta.nome || "").trim()) persist(); else { setSaveTitle(""); setShowSaveDlg(true); } };

  const openExperiment = async (summary) => {
    setBusy(true);
    try {
      const full = await cloud.getExperiment(summary.id);
      if (!full) { flash("Esse experimento não existe mais (ou foi excluído)", 5000); definirLink(null); return; }
      const aberto = full.bundle ? { ...full.bundle, meta: { ...full.bundle.meta, nome: full.bundle.meta?.nome || (full.title !== "Sem título" ? full.title : "") || "" } } : null;
      if (aberto) applyBundle(aberto);
      ultimoSalvo.current = aberto;
      setCurrentExp({ id: full.id, title: full.title, ownerId: full.ownerId, ownerName: full.ownerName, editors: full.editors || [], editoresEmail: full.editoresEmail || [], folhaPdf: full.folhaPdf, aviso: full.aviso || undefined });
      definirLink(full.id);
      setStep(1); flash(`"${full.title}" aberto${cloud.canEdit({ ownerId: full.ownerId, editors: full.editors, editoresEmail: full.editoresEmail }, currentUser?.uid, isAdmin) ? "" : " (somente leitura)"}`);
    } catch (e) { flash(e?.code === "permission-denied" ? "Sem permissão para abrir este experimento" : "Erro ao abrir o experimento", 5000); }
    finally { setBusy(false); setShowSaves(false); }
  };
  useEffect(() => {
    if (!currentUser || linkAberto) return;
    setLinkAberto(true);
    const id = new URLSearchParams(window.location.search).get("exp");
    if (id) openExperiment({ id });
  }, [currentUser]);
  const duplicarComoModelo = async (summary) => {
    setBusy(true);
    try {
      const full = await cloud.getExperiment(summary.id);
      if (full?.bundle) {
        // Modelo = checklist reaproveitado, medições zeradas. As leituras do
        // teste de vácuo são de uma cápsula num dia específico: não se herdam.
        applyBundle({ ...full.bundle, ensaioRows: [], sessaoValores: {}, testeVacuo: null, meta: { ...full.bundle.meta, nome: full.bundle.meta?.nome ? `${full.bundle.meta.nome} (cópia)` : "", data: today() } });
      }
      setCurrentExp(null); definirLink(null); ultimoSalvo.current = null;
      setStep(1); setShowSaves(false);
      flash("Modelo duplicado — checklist pronto, dados em branco");
    } catch { flash("Erro ao duplicar"); }
    setBusy(false);
  };
  const removeExperiment = async (summary) => {
    if (!window.confirm(`Excluir "${summary.title}"? Esta ação não pode ser desfeita.`)) return;
    try { await cloud.deleteExperiment(summary.id); if (currentExp?.id === summary.id) setCurrentExp(null); flash("Excluído"); }
    catch { flash("Sem permissão para excluir"); }
  };
  // Link direto: ?exp=<id> na URL. Abrir um experimento põe o id; rascunho novo tira.
  const definirLink = (id) => {
    const u = new URL(window.location.href);
    if (id) u.searchParams.set("exp", id); else u.searchParams.delete("exp");
    window.history.replaceState(null, "", u);
  };
  const linkDoExperimento = (id) => `${window.location.origin}/?exp=${id}`;
  const copiarLink = async (id) => {
    try { await navigator.clipboard.writeText(linkDoExperimento(id)); flash("Link copiado — quem é membro abre direto neste experimento"); }
    catch { window.prompt("Copie o link:", linkDoExperimento(id)); }
  };
  const [emailEditor, setEmailEditor] = useState("");
  const darEdicao = async (email) => {
    const e = (email || "").trim().toLowerCase();
    if (!currentExp?.id || !e) return;
    if ((currentExp.editoresEmail || []).includes(e)) { flash("Essa pessoa já é editora"); return; }
    if (!membros.some(m => m.email === e)) { flash("Só membros do projeto podem ser editores — inclua o e-mail em Membros do projeto antes", 6000); return; }
    try {
      await cloud.concederEdicaoPorEmail(currentExp.id, e);
      setCurrentExp(p => ({ ...p, editoresEmail: [...(p.editoresEmail || []), e] }));
      cloud.registrarHistorico(currentExp.id, "editor_add", nomeDoEmail(e));
      setEmailEditor(""); flash("Edição concedida — vale assim que a pessoa entrar no app");
    } catch { flash("Só o dono do experimento ou um gestor pode dar edição", 5000); }
  };
  const tirarEdicao = async (email) => {
    try {
      await cloud.revogarEdicaoPorEmail(currentExp.id, email);
      setCurrentExp(p => ({ ...p, editoresEmail: (p.editoresEmail || []).filter(x => x !== email) }));
      cloud.registrarHistorico(currentExp.id, "editor_rem", nomeDoEmail(email));
    } catch { flash("Sem permissão para tirar a edição", 5000); }
  };
  const nomeDoEmail = (e) => membros.find(m => m.email === e)?.nome || profilesList.find(p => (p.email || "").toLowerCase() === e)?.name || e;
  const addEditor = async (uid) => { if (!currentExp?.id || !uid) return; try { await cloud.grantEditor(currentExp.id, uid); setCurrentExp(p => ({ ...p, editors: [...(p.editors || []), uid] })); flash("Permissão concedida"); } catch { flash("Sem permissão"); } };
  const removeEditor = async (uid) => { try { await cloud.revokeEditor(currentExp.id, uid); setCurrentExp(p => ({ ...p, editors: (p.editors || []).filter(x => x !== uid) })); cloud.registrarHistorico(currentExp.id, "editor_rem", profilesList.find(x => x.uid === uid)?.name || uid.slice(0, 6)); } catch { flash("Sem permissão para tirar a edição", 5000); } };

  // ── Aviso ao time (convite do Google Calendar, antes do ensaio) ──
  const avisoAtual = currentExp?.aviso || null;
  const avisoDesatualizado = !!avisoAtual && avisoAtual.assinatura !== assinaturaDoAviso(meta);
  const avisoDeOutraPessoa = !!avisoAtual && avisoAtual.publicadoPorUid !== currentUser?.uid;
  const convidadosAviso = membros.map(m => m.email).filter(e => e && e !== (currentUser?.email || "").toLowerCase());
  const camposFaltando = camposFaltandoNoAviso(meta);
  const previaAviso = camposFaltando.length ? null : montarAviso(meta, {
    categoria: categoriaMeta(categoriaAtiva).label, modo: resumoModoFases(categoriaAtiva, meta),
    responsavel: meta.responsavel, quemPublicou: currentUser?.name, link: window.location.origin,
  });
  const abrirAviso = () => {
    if (!online) { flash("O convite precisa de internet. Salve agora e envie quando a conexão voltar.", 5000); return; }
    if (camposFaltando.length) {
      flash(`Para enviar o convite, preencha: ${camposFaltando.join(", ")}`, 5000);
      const id = CAMPOS_CONVITE.find(([r]) => camposFaltando.includes(r))?.[1];
      const el = id && document.getElementById(id); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus();
      return;
    }
    if (!convidadosAviso.length) {
      const eu = currentUser?.email || "sua conta";
      flash(erroMembros === "permission-denied"
        ? (gestorMembros
          ? "O Firestore recusou a leitura da lista de membros: publique as regras novas (firebase deploy --only firestore:rules)."
          : `Não deu para ler a lista de membros com ${eu}. Ou esse e-mail ainda não foi cadastrado em Membros do projeto, ou as regras novas não foram publicadas.`)
        : erroMembros ? `Não deu para ler a lista de membros (${erroMembros}).`
        : gestorMembros ? "A lista de membros está vazia: cadastre-a em Membros do projeto, no menu." : "A lista de membros está vazia: peça a um gestor para cadastrá-la.", 8000);
      return;
    }
    if (avisoDeOutraPessoa) { flash(`Só ${avisoAtual.publicadoPor || "quem publicou"} pode atualizar este aviso (o evento está na agenda dessa pessoa)`, 5000); return; }
    setShowAviso(true);
  };
  const publicarAviso = async () => {
    setPublicandoAviso(true);
    try {
      // A janela do Google precisa abrir ainda dentro do clique: conecta antes de salvar.
      await cloud.garantirAgenda();
      const salvo = await persist();
      if (!salvo) return;
      const { eventoId, link } = await cloud.publicarAvisoNoCalendar({ aviso: previaAviso, convidados: convidadosAviso, fuso: FUSO, eventoId: avisoAtual?.eventoId });
      const registro = { eventoId, link, convidados: convidadosAviso.length, publicadoPor: currentUser.name, publicadoPorUid: currentUser.uid, assinatura: assinaturaDoAviso(meta), data: meta.data, horaInicio: meta.horaInicio };
      await cloud.registrarAviso(salvo.id, registro);
      cloud.registrarHistorico(salvo.id, avisoAtual ? "convite_atualizado" : "convite", `${convidadosAviso.length} pessoas`);
      setCurrentExp(p => (p ? { ...p, aviso: { ...registro, enviadoEm: new Date() } } : p));
      setShowAviso(false);
      flash(avisoAtual ? "Atualização enviada ao time" : `Aviso enviado a ${convidadosAviso.length} pessoas`, 4000);
    } catch (e) { flash(`Não foi possível avisar o time: ${cloud.explicarErroAviso(e)}`, 7000); }
    finally { setPublicandoAviso(false); }
  };
  // Teste: mesmo convite, marcado [TESTE], para um único endereço. Não salva o
  // experimento nem registra aviso — os membros não recebem nada.
  const emailTesteValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTeste.trim());
  const enviarTeste = async () => {
    if (!gestorMembros || !emailTesteValido || !previaAviso) return;
    setEnviandoTeste(true);
    try {
      await cloud.garantirAgenda();
      const email = emailTeste.trim().toLowerCase();
      const { link } = await cloud.publicarAvisoNoCalendar({
        aviso: { ...previaAviso, titulo: `[TESTE] ${previaAviso.titulo}`, texto: `ESTE É UM CONVITE DE TESTE — só você recebeu.\n\n${previaAviso.texto}` },
        convidados: [email], fuso: FUSO,
      });
      setTesteEnviado({ email, link });
    } catch (e) { flash(`Não foi possível enviar o teste: ${cloud.explicarErroAviso(e)}`, 7000); }
    finally { setEnviandoTeste(false); }
  };

  const lidosDaLista = lerListaDeMembros(listaColada);
  const salvarMembrosColados = async () => {
    if (!lidosDaLista.length) return;
    try { await cloud.adicionarMembros(lidosDaLista); flash(`${lidosDaLista.length} membros salvos`); setListaColada(""); }
    catch (e) { flash(e?.code === "permission-denied" ? "O Firestore recusou: publique as regras novas e confira se seu perfil tem role \"admin\"" : "Não foi possível salvar a lista", 7000); }
  };
  const tirarMembro = async (m) => {
    if (!window.confirm(`Tirar ${m.nome || m.email} da lista? Essa pessoa deixa de receber os avisos.`)) return;
    try { await cloud.removerMembro(m.email); } catch { flash("Sem permissão para editar a lista (só admin)"); }
  };

  const exportJSON = () => download(`protocolo_${(currentUser?.name || "user").replace(/\s/g, "_")}.json`, JSON.stringify({ app: "hydrone-protocolo", user: currentUser?.name, state: bundle() }, null, 2), "application/json");
  const importJSON = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (d.state) { setCurrentExp(null); applyBundle(d.state); flash("Protocolo importado (rascunho novo)"); } } catch { flash("Arquivo inválido"); } }; r.readAsText(f); };

  // ── Biblioteca de requisitos ──
  const toggleItem = (id) => setSelecionados(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleBlocoInteiro = (bloco) => {
    const ids = bloco.itens.map(i => i.id);
    const todosMarcados = ids.length > 0 && ids.every(id => selecionados.has(id));
    setSelecionados(s => { const n = new Set(s); ids.forEach(id => todosMarcados ? n.delete(id) : n.add(id)); return n; });
  };
  const toggleDetalhe = (id) => setDetalheAbertos(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleExplicacao = (id) => setExplicacaoAbertos(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleGrupo = (id) => setGruposAlternados(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const grupoAberto = (id, idx, total) => { const padraoAberto = idx === 0 || total <= 4; return gruposAlternados.has(id) ? !padraoAberto : padraoAberto; };

  const openNewItem = (blocoId) => setItemDraft({ blocoId, itemId: null, titulo: "", simples: "", gera: "", porque: "", captura: "valor", unidade: "", escopo: "ensaio", modos: [], resposta: "verificacao", opcoes: [] });
  const openEditItem = (blocoId, item) => setItemDraft({ blocoId, itemId: item.id, modos: [], ...item, resposta: respostaDe(item), opcoes: opcoesDe(item) });
  const toggleModoDraft = (modo) => setItemDraft(d => { const cur = d.modos || []; return { ...d, modos: cur.includes(modo) ? cur.filter(m => m !== modo) : [...cur, modo] }; });
  // Toda edição grava o bloco inteiro na nuvem; a lista se atualiza pelo onSnapshot
  // (na hora, mesmo antes do servidor confirmar).
  const podeEditarBiblioteca = gestorMembros || membros.some(m => m.email === (currentUser?.email || "").toLowerCase());
  const gravarBloco = (bloco, opcoes) => cloud.salvarBloco(bloco, opcoes).catch(e => flash(e?.code === "permission-denied" ? "Só membros do projeto podem editar a biblioteca" : "Não foi possível salvar na biblioteca", 5000));
  const saveItemDraft = () => {
    if (!itemDraft.titulo.trim()) { flash("Dê um título ao requisito"); return; }
    const { blocoId, itemId, ...campos } = itemDraft;
    const b = blocos.find(x => x.id === blocoId);
    if (!b) { setItemDraft(null); return; }
    const itens = itemId ? b.itens.map(i => i.id === itemId ? { ...i, ...campos } : i) : [...b.itens, { ...novoItemVazio(), ...campos }];
    gravarBloco({ ...b, itens });
    setItemDraft(null);
  };
  const removeItem = (blocoId, itemId) => {
    if (!window.confirm("Remover este requisito da biblioteca do time? Ele some para todos.")) return;
    const b = blocos.find(x => x.id === blocoId);
    if (b) gravarBloco({ ...b, itens: b.itens.filter(i => i.id !== itemId) });
    setSelecionados(s => { const n = new Set(s); n.delete(itemId); return n; });
  };

  const openNewBloco = () => setBlocoDraft({ id: null, titulo: "", resumo: "", fonte: "" });
  const openEditBloco = (bloco) => setBlocoDraft({ id: bloco.id, titulo: bloco.titulo, resumo: bloco.resumo || "", fonte: bloco.fonte || "" });
  const saveBlocoDraft = () => {
    if (!blocoDraft.titulo.trim()) { flash("Dê um título ao bloco"); return; }
    const campos = { titulo: blocoDraft.titulo, resumo: blocoDraft.resumo, fonte: blocoDraft.fonte };
    const b = blocoDraft.id && blocos.find(x => x.id === blocoDraft.id);
    if (b) gravarBloco({ ...b, ...campos });
    else gravarBloco({ ...novoBlocoVazio(categoriaAtiva), ...campos }, { novo: true });
    setBlocoDraft(null);
  };
  const removeBloco = (blocoId) => {
    if (!window.confirm("Remover este bloco inteiro da biblioteca do time? Ele some para todos.")) return;
    const bloco = blocos.find(b => b.id === blocoId);
    cloud.removerBloco(blocoId, ehBlocoPadrao(blocoId)).catch(() => flash("Só membros do projeto podem editar a biblioteca", 5000));
    setSelecionados(s => { const n = new Set(s); (bloco?.itens || []).forEach(i => n.delete(i.id)); return n; });
  };
  const restaurarPadrao = async () => {
    if (!window.confirm("Restaurar os blocos padrão para o que vem no app? Edições e remoções feitas pelo time nesses blocos se perdem, para todos. Blocos criados pelo time continuam.")) return;
    try { await cloud.restaurarBlocosPadrao(montarBiblioteca([]).map(b => b.id)); flash("Blocos padrão restaurados"); }
    catch { flash("Só gestores podem restaurar o padrão", 5000); }
  };
  // Migração: itens que alguém personalizou quando a biblioteca ficava só no navegador.
  const enviarLocaisParaTime = async () => {
    const p = locaisPendentes;
    if (!p) return;
    try {
      for (const b of p.blocosNovos) await cloud.salvarBloco(b, { novo: true });
      for (const { blocoId, itens } of p.itensNovos) {
        const atual = blocos.find(b => b.id === blocoId);
        if (!atual) continue;
        const faltam = itens.filter(i => !atual.itens.some(x => x.id === i.id));
        if (faltam.length) await cloud.salvarBloco({ ...atual, itens: [...atual.itens, ...faltam] });
      }
      esquecerBibliotecaLocal(); setLocaisPendentes(null);
      flash(`${p.total} itens enviados para a biblioteca do time`);
    } catch (e) { flash(e?.code === "permission-denied" ? "Só membros do projeto podem editar a biblioteca" : "Não foi possível enviar", 5000); }
  };
  const descartarLocais = () => {
    if (!window.confirm("Descartar os itens personalizados guardados só neste navegador?")) return;
    esquecerBibliotecaLocal(); setLocaisPendentes(null);
  };

  // ── Plano gerado a partir do que foi marcado, sempre restrito à categoria ativa ──
  const meiosAtivos = meiosAtivosDe(categoriaAtiva, meta);
  // Itens marcados neste experimento que não existem mais na biblioteca voltam a
  // partir da cópia salva: no bloco de origem, se ele ainda existe, ou num bloco
  // "virtual" (só leitura na biblioteca) com o nome que tinha.
  const blocosDoExperimento = useMemo(() => {
    const existentes = new Set(blocos.flatMap(b => b.itens.map(i => i.id)));
    const faltando = itensSnapshot.filter(x => x?.item?.id && selecionados.has(x.item.id) && !existentes.has(x.item.id));
    if (!faltando.length) return blocos;
    const extras = new Map();
    const resultado = blocos.map(b => {
      const meus = faltando.filter(x => x.blocoId === b.id).map(x => x.item);
      return meus.length ? { ...b, itens: [...b.itens, ...meus] } : b;
    });
    faltando.filter(x => !blocos.some(b => b.id === x.blocoId)).forEach(x => {
      if (!extras.has(x.blocoId)) extras.set(x.blocoId, { id: x.blocoId, titulo: `${x.blocoTitulo || "Itens"} (cópia deste experimento)`, fonte: x.blocoFonte, resumo: "Bloco que não existe mais na biblioteca do time; os itens vêm da cópia salva com o experimento.", categoria: categoriaAtiva, virtual: true, itens: [] });
      extras.get(x.blocoId).itens.push(x.item);
    });
    return [...resultado, ...extras.values()];
  }, [blocos, itensSnapshot, selecionados, categoriaAtiva]);
  const blocosAtivos = useMemo(() => blocosDoExperimento.filter(b => (b.categoria || CATEGORIA_LEGADA_SEM_ID) === categoriaAtiva)
    .map(b => ({ ...b, itens: b.itens.filter(i => itemAplicaAosMeios(i, meiosAtivos)) })), [blocosDoExperimento, categoriaAtiva, meiosAtivos.join(",")]);
  const selectedFlat = useMemo(() => blocosAtivos.flatMap(b => b.itens.filter(i => selecionados.has(i.id)).map(i => ({ ...i, blocoId: b.id, blocoTitulo: b.titulo, blocoFonte: b.fonte }))), [blocosAtivos, selecionados]);
  const sessaoItems = selectedFlat.filter(i => i.escopo === "sessao");
  const ensaioItems = selectedFlat.filter(i => i.escopo === "ensaio");
  const blocosComSelecao = blocosDoExperimento.filter(b => selectedFlat.some(i => i.blocoId === b.id));

  const itemVerificado = (item) => { const v = sessaoValores[item.id] || {}; const r = respostaDe(item); return (r === "valor" || r === "texto" || r === "hora" || r === "data") ? !!(v.valor && v.valor.trim()) : !!v.resultado; };
  const corPilula = (opcao, ativo) => {
    if (!ativo) return "bg-slate-100 text-slate-600 hover:bg-slate-200";
    if (["Falhou", "Não", "Refazer"].includes(opcao)) return "bg-rose-600 text-white";
    if (opcao === "Ajustar") return "bg-amber-500 text-white";
    return "bg-blue-700 text-white";
  };
  const autoGrow = (e) => { e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; };
  const sessaoPorBloco = useMemo(() => {
    const map = new Map();
    sessaoItems.forEach(i => { if (!map.has(i.blocoId)) map.set(i.blocoId, { id: i.blocoId, titulo: i.blocoTitulo, fonte: i.blocoFonte, itens: [] }); map.get(i.blocoId).itens.push(i); });
    return [...map.values()];
  }, [sessaoItems]);
  const sessaoVerificados = sessaoItems.filter(itemVerificado).length;
  const sessaoFalhas = sessaoItems.filter(i => ["Falhou", "Não", "Refazer"].includes((sessaoValores[i.id] || {}).resultado)).length;

  const setSessaoValor = (itemId, patch) => setSessaoValores(v => ({ ...v, [itemId]: { ...(v[itemId] || {}), ...patch } }));
  const addEnsaioRow = () => setEnsaioRows(rs => [...rs, novaLinhaPlanilha(ensaioItems, rs[rs.length - 1], today())]);
  const setEnsaioCell = (rowIdx, itemId, val) => setEnsaioRows(rs => rs.map((r, i) => i === rowIdx ? { ...r, [itemId]: val } : r));
  const delEnsaioRow = (rowIdx) => setEnsaioRows(rs => rs.filter((_, i) => i !== rowIdx));
  const exportPlanilha = () => {
    const cols = [...ensaioItems.map(i => i.titulo), "O que foi feito"];
    const rowsForCSV = ensaioRows.map(r => Object.fromEntries([...ensaioItems.map(i => [i.titulo, r[i.id] ?? ""]), ["O que foi feito", r._obs ?? ""]]));
    download("planilha_de_campo.csv", toCSV(rowsForCSV, cols));
  };

  // ── Folha de campo (PDF) ──
  // Dados do registro do ensaio, na mesma ordem de blocos sugerida para o campo.
  // O PDF em si é montado em lib/folhaPdf.js.
  const dadosFolha = () => {
    const ordemIds = (ORDEM_SUGERIDA[categoriaAtiva] || []).map(o => o.bloco).filter(id => blocosComSelecao.some(b => b.id === id));
    const restantes = blocosComSelecao.map(b => b.id).filter(id => !ordemIds.includes(id));
    const resultado = (item) => {
      const v = sessaoValores[item.id] || {};
      const r = respostaDe(item);
      if (["valor", "texto", "hora", "data"].includes(r)) {
        const val = (v.valor || "").trim();
        if (!val) return { valor: "", estado: "vazio" };
        return { valor: r === "valor" && item.unidade ? `${val} ${item.unidade}` : val, estado: "neutro" };
      }
      if (!v.resultado) return { valor: "", estado: "vazio" };
      const estado = ["Falhou", "Não", "Refazer"].includes(v.resultado) ? "falha" : ["Passou", "OK", "Sim", "Feito"].includes(v.resultado) ? "ok" : "neutro";
      return { valor: v.resultado, estado };
    };
    const checklist = [...ordemIds, ...restantes].map(id => {
      const b = blocosComSelecao.find(x => x.id === id);
      const itens = selectedFlat.filter(i => i.blocoId === id && i.escopo === "sessao");
      return b && itens.length ? { titulo: b.titulo, fonte: b.fonte || "", itens: itens.map(i => ({ titulo: i.titulo, ...resultado(i) })) } : null;
    }).filter(Boolean);
    const vacuoStatus = statusEstanqueidade(testeVacuo);
    const vacuoQueda = quedaPressao(testeVacuo);
    const comUnidade = (x) => (x !== "" && x != null ? `${x} ${UNIDADE_PRESSAO}` : "");
    return {
      titulo: (meta.nome || "").trim() || "Sem nome",
      categoria: categoriaMeta(categoriaAtiva).label,
      modo: resumoModoFases(categoriaAtiva, meta),
      descricao: meta.descricao, responsavel: meta.responsavel || currentUser?.name || "", data: meta.data,
      local: meta.local, equipamento: meta.equipamento, notas: meta.notas,
      resumo: { verificados: sessaoVerificados, total: sessaoItems.length, falhas: sessaoFalhas, medidas: selectedFlat.filter(i => respostaDe(i) === "valor").length, ensaios: ensaioRows.length },
      vacuo: exigeTesteVacuo(categoriaAtiva) ? {
        realizado: !!testeVacuo.realizado,
        inicial: comUnidade(testeVacuo.pressaoInicial), final: comUnidade(testeVacuo.pressaoFinal),
        minutos: testeVacuo.tempoDecorridoMinutos,
        queda: vacuoQueda === null ? "" : `${vacuoQueda.toFixed(1)} ${UNIDADE_PRESSAO}`,
        limite: comUnidade(num(testeVacuo.limiteQueda)),
        status: ROTULO_STATUS[vacuoStatus], statusId: vacuoStatus, obs: testeVacuo.observacoes || "",
      } : null,
      checklist,
      planilha: ensaioItems.length ? {
        colunas: ensaioItems.map(i => `${i.titulo}${i.unidade ? ` (${i.unidade})` : ""}`),
        linhas: ensaioRows
          .map(r => ({ valores: ensaioItems.map(i => String(r[i.id] ?? "")), obs: r._obs || "" }))
          .filter(l => l.obs.trim() || l.valores.some(v => v.trim())),
      } : null,
      assinaturas: { montou: currentExp?.ownerName || currentUser?.name || "", preencheu: meta.responsavel || "" },
      geradoEm: new Date().toLocaleString("pt-BR"),
    };
  };
  const baixarFolhaPdf = async () => {
    flash("Gerando a folha de campo em PDF…", 60000);
    try {
      const pdf = await gerarPdfFolha(dadosFolha());
      download(`Folha_de_Campo - ${(meta.nome || "Sem nome").trim()}.pdf`, pdf, "application/pdf");
      flash("Folha de campo baixada");
    } catch { flash("Não foi possível gerar o PDF"); }
  };

  const avatar = (tamanho) => currentUser?.photoURL
    ? <img src={currentUser.photoURL} alt="" className={`${tamanho} rounded-full shrink-0 object-cover`} referrerPolicy="no-referrer" />
    : <span className={`${tamanho} rounded-full shrink-0 bg-blue-100 text-blue-800 flex items-center justify-center`}><User size={16} /></span>;
  const itemMenu = (Icone, rotulo, onClick, { disabled = false, extra = null, perigo = false } = {}) => (
    <button onClick={() => { setMenuAberto(false); onClick(); }} disabled={disabled}
      className={`w-full flex items-center gap-3 px-5 py-3 text-sm text-left transition disabled:opacity-50 ${perigo ? "text-rose-700 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-50"}`}>
      <Icone size={17} className={perigo ? "text-rose-600 shrink-0" : "text-blue-700 shrink-0"} />
      <span className="flex-1">{rotulo}</span>
      {extra}
    </button>
  );
  const menuUsuario = menuAberto && (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu do usuário">
      <div className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
      <aside className="absolute right-0 top-0 h-full w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col">
        <div className="bg-gradient-to-r from-[#12185a] via-[#1e1b78] to-[#3a3ad8] text-white px-5 pt-5 pb-4" style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top, 0px))" }}>
          <div className="flex items-start justify-between gap-2">
            {avatar("w-12 h-12 ring-2 ring-white/40")}
            <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu" className="text-white/70 hover:text-white p-1 -mr-1"><X size={20} /></button>
          </div>
          <div className="mt-3 font-semibold truncate">{currentUser?.name}</div>
          {currentUser?.email && <div className="text-xs text-blue-100 truncate">{currentUser.email}</div>}
          {isAdmin && <span className="inline-block mt-2 text-[10px] font-bold bg-amber-400 text-blue-950 rounded px-1.5 py-0.5">ADMIN</span>}
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {itemMenu(readOnly ? Lock : Save, readOnly ? "Somente leitura" : "Salvar", onSaveClick, { disabled: busy || readOnly })}
          {itemMenu(FolderOpen, "Experimentos do time", () => setShowSaves(true), { extra: cloudList.length > 0 && <span className="bg-amber-400 text-blue-950 text-[11px] font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">{cloudList.length}</span> })}
          {itemMenu(FunctionSquare, "Analisar dados", () => setShowAnalise(true))}
          {itemMenu(RotateCcw, "Novo rascunho", resetForm)}
          {gestorMembros && itemMenu(UserPlus, "Membros do projeto", () => setShowMembros(true), { extra: <span className="text-xs text-slate-400">{membros.length}</span> })}
          {deferred && itemMenu(DownloadCloud, "Instalar app", installApp)}
        </nav>
        <div className="border-t border-slate-100 py-2" style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom, 0px))" }}>
          {itemMenu(LogOut, "Sair", switchUser, { perigo: true })}
        </div>
      </aside>
    </div>
  );

  if (showAnalise) return <AnalisarDados blocos={blocos} onClose={() => setShowAnalise(false)} dadosIniciais={ensaioItems.length && ensaioRows.length ? { headers: ensaioItems.map(i => i.titulo), rows: ensaioRows.map(r => Object.fromEntries(ensaioItems.map(i => [i.titulo, r[i.id] ?? ""]))) } : null} />;

  // LOGIN
  if (!currentUser) {
    return (<div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-blue-800 flex flex-col items-center justify-center p-4" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <img src="/hydrone-logo.png" alt="Hydrone" className="w-44 mb-6 drop-shadow-lg select-none" draggable="false" />
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h1 className="text-lg font-bold text-slate-800 mb-1">Planejador de Experimentos</h1>
        <p className="text-sm text-slate-500 mb-5">Hydrone · entre com sua conta Google para montar e compartilhar protocolos de ensaio com o time.</p>
        <button onClick={doLogin} disabled={busy} className="w-full flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold px-4 py-2.5 rounded-lg text-sm"><LogIn size={16} /> {busy ? "Entrando…" : "Entrar com Google"}</button>
        <p className="text-xs text-slate-400 mt-5">Seus protocolos ficam salvos na nuvem do projeto e acessíveis de qualquer dispositivo.</p>
      </div>
    </div>);
  }

  if (semAcesso && !gestorMembros) {
    return (<div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-blue-800 flex flex-col items-center justify-center p-4" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <img src="/hydrone-logo.png" alt="Hydrone" className="w-40 mb-6 drop-shadow-lg select-none" draggable="false" />
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h1 className="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2"><ShieldOff size={20} className="text-amber-600" /> Acesso só para membros</h1>
        <p className="text-sm text-slate-600 mb-3">A conta <b>{currentUser.email}</b> não está na lista de membros do projeto Hydrone, então os experimentos não aparecem.</p>
        <p className="text-sm text-slate-500 mb-5">Peça a um gestor do projeto para incluir este e-mail em <i>Membros do projeto</i>, ou entre com a conta Google que você usa no projeto.</p>
        <button onClick={switchUser} className="w-full flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 text-white font-semibold px-4 py-2.5 rounded-lg text-sm"><LogOut size={16} /> Entrar com outra conta</button>
      </div>
    </div>);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <header className="bg-gradient-to-r from-[#12185a] via-[#1e1b78] to-[#3a3ad8] text-white">
        {/* Grade: no celular as etapas ganham a linha inteira embaixo; a partir de sm,
            ficam sob o título, com logo e menu ocupando as duas linhas. */}
        <div className="max-w-6xl mx-auto px-4 py-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 sm:gap-x-4 gap-y-2">
          <img src="/hydrone-mark.png" alt="Hydrone" className="sm:row-span-2 h-14 w-14 sm:h-20 sm:w-20 shrink-0 -my-1 drop-shadow" />
          <h1 className="min-w-0 font-titulo text-xl sm:text-3xl leading-tight">Planejador de Experimentos Hydrone</h1>
          <button onClick={() => setMenuAberto(true)} aria-label="Abrir menu do usuário" aria-expanded={menuAberto}
            className="sm:row-span-2 justify-self-end shrink-0 flex items-center gap-2 bg-white/10 hover:bg-white/20 rounded-full pl-1 pr-3 py-1 transition relative">
            {avatar("w-8 h-8")}
            <Menu size={20} />
            {cloudList.length > 0 && <span className="absolute -top-1 -right-1 bg-amber-400 text-blue-950 text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{cloudList.length}</span>}
          </button>
          <nav aria-label="Etapas" className="col-span-3 sm:col-span-1 sm:col-start-2 flex flex-wrap gap-2">
            {[[1, "Sobre"], [2, "Experimento"], [3, "Finalizar e enviar para o drive"]].map(([n, rotulo]) => (
              <button key={n} onClick={() => setStep(n)} aria-current={step === n ? "step" : undefined}
                className={`font-titulo whitespace-nowrap text-sm sm:text-lg leading-none px-4 sm:px-6 py-1.5 rounded-full transition shadow-sm ${step === n ? "bg-red-600 text-white" : "bg-white text-slate-900 hover:bg-sky-100"}`}>
                {rotulo}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="w-full flex-1 max-w-6xl mx-auto px-4 py-6">
        {currentExp?.id && (
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-slate-700 font-semibold truncate max-w-[60%]">{currentExp.title}</span>
            <span>dono: {currentExp.ownerId === currentUser?.uid ? "você" : currentExp.ownerName}</span>
            {!readOnly && currentExp.ownerId !== currentUser?.uid && <span className="text-blue-700 font-medium">você pode editar</span>}
            <span className="ml-auto flex items-center gap-3">
              <button onClick={() => { setStep(3); setTimeout(() => document.getElementById("secao-comentarios")?.scrollIntoView({ behavior: "smooth" }), 50); }} className="flex items-center gap-1 text-blue-700 font-medium"><MessageSquare size={13} /> Comentários</button>
              <button onClick={() => copiarLink(currentExp.id)} className="flex items-center gap-1 text-blue-700 font-medium"><Link2 size={13} /> Copiar link</button>
            </span>
          </div>
        )}
        {!online && (<div className="mb-4 flex items-center gap-2 bg-slate-800 text-white rounded-lg px-3 py-2 text-sm"><CloudUpload size={15} className="shrink-0 opacity-70" /> Sem conexão. Pode preencher e salvar normalmente: fica guardado no aparelho e sobe sozinho quando a internet voltar. Convite e envio ao Drive precisam de conexão.</div>)}
        {readOnly && (<div className="mb-4 flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2 text-sm"><Lock size={15} className="shrink-0" /> Somente leitura — você não é dono nem editor deste experimento. As alterações não serão salvas.</div>)}

        {/* ETAPA 1 — SOBRE: configuração do ensaio e montagem do checklist */}
        {step === 1 && (<div className="space-y-6">
          <section className="bg-white rounded-xl border border-slate-200 p-4">
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Equipe</h2>
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 p-0.5 bg-slate-50 mb-1">
              {EQUIPES.map(eq => {
                const ativa = equipeDaCategoria(categoriaAtiva) === eq.id;
                const primeira = CATEGORIAS.find(c => c.equipe === eq.id && !c.oculta);
                return (<button key={eq.id} disabled={!primeira} onClick={() => primeira && !ativa && setCategoriaAtiva(primeira.id)}
                  title={primeira ? eq.descricao : "Checklist desta equipe em preparação"}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${ativa ? "bg-blue-700 text-white shadow" : primeira ? "text-slate-600 hover:bg-slate-100" : "text-slate-400 cursor-not-allowed"}`}>
                  {eq.label}{!primeira && <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide">em breve</span>}
                </button>);
              })}
            </div>
            <p className="text-xs text-slate-500 mb-4">{equipeMeta(equipeDaCategoria(categoriaAtiva)).descricao}</p>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Categoria do experimento</h2>
            <div className="grid sm:grid-cols-2 gap-2">
              {CATEGORIAS.filter(cat => cat.equipe === equipeDaCategoria(categoriaAtiva) && (!cat.oculta || cat.id === categoriaAtiva)).map(cat => {
                const Icone = ICONES_CATEGORIA[cat.icone] || Waves;
                const ativo = categoriaAtiva === cat.id;
                return (<button key={cat.id} onClick={() => setCategoriaAtiva(cat.id)}
                  className={`text-left rounded-xl border-2 p-3 transition ${ativo ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <Icone size={16} className={ativo ? "text-blue-700" : "text-slate-400"} />
                    <span className={`text-sm font-bold ${ativo ? "text-blue-800" : "text-slate-700"}`}>{cat.label}</span>
                  </div>
                  <p className="text-xs text-slate-500">{cat.descricao}</p>
                </button>);
              })}
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200 p-4">
            {categoriaAtiva === "veiculo" ? (<>
              <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Fases da missão</h2>
                <button onClick={() => setMeta({ ...meta, fases: (meta.fases || []).length === FASES_MISSAO.length ? [] : FASES_MISSAO.map(f => f.id) })} className="text-xs font-semibold text-blue-700 hover:text-blue-900">
                  {(meta.fases || []).length === FASES_MISSAO.length ? "Limpar seleção" : "Missão completa"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {FASES_MISSAO.map(f => { const on = (meta.fases || []).includes(f.id); return (
                  <button key={f.id} onClick={() => setMeta({ ...meta, fases: on ? meta.fases.filter(x => x !== f.id) : [...(meta.fases || []), f.id] })}
                    className={`text-xs font-medium px-2.5 py-1.5 rounded-full border transition ${on ? "bg-blue-700 border-blue-700 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-blue-300"}`}>{f.label}</button>
                ); })}
              </div>
              <p className="text-xs text-slate-500 mt-2">Nenhuma fase marcada = missão completa (nada é escondido). O meio (aéreo/subaquático) de cada fase filtra os itens nas próximas telas e no impresso.</p>
            </>) : (<>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Modo do ensaio</h2>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                {MODOS_ENSAIO.map(m => (<button key={m.id} onClick={() => setMeta({ ...meta, modoEnsaio: m.id })}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition ${meta.modoEnsaio === m.id ? "bg-blue-700 text-white shadow" : "text-slate-600 hover:bg-slate-100"}`}>{m.label}</button>))}
              </div>
              <p className="text-xs text-slate-500 mt-2">Esconde, nas próximas telas, o que não se aplica ao modo escolhido. Itens sem modo específico continuam aparecendo sempre.</p>
            </>)}
          </section>

          <section className="bg-white rounded-xl border border-slate-200 p-4">
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5"><Waves size={15} className="text-blue-700" /> Sobre o experimento</h2>
            <label htmlFor="campo-nome-experimento" className="text-xs text-slate-500 font-medium">Nome do experimento <span className="text-rose-600">*</span></label>
            <input id="campo-nome-experimento" value={meta.nome} onChange={e => { setMeta({ ...meta, nome: e.target.value }); if (e.target.value.trim()) setNomeFaltando(false); }} placeholder="ex.: Resposta do casco ao pouso — série 1" className={`w-full mt-1 px-2 py-1.5 text-sm border rounded outline-none focus:border-blue-400 ${nomeFaltando && !meta.nome.trim() ? "border-rose-400 bg-rose-50/40" : "border-slate-200"}`} />
            <p className={`text-xs mt-1 mb-3 ${nomeFaltando && !meta.nome.trim() ? "text-rose-600" : "text-slate-400"}`}>Obrigatório para salvar. Também é o nome da pasta do experimento no Google Drive.</p>
            <label className="text-xs text-slate-500 font-medium">O que você vai fazer e por quê</label>
            <textarea id="campo-descricao" value={meta.descricao} onChange={e => setMeta({ ...meta, descricao: e.target.value })} placeholder="ex.: Medir como o casco reage ao pousar na água em diferentes velocidades verticais, para caracterizar o impacto do pouso." className="w-full mt-1 mb-3 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-20" />
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="text-xs text-slate-500">Responsável</label><input value={meta.responsavel} onChange={e => setMeta({ ...meta, responsavel: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
              <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                <div><label className="text-xs text-slate-500">Data do ensaio</label><input id="campo-data" type="date" value={meta.data} onChange={e => setMeta({ ...meta, data: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
                <div><label className="text-xs text-slate-500">Início</label><input id="campo-hora" type="time" value={meta.horaInicio || ""} onChange={e => setMeta({ ...meta, horaInicio: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
                <div><label className="text-xs text-slate-500">Duração</label><select value={meta.duracaoMin || DURACAO_PADRAO_MIN} onChange={e => setMeta({ ...meta, duracaoMin: Number(e.target.value) })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded bg-white outline-none focus:border-blue-400">{[30, 60, 90, 120, 180, 240, 360, 480].map(m => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`.replace(".5 h", " h 30")}</option>)}</select></div>
              </div>
              <div><label className="text-xs text-slate-500">Equipamento / veículo</label><input value={meta.equipamento} onChange={e => setMeta({ ...meta, equipamento: e.target.value })} placeholder="ex.: Hydrone v2" className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
              <div><label className="text-xs text-slate-500">Local</label><input id="campo-local" value={meta.local} onChange={e => setMeta({ ...meta, local: e.target.value })} placeholder="ex.: tanque Nautec" className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
            </div>
            <label className="block text-xs text-slate-500 mt-3">Para quem for acompanhar <span className="text-slate-400">(opcional, vai no aviso)</span></label>
            <textarea value={meta.orientacoes || ""} onChange={e => setMeta({ ...meta, orientacoes: e.target.value })} placeholder="ex.: ponto de encontro na rampa do NAUTEC; trazer calçado fechado; não ficar a menos de 5 m durante o armamento." className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-16" />
          </section>

          <section id="secao-convite" className={`rounded-2xl border-2 overflow-hidden shadow-sm ${avisoAtual && !avisoDesatualizado ? "border-emerald-300 bg-emerald-50" : "border-red-200 bg-white"}`}>
            <div className={`px-4 py-3 flex items-center gap-3 text-white ${avisoAtual && !avisoDesatualizado ? "bg-emerald-600" : "bg-gradient-to-r from-[#12185a] via-[#1e1b78] to-[#3a3ad8]"}`}>
              <span className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">{avisoAtual && !avisoDesatualizado ? <CheckCircle2 size={22} /> : <Megaphone size={22} />}</span>
              <div className="min-w-0">
                <h2 className="font-titulo text-lg sm:text-xl leading-tight">{avisoAtual && !avisoDesatualizado ? "Convite enviado aos membros" : "Convidar os membros para acompanhar"}</h2>
                <p className="text-xs text-white/80">{avisoAtual && !avisoDesatualizado ? `${avisoAtual.convidados} pessoas avisadas${avisoAtual.enviadoEm ? ` em ${quandoFoi(avisoAtual.enviadoEm)}` : ""} por ${avisoAtual.publicadoPor}` : `Antes do ensaio · vai para ${convidadosAviso.length || "os"} membros do projeto por e-mail e Google Agenda`}</p>
              </div>
            </div>
            <div className="p-4 space-y-3">
              {!avisoAtual && <p className="text-sm text-slate-600">Avise o time de onde, quando e o que vai ser feito, para quem quiser ir assistir. Cada pessoa recebe um e-mail e o ensaio aparece na agenda dela; ninguém vê o e-mail dos outros.</p>}
              {avisoAtual && avisoDesatualizado && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> Local, data, horário ou descrição mudaram depois do convite. Envie a atualização para ninguém ir no lugar ou hora errados.</p>}
              {(!avisoAtual || avisoDesatualizado) && (<>
                <div className="flex flex-wrap gap-1.5">
                  {CAMPOS_CONVITE.map(([rotulo, id]) => { const falta = camposFaltando.includes(rotulo); return (
                    <button key={id} type="button" onClick={() => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus(); }}
                      className={`text-xs font-medium rounded-full px-2.5 py-1 border flex items-center gap-1 ${falta ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                      {falta ? <Circle size={11} /> : <CheckCircle2 size={11} />} {rotulo}
                    </button>); })}
                </div>
                <button onClick={abrirAviso} disabled={readOnly || busy}
                  className={`w-full font-titulo text-lg py-3.5 rounded-xl flex items-center justify-center gap-2 transition shadow ${camposFaltando.length ? "bg-slate-200 text-slate-500" : "bg-red-600 hover:bg-red-700 text-white"} disabled:opacity-50`}>
                  <Send size={20} /> {avisoAtual ? "Enviar atualização para os membros" : "Enviar convite para os membros"}
                </button>
                {camposFaltando.length > 0 && <p className="text-xs text-slate-500 text-center -mt-1">Preencha os campos em vermelho acima para liberar o envio (toque num deles para ir até o campo).</p>}
              </>)}
              {avisoAtual && !avisoDesatualizado && avisoAtual.link && !avisoDeOutraPessoa && <a href={avisoAtual.link} target="_blank" rel="noreferrer" className="text-sm text-blue-700 font-medium inline-flex items-center gap-1">Ver o convite na agenda <ExternalLink size={13} /></a>}
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5"><ClipboardList size={15} className="text-blue-700" /> Montar o checklist</h2>
              <div className="flex items-center gap-2 flex-wrap">
                {podeEditarBiblioteca && <button onClick={() => setLibEditMode(v => !v)} className={`text-sm px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 ${libEditMode ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600"}`}><Pencil size={14} /> {libEditMode ? "Concluir edição" : "Editar biblioteca"}</button>}
                {libEditMode && gestorMembros && <button onClick={restaurarPadrao} className="text-sm px-3 py-1.5 rounded-lg font-medium bg-white border border-slate-200 text-slate-600 flex items-center gap-1.5"><RotateCcw size={14} /> Restaurar padrão</button>}
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-3">Marque o que vai entrar no checklist deste experimento — você preenche os resultados na etapa Experimento, durante o ensaio. Toque no "?" de um item para ver a explicação; dentro dela, "detalhe técnico" mostra o rigor por trás.</p>
            {locaisPendentes && podeEditarBiblioteca && (
              <div className="mb-3 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-sm text-amber-900 flex flex-wrap items-center gap-2">
                <AlertTriangle size={16} className="shrink-0" />
                <span className="flex-1 min-w-[14rem]">Este navegador tem <b>{locaisPendentes.total} {locaisPendentes.total === 1 ? "item personalizado" : "itens personalizados"}</b> da biblioteca antiga, que o resto do time não vê.</span>
                <button onClick={enviarLocaisParaTime} className="text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-3 py-1.5">Enviar para a biblioteca do time</button>
                <button onClick={descartarLocais} className="text-xs font-medium text-amber-800 hover:underline">Descartar</button>
              </div>
            )}
            {libEditMode && <p className="mb-3 text-xs bg-blue-50 border border-blue-100 text-blue-900 rounded-lg px-3 py-2">A biblioteca é do time: o que você mudar aqui aparece para todos os membros.</p>}
            <div className="space-y-3">
              {blocosAtivos.map((bloco, idx) => {
                const ids = bloco.itens.map(i => i.id);
                const todos = ids.length > 0 && ids.every(id => selecionados.has(id));
                const marcados = ids.filter(id => selecionados.has(id)).length;
                const aberto = grupoAberto(bloco.id, idx, blocosAtivos.length);
                return (<div key={bloco.id} className="bg-white rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => toggleGrupo(bloco.id)} className="flex items-start gap-2 text-left flex-1 min-w-0">
                      <ChevronDown size={15} className={`mt-1 text-slate-400 transition-transform shrink-0 ${aberto ? "rotate-180" : ""}`} />
                      <span className="min-w-0">
                        <span className="font-bold text-slate-800">{bloco.titulo}</span>
                        {bloco.fonte && <span className="text-[10px] uppercase tracking-wide text-slate-400 bg-slate-100 rounded px-1.5 py-0.5 ml-2">{bloco.fonte}</span>}
                        <span className={`text-xs font-semibold ml-2 ${ids.length > 0 && todos ? "text-emerald-700" : "text-blue-700"}`}>{marcados}/{ids.length}</span>
                        <div className="text-xs text-slate-500 mt-0.5">{bloco.resumo}</div>
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {ids.length > 0 && <button onClick={e => { e.stopPropagation(); toggleBlocoInteiro(bloco); }} className="text-[11px] font-medium text-blue-700 hover:text-blue-900 px-1.5 py-1 whitespace-nowrap">{todos ? "desmarcar tudo" : "marcar tudo"}</button>}
                      {libEditMode && !bloco.virtual && <><button onClick={() => openEditBloco(bloco)} className="text-slate-400 hover:text-blue-600 p-1"><Pencil size={14} /></button><button onClick={() => removeBloco(bloco.id)} className="text-slate-400 hover:text-rose-500 p-1"><Trash2 size={14} /></button></>}
                    </div>
                  </div>
                  {aberto && (<div className="mt-2 space-y-1.5 pl-6">
                    {bloco.itens.map(item => {
                      const marcado = selecionados.has(item.id);
                      return (<ItemCompacto key={item.id} item={item}
                        aberto={explicacaoAbertos.has(item.id)} tecAberto={detalheAbertos.has(item.id)}
                        onToggleExplicacao={() => toggleExplicacao(item.id)} onToggleDetalhe={() => toggleDetalhe(item.id)}
                        onClickRow={() => toggleItem(item.id)}
                        className={marcado ? "border-blue-300 bg-blue-50/50" : "border-slate-100 hover:border-slate-200"}
                        left={<input type="checkbox" checked={marcado} onChange={() => toggleItem(item.id)} onClick={e => e.stopPropagation()} className="shrink-0" />}
                        right={libEditMode && !bloco.virtual && <div onClick={e => e.stopPropagation()} className="flex gap-1 shrink-0"><button onClick={() => openEditItem(bloco.id, item)} className="text-slate-400 hover:text-blue-600 p-1"><Pencil size={13} /></button><button onClick={() => removeItem(bloco.id, item.id)} className="text-slate-400 hover:text-rose-500 p-1"><Trash2 size={13} /></button></div>}
                      />);
                    })}
                    {libEditMode && !bloco.virtual && <button onClick={() => openNewItem(bloco.id)} className="text-xs text-blue-700 font-medium flex items-center gap-1 mt-1"><Plus size={13} /> Novo requisito neste bloco</button>}
                  </div>)}
                </div>);
              })}
            </div>
            {libEditMode && <button onClick={openNewBloco} className="mt-3 text-sm text-blue-700 font-medium flex items-center gap-1"><Plus size={15} /> Novo bloco</button>}
          </section>

          <button onClick={() => setStep(2)} className="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-3 rounded-xl transition">Ir para o Experimento (Campo) →</button>
        </div>)}

        {/* ETAPA 2 — EXPERIMENTO: execução em campo */}
        {step === 2 && (<div className="space-y-6">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button onClick={() => setStep(1)} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1"><ArrowLeft size={14} /> Sobre</button>
            <button onClick={() => setStep(1)} title="Trocar modo do ensaio" className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-full px-2.5 py-1">{resumoModoFases(categoriaAtiva, meta)}</button>
          </div>

          {(!avisoAtual || avisoDesatualizado) && !readOnly && (
            <button onClick={() => { setStep(1); setTimeout(() => document.getElementById("secao-convite")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }}
              className="w-full flex items-center gap-3 text-left bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl px-4 py-3 transition">
              <Megaphone size={20} className="text-red-600 shrink-0" />
              <span className="flex-1 text-sm text-red-900"><b>{avisoAtual ? "O convite está desatualizado." : "Os membros ainda não foram convidados."}</b> Envie antes do ensaio, para quem quiser acompanhar saber onde e quando vai ser.</span>
              <span className="text-sm font-semibold text-red-700 whitespace-nowrap">Enviar convite →</span>
            </button>
          )}

          {/* Pré-check de estanqueidade, feito no local antes da água — por isso fica
              na etapa de campo. Reprovar sinaliza, mas não bloqueia. */}
          {exigeTesteVacuo(categoriaAtiva) && (
            <TesteVacuo valor={testeVacuo} onChange={setTesteVacuo} readOnly={readOnly} />
          )}

          {selectedFlat.length === 0 ? (
            <div className="text-center bg-white rounded-xl border border-slate-200 p-8">
              <ClipboardList size={28} className="text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500 mb-4">Você ainda não montou o checklist deste experimento. Volte para <b>Sobre</b> e marque as variáveis do ensaio em <b>Montar o checklist</b>.</p>
              <button onClick={() => setStep(1)} className="text-sm bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-lg font-medium">Montar o checklist</button>
            </div>
          ) : (<>
            {sessaoItems.length > 0 && (<section className="bg-white rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-sm font-semibold text-slate-700">Prontidão</span>
                <span className={`text-sm font-bold flex items-center gap-1.5 ${sessaoFalhas > 0 ? "text-rose-600" : "text-slate-700"}`}>
                  Verificado: {sessaoVerificados}/{sessaoItems.length}
                  {sessaoFalhas > 0 && <span className="flex items-center gap-1"><AlertTriangle size={13} /> {sessaoFalhas} {sessaoFalhas === 1 ? "falhou" : "falharam"}</span>}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full transition-all ${sessaoFalhas > 0 ? "bg-rose-500" : "bg-blue-600"}`} style={{ width: `${sessaoItems.length ? Math.round(sessaoVerificados / sessaoItems.length * 100) : 0}%` }} />
              </div>
            </section>)}

            <section className="bg-blue-50 border border-blue-100 rounded-lg">
              <button onClick={() => setOrdemAberta(v => !v)} className="w-full flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-blue-900 text-left">
                <span className="w-3 inline-block">{ordemAberta ? "▾" : "▸"}</span> Sugestão de ordem em campo
              </button>
              {ordemAberta && (<ol className="px-3 pb-3 -mt-1 list-decimal list-inside space-y-0.5 text-sm text-slate-600">
                {(ORDEM_SUGERIDA[categoriaAtiva] || []).map((o, i) => { const b = blocosAtivos.find(x => x.id === o.bloco); if (!b) return null; return <li key={i}><b className="text-slate-700">{b.titulo}</b> — {o.nota}</li>; })}
              </ol>)}
            </section>

            {sessaoItems.length > 0 && (<section>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5"><ClipboardCheck size={15} className="text-blue-700" /> Preencher o checklist</h2>
              <p className="text-xs text-slate-500 -mt-1.5 mb-2">Preencha aqui, durante o ensaio.</p>
              <div className="space-y-3">
                {sessaoPorBloco.map((grupo, idx) => {
                  const verificados = grupo.itens.filter(itemVerificado).length;
                  const aberto = grupoAberto(grupo.id, idx, sessaoPorBloco.length);
                  return (<div key={grupo.id} className="bg-white rounded-xl border border-slate-200 p-3">
                    <button onClick={() => toggleGrupo(grupo.id)} className="w-full flex items-center justify-between gap-2 text-left">
                      <span className="flex items-center gap-2 min-w-0"><ChevronDown size={15} className={`text-slate-400 transition-transform shrink-0 ${aberto ? "rotate-180" : ""}`} /><span className="font-bold text-slate-800 truncate">{grupo.titulo}</span>{grupo.fonte && <span className="text-[10px] uppercase tracking-wide text-slate-400 bg-slate-100 rounded px-1.5 py-0.5 shrink-0">{grupo.fonte}</span>}</span>
                      <span className={`text-xs font-semibold shrink-0 ${verificados === grupo.itens.length ? "text-emerald-700" : "text-slate-500"}`}>{verificados}/{grupo.itens.length}</span>
                    </button>
                    {aberto && (<div className="mt-2 space-y-1.5">
                      {grupo.itens.map(item => { const v = sessaoValores[item.id] || {}; const r = respostaDe(item); const opts = opcoesDe(item); return (
                        <ItemCompacto key={item.id} item={item}
                          aberto={explicacaoAbertos.has(item.id)} tecAberto={detalheAbertos.has(item.id)}
                          onToggleExplicacao={() => toggleExplicacao(item.id)} onToggleDetalhe={() => toggleDetalhe(item.id)}
                          className={["Falhou", "Não", "Refazer"].includes(v.resultado) ? "border-rose-200 bg-rose-50/50" : "border-slate-100"}
                          right={r === "valor" ? (<div className="flex items-center gap-1" onClick={e => e.stopPropagation()}><input disabled={readOnly} value={v.valor || ""} onChange={e => setSessaoValor(item.id, { valor: e.target.value })} placeholder="valor" className="w-24 px-2 py-1 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-400" />{item.unidade && <span className="text-xs text-slate-400 w-8">{item.unidade}</span>}</div>)
                            : r === "hora" ? (<div onClick={e => e.stopPropagation()}><CampoHora compacto disabled={readOnly} value={v.valor} onChange={val => setSessaoValor(item.id, { valor: val })} /></div>)
                            : r === "data" ? (<div onClick={e => e.stopPropagation()}><input type="date" disabled={readOnly} value={v.valor || ""} onChange={e => setSessaoValor(item.id, { valor: e.target.value })} className="px-2 py-1 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-400" /></div>)
                            : r === "texto" ? null
                            : (<div className="flex gap-1 flex-wrap justify-end" onClick={e => e.stopPropagation()}>{opts.map(op => { const on = v.resultado === op; return <button key={op} disabled={readOnly} onClick={() => setSessaoValor(item.id, { resultado: on ? "" : op })} className={`text-xs px-2 py-1 rounded-lg font-medium disabled:opacity-50 ${corPilula(op, on)}`}>{op}</button>; })}</div>)}
                          abaixo={r === "texto" ? (<textarea disabled={readOnly} value={v.valor || ""} onChange={e => setSessaoValor(item.id, { valor: e.target.value })} onInput={autoGrow} placeholder="Descreva em detalhe o que foi feito…" rows={3} className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-400 resize-none min-h-[4.5rem]" />) : null}
                        />); })}
                    </div>)}
                  </div>);
                })}
              </div>
            </section>)}

            {ensaioItems.length > 0 && (
              <PlanilhaCampo key={currentExp?.id || "novo"} itens={ensaioItems} rows={ensaioRows} readOnly={readOnly}
                onAdd={addEnsaioRow} onSetCell={setEnsaioCell} onDel={delEnsaioRow} onExport={exportPlanilha} />
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button onClick={onSaveClick} disabled={busy || readOnly} title={readOnly ? "Somente leitura" : "Salvar o progresso na nuvem"} className="text-sm bg-white border border-slate-200 hover:border-blue-400 disabled:opacity-50 text-slate-700 px-3 py-2 rounded-lg flex items-center gap-1.5">{readOnly ? <Lock size={15} /> : <Save size={15} className="text-blue-700" />} Salvar progresso</button>
              <span className="text-xs text-slate-500">Grava o que foi preenchido até aqui. O envio ao Drive fica na próxima etapa.</span>
            </div>
            <button onClick={() => setStep(3)} className="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-3 rounded-xl transition">Finalizar ensaio e anexar arquivos →</button>
          </>)}
        </div>)}
        {/* ETAPA 3 — FINALIZAR: evidências e envio ao Drive */}
        {step === 3 && (<div className="space-y-6">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button onClick={() => setStep(2)} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1"><ArrowLeft size={14} /> Experimento</button>
          </div>

          <Finalizar
            expId={currentExp?.id} readOnly={readOnly}
            nomeExperimento={(meta.nome || "").trim().slice(0, 120)}
            dataIso={meta.data} folhaPdf={currentExp?.folhaPdf}
            resumo={{ verificados: sessaoVerificados, totalChecklist: sessaoItems.length, falhas: sessaoFalhas, ensaios: ensaioRows.length }}
            pendentes={pendentes} setPendentes={setPendentes}
            onSalvarExperimento={() => persist()}
            gerarDadosFolha={dadosFolha}
            onFolhaSalva={(folhaPdf) => setCurrentExp(prev => (prev ? { ...prev, folhaPdf } : prev))}
            onBaixarPdf={baixarFolhaPdf}
            onBaixarCsv={ensaioRows.length ? exportPlanilha : null}
            onExportarJson={exportJSON} onImportarJson={importJSON} />

          {/* Sempre visível no fim: sem salvar ainda não há experimento para compartilhar,
              e só o dono (ou gestor) concede edição — nos outros casos explica o porquê. */}
          <section className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5"><Share2 size={13} className="text-blue-700" /> Compartilhar</h3>
              {currentExp?.id && <button onClick={() => copiarLink(currentExp.id)} className="text-xs font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1"><Link2 size={13} /> Copiar link do experimento</button>}
            </div>
            {!currentExp?.id ? (
              <p className="text-xs text-slate-500">Salve o experimento para liberar o compartilhamento — pelo botão de envio acima ou em <b>Salvar</b>, no menu.</p>
            ) : (<>
              <p className="text-xs text-slate-500 mb-2">Todo membro do projeto pode <b>ver</b> e comentar. Para <b>editar</b>, a pessoa precisa ser dona ({currentExp.ownerName || "—"}), editora ou gestora.</p>
              {isOwnerCurrent ? (
                <div className="flex gap-2">
                  <input list="lista-membros-editor" value={emailEditor} onChange={e => setEmailEditor(e.target.value)} onKeyDown={e => e.key === "Enter" && darEdicao(emailEditor.match(/[^\s<>]+@[^\s<>]+/)?.[0])}
                    placeholder="Nome ou e-mail de um membro…" className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-slate-200 rounded bg-white outline-none focus:border-blue-400" />
                  <datalist id="lista-membros-editor">
                    {membros.filter(m => !(currentExp.editoresEmail || []).includes(m.email)).map(m => <option key={m.email} value={m.email}>{m.nome || m.email}</option>)}
                  </datalist>
                  <button onClick={() => darEdicao(emailEditor.match(/[^\s<>]+@[^\s<>]+/)?.[0])} disabled={!/@/.test(emailEditor)} className="text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-3 rounded-lg font-medium whitespace-nowrap">Dar edição</button>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Só o dono do experimento ou um gestor pode dar edição a outras pessoas.</p>
              )}
              {isOwnerCurrent && emailEditor && /@/.test(emailEditor) && !membros.some(m => m.email === emailEditor.trim().toLowerCase()) && <p className="text-[11px] text-amber-700 mt-1">Esse e-mail não está na lista de membros. {gestorMembros ? "Inclua-o em Membros do projeto (menu) antes de dar edição." : "Peça a um gestor para incluí-lo na lista."}</p>}
              {((currentExp.editoresEmail || []).length > 0 || (currentExp.editors || []).length > 0) && (
                <div className="mt-3">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Editores</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(currentExp.editoresEmail || []).map(e => (<span key={e} title={e} className="flex items-center gap-1 text-xs bg-blue-50 text-blue-800 rounded-full pl-2 pr-1 py-0.5">{nomeDoEmail(e)}{isOwnerCurrent && <button onClick={() => tirarEdicao(e)} aria-label={`Tirar a edição de ${nomeDoEmail(e)}`} className="hover:text-rose-500"><X size={12} /></button>}</span>))}
                    {(currentExp.editors || []).map(uid => { const p = profilesList.find(x => x.uid === uid); return (<span key={uid} className="flex items-center gap-1 text-xs bg-blue-50 text-blue-800 rounded-full pl-2 pr-1 py-0.5">{p?.name || uid.slice(0, 6)}{isOwnerCurrent && <button onClick={() => removeEditor(uid)} aria-label={`Tirar a edição de ${p?.name || "esta pessoa"}`} className="hover:text-rose-500"><X size={12} /></button>}</span>); })}
                  </div>
                </div>
              )}
            </>)}
          </section>

          <Comentarios expId={currentExp?.id} uid={currentUser?.uid} podeModerar={isOwnerCurrent} />
          <Historico expId={currentExp?.id} />

        </div>)}
      </main>

      <footer className="bg-gradient-to-r from-[#12185a] via-[#1e1b78] to-[#3a3ad8] text-white/75">
        <p className="max-w-6xl mx-auto px-4 py-1.5 font-titulo text-[11px] sm:text-xs">
          Projeto Hydrone · Sistema de Planejamento e Ensaios de Campo <span className="hidden sm:inline">|</span><br className="sm:hidden" /> Desenvolvido por Aline Timm
        </p>
      </footer>

      {menuUsuario}

      {/* Modal: editar/adicionar requisito */}
      {itemDraft && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setItemDraft(null)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 max-h-[88vh] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-slate-800">{itemDraft.itemId ? "Editar requisito" : "Novo requisito"}</h3><button onClick={() => setItemDraft(null)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button></div>
        <div className="space-y-3">
          <div><label className="text-xs text-slate-500 font-medium">Título</label><input value={itemDraft.titulo} onChange={e => setItemDraft({ ...itemDraft, titulo: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
          <div><label className="text-xs text-slate-500 font-medium">Explicação simples (sempre visível)</label><textarea value={itemDraft.simples} onChange={e => setItemDraft({ ...itemDraft, simples: e.target.value })} placeholder="Explique em linguagem do dia a dia, sem jargão." className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-16" /></div>
          <div><label className="text-xs text-slate-500 font-medium">O que isso gera (detalhe técnico)</label><textarea value={itemDraft.gera} onChange={e => setItemDraft({ ...itemDraft, gera: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-14" /></div>
          <div><label className="text-xs text-slate-500 font-medium">Por que isso é importante? (detalhe técnico)</label><textarea value={itemDraft.porque} onChange={e => setItemDraft({ ...itemDraft, porque: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-14" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs text-slate-500 font-medium">Tipo de resposta</label><select value={itemDraft.resposta} onChange={e => setItemDraft({ ...itemDraft, resposta: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded bg-white outline-none focus:border-blue-400">{Object.entries(RESPOSTAS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
            <div><label className="text-xs text-slate-500 font-medium">Escopo</label><select value={itemDraft.escopo} onChange={e => setItemDraft({ ...itemDraft, escopo: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded bg-white outline-none focus:border-blue-400"><option value="ensaio">Por ensaio (planilha)</option><option value="sessao">Da sessão (uma vez)</option></select></div>
          </div>
          {["verificacao", "ok_ajustar", "sim_nao", "opcoes"].includes(itemDraft.resposta) && (
            <div><label className="text-xs text-slate-500 font-medium">Opções (separadas por vírgula)</label><input value={(itemDraft.opcoes && itemDraft.opcoes.length ? itemDraft.opcoes : RESPOSTAS[itemDraft.resposta]?.padrao || []).join(", ")} onChange={e => setItemDraft({ ...itemDraft, opcoes: e.target.value.split(",").map(s => s.trim()).filter(Boolean) })} placeholder="ex.: Passou, Falhou, N/A" className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
          )}
          {itemDraft.resposta === "valor" && (
            <div><label className="text-xs text-slate-500 font-medium">Unidade</label><input value={itemDraft.unidade} onChange={e => setItemDraft({ ...itemDraft, unidade: e.target.value })} placeholder="ex.: m/s" className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
          )}
          <div>
            <label className="text-xs text-slate-500 font-medium">Modo do ensaio</label>
            <div className="flex gap-3 mt-1 text-sm text-slate-700">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={(itemDraft.modos || []).includes("voo")} onChange={() => toggleModoDraft("voo")} /> Só voo</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={(itemDraft.modos || []).includes("sub")} onChange={() => toggleModoDraft("sub")} /> Só subaquático</label>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Sem marcar nada, o item aparece em qualquer modo.</p>
          </div>
        </div>
        <div className="flex gap-2 mt-4"><button onClick={() => setItemDraft(null)} className="flex-1 text-sm py-2 rounded-lg border border-slate-200 text-slate-600">Cancelar</button><button onClick={saveItemDraft} className="flex-1 text-sm py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">Salvar</button></div>
      </div></div>)}

      {/* Modal: editar/adicionar bloco */}
      {blocoDraft && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setBlocoDraft(null)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-5" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-slate-800 mb-3">{blocoDraft.id ? "Editar bloco" : "Novo bloco"}</h3>
        <div className="space-y-3">
          <div><label className="text-xs text-slate-500 font-medium">Título</label><input value={blocoDraft.titulo} onChange={e => setBlocoDraft({ ...blocoDraft, titulo: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
          <div><label className="text-xs text-slate-500 font-medium">Resumo</label><textarea value={blocoDraft.resumo} onChange={e => setBlocoDraft({ ...blocoDraft, resumo: e.target.value })} className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400 h-16" /></div>
          <div><label className="text-xs text-slate-500 font-medium">Fonte (opcional)</label><input value={blocoDraft.fonte} onChange={e => setBlocoDraft({ ...blocoDraft, fonte: e.target.value })} placeholder="ex.: Guia HAUV · M1" className="w-full mt-1 px-2 py-1.5 text-sm border border-slate-200 rounded outline-none focus:border-blue-400" /></div>
        </div>
        <div className="flex gap-2 mt-4"><button onClick={() => setBlocoDraft(null)} className="flex-1 text-sm py-2 rounded-lg border border-slate-200 text-slate-600">Cancelar</button><button onClick={saveBlocoDraft} className="flex-1 text-sm py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold">Salvar</button></div>
      </div></div>)}

      {showSaves && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setShowSaves(false)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 max-h-[82vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-slate-800 flex items-center gap-2"><Users size={18} className="text-blue-700" /> Experimentos do time</h3><button onClick={() => setShowSaves(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button></div>
        <div className="flex gap-1.5 mb-3 text-xs">{[["todos", "Todos"], ["meus", "Meus"]].map(([k, lb]) => <button key={k} onClick={() => setListFilter(k)} className={`px-3 py-1 rounded-full font-medium ${listFilter === k ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-600"}`}>{lb}</button>)}</div>
        {(() => { const lst = cloudList.filter(x => listFilter === "meus" ? cloud.canEdit(x, currentUser?.uid, false) : true); return lst.length === 0 ? <p className="text-sm text-slate-500 py-6 text-center">Nenhum experimento ainda. Salve o primeiro pelo botão de salvar.</p> : (
          <ul className="space-y-2 overflow-auto">{lst.map(x => { const mine = x.ownerId === currentUser?.uid; const editable = cloud.canEdit(x, currentUser?.uid, isAdmin); const dt = x.updatedAt?.toDate ? x.updatedAt.toDate().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""; return (
            <li key={x.id} className="flex items-center gap-2 border border-slate-200 rounded-lg p-2.5">
              <button onClick={() => openExperiment(x)} className="flex-1 text-left min-w-0">
                <div className="text-sm font-medium text-slate-800 truncate">{x.title}</div>
                <div className="text-xs text-slate-400 flex items-center gap-1.5"><User size={11} /> {mine ? "você" : x.ownerName} · {dt}{!editable && <span className="flex items-center gap-0.5 text-slate-400"><Lock size={10} /> leitura</span>}{editable && !mine && <span className="text-blue-600">editor</span>}</div>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  <span className="inline-block text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-full px-2 py-0.5">{categoriaMeta(x.modo).label}</span>
                  {x.resumoModo && <span className="inline-block text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-full px-2 py-0.5">{x.resumoModo}</span>}
                  {x.statusEstanqueidade && x.statusEstanqueidade !== "pendente" && (
                    <span className={`inline-block text-[10px] font-semibold rounded-full px-2 py-0.5 border ${x.statusEstanqueidade === "reprovado" ? "text-rose-700 bg-rose-50 border-rose-200" : x.statusEstanqueidade === "aprovado" ? "text-emerald-700 bg-emerald-50 border-emerald-200" : "text-amber-700 bg-amber-50 border-amber-200"}`}>
                      vácuo: {ROTULO_STATUS[x.statusEstanqueidade]}
                    </span>
                  )}
                  {x.aviso && <span title={`Aviso enviado a ${x.aviso.convidados} pessoas`} className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5"><Megaphone size={10} /> planejado{x.aviso.data ? ` · ${dataBr(x.aviso.data)}` : ""}{x.aviso.horaInicio ? ` ${x.aviso.horaInicio}` : ""}</span>}
                  {x.data && <span className="text-[10px] text-slate-400">{x.data}</span>}
                  {x.responsavel && <span className="text-[10px] text-slate-400">· {x.responsavel}</span>}
                </div>
              </button>
              <div className="flex flex-col gap-1 shrink-0">
                <button onClick={() => copiarLink(x.id)} title="Copiar link do experimento" className="text-slate-400 hover:text-blue-600 p-1"><Link2 size={15} /></button>
                <button onClick={() => duplicarComoModelo(x)} title="Duplicar como modelo (sem os dados preenchidos)" className="text-slate-400 hover:text-blue-600 p-1"><Copy size={15} /></button>
                {(isAdmin || mine) && <button onClick={() => removeExperiment(x)} title="Excluir" className="text-slate-300 hover:text-rose-500 p-1"><Trash2 size={15} /></button>}
              </div>
            </li>); })}</ul>); })()}
      </div></div>)}

      {showSaveDlg && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setShowSaveDlg(false)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-5" onClick={e => e.stopPropagation()}><h3 className="font-bold text-slate-800 mb-1">Salvar experimento</h3><p className="text-xs text-slate-500 mb-3">O nome é obrigatório: identifica o experimento na lista do time e vira o nome da pasta dele no Google Drive.</p><input autoFocus value={saveTitle} onChange={e => setSaveTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && saveTitle.trim() && persist(saveTitle)} placeholder="Nome do experimento" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-blue-400" autoFocus /><div className="flex gap-2 mt-4"><button onClick={() => setShowSaveDlg(false)} className="flex-1 text-sm py-2 rounded-lg border border-slate-200 text-slate-600">Cancelar</button><button onClick={() => persist(saveTitle)} disabled={busy || !saveTitle.trim()} className="flex-1 text-sm py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold">Salvar</button></div></div></div>)}

      {showAviso && previaAviso && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => !publicandoAviso && setShowAviso(false)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1"><h3 className="font-bold text-slate-800 flex items-center gap-2"><Megaphone size={18} className="text-blue-700" /> {avisoAtual ? "Enviar atualização do convite" : "Enviar convite para os membros"}</h3><button onClick={() => setShowAviso(false)} disabled={publicandoAviso} className="text-slate-400 hover:text-slate-600"><X size={18} /></button></div>
        <p className="text-xs text-slate-500 mb-3">Vai como convite da sua agenda Google para <b>{convidadosAviso.length} membros do projeto</b>. Ninguém vê o e-mail dos outros convidados. {avisoAtual ? "Quem já recebeu ganha um e-mail com a mudança." : "Na primeira vez o Google pede para liberar o acesso à agenda: marque a caixa do Google Agenda."}</p>
        <div className="border border-slate-200 rounded-lg overflow-auto text-sm">
          <div className="bg-slate-50 px-3 py-2 border-b border-slate-200"><div className="font-semibold text-slate-800">{previaAviso.titulo}</div><div className="text-xs text-slate-500">{previaAviso.local}</div></div>
          <pre className="px-3 py-2 whitespace-pre-wrap font-sans text-slate-700 text-[13px]">{previaAviso.texto}</pre>
        </div>
        {/* Envio de teste: só para admins (custom claim ou role "admin" no perfil). */}
        {gestorMembros && (<>
        <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
          <div className="text-xs font-semibold text-slate-600 mb-1">Testar antes (só um destinatário)</div>
          <p className="text-[11px] text-slate-500 mb-2">Manda este mesmo convite, marcado [TESTE], só para o e-mail abaixo. Os membros não recebem nada e o experimento não fica como avisado. Use um endereço diferente do seu: o Google não manda e-mail para quem cria o evento, só o põe na agenda.</p>
          <div className="flex gap-2">
            <input type="email" value={emailTeste} onChange={e => { setEmailTeste(e.target.value); setTesteEnviado(null); }} onKeyDown={e => e.key === "Enter" && enviarTeste()} placeholder="outro e-mail seu ou de um colega" className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-slate-200 rounded bg-white outline-none focus:border-blue-400" />
            <button onClick={enviarTeste} disabled={!emailTesteValido || enviandoTeste || publicandoAviso} className="text-sm px-3 py-1.5 rounded-lg border border-blue-300 bg-white text-blue-700 hover:bg-blue-50 disabled:opacity-50 font-medium flex items-center gap-1.5 whitespace-nowrap">{enviandoTeste ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Enviar teste</button>
          </div>
          {testeEnviado && <p className="text-xs text-emerald-700 mt-2 flex items-center gap-1.5 flex-wrap"><CheckCircle2 size={13} /> Teste enviado para {testeEnviado.email}.{testeEnviado.link && <a href={testeEnviado.link} target="_blank" rel="noreferrer" className="text-blue-700 font-medium inline-flex items-center gap-0.5">ver na sua agenda <ExternalLink size={11} /></a>} Depois de conferir, apague o evento de teste da sua agenda.</p>}
        </div>
        </>)}
        <div className="flex gap-2 mt-4"><button onClick={() => setShowAviso(false)} disabled={publicandoAviso} className="flex-1 text-sm py-2 rounded-lg border border-slate-200 text-slate-600">Cancelar</button><button onClick={publicarAviso} disabled={publicandoAviso || enviandoTeste} className="flex-1 text-sm py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-1.5">{publicandoAviso ? <><Loader2 size={15} className="animate-spin" /> Enviando…</> : <>{avisoAtual ? "Enviar atualização" : `Enviar convite a ${convidadosAviso.length} membros`}</>}</button></div>
      </div></div>)}

      {showMembros && (<div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={() => setShowMembros(false)}><div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1"><h3 className="font-bold text-slate-800 flex items-center gap-2"><UserPlus size={18} className="text-blue-700" /> Membros do projeto ({membros.length})</h3><button onClick={() => setShowMembros(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button></div>
        <p className="text-xs text-slate-500 mb-3">Quem recebe o aviso de ensaio planejado. Cole a lista como ela sai do Gmail (<span className="font-mono">Nome &lt;email&gt;, email, …</span>); quem já está na lista só tem o nome atualizado.</p>
        <textarea value={listaColada} onChange={e => setListaColada(e.target.value)} placeholder={"Fulano <fulano@gmail.com>,\nciclano@ifsul.edu.br"} className="w-full h-24 p-2 text-sm font-mono border border-slate-200 rounded-lg outline-none focus:border-blue-400" />
        <div className="flex items-center justify-between gap-2 mt-2 mb-3">
          <span className="text-xs text-slate-500">{listaColada.trim() ? `${lidosDaLista.length} e-mails reconhecidos${lidosDaLista.filter(m => !membros.some(x => x.email === m.email)).length ? `, ${lidosDaLista.filter(m => !membros.some(x => x.email === m.email)).length} novos` : ""}` : ""}</span>
          <button onClick={salvarMembrosColados} disabled={!lidosDaLista.length} className="text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium">Adicionar à lista</button>
        </div>
        {erroMembros && <p className="text-xs bg-amber-50 text-amber-800 rounded-lg px-3 py-2 mb-2 flex gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />O Firestore recusou a leitura da lista ({erroMembros}). Confira se as regras novas foram publicadas: <span className="font-mono">firebase deploy --only firestore:rules</span>.</p>}
        <ul className="overflow-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {membros.length === 0 && <li className="text-sm text-slate-500 p-4 text-center">Nenhum membro ainda.</li>}
          {membros.map(m => (<li key={m.email} className="flex items-center gap-2 px-3 py-1.5">
            <div className="flex-1 min-w-0"><div className="text-sm text-slate-800 truncate">{m.nome || m.email}</div>{m.nome && <div className="text-xs text-slate-400 truncate">{m.email}</div>}</div>
            <button onClick={() => tirarMembro(m)} aria-label={`Tirar ${m.nome || m.email} da lista`} className="text-slate-300 hover:text-rose-500 p-1"><Trash2 size={14} /></button>
          </li>))}
        </ul>
      </div></div>)}

      {toast && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-sm px-4 py-2 rounded-lg shadow-lg z-50">{toast}</div>}
    </div>
  );
}
