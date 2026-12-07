// Checklists das equipes Autonomia e Inspeção e monitoramento.
//
// Os itens seguem os princípios destas normas e guias (o texto integral delas é
// pago; aqui não se citam cláusulas):
//   Autonomia — ISO/IEC/IEEE 29119 (processo e documentação de teste de software),
//     IEEE 1012 (verificação e validação), ASTM F3201 (confiabilidade de software em
//     UAS), ASTM F3269 (limitar com segurança o comportamento de funções complexas
//     por run-time assurance: monitor + função de recuperação), DNV-CG-0264
//     (embarcações autônomas e remotamente operadas; teste baseado em simulação).
//   Inspeção — IMCA S 021 (gestão, calibração e verificação de sensores de
//     levantamento), IHO S-44 (levantamentos hidrográficos), ISO 5667 (amostragem
//     de qualidade da água), ASPRS (exatidão posicional de dados geoespaciais) e
//     práticas de GSD/sobreposição em inspeção com drones.
//
// Formato dos itens: ver o cabeçalho de requisitos.js.

// it(id, título, explicação simples, o que gera, por que importa, resposta, escopo, unidade, opções)
const it = (id, titulo, simples, gera, porque, resposta, escopo, unidade = "", opcoes) => ({
  id, titulo, simples, gera, porque, escopo, unidade, resposta,
  captura: ["valor", "texto", "hora", "data"].includes(resposta) ? "valor" : "status",
  ...(opcoes ? { opcoes } : {}),
});
const repete = (item, modo = true) => ({ ...item, repetir: modo });

const F_AUT = "Autonomia · ISO/IEC/IEEE 29119, ASTM F3201/F3269";
const F_INSP = "Inspeção · IMCA S 021, IHO S-44, ISO 5667, ASPRS";

// Blocos comuns às três categorias de Autonomia, com ids próprios por categoria
// (cada bloco pertence a uma categoria só).
function planoDeTeste(cat, sufixo) {
  return {
    id: `${cat}_plano`, titulo: "Plano de teste", categoria: cat, fonte: F_AUT,
    resumo: "O que está sendo testado, em qual versão, e o que conta como passar — decidido antes de rodar.",
    itens: [
      it(`${sufixo}-P1`, "Versão exata do software (commit/tag)",
        "Anote o commit ou a tag do código que vai ser testado. Sem isso, um resultado bom ou ruim não pode ser ligado a uma versão.",
        "Identificador único da versão testada (hash do commit, tag ou número de build).",
        "Teste só tem valor se for rastreável à versão: corrigir um bug e repetir o teste exige saber o que mudou.",
        "texto", "sessao"),
      it(`${sufixo}-P2`, "Funcionalidade sob teste e requisito ligado a ela",
        "Diga qual comportamento autônomo está sendo testado (ex.: seguir waypoints, evitar obstáculo, pousar na água) e qual requisito ele precisa cumprir.",
        "Ligação entre o caso de teste e o requisito que ele verifica (rastreabilidade).",
        "Sem rastreabilidade, é impossível dizer quais requisitos já foram verificados e quais ainda não.",
        "texto", "sessao"),
      it(`${sufixo}-P3`, "Critério de aprovação definido antes de rodar",
        "Escreva o que conta como passar (ex.: erro de trajetória menor que 0,5 m em 9 de 10 execuções). Decidir depois de ver o resultado abre espaço para ajustar o critério ao dado.",
        "Critério objetivo e mensurável de aprovação/reprovação, registrado antes da execução.",
        "É o que transforma uma demonstração num teste: o resultado pode reprovar o software.",
        "texto", "sessao"),
      it(`${sufixo}-P4`, "Casos de teste: nominal, limite e falha",
        "Além do caso que deve dar certo, planeje casos no limite (vento forte, bateria baixa, alvo longe) e casos de falha (sensor perdido, link caindo).",
        "Lista de casos cobrindo operação nominal, condições de contorno e injeção de falhas.",
        "Software autônomo costuma falhar fora do caso nominal; é ali que o teste precisa olhar.",
        "verificacao", "sessao"),
      it(`${sufixo}-P5`, "Número de repetições por caso",
        "Quantas vezes cada caso vai ser repetido. Comportamento autônomo varia de uma execução para outra; uma só não mostra se o resultado é estável.",
        "Número planejado de execuções por caso de teste.",
        "Permite estimar taxa de sucesso e variabilidade, em vez de concluir a partir de um único acerto.",
        "valor", "sessao", "execuções"),
    ],
  };
}

function seguranca(cat, sufixo, extras = []) {
  return {
    id: `${cat}_seguranca`, titulo: "Monitor de segurança e falhas", categoria: cat, fonte: F_AUT,
    resumo: "O que impede o comportamento autônomo de sair do envelope seguro, e se isso foi testado.",
    itens: [
      it(`${sufixo}-S1`, "Monitor de segurança ativo (run-time assurance)",
        "Confirme que há um monitor independente vigiando a autonomia — limites de atitude, velocidade, área — e que ele tira o controle da autonomia se ela sair do envelope.",
        "Confirmação de que o monitor e a função de recuperação estão habilitados nesta versão.",
        "A ideia central da ASTM F3269: não precisa provar que a função complexa nunca erra, se um monitor simples garante a recuperação quando ela errar.",
        "verificacao", "sessao"),
      it(`${sufixo}-S2`, "Cerca geográfica (geofence) e limites configurados",
        "Confira se a área permitida, a altitude ou a profundidade máxima estão carregadas e correspondem ao local do ensaio.",
        "Verificação dos limites de operação carregados no veículo/simulador.",
        "Uma cerca de outro local ou desatualizada não protege nada.",
        "verificacao", "sessao"),
      it(`${sufixo}-S3`, "Resposta à perda de link testada",
        "Simule a perda do rádio/telemetria e confira se o veículo faz o que deveria (voltar, pairar, emergir).",
        "Resultado do teste de failsafe de perda de comunicação.",
        "É a falha mais comum em campo; a reação precisa ser conhecida antes, não descoberta durante.",
        "verificacao", "sessao"),
      it(`${sufixo}-S4`, "Resposta a sensor perdido ou inválido testada",
        "Desligue ou corrompa um sensor (GPS, profundidade, câmera) e veja se a autonomia percebe e reage, em vez de seguir com dado ruim.",
        "Resultado do teste de injeção de falha de sensor.",
        "Autonomia que confia cegamente em sensor ruim é a causa típica de acidente em sistemas autônomos.",
        "verificacao", "sessao"),
      it(`${sufixo}-S5`, "Bateria baixa: comportamento de retorno testado",
        "Confira o que acontece quando a bateria cruza o limite configurado: a missão é abortada e o veículo volta?",
        "Resultado do teste de failsafe de bateria.",
        "Garante margem de energia para recuperar o veículo.",
        "verificacao", "sessao"),
      ...extras,
    ],
  };
}

function metricas(cat, sufixo, extras = []) {
  return {
    id: `${cat}_metricas`, titulo: "Métricas por execução (planilha)", categoria: cat, fonte: F_AUT,
    resumo: "Cada linha da planilha é uma execução de um caso de teste.",
    itens: [
      it(`${sufixo}-M1`, "caso_id", "Qual caso de teste foi executado nesta linha.", "Identificador do caso de teste.", "Liga cada resultado ao caso planejado.", "texto", "ensaio"),
      repete(it(`${sufixo}-M2`, "versao", "Commit/tag rodando nesta execução (copiado da linha anterior).", "Versão do software por execução.", "Se a versão mudar no meio da sessão, os resultados não podem ser misturados.", "texto", "ensaio")),
      it(`${sufixo}-M3`, "resultado", "A execução passou ou falhou segundo o critério do plano?", "Aprovação/reprovação por execução.", "É a base da taxa de sucesso do caso.", "verificacao", "ensaio"),
      it(`${sufixo}-M4`, "erro_rms_trajetoria", "Erro médio (RMS) entre a trajetória planejada e a executada.", "Erro RMS de trajetória (m).", "Métrica principal de precisão de navegação/controle.", "valor", "ensaio", "m"),
      it(`${sufixo}-M5`, "tempo_missao", "Quanto tempo a missão levou do início ao fim.", "Duração da execução (s).", "Mostra eficiência e ajuda a detectar travamentos ou replanejamentos excessivos.", "valor", "ensaio", "s"),
      it(`${sufixo}-M6`, "intervencoes", "Quantas vezes o monitor de segurança ou o operador precisaram assumir o controle.", "Número de intervenções por execução.", "Intervenção é sinal de que a autonomia saiu do envelope — o número precisa cair entre versões.", "valor", "ensaio", "n"),
      ...extras,
      it(`${sufixo}-M9`, "log", "Nome do arquivo de log (rosbag, ULog, .bin) desta execução.", "Referência ao log bruto.", "Sem o log, uma falha não pode ser investigada depois.", "texto", "ensaio"),
      it(`${sufixo}-M10`, "observacoes", "Algo fora do comum nesta execução.", "Texto livre por execução.", "Anomalias só ficam registradas se houver lugar para elas.", "texto", "ensaio"),
    ],
  };
}

export const BLOCOS_AUTONOMIA_INSPECAO = [
  // ───────────── AUTONOMIA · SIL (simulação) ─────────────
  planoDeTeste("sil", "SIL"),
  {
    id: "sil_ambiente", titulo: "Ambiente de simulação", categoria: "sil", fonte: F_AUT,
    resumo: "O mundo simulado precisa ser descrito para o teste poder ser repetido.",
    itens: [
      it("SIL-A1", "Simulador e versão", "Qual simulador (Gazebo, Stonefish, AirSim…) e qual versão. Versões diferentes têm física diferente.", "Nome e versão do simulador.", "Resultado de simulação só é comparável no mesmo simulador e versão.", "texto", "sessao"),
      it("SIL-A2", "Modelo do veículo usado", "Qual modelo do Hydrone (arquivo URDF/SDF, parâmetros de massa, empuxo, arrasto) está no simulador.", "Identificação e versão do modelo dinâmico.", "Um modelo desatualizado testa outro veículo, não o real.", "texto", "sessao"),
      it("SIL-A3", "Modelo validado contra dados reais", "O modelo já foi comparado com dados de bancada ou de campo? Se não, o teste vale como teste de lógica, não de desempenho.", "Status de validação do modelo (referência ao ensaio de validação).", "Simulação só antecipa o desempenho real se o modelo for validado (é o foco da DNV em teste por simulação).", "sim_nao", "sessao"),
      it("SIL-A4", "Cenário e perturbações", "Descreva o cenário: obstáculos, vento, corrente, ondas, ruído dos sensores.", "Descrição do cenário e das perturbações ativas.", "Cenário sem perturbação superestima o desempenho.", "texto", "sessao"),
      it("SIL-A5", "Semente aleatória fixada", "Anote a semente (seed) do gerador aleatório, para conseguir repetir exatamente a mesma execução.", "Valor da semente usada.", "Sem a semente, uma falha intermitente não pode ser reproduzida.", "texto", "sessao"),
      it("SIL-A6", "Tempo real ou acelerado", "A simulação rodou em tempo real? Acelerar esconde problemas de latência e de processamento.", "Fator de tempo real da simulação.", "Algoritmos que funcionam acelerados podem não fechar o laço no tempo real.", "valor", "sessao", "×"),
    ],
  },
  seguranca("sil", "SIL"),
  metricas("sil", "SIL"),

  // ───────────── AUTONOMIA · HIL (hardware no laço) ─────────────
  planoDeTeste("hil", "HIL"),
  {
    id: "hil_bancada", titulo: "Montagem do hardware no laço", categoria: "hil", fonte: F_AUT,
    resumo: "A controladora real roda o software real, falando com o simulador no lugar do mundo físico.",
    itens: [
      it("HIL-B1", "Controladora e firmware identificados", "Qual placa (modelo e número de série) e qual firmware estão no laço.", "Identificação de hardware e firmware.", "Bugs de HIL costumam depender da placa ou do firmware específicos.", "texto", "sessao"),
      it("HIL-B2", "Motores/hélices desconectados ou travados", "Antes de energizar, garanta que nenhum propulsor pode girar: em HIL os comandos são reais.", "Confirmação de propulsores desabilitados.", "A controladora real manda comando real — sem isso, um teste de bancada vira acidente.", "verificacao", "sessao"),
      it("HIL-B3", "Comunicação controladora ↔ simulador", "Confirme que a ponte (MAVLink, serial, ROS 2) está trocando mensagens nos dois sentidos.", "Teste de comunicação bidirecional.", "Sem a ponte, a controladora voa no escuro e o teste não mede nada.", "sim_nao", "sessao"),
      it("HIL-B4", "Frequência real do laço de controle", "Meça a frequência com que o laço de controle roda na placa (não a configurada, a medida).", "Frequência efetiva do laço (Hz).", "Se a placa não aguenta a frequência, o controle degrada — algo que o SIL não mostra.", "valor", "sessao", "Hz"),
      it("HIL-B5", "Latência fim a fim", "Meça o tempo entre o sensor simulado mudar e o comando da controladora responder.", "Latência sensor→atuador (ms).", "Latência é a principal diferença entre SIL e o veículo real.", "valor", "sessao", "ms"),
      it("HIL-B6", "Uso de CPU e memória do computador de bordo", "Anote o pico de CPU e memória durante a missão.", "Picos de uso de recursos.", "Recurso esgotado causa travamentos intermitentes difíceis de achar em campo.", "valor", "sessao", "%"),
    ],
  },
  seguranca("hil", "HIL"),
  metricas("hil", "HIL", [
    it("HIL-M7", "latencia_max", "Maior latência observada nesta execução.", "Latência máxima por execução (ms).", "Picos, não a média, é que derrubam o controle.", "valor", "ensaio", "ms"),
  ]),

  // ───────────── AUTONOMIA · campo ─────────────
  planoDeTeste("aut_campo", "AC"),
  {
    id: "aut_campo_prereq", titulo: "Pré-requisitos para ir a campo", categoria: "aut_campo", fonte: F_AUT,
    resumo: "Autonomia só vai para a água/ar real depois de passar em simulação e em bancada, na mesma versão.",
    itens: [
      it("AC-R1", "Mesma versão aprovada em SIL", "A versão que vai a campo passou nos testes de simulação? Informe o experimento de SIL de referência.", "Referência ao ensaio SIL aprovado nesta versão.", "Campo é caro e arriscado: é para confirmar, não para descobrir bug de lógica.", "sim_nao", "sessao"),
      it("AC-R2", "Mesma versão aprovada em HIL", "E passou com a controladora real no laço?", "Referência ao ensaio HIL aprovado nesta versão.", "Problemas de tempo real e de hardware aparecem no HIL, longe da água.", "sim_nao", "sessao"),
      it("AC-R3", "Piloto de segurança com controle manual", "Uma pessoa com o rádio na mão, pronta para tirar o veículo do modo autônomo a qualquer momento.", "Confirmação do operador de segurança e do canal de override testado.", "É a última barreira se o monitor de segurança falhar.", "verificacao", "sessao"),
      it("AC-R4", "Troca de modo autônomo ↔ manual testada em solo", "Antes de começar, teste a troca de modo no chão/na margem.", "Teste do chaveamento de modo.", "Descobrir que o override não funciona só durante uma emergência é o pior cenário.", "verificacao", "sessao"),
      it("AC-R5", "Área do ensaio livre e delimitada", "Confirme que não há pessoas, barcos ou obstáculos não previstos na área da missão.", "Verificação da área de operação.", "A autonomia foi testada contra o cenário planejado, não contra um barco passando.", "verificacao", "sessao"),
    ],
  },
  seguranca("aut_campo", "AC"),
  {
    id: "aut_campo_ambiente", titulo: "Condições do ambiente", categoria: "aut_campo", fonte: F_AUT,
    resumo: "O ambiente real é a perturbação que a simulação tentou imitar.",
    itens: [
      it("AC-E1", "Velocidade do vento", "Meça o vento no início da sessão.", "Velocidade do vento (m/s).", "Permite comparar com as perturbações usadas no SIL.", "valor", "sessao", "m/s"),
      it("AC-E2", "Estado do mar / corrente", "Descreva ondas e correnteza (escala WMO, se possível).", "Estado do mar e corrente.", "Idem: é o que separa o campo do cenário simulado.", "texto", "sessao"),
      it("AC-E3", "Qualidade do GNSS", "Número de satélites e HDOP no início.", "Qualidade do posicionamento.", "Autonomia de navegação depende diretamente dele.", "valor", "sessao", "sats"),
    ],
  },
  metricas("aut_campo", "AC", [
    it("AC-M7", "modo_final", "Como a execução terminou: missão completa, abortada pela autonomia, failsafe ou intervenção manual.", "Modo de término.", "Separa sucesso de 'deu certo porque alguém assumiu'.", "opcoes", "ensaio", "", ["Completa", "Abortada (autonomia)", "Failsafe", "Intervenção manual"]),
    it("AC-M8", "hora_inicio", "Hora em que a execução começou (para achar o trecho no log).", "Hora de início.", "Alinha a planilha com o log.", "hora", "ensaio"),
  ]),

  // ───────────── INSPEÇÃO · calibração de sensores ─────────────
  {
    id: "insp_cal_geral", titulo: "Gestão dos sensores", categoria: "insp_calibracao", fonte: F_INSP,
    resumo: "Cada sensor tem identificação, última calibração e uma verificação antes do uso.",
    itens: [
      it("IC-G1", "Lista de sensores com número de série", "Liste os sensores que vão ser usados, com modelo e número de série.", "Inventário dos sensores do ensaio.", "Se um sensor apresentar problema, é preciso saber qual unidade foi.", "texto", "sessao"),
      it("IC-G2", "Calibração dentro da validade", "Confira a data da última calibração de cada sensor e se ainda está no prazo.", "Status de validade da calibração por sensor.", "Sensor fora de calibração gera dado que parece certo e não é (IMCA S 021).", "verificacao", "sessao"),
      it("IC-G3", "Verificação rápida antes do uso", "Antes de sair, compare a leitura de cada sensor com uma referência simples (ponto conhecido, solução padrão, régua).", "Resultado da verificação de campo por sensor.", "Calibração de laboratório não garante que o sensor sobreviveu ao transporte.", "verificacao", "sessao"),
      it("IC-G4", "Offsets de montagem medidos", "Meça a posição de cada sensor em relação à antena GNSS / centro do veículo.", "Offsets de montagem (x, y, z).", "Erro de offset desloca toda a medida no espaço, sistematicamente.", "texto", "sessao"),
    ],
  },
  {
    id: "insp_cal_camera", titulo: "Câmera / imageamento", categoria: "insp_calibracao", fonte: F_INSP,
    resumo: "Calibração geométrica e configuração da câmera.",
    itens: [
      it("IC-C1", "Calibração intrínseca da câmera", "Calibre com o tabuleiro (focal, centro, distorção) — de novo se trocou a lente, o foco ou a caixa estanque.", "Parâmetros intrínsecos e erro de reprojeção.", "Sem calibração, medidas tiradas da imagem saem distorcidas, principalmente debaixo d'água.", "verificacao", "sessao"),
      it("IC-C2", "Erro de reprojeção da calibração", "O erro que o software de calibração mostra ao final.", "Erro de reprojeção (px).", "Valor alto indica calibração ruim (tipicamente acima de ~1 px).", "valor", "sessao", "px"),
      it("IC-C3", "Exposição, foco e balanço de branco fixos", "Trave esses ajustes em manual, para as imagens serem comparáveis entre si.", "Configuração fixa da câmera.", "Ajuste automático muda a aparência entre fotos e atrapalha mosaico e detecção.", "verificacao", "sessao"),
      it("IC-C4", "Relógio da câmera sincronizado", "Ajuste a hora da câmera à do GNSS/computador de bordo.", "Sincronismo de tempo da câmera.", "É o que permite georreferenciar cada foto pela posição do veículo.", "verificacao", "sessao"),
    ],
  },
  {
    id: "insp_cal_acustico", titulo: "Ecobatímetro / sonar", categoria: "insp_calibracao", fonte: F_INSP,
    resumo: "Profundidade e imagem acústica dependem da velocidade do som na água.",
    itens: [
      it("IC-A1", "Perfil de velocidade do som medido", "Meça (ou calcule por temperatura e salinidade) a velocidade do som na água do local.", "Velocidade do som (m/s) aplicada ao sensor.", "Erro na velocidade do som vira erro proporcional em toda profundidade medida (IHO S-44).", "valor", "sessao", "m/s"),
      it("IC-A2", "Verificação por barra/profundidade conhecida (bar check)", "Compare a leitura do sensor com uma profundidade conhecida.", "Diferença entre leitura e referência.", "Confirma o calibrado na prática, no local.", "valor", "sessao", "cm"),
      it("IC-A3", "Calado do transdutor medido", "Meça a profundidade do transdutor em relação à superfície.", "Calado (m).", "Precisa ser somado às profundidades medidas.", "valor", "sessao", "m"),
    ],
  },
  {
    id: "insp_cal_agua", titulo: "Sonda de qualidade da água", categoria: "insp_calibracao", fonte: F_INSP,
    resumo: "pH, oxigênio dissolvido, condutividade, turbidez, temperatura.",
    itens: [
      it("IC-Q1", "Calibração com soluções-padrão", "Calibre cada parâmetro com as soluções-padrão (pH 4/7/10, condutividade, zero de turbidez) dentro da validade.", "Registro de calibração por parâmetro.", "Sondas derivam; sem calibração no dia, a série não é comparável a outras.", "verificacao", "sessao"),
      it("IC-Q2", "Lote e validade das soluções", "Anote lote e validade das soluções usadas.", "Rastreabilidade dos padrões.", "Padrão vencido calibra errado sem dar sinal.", "texto", "sessao"),
      it("IC-Q3", "Verificação ao final (deriva)", "Ao voltar, meça de novo uma solução-padrão e anote a diferença.", "Deriva do sensor ao longo da sessão.", "Mostra se os dados do fim da sessão ainda são confiáveis.", "valor", "sessao"),
      it("IC-Q4", "Procedimento de amostragem seguido", "Profundidade, tempo de estabilização e cuidados de coleta conforme o procedimento (ISO 5667).", "Confirmação do procedimento de amostragem.", "Amostragem inconsistente gera variação que parece fenômeno ambiental.", "verificacao", "sessao"),
    ],
  },
  {
    id: "insp_cal_gnss", titulo: "Posicionamento (GNSS)", categoria: "insp_calibracao", fonte: F_INSP,
    resumo: "Toda medida de inspeção é tão boa quanto a posição associada a ela.",
    itens: [
      it("IC-N1", "Verificação em ponto de coordenada conhecida", "Coloque a antena num ponto conhecido e compare.", "Erro horizontal e vertical no ponto de controle.", "Confirma o sistema de referência e a exatidão real no dia.", "valor", "sessao", "m"),
      it("IC-N2", "Correção diferencial (RTK/PPK) ativa", "Se usar RTK/PPK, confirme a solução fixa (fix) antes de começar.", "Tipo de solução GNSS.", "Sem fix, o erro passa de centímetros para metros.", "opcoes", "sessao", "", ["RTK fix", "RTK float", "PPK (pós-processado)", "Autônomo"]),
      it("IC-N3", "Sistema de referência e datum anotados", "Ex.: SIRGAS 2000, UTM zona 22S.", "Sistema de referência das coordenadas.", "Dados em referenciais diferentes não se sobrepõem.", "texto", "sessao"),
    ],
  },

  // ───────────── INSPEÇÃO · missão de levantamento ─────────────
  {
    id: "insp_plano", titulo: "Planejamento da missão", categoria: "insp_missao", fonte: F_INSP,
    resumo: "Área, resolução e cobertura decididas antes de sair.",
    itens: [
      it("IM-P1", "Objetivo da inspeção", "O que se quer encontrar ou medir (ex.: corrosão no píer, batimetria do canal, perfil de turbidez).", "Objetivo e produto esperado.", "Define resolução, sensor e critério de qualidade.", "texto", "sessao"),
      it("IM-P2", "Área e limites", "Polígono ou trechos a cobrir (anexe o arquivo da missão).", "Área planejada (m² ou km).", "Base para calcular a cobertura alcançada.", "texto", "sessao"),
      it("IM-P3", "Resolução no alvo (GSD) planejada", "Tamanho de um pixel no objeto — define altura/distância da câmera.", "GSD planejado (cm/px).", "Defeito menor que ~2–3 pixels não aparece na imagem.", "valor", "sessao", "cm/px"),
      it("IM-P4", "Sobreposição frontal e lateral", "Percentual de sobreposição entre fotos (para mosaico/3D, tipicamente 70–85% frontal e 60–80% lateral).", "Sobreposição planejada (%).", "Sobreposição baixa deixa buracos e impede a reconstrução.", "texto", "sessao"),
      it("IM-P5", "Espaçamento de linhas (sonar/ecobatímetro)", "Distância entre linhas de levantamento, coerente com a largura de cobertura do sensor.", "Espaçamento de linhas (m).", "Define se há cobertura total do fundo ou só amostragem (IHO S-44).", "valor", "sessao", "m"),
      it("IM-P6", "Pontos de controle/checagem planejados", "Pontos de coordenada conhecida para verificar a exatidão do produto.", "Lista de pontos de checagem.", "Sem pontos independentes, a exatidão declarada não é verificável (ASPRS).", "texto", "sessao"),
    ],
  },
  {
    id: "insp_seguranca", titulo: "Segurança da operação", categoria: "insp_missao", fonte: F_INSP,
    resumo: "Inspeção é perto de estruturas: o risco de colisão é maior.",
    itens: [
      it("IM-S1", "Distância mínima da estrutura definida", "Defina e configure a distância mínima do veículo à estrutura inspecionada.", "Distância de segurança (m).", "A inspeção puxa o veículo para perto; o limite evita colisão.", "valor", "sessao", "m"),
      it("IM-S2", "Autorização do responsável pela estrutura/área", "Confirme que quem cuida do local (porto, marina, empresa) autorizou a operação.", "Autorização registrada.", "Operar sem autorização em área de terceiros é risco legal e de segurança.", "verificacao", "sessao"),
      it("IM-S3", "Plano de recuperação do veículo", "Como recuperar o veículo se ele parar perto da estrutura ou no fundo.", "Plano de recuperação.", "Perto de estrutura, a recuperação é mais difícil e perigosa.", "texto", "sessao"),
    ],
  },
  {
    id: "insp_execucao", titulo: "Registro por trecho/linha (planilha)", categoria: "insp_missao", fonte: F_INSP,
    resumo: "Cada linha da planilha é um trecho, linha de levantamento ou ponto de amostragem.",
    itens: [
      it("IM-E1", "trecho_id", "Nome da linha, trecho ou ponto.", "Identificador do trecho.", "Liga o dado bruto ao plano.", "texto", "ensaio"),
      it("IM-E2", "hora_inicio", "Hora de início do trecho.", "Hora de início.", "Alinha planilha, log e fotos.", "hora", "ensaio"),
      it("IM-E3", "hora_fim", "Hora de fim do trecho.", "Hora de fim.", "Idem.", "hora", "ensaio"),
      it("IM-E4", "cobertura_ok", "O trecho foi coberto inteiro, como planejado?", "Status de cobertura.", "Buracos precisam ser refeitos antes de desmobilizar.", "sim_nao", "ensaio"),
      repete(it("IM-E5", "condicao", "Visibilidade/turbidez ou condição do mar no trecho.", "Condição ambiental por trecho.", "Explica variação de qualidade entre trechos.", "texto", "ensaio")),
      it("IM-E6", "achados", "O que foi encontrado neste trecho (defeito, anomalia, valor fora do normal).", "Achados por trecho.", "É o resultado da inspeção em si.", "texto", "ensaio"),
      it("IM-E7", "arquivos", "Nome dos arquivos (fotos, log, sonar) do trecho.", "Referência aos dados brutos.", "Sem o nome do arquivo, o achado não tem evidência.", "texto", "ensaio"),
    ],
  },
  {
    id: "insp_qualidade", titulo: "Qualidade do dado entregue", categoria: "insp_missao", fonte: F_INSP,
    resumo: "Conferido antes de desmobilizar e na entrega.",
    itens: [
      it("IM-Q1", "Cobertura alcançada", "Percentual da área planejada efetivamente coberta com qualidade.", "Cobertura (%).", "É o primeiro indicador de que a missão cumpriu o objetivo.", "valor", "sessao", "%"),
      it("IM-Q2", "Erro nos pontos de checagem (RMSE)", "Erro médio quadrático entre o produto (mosaico, modelo, batimetria) e os pontos de checagem.", "RMSE horizontal/vertical (m).", "É a exatidão declarada do produto, no formato da ASPRS.", "valor", "sessao", "m"),
      it("IM-Q3", "Dados brutos com backup em dois lugares", "Copie tudo (fotos, logs, sonar) para dois lugares antes de apagar os cartões.", "Confirmação de backup.", "Dado de inspeção perdido significa voltar a campo.", "verificacao", "sessao"),
      it("IM-Q4", "Metadados completos", "Sensor, calibração, referencial, data/hora, operador — tudo junto com os dados.", "Metadados da entrega.", "Sem metadados, outra pessoa não consegue usar nem confiar no dado.", "verificacao", "sessao"),
    ],
  },
];

export const ORDEM_AUTONOMIA_INSPECAO = {
  sil: [
    { bloco: "sil_plano", nota: "Feche versão, casos e critério de aprovação antes de rodar." },
    { bloco: "sil_ambiente", nota: "Registre simulador, modelo, cenário e semente." },
    { bloco: "sil_seguranca", nota: "Rode os casos de falha: monitor, geofence, link, sensor, bateria." },
    { bloco: "sil_metricas", nota: "Uma linha por execução, com o log correspondente." },
  ],
  hil: [
    { bloco: "hil_plano", nota: "Mesma versão do SIL aprovado; casos e critério definidos." },
    { bloco: "hil_bancada", nota: "Trave os propulsores antes de energizar; confira a ponte com o simulador." },
    { bloco: "hil_seguranca", nota: "Repita os casos de falha com a controladora real." },
    { bloco: "hil_metricas", nota: "Uma linha por execução; atenção à latência máxima." },
  ],
  aut_campo: [
    { bloco: "aut_campo_prereq", nota: "Só siga se a versão passou em SIL e HIL; teste o override manual em solo." },
    { bloco: "aut_campo_plano", nota: "Relembre casos e critério com a equipe." },
    { bloco: "aut_campo_seguranca", nota: "Confira geofence e failsafes carregados para este local." },
    { bloco: "aut_campo_ambiente", nota: "Registre vento, mar e GNSS antes da primeira execução." },
    { bloco: "aut_campo_metricas", nota: "Uma linha por execução, com hora de início e modo de término." },
  ],
  insp_calibracao: [
    { bloco: "insp_cal_geral", nota: "Inventário, validade das calibrações e offsets de montagem." },
    { bloco: "insp_cal_gnss", nota: "Posicionamento verificado em ponto conhecido." },
    { bloco: "insp_cal_camera", nota: "Calibração e configuração fixa da câmera." },
    { bloco: "insp_cal_acustico", nota: "Velocidade do som, calado e bar check." },
    { bloco: "insp_cal_agua", nota: "Calibração com padrões no início; deriva ao final." },
  ],
  insp_missao: [
    { bloco: "insp_plano", nota: "Objetivo, área, GSD/sobreposição ou espaçamento de linhas e pontos de checagem." },
    { bloco: "insp_seguranca", nota: "Distância mínima, autorização e plano de recuperação." },
    { bloco: "insp_execucao", nota: "Uma linha por trecho; refaça trechos sem cobertura antes de desmobilizar." },
    { bloco: "insp_qualidade", nota: "Cobertura, RMSE nos pontos de checagem, backup e metadados." },
  ],
};
