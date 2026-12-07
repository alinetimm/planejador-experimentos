import { db, auth } from "./firebase";
import {
  GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup, signOut, onAuthStateChanged,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
} from "firebase/auth";
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, orderBy, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch, limit,
} from "firebase/firestore";
import { normalizarVacuo, migrarCategoria } from "./lib/vacuo";


export function watchAuth(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (user) await ensureProfile(user);
    callback(user || null);
  });
}

export async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  const { user } = await signInWithPopup(auth, provider);
  await ensureProfile(user);
  return user;
}

export function signOutUser() { return signOut(auth); }

export function currentUid() { return auth.currentUser?.uid || null; }

// Checagem confiável de admin: lê a custom claim do token decodificado.
// Chame uma vez após o login e guarde o booleano no estado do app.
// (Logo após conceder o claim, peça à pessoa para sair e entrar para o token recarregar.)
export async function isAdminAsync() {
  const u = auth.currentUser;
  if (!u) return false;
  const t = await u.getIdTokenResult();
  return t.claims.admin === true;
}

/** Pode editar a lista de membros: custom claim de admin ou `role: "admin"` no perfil (ver firestore.rules). */
export async function podeGerenciarMembros() {
  if (await isAdminAsync()) return true;
  const u = auth.currentUser;
  return !!u && (await getProfile(u.uid))?.role === "admin";
}

// (Opcional) Magic link por e-mail. Requer habilitar "Email link" no console
// e configurar o domínio. Deixe Google sign-in como caminho principal.
export async function sendMagicLink(email) {
  const actionCodeSettings = { url: window.location.origin + "/finishSignIn", handleCodeInApp: true };
  await sendSignInLinkToEmail(auth, email, actionCodeSettings);
  window.localStorage.setItem("emailForSignIn", email);
}
export async function completeMagicLinkIfPresent() {
  if (!isSignInWithEmailLink(auth, window.location.href)) return null;
  let email = window.localStorage.getItem("emailForSignIn");
  if (!email) email = window.prompt("Confirme seu e-mail para entrar:");
  const { user } = await signInWithEmailLink(auth, email, window.location.href);
  window.localStorage.removeItem("emailForSignIn");
  await ensureProfile(user);
  return user;
}

// ──────────────────────── PERFIS ────────────────────────

async function ensureProfile(user) {
  const refp = doc(db, "profiles", user.uid);
  const snap = await getDoc(refp);
  const base = {
    uid: user.uid,
    name: user.displayName || (user.email ? user.email.split("@")[0] : "Sem nome"),
    email: user.email || "",
    photoURL: user.photoURL || "",
  };
  if (!snap.exists()) {
    // role só é definida na criação; NUNCA pelo cliente depois (regras bloqueiam).
    await setDoc(refp, { ...base, role: "member", createdAt: serverTimestamp() });
  } else {
    // Mantém nome/email/foto atualizados, sem tocar em role.
    await updateDoc(refp, base);
  }
}

export async function getProfile(uid) {
  const snap = await getDoc(doc(db, "profiles", uid));
  return snap.exists() ? snap.data() : null;
}

export async function listProfiles() {
  const qs = await getDocs(query(collection(db, "profiles"), orderBy("name")));
  return qs.docs.map((d) => d.data());
}

// ────────────────────── EXPERIMENTOS ──────────────────────

const expCol = () => collection(db, "experiments");

// Lista resumida para a tabela compartilhada (todos os usuários autenticados leem tudo).
// `statusEstanqueidade` fica no topo do doc para a lista mostrar o resultado do
// teste de vácuo sem precisar baixar o bundle inteiro.
function expSummary(d) {
  const x = d.data();
  return {
    id: d.id, title: x.title, modo: migrarCategoria(x.modo), kind: x.kind,
    responsavel: x.responsavel || "", data: x.data || "", resumoModo: x.resumoModo || "",
    statusEstanqueidade: x.statusEstanqueidade || null,
    equipe: x.equipe || "prototipacao", horaInicio: x.horaInicio || "", local: x.local || "",
    aviso: x.aviso || null,
    ownerId: x.ownerId, ownerName: x.ownerName, editors: x.editors || [], editoresEmail: x.editoresEmail || [],
    createdAt: x.createdAt, updatedAt: x.updatedAt,
  };
}

export async function listExperiments() {
  const qs = await getDocs(query(expCol(), orderBy("updatedAt", "desc")));
  return qs.docs.map(expSummary);
}

// Versão em tempo real (a lista se atualiza sozinha quando alguém salva).
export function watchExperiments(callback, onErro) {
  return onSnapshot(query(expCol(), orderBy("updatedAt", "desc")),
    (qs) => callback(qs.docs.map(expSummary)),
    (e) => onErro?.(e));
}

/** Todos os experimentos com o bundle parseado — para o painel do time. */
export async function listarExperimentosCompletos() {
  const qs = await getDocs(expCol());
  return qs.docs.map((d) => {
    let bundle = null;
    try { bundle = d.data().bundleJson ? JSON.parse(d.data().bundleJson) : null; } catch { bundle = null; }
    return { ...expSummary(d), bundle };
  });
}

// Carrega o experimento completo e devolve o bundle já parseado.
export async function getExperiment(id) {
  const snap = await getDoc(doc(db, "experiments", id));
  if (!snap.exists()) return null;
  const x = snap.data();
  let bundle = null;
  try { bundle = x.bundleJson ? JSON.parse(x.bundleJson) : null; } catch { bundle = null; }
  if (bundle) bundle.categoria = migrarCategoria(bundle.categoria);
  return { id: snap.id, ...x, bundle };
}

// Cria (sem id) ou atualiza (com id). `bundle` é o objeto de estado do app.
// title/modo/kind ficam no topo do doc para alimentar a lista sem baixar o bundle inteiro.
// `testeVacuo` é gravado DESNORMALIZADO (números, não strings) além de dentro do
// bundle, para consultas por vazamento sem abrir o bundle.
// Sem conexão, a promessa de escrita do Firestore só resolve quando o servidor
// confirma — o que pode levar horas no campo. A escrita já está gravada no cache
// local e na fila; depois de alguns segundos tratamos como "salvo no aparelho".
const ESPERA_SERVIDOR_MS = 4000;
async function gravarSemTravar(promessa) {
  let pendente = false;
  promessa.catch(() => {});   // erro depois do timeout não pode virar "unhandled"
  await Promise.race([promessa, new Promise(r => setTimeout(() => { pendente = true; r(); }, ESPERA_SERVIDOR_MS))]);
  return pendente;
}

/** Devolve { id, pendente }: pendente = salvo só no aparelho, aguardando conexão. */
export async function saveExperiment({ id, title, modo, kind, responsavel, data, resumoModo, bundle, equipe, horaInicio, local }) {
  const bundleJson = JSON.stringify(bundle ?? {});
  const vacuo = normalizarVacuo(bundle?.testeVacuo);
  const campos = {
    title, modo, kind, responsavel, data, resumoModo, bundleJson,
    equipe: equipe || "prototipacao", horaInicio: horaInicio || "", local: local || "",
    testeVacuo: vacuo,
    statusEstanqueidade: vacuo ? vacuo.statusEstanqueidade : null,
    updatedAt: serverTimestamp(),
  };
  if (id) {
    const pendente = await gravarSemTravar(updateDoc(doc(db, "experiments", id), campos));
    return { id, pendente };
  }
  const u = auth.currentUser;
  let profile = null;
  try { profile = u ? await Promise.race([getProfile(u.uid), new Promise(r => setTimeout(() => r(null), 1500))]) : null; } catch { /* offline sem cache */ }
  // Id gerado no aparelho: o experimento já tem endereço mesmo antes de subir.
  const refd = doc(expCol());
  const pendente = await gravarSemTravar(setDoc(refd, {
    ownerId: u.uid,
    ownerName: profile?.name || u.displayName || "Sem nome",
    editors: [], editoresEmail: [],
    createdAt: serverTimestamp(),
    ...campos,
  }));
  return { id: refd.id, pendente };
}

export function deleteExperiment(id) { return deleteDoc(doc(db, "experiments", id)); }

/** Registra no experimento que o aviso ao time saiu (ou foi atualizado). */
export function registrarAviso(expId, aviso) {
  return updateDoc(doc(db, "experiments", expId), { aviso: { ...aviso, enviadoEm: serverTimestamp() } });
}

// Conceder / revogar permissão de edição a outro usuário (só owner/admin pelas regras).
export function grantEditor(expId, uid) {
  return updateDoc(doc(db, "experiments", expId), { editors: arrayUnion(uid) });
}
export function revokeEditor(expId, uid) {
  return updateDoc(doc(db, "experiments", expId), { editors: arrayRemove(uid) });
}

// Editor por e-mail: qualquer membro, mesmo quem ainda não entrou no app — a
// permissão passa a valer no primeiro login com aquele e-mail (ver firestore.rules).
export function concederEdicaoPorEmail(expId, email) {
  return updateDoc(doc(db, "experiments", expId), { editoresEmail: arrayUnion(email.toLowerCase()) });
}
export function revogarEdicaoPorEmail(expId, email) {
  return updateDoc(doc(db, "experiments", expId), { editoresEmail: arrayRemove(email.toLowerCase()) });
}

// Helper de UI: a pessoa pode editar este experimento? (espelha editorDe nas regras)
export function canEdit(exp, uid, admin, email = auth.currentUser?.email) {
  if (!uid) return false;
  if (admin) return true;
  return exp.ownerId === uid || (exp.editors || []).includes(uid)
    || (!!email && (exp.editoresEmail || []).includes(email.toLowerCase()));
}

// ──────────────────────── HISTÓRICO E COMENTÁRIOS ────────────────────────
// experiments/{id}/historico: só acrescenta { acao, resumo, quem, uid, quando }.
// experiments/{id}/comentarios: { texto, quem, uid, foto, quando }.
// Gravados sem esperar o servidor: offline, entram na fila como o resto.

export function registrarHistorico(expId, acao, resumo = "") {
  const u = auth.currentUser;
  if (!expId || !u) return;
  addDoc(collection(db, "experiments", expId, "historico"), {
    acao, resumo, quem: u.displayName || u.email || "", uid: u.uid, quando: serverTimestamp(),
  }).catch(() => { /* histórico é complementar: não atrapalha o salvamento */ });
}
export function watchHistorico(expId, callback) {
  return onSnapshot(query(collection(db, "experiments", expId, "historico"), orderBy("quando", "desc"), limit(60)),
    (qs) => callback(qs.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
    () => callback([]));
}

export function watchComentarios(expId, callback) {
  return onSnapshot(query(collection(db, "experiments", expId, "comentarios"), orderBy("quando", "asc")),
    (qs) => callback(qs.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
    () => callback([]));
}
export function comentar(expId, texto) {
  const u = auth.currentUser;
  return addDoc(collection(db, "experiments", expId, "comentarios"), {
    texto: texto.trim().slice(0, 2000), quem: u.displayName || u.email || "", uid: u.uid, foto: u.photoURL || "", quando: serverTimestamp(),
  });
}
export function apagarComentario(expId, id) { return deleteDoc(doc(db, "experiments", expId, "comentarios", id)); }

// ──────────────────────── BIBLIOTECA DE REQUISITOS ────────────────────────
// biblioteca/{blocoId} = bloco inteiro (titulo, resumo, fonte, categoria, itens[]),
// ou { removido: true } para esconder um bloco padrão. Montada sobre o padrão do
// código por lib/requisitos.montarBiblioteca. Membros e gestores editam.

const bibliotecaCol = () => collection(db, "biblioteca");

export function watchBiblioteca(callback, onErro) {
  return onSnapshot(bibliotecaCol(),
    (qs) => callback(qs.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (e) => onErro?.(e));
}

const quemSou = () => auth.currentUser?.displayName || auth.currentUser?.email || "";

/** Grava o bloco inteiro (cria ou substitui). `novo` marca a data de criação, usada na ordem. */
export function salvarBloco(bloco, { novo = false } = {}) {
  const { id, ...resto } = bloco;
  return setDoc(doc(db, "biblioteca", id), {
    ...JSON.parse(JSON.stringify(resto)),   // tira undefined, que o Firestore recusa
    removido: false, atualizadoPor: quemSou(), atualizadoEm: serverTimestamp(),
    ...(novo ? { criadoEm: serverTimestamp() } : {}),
  }, { merge: !novo });
}

/** Bloco padrão: deixa uma marca de removido (o padrão vem do código). Bloco do time: apaga. */
export function removerBloco(id, ehPadrao) {
  return ehPadrao
    ? setDoc(doc(db, "biblioteca", id), { removido: true, atualizadoPor: quemSou(), atualizadoEm: serverTimestamp() })
    : deleteDoc(doc(db, "biblioteca", id));
}

/** Volta os blocos padrão ao que está no código (apaga edições e remoções); mantém os blocos criados pelo time. */
export async function restaurarBlocosPadrao(idsPadrao) {
  const qs = await getDocs(bibliotecaCol());
  const lote = writeBatch(db);
  qs.docs.filter(d => idsPadrao.includes(d.id)).forEach(d => lote.delete(d.ref));
  await lote.commit();
}

// ──────────────────────── MEMBROS DO PROJETO ────────────────────────
// membros/{email em minúsculas} = { email, nome, adicionadoEm }. É a lista de quem
// recebe o aviso de ensaio planejado. Fica no Firestore (e não no código, que é
// público) e só membros e admins a leem; só admin escreve (ver firestore.rules).

const membrosCol = () => collection(db, "membros");

export function watchMembros(callback, onErro) {
  return onSnapshot(query(membrosCol(), orderBy("email")),
    (qs) => callback(qs.docs.map((d) => d.data())),
    (e) => { callback([]); onErro?.(e); });
}

/** Adiciona (ou atualiza o nome de) cada { email, nome }. Em lotes de 400 para caber no limite de 500 do batch. */
export async function adicionarMembros(lista) {
  for (let i = 0; i < lista.length; i += 400) {
    const lote = writeBatch(db);
    lista.slice(i, i + 400).forEach(({ email, nome }) => {
      const e = email.toLowerCase();
      lote.set(doc(db, "membros", e), { email: e, nome: nome || "", adicionadoEm: serverTimestamp() }, { merge: true });
    });
    await lote.commit();
  }
}

export function removerMembro(email) { return deleteDoc(doc(db, "membros", email.toLowerCase())); }

// ──────────────────────── AVISO NO GOOGLE CALENDAR ────────────────────────
// O convite sai da agenda de quem publica, com os membros como convidados e
// sendUpdates=all: o Google manda o e-mail e põe o ensaio na agenda de cada um.
// Os convidados não veem os e-mails uns dos outros (guestsCanSeeOtherGuests).
// Só o escopo de eventos é pedido — o app não lê o resto da agenda.

const AGENDA_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const AGENDA_API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
let tokenAgenda = null;   // { valor, expiraEm } — só em memória, como o do Drive
const agendaConectada = () => !!tokenAgenda && Date.now() < tokenAgenda.expiraEm;

/** Garante o acesso à agenda. Pode abrir o popup do Google: chame direto de um clique. */
export async function garantirAgenda() {
  if (!agendaConectada()) await conectarAgenda();
}

async function conectarAgenda() {
  const u = auth.currentUser;
  if (!u?.providerData.some(p => p.providerId === "google.com")) throw new Error("para avisar o time, entre no app com a conta Google.");
  const provider = new GoogleAuthProvider();
  provider.addScope(AGENDA_SCOPE);
  provider.setCustomParameters({ login_hint: u.email || "" });
  const res = await reauthenticateWithPopup(u, provider);
  const cred = GoogleAuthProvider.credentialFromResult(res);
  if (!cred?.accessToken) throw new Error("o Google não devolveu o acesso à agenda.");
  tokenAgenda = { valor: cred.accessToken, expiraEm: Date.now() + 55 * 60_000 };
}

/**
 * Cria o convite (ou, com `eventoId`, atualiza o existente — os convidados recebem
 * o aviso da mudança). Precisa ser chamado a partir de um clique: pode abrir o popup do Google.
 * `aviso` vem de lib/aviso.montarAviso; `convidados` é a lista de e-mails.
 */
export async function publicarAvisoNoCalendar({ aviso, convidados, fuso, eventoId }) {
  if (!agendaConectada()) await conectarAgenda();
  const corpo = {
    summary: aviso.titulo,
    location: aviso.local,
    description: aviso.texto,
    start: { dateTime: aviso.inicio, timeZone: fuso },
    end: { dateTime: aviso.fim, timeZone: fuso },
    attendees: convidados.map((email) => ({ email })),
    guestsCanSeeOtherGuests: false,
    guestsCanInviteOthers: false,
    reminders: { useDefault: true },
  };
  const url = new URL(eventoId ? `${AGENDA_API}/${encodeURIComponent(eventoId)}` : AGENDA_API);
  url.searchParams.set("sendUpdates", "all");
  const r = await fetch(url, {
    method: eventoId ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${tokenAgenda.valor}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) {
    let msg = "";
    try { msg = (await r.json()).error?.message || ""; } catch { /* sem JSON */ }
    if (r.status === 401) tokenAgenda = null;
    const e = new Error(msg || `o Google Calendar respondeu HTTP ${r.status}.`);
    e.status = r.status;
    throw e;
  }
  const ev = await r.json();
  return { eventoId: ev.id, link: ev.htmlLink || "" };
}

/** Mensagem legível para falhas ao publicar o aviso. */
export function explicarErroAviso(e) {
  if (e?.code === "auth/popup-blocked") return "o navegador bloqueou a janela do Google — libere popups para este site.";
  if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return "a janela do Google foi fechada antes de liberar o acesso à agenda.";
  if (e?.code === "auth/user-mismatch") return "escolha na janela do Google a mesma conta com que você entrou no app.";
  if (e?.status === 403 && /scope|insufficient/i.test(e.message)) return "o acesso à agenda não foi liberado — marque a caixa do Google Agenda na janela do Google.";
  if (e?.status === 403 && /not been used|disabled/i.test(e.message)) return "a Google Calendar API não está ativada no projeto (veja INSTALACAO.md).";
  if (e?.status === 404) return "o evento anterior não existe mais na sua agenda — quem publicou o aviso pode tê-lo apagado.";
  return e?.message || String(e);
}

// ──────────────────────── ANEXOS ────────────────────────
// Fotos, vídeos e logs ligados a um experimento (e, opcionalmente, a um item de
// checklist via itemId). O navegador envia o arquivo direto para o Google Drive,
// com o token Google de quem está enviando, nesta árvore:
//
//   Hydrone / DD-MM-AAAA / {nome do experimento} / Folha_de_Campo.pdf
//                                                / Fotos / …
//                                                / Logs / …
//
// Firebase Storage e Cloud Functions ficaram de fora porque exigem o plano Blaze.
// O doc do anexo só é criado depois que o Drive confirma o arquivo, então não
// existe anexo "pendente" no Firestore.

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
// Aceita o id ou o link inteiro da pasta: colar "…/folders/<id>?usp=sharing" é
// o engano mais comum, e qualquer sobra no id faz o Drive responder 404.
const idDaPasta = (v) => String(v).match(/folders\/([\w-]+)/)?.[1] || String(v).match(/[\w-]+/)?.[0] || "";
const PASTA_RAIZ = idDaPasta(import.meta.env.VITE_DRIVE_FOLDER_ID || "1d7cf-uRqeBp0wQSEmFe2HJtkRR1X3zuV");
const TIPO_PASTA = "application/vnd.google-apps.folder";
const SEM_PROGRESSO_MS = 60_000;

// Só em memória: o token dá acesso ao Drive inteiro de quem anexa, então não vai
// para localStorage. O Google o emite com validade de 1 h.
let tokenDrive = null;   // { valor, expiraEm }

/** Anexar exige login Google: é a conta Google que grava no Drive. */
export const podeUsarDrive = () => !!auth.currentUser?.providerData.some(p => p.providerId === "google.com");
export const driveConectado = () => !!tokenDrive && Date.now() < tokenDrive.expiraEm;

/** Pede ao Google o acesso ao Drive. Abre popup, então só pode ser chamado a partir de um clique. */
export async function conectarDrive() {
  const u = auth.currentUser;
  if (!podeUsarDrive()) throw new Error("para anexar, entre no app com a conta Google.");
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({ login_hint: u.email || "" });
  const res = await reauthenticateWithPopup(u, provider);
  const cred = GoogleAuthProvider.credentialFromResult(res);
  if (!cred?.accessToken) throw new Error("o Google não devolveu o acesso ao Drive.");
  // 55 min em vez de 60: não começar um upload com o token prestes a expirar.
  tokenDrive = { valor: cred.accessToken, expiraEm: Date.now() + 55 * 60_000 };
}

/** Mensagem legível para falhas de conexão ou de envio ao Drive. */
export function explicarErroDrive(e) {
  if (e?.code === "auth/popup-blocked") return "o navegador bloqueou a janela do Google — libere popups para este site.";
  if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return "a janela do Google foi fechada antes de liberar o acesso.";
  if (e?.code === "auth/user-mismatch") return "escolha na janela do Google a mesma conta com que você entrou no app.";
  if (e?.code === "permission-denied") return "o Firestore recusou o registro — as regras de firestore.rules foram publicadas? Se sim, confira se você é dono ou editor deste experimento.";
  if (e?.status === 401) return "o acesso ao Drive expirou — clique em Conectar ao Drive de novo.";
  if (e?.status === 403 && /scope|insufficient/i.test(e.message)) return "o acesso ao Drive não foi liberado — marque a caixa do Google Drive na janela do Google.";
  if (e?.status === 403 && /storageQuota|quota/i.test(e.message)) return "o Drive da sua conta está sem espaço.";
  if (e?.status === 404) return "a pasta Hydrone não foi encontrada — ela precisa estar compartilhada com a sua conta como editor.";
  return e?.message || String(e);
}

async function erroDaResposta(r) {
  let msg = "";
  try { msg = (await r.json()).error?.message || ""; } catch { /* corpo sem JSON */ }
  const e = new Error(msg || `o Drive respondeu HTTP ${r.status}.`);
  e.status = r.status;
  if (r.status === 401) tokenDrive = null;
  return e;
}

async function driveApi(caminho, { metodo = "GET", corpo, params = {} } = {}) {
  if (!driveConectado()) { const e = new Error("sem acesso ao Drive."); e.status = 401; throw e; }
  const url = new URL(DRIVE_API + caminho);
  for (const [k, v] of Object.entries({ supportsAllDrives: "true", ...params })) url.searchParams.set(k, v);
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${tokenDrive.valor}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!r.ok) throw await erroDaResposta(r);
  return r.status === 204 ? null : r.json();
}

const aspasQuery = (s) => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/**
 * Id da pasta `folderName` dentro de `parentFolderId`, criando-a só se ainda não
 * existir — enviar mais arquivos no mesmo dia reaproveita as pastas do dia.
 */
export async function findOrCreateFolder(folderName, parentFolderId) {
  const achou = await driveApi("/files", { params: {
    q: `name='${aspasQuery(folderName)}' and '${aspasQuery(parentFolderId)}' in parents and mimeType='${TIPO_PASTA}' and trashed=false`,
    fields: "files(id)", pageSize: "1", includeItemsFromAllDrives: "true",
  } });
  if (achou.files?.[0]?.id) return achou.files[0].id;
  const criada = await driveApi("/files", { metodo: "POST", corpo: { name: folderName, mimeType: TIPO_PASTA, parents: [parentFolderId] }, params: { fields: "id" } });
  return criada.id;
}

/** "2026-10-21" → "21-10-2026"; sem data válida, usa o dia de hoje. */
export function nomePastaData(dataIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataIso || "");
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

export const linkPastaDrive = (pastaId) => `https://drive.google.com/drive/folders/${pastaId}`;

/**
 * Pasta do experimento dentro da pasta do dia. É reconhecida pelo id do
 * experimento gravado nela (appProperties), não pelo nome: assim um experimento
 * renomeado continua na mesma pasta, e dois experimentos com o mesmo nome no
 * mesmo dia não misturam arquivos — o segundo ganha " (2)" no nome.
 */
async function pastaDoExperimento(dataId, nome, expId) {
  const daqui = `'${aspasQuery(dataId)}' in parents and mimeType='${TIPO_PASTA}' and trashed=false`;
  const [minha, irmas] = await Promise.all([
    driveApi("/files", { params: { q: `${daqui} and appProperties has { key='expId' and value='${aspasQuery(expId)}' }`, fields: "files(id,name)", pageSize: "1", includeItemsFromAllDrives: "true" } }),
    driveApi("/files", { params: { q: daqui, fields: "files(name)", pageSize: "1000", includeItemsFromAllDrives: "true" } }),
  ]);
  const usados = new Set((irmas.files || []).map(f => f.name));
  const achada = minha.files?.[0];
  if (achada) {
    if (achada.name !== nome && !usados.has(nome)) await driveApi(`/files/${achada.id}`, { metodo: "PATCH", corpo: { name: nome } });
    return achada.id;
  }
  let livre = nome;
  for (let n = 2; usados.has(livre); n++) livre = `${nome} (${n})`;
  const criada = await driveApi("/files", { metodo: "POST", corpo: { name: livre, mimeType: TIPO_PASTA, parents: [dataId], appProperties: { expId } }, params: { fields: "id" } });
  return criada.id;
}

/**
 * Pastas de destino de um envio: a do dia na raiz Hydrone, a do experimento
 * dentro dela e, na do experimento, Fotos e Logs. As duas subpastas são criadas
 * sempre, para todo experimento ter a mesma forma.
 * @returns {Promise<{dataId, experimentoId, fotosId, logsId, nomeData}>}
 */
export async function pastasDoEnvio(dataIso, nomeExperimento, expId) {
  const nomeData = nomePastaData(dataIso);
  const dataId = await findOrCreateFolder(nomeData, PASTA_RAIZ);
  const experimentoId = await pastaDoExperimento(dataId, nomeExperimento, expId);
  const [fotosId, logsId] = await Promise.all([findOrCreateFolder("Fotos", experimentoId), findOrCreateFolder("Logs", experimentoId)]);
  return { dataId, experimentoId, fotosId, logsId, nomeData };
}

function inferKind(file) {
  const n = (file.name || "").toLowerCase();
  if (file.type?.startsWith("image/")) return "photo";
  if (file.type?.startsWith("video/")) return "video";
  if (n.endsWith(".bin") || n.endsWith(".tlog") || n.endsWith(".log")) return "log";
  return "outro";
}

async function abrirSessaoDeUpload(metadados, tipo, tamanho) {
  const r = await fetch(`${DRIVE_UPLOAD}?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,webViewLink`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenDrive.valor}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": tipo,
      "X-Upload-Content-Length": String(tamanho),
    },
    body: JSON.stringify(metadados),
  });
  if (!r.ok) throw await erroDaResposta(r);
  const sessao = r.headers.get("Location");
  if (!sessao) throw new Error("o Drive não informou a URL da sessão de upload.");
  return sessao;
}

// XHR em vez de fetch: fetch não informa o progresso do envio.
function enviarComProgresso(sessao, file, tipo, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let vigia;
    const rearmar = () => {
      clearTimeout(vigia);
      vigia = setTimeout(() => { xhr.abort(); reject(new Error(`o envio parou por ${SEM_PROGRESSO_MS / 1000} s — confira a conexão.`)); }, SEM_PROGRESSO_MS);
    };
    xhr.open("PUT", sessao);
    xhr.setRequestHeader("Content-Type", tipo);
    xhr.upload.onprogress = (ev) => { rearmar(); if (ev.lengthComputable) onProgress?.(Math.round((ev.loaded / ev.total) * 100)); };
    xhr.onload = () => {
      clearTimeout(vigia);
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText)); } catch { reject(new Error("resposta inesperada do Drive.")); }
      } else {
        let msg = "";
        try { msg = JSON.parse(xhr.responseText).error?.message || ""; } catch { /* corpo sem JSON */ }
        const e = new Error(msg || `o Drive respondeu HTTP ${xhr.status}.`);
        e.status = xhr.status;
        reject(e);
      }
    };
    xhr.onerror = () => { clearTimeout(vigia); reject(new Error("a conexão caiu durante o envio.")); };
    rearmar();
    xhr.send(file);
  });
}

/**
 * Libera edição para qualquer pessoa com o link na pasta do experimento. Numa
 * pasta de conta pessoal não existe "todos da organização": é o jeito de todos
 * os membros abrirem e editarem sem compartilhar pessoa a pessoa. O PDF, Fotos,
 * Logs e tudo o que estiver dentro herdam a permissão. Repetir é inofensivo.
 */
export async function liberarEdicaoComLink(pastaId) {
  await driveApi(`/files/${pastaId}/permissions`, {
    metodo: "POST",
    corpo: { role: "writer", type: "anyone", allowFileDiscovery: false },
    params: { fields: "id" },
  });
}

/** Fotos e vídeos vão para "fotos"; qualquer outro arquivo é log. */
export const grupoDoAnexo = (att) => att.grupo || (att.kind === "photo" || att.kind === "video" ? "fotos" : "logs");

/**
 * Envia o arquivo para `pastaId` no Drive e registra o anexo no Firestore.
 * Exige conectarDrive() antes.
 * @param {string} expId
 * @param {File} file
 * @param {{pastaId: string, grupo: "fotos"|"logs", itemId?: string|null, onProgress?: (pct:number)=>void}} opts
 */
export async function uploadAttachment(expId, file, { pastaId, grupo, itemId = null, onProgress } = {}) {
  const u = auth.currentUser;
  if (!u) throw new Error("não autenticado.");
  const kind = inferKind(file);
  const tipo = file.type || "application/octet-stream";

  const sessao = await abrirSessaoDeUpload({
    name: file.name || "arquivo",
    parents: [pastaId],
    appProperties: { expId, itemId: itemId || "", uid: u.uid },
  }, tipo, file.size);
  const criado = await enviarComProgresso(sessao, file, tipo, onProgress);
  const drive = { status: "ok", fileId: criado.id, name: criado.name, mimeType: criado.mimeType, webViewLink: criado.webViewLink };

  try {
    const refd = await addDoc(collection(db, "experiments", expId, "attachments"), {
      type: file.type?.startsWith("image/") ? "photo" : "file",
      kind, grupo, itemId,
      fileName: file.name || "arquivo",
      contentType: tipo,
      size: file.size || 0,
      uploadedBy: u.uid,
      drive,
      createdAt: serverTimestamp(),
    });
    // Cópia no doc do experimento: lista de anexos legível sem abrir a subcoleção.
    await updateDoc(doc(db, "experiments", expId), {
      driveAttachments: arrayUnion({ fileId: drive.fileId, name: drive.name, mimeType: drive.mimeType, webViewLink: drive.webViewLink }),
    }).catch(() => { /* a subcoleção já tem o registro */ });
    return { id: refd.id, kind, fileName: file.name, drive };
  } catch (e) {
    // Sem o registro no app o arquivo ficaria órfão no Drive.
    await driveApi(`/files/${drive.fileId}`, { metodo: "PATCH", corpo: { trashed: true } }).catch(() => {});
    throw e;
  }
}

export async function listAttachments(expId) {
  const qs = await getDocs(query(
    collection(db, "experiments", expId, "attachments"), orderBy("createdAt", "asc")));
  return qs.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function watchAttachments(expId, callback) {
  return onSnapshot(query(
    collection(db, "experiments", expId, "attachments"), orderBy("createdAt", "asc")),
    (qs) => callback(qs.docs.map((d) => ({ id: d.id, ...d.data() }))));
}

/**
 * Remove o anexo do app e manda o arquivo para a lixeira do Drive (recuperável).
 * Devolve um aviso quando o arquivo não pôde ir para a lixeira — por exemplo,
 * sem conexão ao Drive ou por ser de outra pessoa (no Drive pessoal, só o dono
 * do arquivo pode mandá-lo para a lixeira).
 */
export async function deleteAttachment(expId, att) {
  let aviso = null;
  const d = att.drive;
  if (d?.fileId) {
    try { await driveApi(`/files/${d.fileId}`, { metodo: "PATCH", corpo: { trashed: true } }); }
    catch (e) { aviso = `o arquivo continua no Drive (${explicarErroDrive(e)})`; }
    await updateDoc(doc(db, "experiments", expId), {
      driveAttachments: arrayRemove({ fileId: d.fileId, name: d.name, mimeType: d.mimeType, webViewLink: d.webViewLink }),
    }).catch(() => {});
  }
  await deleteDoc(doc(db, "experiments", expId, "attachments", att.id));
  return aviso;
}

// ──────────────────────── FOLHA DE CAMPO EM PDF ────────────────────────

/**
 * Grava a folha de campo em PDF em `pastaId` (a pasta do experimento). Na primeira vez
 * cria o arquivo; nas seguintes substitui o conteúdo do MESMO arquivo, então o
 * link não muda e as versões anteriores ficam no histórico de versões do Drive.
 * Exige conectarDrive() antes.
 * @returns {Promise<{fileId, webViewLink, pastaId, nome}>}
 */
export async function salvarFolhaNoDrive(expId, pdf, nomeArquivo, pastaId) {
  const exp = (await getDoc(doc(db, "experiments", expId))).data() || {};
  const anterior = exp.folhaPdf;

  let arquivo = null;
  if (anterior?.fileId) {
    try {
      const params = new URLSearchParams({ uploadType: "media", supportsAllDrives: "true", fields: "id,webViewLink,trashed" });
      // A data ou a pasta mudaram desde o último envio: o PDF muda de pasta junto.
      if (anterior.pastaId && anterior.pastaId !== pastaId) {
        params.set("addParents", pastaId);
        params.set("removeParents", anterior.pastaId);
      }
      const r = await fetch(`${DRIVE_UPLOAD}/${anterior.fileId}?${params}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenDrive.valor}`, "Content-Type": "application/pdf" },
        body: pdf,
      });
      if (!r.ok) throw await erroDaResposta(r);
      arquivo = await r.json();
      // Alguém mandou o PDF para a lixeira no Drive: recomeça com um arquivo novo em vez de ressuscitá-lo.
      if (arquivo.trashed) arquivo = null;
      else if (anterior.nome !== nomeArquivo) await driveApi(`/files/${arquivo.id}`, { metodo: "PATCH", corpo: { name: nomeArquivo } });
    } catch (e) {
      // 404: apagado de vez no Drive. Qualquer outro erro é real e sobe.
      if (e.status !== 404) throw e;
      arquivo = null;
    }
  }
  if (!arquivo) {
    const sessao = await abrirSessaoDeUpload({
      name: nomeArquivo,
      parents: [pastaId],
      appProperties: { expId, folhaDeCampo: "1" },
    }, "application/pdf", pdf.size);
    arquivo = await enviarComProgresso(sessao, pdf, "application/pdf");
  }

  const folhaPdf = { fileId: arquivo.id, webViewLink: arquivo.webViewLink, pastaId, nome: nomeArquivo };
  await updateDoc(doc(db, "experiments", expId), { folhaPdf: { ...folhaPdf, atualizadoEm: serverTimestamp() } });
  return folhaPdf;
}
