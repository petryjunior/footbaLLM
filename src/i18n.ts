import { Language } from './types/game';

const EN = {
  // Nav & Top bar
  nav_command: 'Command Desk',
  nav_club: 'Club Overview',
  nav_contacts: 'Contacts & Comms',
  nav_squad: 'Squad & Tactics',
  nav_transfers: 'Transfers',
  nav_finances: 'Finances',
  nav_matchday: 'Last Matchday',
  nav_table: 'League Tables',
  nav_continental: 'Continental Cups',
  nav_inbox: 'Inbox & Media',
  budget: 'Budget',
  morale: 'Morale',
  board: 'Board',
  week: 'Week',
  demo_mode: 'Demo Mode',

  // Club Select
  select_subtitle: 'Football Manager meets Pax Historia — 18 Divisions • Promotion/Relegation • Champions League & Libertadores',
  step_continent: '1. Continent',
  step_league: '2. League',
  step_division: '3. Division',
  europe: 'Europe',
  south_america: 'South America',
  select_club_heading: 'Select Your Club',
  transfer_budget: 'Transfer Budget',
  default_formation: 'Default Formation',
  board_target: 'Board Target',
  key_stars: 'Key Stars',
  manager_name_label: 'Your Manager Name',
  take_charge: 'Take Charge of',
  configure_api: 'Configure Gemini API Key (Optional)',
  ai_ready: 'AI Ready',

  // Command Desk
  matchweek: 'MATCHWEEK',
  kick_off: 'Kick Off Matchweek',
  command_desk_title: "Manager's Command Desk",
  command_desk_sub: 'Type anything—transfers, press mind games, dressing room talks, tactical drills, or board politics.',
  directives_left: 'directives left',
  queue_another: 'Queue Another Directive',
  execute_directives: 'Execute Directives',
  ai_adjudicating: 'AI Adjudicating...',
  quick_ideas: 'Quick Ideas',
  active_storylines: 'Active Storylines',
  no_storylines: 'No active drama or plotlines yet.',
  message_manager: 'Message',
  season_complete: 'Season Complete!',
  advance_season: 'Run Promotion/Relegation & Start Next Season',

  // Contacts
  contacts_title: 'Contacts & Diplomacy',
  search_contacts: 'Search managers, players, clubs...',
  tab_chats: 'Chats',
  tab_managers: 'Managers',
  tab_squad: 'My Squad',
  tab_targets: 'Agents & Targets',
  tab_staff: 'Scout & Board',
  relationship: 'Relationship',
  rel_ally: 'Ally',
  rel_friendly: 'Friendly',
  rel_neutral: 'Neutral',
  rel_cold: 'Cold',
  rel_hostile: 'Hostile',
  msg_placeholder: 'Message',
  enter_to_send: 'Enter to send',
  talk_1st: '1st talk this week: full impact.',
  talk_2nd: '2nd talk this week: diminishing returns on morale/relationship.',
  talk_fatigue: '⚠ Over-talking fatigue: further messages this week may annoy them.',
  talk_scout: 'Direct scouting chats do not consume weekly Command Desk directives.',

  // Squad & Tactics
  tactical_setup: 'Tactical Setup',
  formation: 'Formation',
  mentality: 'Mentality',
  pressing: 'Pressing Intensity',
  formation_board: 'Interactive Formation Board',
  formation_board_sub: 'Drag any player to reposition your tactical shape, or click two players (pitch or bench) to swap.',
  reset_shape: 'Reset Shape',
  subs_reserves: 'Substitutes & Reserves',
  full_squad: 'Full Squad',
  starting_xi: 'Starting XI',

  // Transfers
  tr_market: 'Scout & Market',
  tr_bids: 'Active Bids',
  tr_sell: 'Sell Squad Players',
  tr_history: 'Transfer Log',
  tr_avail_budget: 'Available Transfer Budget',
  tr_within_budget: 'Within Budget',
  tr_make_bid: 'Make Bid',
  tr_submit_bid: 'Submit Official Bid',
  tr_cancel: 'Cancel',

  // Matchday & Press Conference
  pause: 'Pause',
  resume: 'Resume',
  start_2nd_half: 'Start 2nd Half',
  skip_ft: 'Skip to FT',
  replay: 'Replay',
  continue_week: 'Continue to Matchweek',
  possession: 'Possession',
  shots: 'Shots',
  live_commentary: 'Live Commentary',
  live_subs: 'Live Substitutions',
  subs_used: 'subs used',
  make_sub: 'Make Sub',
  player_off: 'Player Coming Off...',
  player_on: 'Sub Coming On...',
  post_match_grades: 'Post-Match Player Grades',
  press_conf_title: 'Post-Match Press Conference',
  press_conf_placeholder: 'Type your answer to the media... (praise the squad, criticize the referee, fire shots at rivals, or keep it calm)',
  press_conf_submit: 'Answer Press',
  press_conf_answering: 'Press Reacting...',
  press_tone_praise: 'Praise Squad',
  press_tone_calm: 'Stay Calm',
  press_tone_fiery: 'Fiery / Bold',
  matchweek_results: 'Matchweek Results',

  // Inbox & Settings
  club_inbox: 'Club Inbox',
  mark_all_read: 'Mark all read',
  reply_in_contacts: 'Reply in Contacts & Comms',
  football_media: 'Football Media & Rumours',
  settings_title: 'AI Engine & Career Settings',
  language_label: 'Game & AI Language',
  done: 'Done',
  new_career: 'New Career',
  export_json: 'Export JSON',
} as const;

export type I18nKey = keyof typeof EN;

const PT_BR: Record<I18nKey, string> = {
  // Nav & Top bar
  nav_command: 'Central de Comando',
  nav_club: 'Visão do Clube',
  nav_contacts: 'Contatos e Conversas',
  nav_squad: 'Elenco e Táticas',
  nav_transfers: 'Transferências',
  nav_finances: 'Finanças',
  nav_matchday: 'Última Rodada',
  nav_table: 'Classificação',
  nav_continental: 'Copas Continentais',
  nav_inbox: 'Caixa de Entrada e Mídia',
  budget: 'Orçamento',
  morale: 'Moral',
  board: 'Diretoria',
  week: 'Rodada',
  demo_mode: 'Modo Demo',

  // Club Select
  select_subtitle: 'Football Manager encontra Pax Historia — 18 Divisões • Acesso/Rebaixamento • Champions League e Libertadores',
  step_continent: '1. Continente',
  step_league: '2. País / Liga',
  step_division: '3. Divisão',
  europe: 'Europa',
  south_america: 'América do Sul',
  select_club_heading: 'Escolha seu Clube',
  transfer_budget: 'Orçamento de Transferências',
  default_formation: 'Formação Padrão',
  board_target: 'Meta da Diretoria',
  key_stars: 'Principais Jogadores',
  manager_name_label: 'Seu Nome de Treinador',
  take_charge: 'Assumir o Comando:',
  configure_api: 'Configurar Chave API Gemini (Opcional)',
  ai_ready: 'IA Pronta',

  // Command Desk
  matchweek: 'RODADA',
  kick_off: 'Iniciar Rodada',
  command_desk_title: 'Central de Comando do Treinador',
  command_desk_sub: 'Escreva qualquer ação—transferências, provocações na imprensa, reuniões no vestiário, treinos táticos ou política com a diretoria.',
  directives_left: 'diretrizes restantes',
  queue_another: 'Adicionar Outra Diretriz',
  execute_directives: 'Executar Diretrizes',
  ai_adjudicating: 'IA Processando...',
  quick_ideas: 'Ideias Rápidas',
  active_storylines: 'Histórias Ativas',
  no_storylines: 'Nenhuma polêmica ou narrativa ativa ainda.',
  message_manager: 'Falar com',
  season_complete: 'Temporada Encerrada!',
  advance_season: 'Aplicar Acesso/Rebaixamento e Iniciar Próxima Temporada',

  // Contacts
  contacts_title: 'Contatos e Diplomacia',
  search_contacts: 'Buscar técnicos, jogadores, clubes...',
  tab_chats: 'Conversas',
  tab_managers: 'Técnicos',
  tab_squad: 'Meu Elenco',
  tab_targets: 'Agentes e Alvos',
  tab_staff: 'Olheiro e Diretoria',
  relationship: 'Relação',
  rel_ally: 'Aliado',
  rel_friendly: 'Amigável',
  rel_neutral: 'Neutro',
  rel_cold: 'Frio',
  rel_hostile: 'Hostil',
  msg_placeholder: 'Mensagem para',
  enter_to_send: 'Enter para enviar',
  talk_1st: '1ª conversa da semana: impacto completo.',
  talk_2nd: '2ª conversa da semana: retorno reduzido em moral/relação.',
  talk_fatigue: '⚠ Fadiga de microgerenciamento: insistir esta semana pode irritar.',
  talk_scout: 'Conversas com o olheiro não consomem diretrizes semanais.',

  // Squad & Tactics
  tactical_setup: 'Configuração Tática',
  formation: 'Formação',
  mentality: 'Mentalidade',
  pressing: 'Intensidade de Pressão',
  formation_board: 'Quadro Tático Interativo',
  formation_board_sub: 'Arraste qualquer jogador para ajustar sua posição em campo, ou clique em dois jogadores (campo ou banco) para trocar.',
  reset_shape: 'Resetar Formação',
  subs_reserves: 'Reservas e Banco',
  full_squad: 'Elenco Completo',
  starting_xi: 'Titulares',

  // Transfers
  tr_market: 'Mercado e Olheiro',
  tr_bids: 'Propostas Ativas',
  tr_sell: 'Vender Jogadores',
  tr_history: 'Histórico',
  tr_avail_budget: 'Orçamento Disponível',
  tr_within_budget: 'Dentro do Orçamento',
  tr_make_bid: 'Fazer Proposta',
  tr_submit_bid: 'Enviar Proposta Oficial',
  tr_cancel: 'Cancelar',

  // Matchday & Press Conference
  pause: 'Pausar',
  resume: 'Continuar',
  start_2nd_half: 'Iniciar 2º Tempo',
  skip_ft: 'Pular p/ Fim',
  replay: 'Replay',
  continue_week: 'Avançar para Rodada',
  possession: 'Posse de Bola',
  shots: 'Finalizações',
  live_commentary: 'Lance a Lance',
  live_subs: 'Substituições ao Vivo',
  subs_used: 'subs usadas',
  make_sub: 'Substituir',
  player_off: 'Quem Sai...',
  player_on: 'Quem Entra...',
  post_match_grades: 'Notas dos Jogadores',
  press_conf_title: 'Coletiva de Imprensa Pós-Jogo',
  press_conf_placeholder: 'Responda à imprensa... (elogie o elenco, cobre mais intensidade, provoque rivais ou adote um tom sereno)',
  press_conf_submit: 'Responder Imprensa',
  press_conf_answering: 'Imprensa Reagindo...',
  press_tone_praise: 'Elogiar Elenco',
  press_tone_calm: 'Tom Sereno',
  press_tone_fiery: 'Forte / Provocativo',
  matchweek_results: 'Resultados da Rodada',

  // Inbox & Settings
  club_inbox: 'Caixa de Entrada do Clube',
  mark_all_read: 'Marcar tudo como lido',
  reply_in_contacts: 'Responder em Contatos e Conversas',
  football_media: 'Imprensa e Rumores',
  settings_title: 'Motor de IA e Configurações',
  language_label: 'Idioma do Jogo e da IA',
  done: 'Fechar',
  new_career: 'Nova Carreira',
  export_json: 'Exportar JSON',
};

export function t(lang: Language | undefined, key: I18nKey): string {
  return lang === 'pt-BR' ? PT_BR[key] : EN[key];
}

export function getPressConferenceQuestion(
  lang: Language | undefined,
  clubName: string,
  oppName: string,
  userGoals: number,
  oppGoals: number,
  motmName?: string,
  opts?: {
    seed?: string;
    hadRedCard?: boolean;
    hadInjury?: boolean;
    isDerby?: boolean;
    isHome?: boolean;
  }
): string {
  const isPt = lang === 'pt-BR';
  const seedStr = `${opts?.seed ?? ''}_${clubName}_${oppName}_${userGoals}_${oppGoals}_${motmName ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const pick = <T,>(arr: T[]): T => arr[Math.abs(h) % arr.length];

  const margin = Math.abs(userGoals - oppGoals);
  const total = userGoals + oppGoals;
  const cleanSheet = oppGoals === 0;
  const star = motmName || (isPt ? 'seu principal destaque' : 'your standout performer');

  if (userGoals > oppGoals) {
    const poolPt: string[] = [
      `${clubName} venceu o ${oppName} por ${userGoals} a ${oppGoals}. Você sente que o vestiário comprou 100% a sua ideia de jogo?`,
      `Três pontos importantes sobre o ${oppName} (${userGoals}-${oppGoals}). O que mais te agradou na postura tática da equipe hoje?`,
      `${star} brilhou na vitória por ${userGoals} a ${oppGoals} contra o ${oppName}. Ele já é o jogador mais decisivo do elenco?`,
      `A torcida saiu empolgada com o ${userGoals} a ${oppGoals} sobre o ${oppName}. Dá para sonhar mais alto na tabela a partir de hoje?`,
      `Mesmo com a pressão da semana, o ${clubName} respondeu em campo com ${userGoals} a ${oppGoals}. Esse resultado cala os críticos?`,
      `O plano de jogo funcionou muito bem diante do ${oppName} (${userGoals}-${oppGoals}). Qual foi o ajuste-chave que decidiu a partida?`,
      `Depois desse ${userGoals} a ${oppGoals} contra o ${oppName}, você pretende manter a mesma base titular ou rodar o elenco na próxima rodada?`,
    ];
    const poolEn: string[] = [
      `${clubName} beat ${oppName} ${userGoals}-${oppGoals}. Do you feel the dressing room has completely bought into your philosophy now?`,
      `Three valuable points against ${oppName} (${userGoals}-${oppGoals}). What pleased you most about your side's tactical discipline today?`,
      `${star} stole the show in that ${userGoals}-${oppGoals} victory over ${oppName}. Are they becoming irreplaceable in your starting XI?`,
      `Fans are buzzing after the ${userGoals}-${oppGoals} win over ${oppName}. Does this change your ambitions for the rest of the campaign?`,
      `Despite the outside noise this week, ${clubName} answered on the pitch with a ${userGoals}-${oppGoals} win. Does that silence the doubters?`,
      `Your game plan worked to perfection against ${oppName} (${userGoals}-${oppGoals}). Which tactical call made the biggest difference?`,
      `After beating ${oppName} ${userGoals}-${oppGoals}, will you stick with the same XI or rotate fresh legs for next week?`,
    ];

    if (margin >= 3) {
      poolPt.push(
        `Goleada categórica por ${userGoals} a ${oppGoals} em cima do ${oppName}! Foi a melhor atuação do ${clubName} sob o seu comando até agora?`,
        `Um atropelo por ${userGoals} a ${oppGoals} sobre o ${oppName}. Como evitar que a euforia vire salto alto na próxima rodada?`
      );
      poolEn.push(
        `A ruthless ${userGoals}-${oppGoals} demolition of ${oppName}! Is that the best display ${clubName} have produced under you so far?`,
        `You swept ${oppName} aside ${userGoals}-${oppGoals}. How do you keep the dressing room grounded after a statement win like that?`
      );
    }
    if (cleanSheet) {
      poolPt.push(
        `Vitória por ${userGoals} a 0 sem sofrer gols contra o ${oppName}. A solidez defensiva tem sido o segredo dessa campanha?`
      );
      poolEn.push(
        `A ${userGoals}-0 win and a clean sheet against ${oppName}. Is defensive organization becoming the backbone of your project?`
      );
    }
    if (margin === 1) {
      poolPt.push(
        `Vitória sofrida no detalhe (${userGoals} a ${oppGoals}) contra o ${oppName}. Saber vencer jogos assim faz a diferença no fim da temporada?`
      );
      poolEn.push(
        `A gritty, narrow ${userGoals}-${oppGoals} win over ${oppName}. Is grinding out tight matches like this the mark of a serious contender?`
      );
    }
    if (opts?.hadRedCard) {
      poolPt.push(
        `Mesmo com expulsão em campo, o ${clubName} saiu com o ${userGoals} a ${oppGoals} sobre o ${oppName}. O que você achou da arbitragem e da disciplina do grupo?`
      );
      poolEn.push(
        `Even with a red card in the match, ${clubName} came away with a ${userGoals}-${oppGoals} win over ${oppName}. What did you make of the officiating and your team's discipline?`
      );
    }
    if (opts?.isDerby) {
      poolPt.push(
        `Vencer o clássico contra o ${oppName} por ${userGoals} a ${oppGoals} tem um sabor especial! Qual é o seu recado para a torcida hoje?`
      );
      poolEn.push(
        `Winning the derby ${userGoals}-${oppGoals} against ${oppName} means everything to the fans! What's your message to the supporters tonight?`
      );
    }
    if (opts?.isHome === false) {
      poolPt.push(
        `Vitória fora de casa por ${userGoals} a ${oppGoals} diante do ${oppName}. Como você explica a personalidade do time jogando longe da sua torcida?`
      );
      poolEn.push(
        `An impressive ${userGoals}-${oppGoals} away victory at ${oppName}. What gave your players the composure to silence a hostile crowd?`
      );
    }

    return pick(isPt ? poolPt : poolEn);
  }

  if (userGoals < oppGoals) {
    const poolPt: string[] = [
      `Derrota dura por ${userGoals} a ${oppGoals} diante do ${oppName}. O que faltou para o ${clubName} competir em igualdade hoje?`,
      `O ${oppName} levou a melhor (${userGoals}-${oppGoals}) e parte da torcida vaiou no apito final. Você sente a pressão aumentar no cargo?`,
      `Revés por ${userGoals} a ${oppGoals} contra o ${oppName}. O problema hoje foi tático, físico ou psicológico?`,
      `Depois desse ${userGoals} a ${oppGoals}, você pretende fazer mudanças radicais na escalação para a próxima rodada?`,
      `A derrota para o ${oppName} expôs fragilidades no setor defensivo. Você vai cobrar reforços da diretoria ou a solução está no elenco?`,
      `No vestiário após o ${userGoals} a ${oppGoals}, qual foi o tom da sua conversa com os jogadores?`,
    ];
    const poolEn: string[] = [
      `A tough ${userGoals}-${oppGoals} defeat against ${oppName}. What was missing from ${clubName}'s performance today?`,
      `${oppName} took all three points (${userGoals}-${oppGoals}) and some fans voiced their frustration. Do you feel the pressure mounting?`,
      `A ${userGoals}-${oppGoals} setback against ${oppName}. Was today's loss down to tactics, fitness, or mentality?`,
      `After losing ${userGoals}-${oppGoals} to ${oppName}, are you planning major changes to your starting XI next week?`,
      `That ${userGoals}-${oppGoals} defeat exposed real gaps at the back. Do you need reinforcements from the board, or is the fix already in your squad?`,
      `What did you say to the players in the dressing room straight after that ${userGoals}-${oppGoals} defeat?`,
    ];
    if (opts?.hadRedCard) {
      poolPt.push(`A expulsão mudou completamente a história do ${userGoals} a ${oppGoals} contra o ${oppName}. Você vai punir o jogador internamente ou culpar a arbitragem?`);
      poolEn.push(`The red card completely swung that ${userGoals}-${oppGoals} loss to ${oppName}. Are you furious with the referee or with your player's discipline?`);
    }
    if (opts?.hadInjury) {
      poolPt.push(`Além da derrota por ${userGoals} a ${oppGoals} para o ${oppName}, o departamento médico ganhou mais trabalho. Como lidar com esse desfalque?`);
      poolEn.push(`On top of the ${userGoals}-${oppGoals} loss to ${oppName}, you picked up an injury blow. How will your squad cope with the absence?`);
    }
    return pick(isPt ? poolPt : poolEn);
  }

  // Draw
  const poolPt: string[] = [
    `Empate em ${userGoals} a ${oppGoals} contra o ${oppName}. Você sai satisfeito com o ponto somado ou sente que o ${clubName} deixou a vitória escapar?`,
    `Tudo igual (${userGoals}-${oppGoals}) diante do ${oppName}. O resultado reflete o que aconteceu nos 90 minutos?`,
    `${star} teve boa atuação no empate por ${userGoals} a ${oppGoals} com o ${oppName}. O que faltou no último terço para matar o jogo?`,
    `Um ponto fora da curva ou resultado justo no ${userGoals} a ${oppGoals} contra o ${oppName}? Como fica o planejamento para a próxima rodada?`,
    total >= 4
      ? `Jogo maluco de ${total} gols (${userGoals} a ${oppGoals}) contra o ${oppName}! Você gostou do poder ofensivo ou ficou preocupado com os espaços na defesa?`
      : `Duelo muito travado em ${userGoals} a ${oppGoals} contra o ${oppName}. Faltou ousadia para buscar os três pontos?`,
  ];
  const poolEn: string[] = [
    `A ${userGoals}-${oppGoals} draw against ${oppName}. Are you satisfied taking a point, or do you feel ${clubName} let all three slip away?`,
    `Honors even (${userGoals}-${oppGoals}) with ${oppName}. Was a draw a fair reflection of the 90 minutes?`,
    `${star} stood out in the ${userGoals}-${oppGoals} stalemate against ${oppName}. What was missing in the final third to turn one point into three?`,
    `After sharing the spoils ${userGoals}-${oppGoals} with ${oppName}, what's the biggest takeaway heading into next matchweek?`,
    total >= 4
      ? `A wild ${userGoals}-${oppGoals} thriller against ${oppName}! Are you thrilled by the attacking firepower or worried about conceding ${oppGoals}?`
      : `A cagey ${userGoals}-${oppGoals} battle with ${oppName}. Did your side lack the cutting edge to force a winner?`,
  ];
  return pick(isPt ? poolPt : poolEn);
}


const ARCHETYPE_PT: Record<string, string> = {
  'Tactical Perfectionist': 'Perfeccionista Tático',
  'Fiery Mind-Gamer': 'Provocador Explosivo',
  'Calm Father Figure': 'Figura Paterna Serena',
  'Ruthless Pragmatist': 'Pragmático Implacável',
  'Passionate Innovator': 'Inovador Apaixonado',
  'Fierce Competitor': 'Competidor Feroz',
  'Star Ego': 'Estrela de Ego Forte',
  'Loyal Professional': 'Profissional Leal',
  'Ambitious Wonderkid': 'Joia Ambiciosa',
  'Dressing Room Leader': 'Líder de Vestiário',
  'Maverick Flair': 'Craque Rebelde',
  'Shark Negotiator': 'Negociador Tubarão',
  'Project Broker': 'Estrategista de Carreira',
  'Smooth Dealmaker': 'Articulador Habilidoso',
  'Data-Driven Talent Hunter': 'Olheiro Orientado a Dados',
  'Ambitious Ownership': 'Diretoria Ambiciosa',
};

const TRAIT_PT: Record<string, string> = {
  Obsessive: 'Obsessivo',
  Analytical: 'Analítico',
  'Touchy about style': 'Sensível ao estilo',
  Combative: 'Combativo',
  Theatrical: 'Teatral',
  'Loves press warfare': 'Adora guerra na imprensa',
  Diplomatic: 'Diplomático',
  Unflappable: 'Inabalável',
  Charming: 'Carismático',
  'Cold-blooded': 'Sangue-frio',
  'Results-first': 'Resultadista',
  'Hard negotiator': 'Negociador duro',
  'High-energy': 'Alta energia',
  Bold: 'Ousado',
  Idealistic: 'Idealista',
  Driven: 'Determinado',
  'Hates losing': 'Odeia perder',
  'Thrives on challenge': 'Cresce em desafios',
  Proud: 'Orgulhoso',
  'Demands spotlight': 'Exige protagonismo',
  'Sensitive to criticism': 'Sensível a críticas',
  Grounded: 'Pé no chão',
  'Team-first': 'Coletivo',
  Honest: 'Honesto',
  Hungry: 'Com fome de jogo',
  'Eager to prove': 'Quer se provar',
  'Wants minutes': 'Quer minutos',
  Vocal: 'Vocal',
  'Protective of teammates': 'Protege o grupo',
  Respected: 'Respeitado',
  Expressive: 'Expressivo',
  Unpredictable: 'Imprevisível',
  'Needs freedom': 'Precisa de liberdade',
  Aggressive: 'Agressivo',
  'Money-driven': 'Focado em dinheiro',
  'Media leaker': 'Vaza para a imprensa',
  Strategic: 'Estratégico',
  'Career-focused': 'Focado na carreira',
  Measured: 'Ponderado',
  Flexible: 'Flexível',
  'Creative clauses': 'Cláusulas criativas',
  'Sharp-eyed': 'Olho clínico',
  Candid: 'Sincero',
  'Value-obsessed': 'Busca custo-benefício',
  'Results-oriented': 'Cobrança por resultados',
  'Financially watchful': 'Rigor financeiro',
  'Brand-conscious': 'Foco na marca',
};

const MOOD_PT: Record<string, string> = {
  'Open to talk': 'Aberto a conversar',
  Neutral: 'Neutro',
  Wary: 'Desconfiado',
  Happy: 'Feliz',
  Unsettled: 'Insatisfeito',
  Eager: 'Empolgado',
  Expectant: 'Expectativa',
  Helpful: 'Prestativo',
  Annoyed: 'Irritado',
  Active: 'Ativo',
  Rattled: 'Abalado',
  Guarded: 'Cauteloso',
  Motivated: 'Motivado',
  Determined: 'Determinado',
  Interested: 'Interessado',
  Reassured: 'Tranquilizado',
};

export function translateArchetype(archetype: string, lang?: Language): string {
  if (lang !== 'pt-BR') return archetype;
  return ARCHETYPE_PT[archetype] ?? archetype;
}

export function translateTraits(traits: string[], lang?: Language): string[] {
  if (lang !== 'pt-BR') return traits;
  return traits.map((tr) => TRAIT_PT[tr] ?? tr);
}

export function translateMood(mood: string | undefined, lang?: Language): string | undefined {
  if (!mood || lang !== 'pt-BR') return mood;
  return MOOD_PT[mood] ?? mood;
}

export function translateRole(role: string | undefined, lang?: Language): string {
  if (!role) return '';
  if (lang !== 'pt-BR') return role;
  return role
    .replace(/^Manager — /i, 'Técnico — ')
    .replace(/^Agent for /i, 'Agente de ')
    .replace(/^Chief Scout/i, 'Olheiro-Chefe')
    .replace(/^Board of Directors/i, 'Diretoria')
    .replace(/^Club Ownership$/i, 'Presidência do Clube')
    .replace(/^Competition Officials$/i, 'Oficiais da Competição')
    .replace(/^Club Physio$/i, 'Fisioterapia do Clube');
}
