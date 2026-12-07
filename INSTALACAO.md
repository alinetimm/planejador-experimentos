# Planejador de Experimentos — Teste de Vácuo, Firestore e anexos no Drive

Tudo roda no plano **Spark** (gratuito) do Firebase: Auth e Firestore. Não há Firebase
Storage nem Cloud Functions — os dois exigem o plano Blaze.

## 1. Como os anexos chegam ao Drive

```
navegador ── token Google de quem anexa ──► Google Drive
                                              Hydrone / {data do ensaio} / {tipo de experimento}
    │
    └─ depois que o Drive confirma ──► Firestore: experiments/{id}/attachments/{id}
                                         drive = { fileId, name, mimeType, webViewLink }
```

- O arquivo vai **direto do navegador para o Drive**, por upload resumível com barra de
  progresso. Vídeo grande não passa por servidor nenhum.
- Quem grava é a **conta Google de quem está anexando**: o arquivo pertence a essa pessoa e
  ocupa a cota dela no Drive.
- O doc do anexo só é criado quando o Drive devolve o `fileId`. Se o envio falhar, não sobra
  registro pela metade.
- As pastas `{data}/{tipo}` são criadas na primeira vez e o id fica em `drive_folders/` no
  Firestore, para dois uploads simultâneos não criarem pastas homônimas.
- Remover um anexo no app manda o arquivo para a **lixeira** do Drive (recuperável). Na pasta
  de uma conta pessoal, só o dono do arquivo pode mandá-lo para a lixeira; quando outra pessoa
  remove, o registro sai do app e o app avisa que o arquivo continua no Drive.

### O que quem usa precisa saber

- **Anexar exige ter entrado com Google.** Quem entra por link de e-mail usa o resto do app
  normalmente, mas vê um aviso no lugar do botão de anexar.
- Na seção **Fotos e vídeos**, o botão começa como **Conectar ao Drive**: abre a janela do
  Google pedindo acesso ao Drive. Depois vira **Anexar**. O acesso vale 1 hora e fica só na
  memória da aba; ao recarregar a página ou depois de 1 hora, é preciso conectar de novo.
- Na primeira vez aparece **"O Google não verificou este app"** → *Avançado › Acessar*. Na
  tela seguinte, **marque a caixa do Google Drive**, senão o envio falha por falta de permissão.
- **Não feche a aba** enquanto um vídeo estiver subindo: o envio é feito pela própria aba.

## 2. Configuração (uma vez, tudo gratuito)

1. **Ativar a Google Drive API** no projeto — GCP Console › APIs e serviços › Biblioteca ›
   *Google Drive API* › Ativar. Ou:
   ```bash
   gcloud services enable drive.googleapis.com --project hydrone-6ca76
   ```
2. **Tela de consentimento** (GCP Console › APIs e serviços › Tela de permissão OAuth ›
   Público-alvo): já existe, criada pelo Firebase para o login Google. Se o status for
   **"Em produção"**, nada a fazer. Se for **"Teste"**, só as contas listadas em *Usuários de
   teste* conseguem liberar o Drive — adicione a equipe ou clique em *Publicar app*. O app não
   precisa passar por verificação; o limite sem verificação é de 100 pessoas.
3. **Compartilhar a pasta Hydrone** (`1d7cf-uRqeBp0wQSEmFe2HJtkRR1X3zuV`) com cada pessoa que
   vai anexar, como **Editor**.
4. **Publicar as regras do Firestore** (gratuito no Spark):
   ```bash
   npm install -g firebase-tools && firebase login
   firebase deploy --only firestore:rules
   ```
   Ou cole o conteúdo de `firestore.rules` em Firebase Console › Firestore › Regras.

Para usar outra pasta raiz, defina `VITE_DRIVE_FOLDER_ID` nas variáveis de ambiente da Vercel
(ou num `.env` local) e faça um novo deploy. O id é o trecho depois de `/folders/` na URL.

## 2b. Aviso ao time (ensaio planejado)

Antes do ensaio, a etapa **Sobre** tem a seção **Avisar o time**. Ela manda a todos da lista
de membros onde, quando e o que vai ser feito, para quem quiser ir assistir. O aviso sai como
**convite do Google Agenda**, criado na agenda de quem publica: o Google manda o e-mail e o
ensaio aparece na agenda de cada pessoa. Os convidados não veem os e-mails uns dos outros.
Sem servidor e sem custo (plano Spark).

- Exige: nome, o que vai ser feito, local, data e hora de início. Duração e "para quem for
  acompanhar" são opcionais e vão no texto.
- Se local, data, hora ou descrição mudarem depois do envio, a seção oferece **enviar
  atualização** (o Google avisa os convidados da mudança). Só quem publicou pode atualizar,
  porque o evento está na agenda dessa pessoa.
- Na primeira vez, a janela do Google pede acesso à agenda (escopo `calendar.events`, só
  eventos): **marque a caixa do Google Agenda**.

Configuração, uma vez:

1. **Ativar a Google Calendar API** no projeto:
   ```bash
   gcloud services enable calendar-json.googleapis.com --project hydrone-6ca76
   ```
2. **Dar a você o papel de gestor**: Firebase Console › Firestore › `profiles` › seu documento
   › campo `role` = `admin`. (Alternativa: custom claim `admin`, que também vale.) Saia e
   entre de novo no app.
3. **Cadastrar a lista de membros**: menu › **Membros do projeto** › colar a lista como sai
   do Gmail (`Nome <email>, email, …`) › Adicionar à lista. Ela fica em `membros/` no
   Firestore, **não no código** (o repositório é público).
4. **Publicar as regras** (`firebase deploy --only firestore:rules`): a lista só é lida por
   quem está nela ou é gestor. Quem publica o aviso precisa estar na lista.

## 2c. Biblioteca do time, modo offline e análise

- **Biblioteca compartilhada.** Os blocos e itens do checklist vêm do código (padrão) mais
  as edições do time em `biblioteca/` no Firestore. Membros e gestores editam (em
  *Editar biblioteca*), e a mudança aparece para todos; só gestores usam *Restaurar padrão*.
  Quem tinha itens personalizados no navegador vê um aviso para enviá-los ao time.
  Cada experimento salvo guarda uma cópia dos itens marcados (`bundle.itensSnapshot`):
  se o item for editado ou apagado da biblioteca depois, o experimento continua íntegro.
- **Offline.** O app é um PWA (instalável, abre sem internet) e o Firestore usa cache local
  persistente. Sem conexão dá para preencher e salvar: fica no aparelho e sobe sozinho quando
  a internet voltar. Convite e envio ao Drive precisam de conexão.
- **Equipes.** Autonomia (SIL, HIL, Autonomia em campo) e Inspeção e monitoramento
  (Calibração de sensores, Missão de inspeção) têm checklists próprios, em
  `src/lib/requisitosAutonomiaInspecao.js`, com as normas de referência no cabeçalho.
- **Analisar dados** (menu) tem três abas: *Painel do time* (ensaios por mês, itens que mais
  falham, teste de vácuo, próximos ensaios — lido dos experimentos salvos), *Curvas da
  bancada* (até 3 CSVs: empuxo, potência, eficiência e RPM × throttle, com ajuste de 2º grau)
  e *Comparar grupos* (ANOVA / Kruskal–Wallis / qui-quadrado, como antes).

Depois de atualizar o código, publique as regras de novo (incluem `biblioteca/`):
```bash
npx firebase-tools deploy --only firestore:rules --project hydrone-6ca76
```

## 2d. Permissões e colaboração

- **Quem vê:** só quem está em *Membros do projeto* ou é gestor. Outra conta Google vê a
  tela "Acesso só para membros". (Antes, qualquer conta Google lia tudo.)
- **Quem edita um experimento:** o dono, um gestor, ou um **editor**. O dono (ou gestor) dá
  edição na etapa *Finalizar › Compartilhar*, escolhendo qualquer membro pelo nome ou e-mail,
  mesmo quem nunca entrou no app; vale a partir do primeiro login daquela pessoa
  (`editoresEmail`). Editor salva conteúdo, mas não muda o dono nem os editores.
- **Gestor** = custom claim `admin` ou `role: "admin"` no perfil. Vale para tudo: lista de
  membros, restaurar a biblioteca e editar/excluir qualquer experimento.
- **Link direto:** *Copiar link* (barra do experimento, Compartilhar ou lista do time) gera
  `…/?exp=<id>`; quem é membro abre direto naquele experimento.
- **Comentários** (`experiments/{id}/comentarios`): qualquer membro comenta; apagam o autor,
  o dono ou um gestor.
- **Histórico** (`experiments/{id}/historico`): cada salvamento registra quem, quando e o
  que mudou; também convites e mudanças de editores. Só acrescenta, ninguém reescreve.

## 3. Schema

### `experiments/{id}`

```js
{
  ownerId, ownerName, editors: [uid],
  title, modo: "veiculo", kind, responsavel, data: "2026-10-20", resumoModo,

  bundleJson: "...",            // estado completo do app, com bundle.testeVacuo

  // desnormalizado: números de verdade, legível sem abrir o bundle
  testeVacuo: {
    realizado: true,
    pressaoInicial: 250,        // mmHg (magnitude de vácuo)
    pressaoFinal: 238,          // mmHg após tempoDecorridoMinutos
    quedaPressao: 12,           // = inicial - final, calculado
    unidade: "mmHg",
    tempoDecorridoMinutos: 10,
    limiteQueda: 10,
    vazamentoDetectado: true,
    statusEstanqueidade: "reprovado",   // pendente | aprovado | reprovado | suspeito
    observacoes, responsavel,
  },
  statusEstanqueidade: "reprovado",     // espelhado no topo p/ a lista do time

  driveAttachments: [ { fileId, name, mimeType, webViewLink } ],
  createdAt, updatedAt,
}
```

Campos do aviso e das equipes no mesmo doc:

```js
{
  equipe: "prototipacao",        // prototipacao | autonomia | inspecao
  horaInicio: "14:00", local: "Tanque NAUTEC",
  aviso: {                       // só existe depois do primeiro envio
    eventoId, link,              // evento na agenda de quem publicou
    convidados: 31, publicadoPor, publicadoPorUid,
    assinatura,                  // o que foi comunicado; se mudar, oferece atualização
    data, horaInicio, enviadoEm,
  },
}
```

### `membros/{email em minúsculas}`

```js
{ email, nome, adicionadoEm }
```

### `experiments/{id}/attachments/{id}`

```js
{
  type, kind: "photo"|"video"|"log"|"outro", itemId,
  fileName, contentType, size,
  uploadedBy,
  drive: { status: "ok", fileId, name, mimeType, webViewLink },
  createdAt,
}
```

Registros de antes da troca para o Drive direto, sem `drive.webViewLink`, aparecem como
"envio não concluído" e podem ser removidos.

### `drive_folders/{pastaPai}:{nome}`

```js
{ folderId, nome, parentId, createdAt }   // criado uma vez, nunca alterado
```

### Renomeação "Experimento de campo"

Em `CATEGORIAS` (`src/lib/requisitos.js`) só o rótulo mudou; o id `"veiculo"` continua o
mesmo, porque é ele que está gravado em `bundle.categoria` e no campo `modo` dos documentos
já salvos. A UI lê o rótulo por `categoriaMeta(id).label`, então experimentos antigos exibem
o nome novo sem migração. O rótulo também nomeia a subpasta de tipo no Drive.

### Convenção de sinal do vácuo

As pressões são lidas como **magnitude de vácuo** (quanto abaixo da atmosfera), que é como o
vacuômetro é lido na bancada. Por isso `quedaPressao = pressaoInicial − pressaoFinal` e
`ΔP > 0` significa perda de vácuo, isto é, ar entrando. `ΔP < 0` não é esperado em sistema
isolado e vira status `suspeito` em vez de ser lido como aprovação — se a sua instrumentação
registrar pressão absoluta, inverta a subtração em `lib/vacuo.js`.

O cronômetro de 10 min deriva de um timestamp gravado no estado (`cronometroIniciadoEm`),
então continua correto se a pessoa trocar de tela ou recarregar o app. Reprovado pinta o
card, entra na folha de campo e vira etiqueta na lista do time, mas não bloqueia o fluxo.
