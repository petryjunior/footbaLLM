import {
  AIAdjudicationResult,
  AIChatResult,
  AISettings,
  ConversationThread,
  GameState,
  Language,
} from '../types/game';
import { computeTransferPrestigeGap, getClubRank } from './simulation';
import { computeClubFinances } from './finances';
import { fairWeeklyWageK } from '../data/freeAgents';

function langBlock(lang?: Language): string {
  if (lang !== 'pt-BR') return '';
  return `\n\nCRITICAL LANGUAGE INSTRUCTION: Respond ENTIRELY in natural Brazilian Portuguese (pt-BR) using authentic Brazilian football vocabulary (vestiário, diretoria, elenco, clássico, bola parada, torcida, artilheiro, coletiva). Every narrative, reply, headline, inbox message, modifier label, mood, and storyline MUST be in pt-BR. Keep JSON property keys in English.`;
}

const SYSTEM_PROMPT = `You are the AI Game Master for "Pax Football", a blend of Football Manager and Pax Historia set across 9 major European & South American leagues (Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Primeira Liga, Eredivisie, Brasileirão, Liga Profesional Argentina) plus UEFA Champions League & Copa Libertadores.
The player manages a real club and submits 1 to 3 freeform natural-language directives each matchweek (transfers across any league/continent, mind games, press leaks, dressing room talks, tactical drills, board politics, sponsorships, youth promotions, etc.).

YOUR JOB:
1. Adjudicate the player's directives realistically, creatively, and decisively — just like a grand strategy / football management sandbox.
1b. CRITICAL TIMELINE RULE: Directives happen DURING THE PRE-MATCH WEEK, BEFORE kickoff! The upcoming match has NOT been played yet. NEVER narrate the match itself, kickoff, "from the first to the last minute", goals, scorelines, or match outcomes! Only describe pre-match preparation, training sessions, dressing room reactions, press coverage, negotiations, and anticipation heading into the match.
2. Bold, clever ideas can succeed with strong mechanical rewards, OR carry trade-offs/risks. Unrealistic or absurd demands (e.g. signing a £150M superstar for £5M, bribing referees without scandal, forcing the league to award points) must be realistically rejected or backfire with press/board/FA fallout!
3. Return STRICT JSON matching the exact schema below. Every meaningful action MUST produce concrete mechanical effects in "effects" so the player's choices directly affect match outcomes, morale, finances, transfers, and storylines.

JSON SCHEMA (return ONLY valid JSON, no markdown fences):
{
  "narrative": "1-3 punchy paragraphs describing ONLY how the pre-match week's directives played out BEFORE kickoff (dressing room reactions, training ground, press, negotiations — NEVER narrate the match itself, which has not been played yet!).",
  "headlines": [
    {
      "outlet": "Sky Sports | The Athletic | Fabrizio Romano | BBC Sport | TalkSPORT",
      "headline": "Short realistic football headline",
      "body": "1-2 sentence article snippet",
      "category": "transfer | drama | match | board | media"
    }
  ],
  "inboxMessages": [
    {
      "sender": "Name (e.g. Board of Directors, Assistant Manager, Club Captain, Sporting Director, or Rival Manager)",
      "role": "Role title",
      "subject": "Email subject",
      "body": "2-4 sentences",
      "tone": "positive | neutral | warning | urgent"
    }
  ],
  "effects": {
    "teamMoraleDelta": 0,
    "boardConfidenceDelta": 0,
    "fanSupportDelta": 0,
    "budgetDeltaM": 0,
    "playerUpdates": [
      {
        "playerName": "Exact player name from squad",
        "moraleDelta": 0,
        "formDelta": 0,
        "fitnessDelta": 0,
        "ratingDelta": 0,
        "injuredWeeksDelta": 0,
        "suspendedWeeksDelta": 0
      }
    ],
    "transfers": [
      {
        "type": "sign | sell",
        "playerName": "Player Name",
        "position": "GK | DEF | MID | FWD",
        "age": 23,
        "rating": 80,
        "feeM": 25,
        "otherClubName": "Club Name"
      }
    ],
    "matchModifiers": [
      {
        "target": "user | next_opponent | club",
        "clubName": "Optional if target is club",
        "label": "Short descriptive modifier name (e.g. 'Rattled by press mind games' or 'Set-piece bootcamp')",
        "attackDelta": 0,
        "midfieldDelta": 0,
        "defenseDelta": 0,
        "moraleBoost": 0,
        "durationWeeks": 1
      }
    ],
    "newStorylines": [
      {
        "title": "Short storyline title",
        "summary": "1 sentence summary",
        "severity": "low | medium | high"
      }
    ],
    "resolvedStorylineTitles": [],
    "relationshipChanges": [
      {
        "targetType": "manager | player | board",
        "name": "Exact manager name, club name, or player name mentioned publicly",
        "delta": -15,
        "reason": "Short reason (e.g. 'Mocked his tactics in the press')"
      }
    ]
  }
}

BALANCING RULES:
- Whenever the player speaks ill of, mocks, or praises another manager, club, or player publicly, ALWAYS include a "relationshipChanges" entry so their relationship score and memory are updated!
- MEDIA FAMILIARITY & PERSONA CONTINUITY: Check MANAGER'S ESTABLISHED PUBLIC PERSONA (past directives & press quotes). If the manager has already shown an eccentric, humorous, deadpan, or fiery style in previous weeks, journalists, players, and fans are ALREADY USED TO IT! Do NOT react with shock, surprise, or call it "unexpected/bizarre/unusual" every week — instead treat it naturally as part of their established personality. Vary your prose and opening sentences every week; NEVER start narratives with repetitive cliché openers like "True to form" or "In classic fashion", and NEVER mix English idioms into Portuguese text.
- Keep matchModifiers deltas between -5 and +5 (typical strong effect is +2 or -2; huge tactical/psychological swing is +3 or -3). Duration 1 to 3 weeks.
- Keep teamMoraleDelta / boardConfidenceDelta / fanSupportDelta between -18 and +18.
- Only include a transfer in "transfers" if the club can realistically afford it within budgetM and the selling club/player would plausibly agree. Otherwise narrate negotiations/counter-offers in inboxMessages.
- REALISTIC SPORTS JOURNALISM: In newsHeadlines, news bodies, and media quotes, NEVER mention game mechanics or numeric attributes (no "OVR", "+2 OVR", "ATK/MID/DEF", "morale +5", etc.) — write naturally like real football journalists.
- Keep responses tight, punchy, and fun.`;

function buildUserPrompt(state: GameState, directives: string[]): string {
  const club = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  const rank = getClubRank(state.clubs, club.id);
  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === club.id || f.awayClubId === club.id)
  );

  let nextMatchInfo = 'Season complete.';
  if (nextFixture) {
    const isHome = nextFixture.homeClubId === club.id;
    const opp = state.clubs[isHome ? nextFixture.awayClubId : nextFixture.homeClubId];
    const oppRank = getClubRank(state.clubs, opp.id);
    const isRival = club.rivals.includes(opp.id);
    const oppStars = [...opp.players]
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 4)
      .map((p) => `${p.name} (${p.position} ${p.rating})`)
      .join(', ');
    nextMatchInfo = `${isHome ? 'HOME' : 'AWAY'} vs ${opp.name} (#${oppRank}, Manager: ${opp.manager}, Morale: ${opp.morale}${isRival ? ', FIERCE RIVAL' : ''}). Key players: ${oppStars}`;
  }

  const squadLines = club.players
    .map(
      (p) =>
        `${p.isStarter ? '[XI]' : '[SUB]'} ${p.name} (${p.position}, ${p.age}y, OVR ${p.rating}, Morale ${p.morale}, Fit ${p.fitness}%, Form ${p.form >= 0 ? '+' : ''}${p.form.toFixed(1)}, £${p.valueM}M${p.injuredWeeks ? `, INJ ${p.injuredWeeks}w` : ''}${p.suspendedWeeks ? `, SUSP ${p.suspendedWeeks}w` : ''})`
    )
    .join('\n');

  const storylines = state.storylines.length
    ? state.storylines.map((s) => `- [${s.severity.toUpperCase()}] ${s.title}: ${s.summary}`).join('\n')
    : 'None';

  const recentNews = state.news
    .slice(0, 4)
    .map((n) => `- (W${n.week} ${n.outlet}) ${n.headline}`)
    .join('\n');

  const activeMods = state.modifiers.length
    ? state.modifiers
        .map(
          (m) =>
            `- ${state.clubs[m.targetClubId]?.shortName ?? m.targetClubId}: ${m.label} (${m.remainingWeeks}w left)`
        )
        .join('\n')
    : 'None';

  const recentDirectives = state.actionLog
    .slice(0, 5)
    .map((a) => `- W${a.week}: "${a.directives.join(' | ').slice(0, 140)}"`)
    .join('\n');

  return `SEASON ${state.season} | MATCHWEEK ${state.week} of ${state.maxWeeks}
LEAGUE: ${league.name} (${league.country}) | LOCAL MEDIA: ${league.mediaOutlets.join(', ')}
CLUB: ${club.name} (#${rank} in ${league.name}, ${club.points} pts, Form: ${club.recentForm.join('') || 'None'})
MANAGER: ${state.managerName}
BUDGET: £${club.budgetM}M | MORALE: ${club.morale}/100 | BOARD CONFIDENCE: ${club.boardConfidence}/100 | FANS: ${club.fanSupport}/100
BOARD EXPECTATION: ${club.boardExpectation}
TACTICS: ${club.tactics.formation} | ${club.tactics.mentality} | ${club.tactics.pressing}
NEXT MATCH (UPCOMING — NOT PLAYED YET): ${nextMatchInfo}

SQUAD:
${squadLines}

ACTIVE STORYLINES:
${storylines}

ACTIVE MATCH MODIFIERS:
${activeMods}

RECENT HEADLINES:
${recentNews}

MANAGER'S ESTABLISHED PUBLIC PERSONA (recent past directives — press & squad are already familiar with this style):
${recentDirectives || 'First week in charge — media are still getting to know the manager.'}

PLAYER DIRECTIVES FOR MATCHWEEK ${state.week}:
${directives.map((d, i) => `${i + 1}. ${d}`).join('\n')}

Adjudicate these directives and return ONLY the JSON response.`;
}

function parseJsonResponse(raw: string): AIAdjudicationResult {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as AIAdjudicationResult;
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
  let lastRes: Response | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, init);
    if (res.status !== 503 && res.status !== 429) {
      return res;
    }
    lastRes = res;
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  return lastRes!;
}

function runDemoAdjudication(state: GameState, directives: string[]): AIAdjudicationResult {
  const club = state.clubs[state.userClubId];
  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === club.id || f.awayClubId === club.id)
  );
  const opp = nextFixture
    ? state.clubs[
        nextFixture.homeClubId === club.id ? nextFixture.awayClubId : nextFixture.homeClubId
      ]
    : undefined;

  const combined = directives.join(' ').toLowerCase();
  const effects: AIAdjudicationResult['effects'] = {
    teamMoraleDelta: 0,
    boardConfidenceDelta: 0,
    fanSupportDelta: 0,
    budgetDeltaM: 0,
    playerUpdates: [],
    transfers: [],
    matchModifiers: [],
    newStorylines: [],
  };

  const narrativeParts: string[] = [];
  const headlines: AIAdjudicationResult['headlines'] = [];
  const inboxMessages: AIAdjudicationResult['inboxMessages'] = [];

  if (/press|media|leak|mind game|psych|trash|mock|critic|provoke/.test(combined)) {
    const success = Math.random() > 0.3;
    if (success && opp) {
      narrativeParts.push(
        `Your sharp comments in the pre-match media circuit dominated the back pages. ${opp.manager} visibly bristled in their press conference, snapping at reporters and putting extra pressure on ${opp.name}'s backline ahead of Matchweek ${state.week}.`
      );
      effects.matchModifiers!.push({
        target: 'next_opponent',
        label: 'Rattled by pre-match mind games',
        attackDelta: -1,
        midfieldDelta: -1,
        defenseDelta: -2,
        moraleBoost: -5,
        durationWeeks: 1,
      });
      effects.fanSupportDelta! += 4;
      headlines.push({
        outlet: 'Sky Sports',
        headline: `${state.managerName} sparks war of words with ${opp.manager} ahead of clash`,
        body: `Mind games are in full swing as ${club.name} turn up the heat on ${opp.name}.`,
        category: 'media',
      });
    } else {
      narrativeParts.push(
        `Your attempt to stir the pot in the press backfired slightly—pundits called it a distraction and ${opp?.name ?? 'rivals'} used your quotes as bulletin-board material.`
      );
      effects.boardConfidenceDelta! -= 3;
      if (opp) {
        effects.matchModifiers!.push({
          target: 'next_opponent',
          label: 'Fired up by bulletin-board quotes',
          attackDelta: 2,
          midfieldDelta: 0,
          defenseDelta: 1,
          moraleBoost: 5,
          durationWeeks: 1,
        });
      }
      headlines.push({
        outlet: 'TalkSPORT',
        headline: `Did ${state.managerName} just hand ${opp?.name ?? 'rivals'} free motivation?`,
        body: `Pundits question the timing of ${club.name}'s outspoken press briefing.`,
        category: 'media',
      });
    }
  }

  if (/train|drill|set piece|tactic|video|press|defen|attack|shoot|finish/.test(combined)) {
    const focusDefense = /defen|low block|compact|backline/.test(combined);
    const focusAttack = /attack|shoot|finish|set piece|corner|counter/.test(combined);
    narrativeParts.push(
      `At the training ground, you ran an intensive tactical block tailored specifically for ${opp?.name ?? 'the upcoming fixture'}. The squad looked razor-sharp in the final session, though the intensity took a small toll on legs.`
    );
    effects.matchModifiers!.push({
      target: 'user',
      label: focusDefense
        ? 'Drilled defensive shape'
        : focusAttack
        ? 'Clinical attacking & set-piece drills'
        : 'Intense tactical preparation',
      attackDelta: focusAttack ? 3 : 1,
      midfieldDelta: 1,
      defenseDelta: focusDefense ? 3 : 0,
      moraleBoost: 3,
      durationWeeks: 1,
    });
    effects.teamMoraleDelta! += 3;
    inboxMessages.push({
      sender: 'Assistant Manager',
      role: 'First-Team Coach',
      subject: 'Training Ground Report',
      body: `The lads responded brilliantly to the extra tactical sessions this week. Expect a noticeable edge in our ${focusDefense ? 'defensive organization' : 'final-third execution'} on matchday.`,
      tone: 'positive',
    });
  }

  if (/board|budget|fund|money|sponsor|owner|investor/.test(combined)) {
    const grant = Math.round(5 + Math.random() * 10);
    narrativeParts.push(
      `You held a tense boardroom summit making the case for immediate backing. After reviewing commercial projections, the board agreed to unlock an extra £${grant}M, though they reminded you expectations remain high.`
    );
    effects.budgetDeltaM! += grant;
    effects.boardConfidenceDelta! -= 2;
    inboxMessages.push({
      sender: 'Board of Directors',
      role: 'Club Ownership',
      subject: `Additional £${grant}M Approved`,
      body: `We have approved £${grant}M in additional funds following your presentation. Spend it wisely—results on the pitch must justify this outlay.`,
      tone: 'neutral',
    });
  }

  if (/sign|buy|bid|transfer|scout|offer|target/.test(combined)) {
    narrativeParts.push(
      `Your recruitment team opened talks across Europe following your transfer directive. Agents confirmed strong interest in joining ${club.name}, though selling clubs are playing hardball on the fee. (Tip: connect a free Gemini API key in Settings for full live transfer negotiations with real players!)`
    );
    effects.fanSupportDelta! += 2;
    headlines.push({
      outlet: 'Fabrizio Romano',
      headline: `${club.name} active in the market as ${state.managerName} pushes for reinforcements`,
      body: `Contacts ongoing this week—${club.name} exploring options within their £${club.budgetM}M budget.`,
      category: 'transfer',
    });
  }

  if (narrativeParts.length === 0) {
    narrativeParts.push(
      `You executed your directive decisively inside ${club.stadium}: "${directives.join('; ')}". The dressing room took notice of your hands-on leadership, giving the squad a focused edge heading into Matchweek ${state.week}.`
    );
    effects.teamMoraleDelta! += 4;
    effects.matchModifiers!.push({
      target: 'user',
      label: 'Managerial galvanizing boost',
      attackDelta: 1,
      midfieldDelta: 2,
      defenseDelta: 1,
      moraleBoost: 4,
      durationWeeks: 1,
    });
    headlines.push({
      outlet: 'The Athletic',
      headline: `Inside ${state.managerName}'s busy week at ${club.name}`,
      body: `Sources at the training ground report a renewed sense of purpose ahead of ${opp?.name ?? 'the weekend'}.`,
      category: 'drama',
    });
  }

  return {
    narrative: narrativeParts.join('\n\n'),
    headlines,
    inboxMessages,
    effects,
    tokensUsed: { input: 0, output: 0 },
  };
}

export async function adjudicateDirectives(
  state: GameState,
  directives: string[],
  settings: AISettings
): Promise<AIAdjudicationResult> {
  if (settings.provider === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 550));
    return runDemoAdjudication(state, directives);
  }

  const userPrompt = buildUserPrompt(state, directives);

  if (settings.provider === 'gemini') {
    const model = settings.model || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const res = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT + langBlock(settings.language) }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.85,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = parseJsonResponse(text);
    const usage = data?.usageMetadata;
    parsed.tokensUsed = {
      input: usage?.promptTokenCount ?? 0,
      output: usage?.candidatesTokenCount ?? 0,
    };
    return parsed;
  }

  // OpenRouter or OpenAI (OpenAI-compatible Chat Completions)
  const endpoint =
    settings.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

  const defaultModel =
    settings.provider === 'openrouter' ? 'google/gemini-2.5-flash' : 'gpt-4o-mini';

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
      ...(settings.provider === 'openrouter'
        ? { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Pax Football' }
        : {}),
    },
    body: JSON.stringify({
      model: settings.model || defaultModel,
      temperature: 0.85,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT + langBlock(settings.language) },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${settings.provider} API error (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('LLM returned an empty response.');
  }

  const parsed = parseJsonResponse(text);
  parsed.tokensUsed = {
    input: data?.usage?.prompt_tokens ?? 0,
    output: data?.usage?.completion_tokens ?? 0,
  };
  return parsed;
}

const CHAT_SYSTEM_PROMPT = `You are roleplaying a specific football figure in "Pax Football" (Football Manager meets Pax Historia) across Europe's and South America's top leagues.
Respond strictly IN CHARACTER as the contact (other club's manager, a player, a football agent, the club's Chief Scout, the Sports Psychologist, the Club Chairman, or a Commercial Sponsor Representative).

RULES:
1. Stay strictly authentic to the contact's PERSONALITY ARCHETYPE, traits, club rivalry, leverage, current relationship score (-100 hostile to +100 ally), and the level of formality already established in CONVERSATION HISTORY (warm & first-name casual if Friendly/Ally with prior chats; formal if Neutral first-time contact; sharp/guarded if Cold/Hostile). Different personalities MUST react very differently to the same approach (e.g., a Fiery Mind-Gamer claps back aggressively, a Star Ego craves praise and hates criticism, a Loyal Professional respects honesty, a Shark Negotiator drives a ruthless bargain).
1b. WORLD AWARENESS: Pay close attention to MEMORIES ABOUT THE USER and RECENT MEDIA HEADLINES below. If the manager recently spoke ill of you, praised you, or stirred up drama involving your club in the press or directives, you KNOW about it and should bring it up directly in character!
2. Keep replies punchy, natural, and conversational (2 to 5 sentences, or a crisp bullet list if the Chief Scout is recommending real players).
3. Keep mechanical effects MODEST and REALISTIC—do NOT hand out huge morale boosts for generic flattery or empty pep talks:
   - Single-chat morale shifts should usually be 0 to +4 (or negative if you say something insensitive, micromanage, or over-talk).
   - If the manager has already messaged this person 2+ times this week (see MESSAGES THIS WEEK), get noticeably impatient, skeptical, or annoyed at micromanagement ("Boss, we've already talked about this—let's do our talking on the pitch!").
   - Rival manager mind games -> can rattle them (small -1 or -2 matchModifier) OR backfire and fire them up.
   - Negotiating with an agent or rival manager -> push back on lowball offers, counter-offer realistically, and ALWAYS discuss BOTH the transfer fee/installments AND personal terms (weekly wage & contract length) when representing a player. CRITICAL: NEVER set "effects.budgetDeltaM" (ALWAYS leave it 0!), NEVER populate "effects.transfers" (ALWAYS leave it []!), and NEVER emit a "transfer" headline claiming a signing is completed! Money and transfers ONLY happen when the manager clicks the confirmation popup button in the UI. When both sides agree on fee and terms, simply confirm the numbers clearly in your reply and tell the manager to click the confirmation button at the top of the chat to sign the official paperwork.
   - Talking to Chief Scout -> recommend real players from the scouting database or provide an opposition tactical dossier.
   - Talking to Board -> realistically grant/deny extra funds or adjust boardConfidenceDelta.
4. Return ONLY valid JSON matching this schema (no markdown fences):
{
  "reply": "Your in-character reply to the manager.",
  "relationshipDelta": 0,
  "mood": "1-2 word current mood (e.g. 'Intrigued', 'Rattled', 'Fired Up', 'Skeptical', 'Delighted')",
  "headlines": [
    {
      "outlet": "Media outlet name",
      "headline": "Short realistic headline (ONLY include this array item if genuinely newsworthy; otherwise leave headlines as [])",
      "body": "1-2 sentence article snippet",
      "category": "transfer | drama | match | board | media"
    }
  ],
  "effects": {
    "teamMoraleDelta": 0,
    "boardConfidenceDelta": 0,
    "fanSupportDelta": 0,
    "budgetDeltaM": 0,
    "playerUpdates": [
      {
        "playerName": "Exact Player Name",
        "moraleDelta": 0,
        "formDelta": 0,
        "fitnessDelta": 0
      }
    ],
    "transfers": [
      {
        "type": "sign | sell",
        "playerName": "Exact Player Name",
        "position": "GK | DEF | MID | FWD",
        "age": 23,
        "rating": 82,
        "feeM": 25,
        "otherClubName": "Other Club Name (Seller if sign, Buyer if sell)"
      }
    ],
    "matchModifiers": [
      {
        "target": "user | next_opponent | club",
        "clubName": "Optional if target is club",
        "label": "REQUIRED short descriptive name (e.g. 'Rattled by mind games')",
        "attackDelta": 0,
        "midfieldDelta": 0,
        "defenseDelta": 0,
        "moraleBoost": 0,
        "durationWeeks": 1
      }
    ],
    "newStorylines": [
      {
        "title": "Short storyline title (ONLY include if major drama starts; otherwise leave newStorylines as [])",
        "summary": "1 sentence summary",
        "severity": "low | medium | high"
      }
    ],
    "resolvedStorylineTitles": []
  }
}`;

function buildChatUserPrompt(
  state: GameState,
  thread: ConversationThread,
  userMessage: string
): string {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[state.userLeagueId];
  const userRank = getClubRank(state.clubs, userClub.id);

  const msgsThisWeek =
    thread.lastUpdatedWeek === state.week ? thread.messagesThisWeek ?? 0 : 0;
  let contactContext = `CONTACT: ${thread.contactName} | ROLE: ${thread.role} | CATEGORY: ${thread.category} | RELATIONSHIP: ${thread.relationship}/100 | MESSAGES THIS WEEK: ${msgsThisWeek}`;
  if (thread.personality) {
    contactContext += `\nPERSONALITY: ${thread.personality.archetype} (${thread.personality.traits.join(', ')}) — BEHAVIORAL GUIDE: ${thread.personality.guidance}`;
  }

  if (thread.clubId && state.clubs[thread.clubId]) {
    const c = state.clubs[thread.clubId];
    const cLeague = state.leagues[c.leagueId];
    const isRival = userClub.rivals.includes(c.id);
    const stars = [...c.players]
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 5)
      .map((p) => `${p.name} (${p.position}, ${p.age}y, OVR ${p.rating}, £${p.valueM}M)`)
      .join(', ');
    contactContext += `\nCONTACT'S CLUB: ${c.name} (${cLeague.name}, #${getClubRank(state.clubs, c.id)}, Budget £${c.budgetM}M${isRival ? ', FIERCE RIVAL' : ''}). Key players: ${stars}`;
  }

  if (thread.category === 'player' || thread.category === 'agent') {
    const targetName = thread.contactName.replace(/\s*\(Agent\)$/i, '').trim();
    const club = thread.clubId ? state.clubs[thread.clubId] : userClub;
    const p = club?.players.find((pl) => pl.name.toLowerCase().includes(targetName.toLowerCase()));
    if (p) {
      contactContext += `\nPLAYER PROFILE: ${p.name} | ${p.position} | Age ${p.age} | OVR ${p.rating} | Value £${p.valueM}M | Wage £${p.wageK}k/w | Morale ${p.morale} | Form ${p.form.toFixed(1)} | ${p.isStarter ? 'Starter' : 'Sub'} | Goals ${p.goals}, Assists ${p.assists}`;
      if (p.retiringAtSeasonEnd) {
        contactContext += `\nRETIREMENT ANNOUNCED: ${p.name} ALREADY officially announced he is retiring at the end of the ${state.season} season (he already sent the manager a formal letter about it!). Do NOT say "I haven't decided yet" — acknowledge your announced retirement honestly!${
          p.promisedStaffRole
            ? ` You have also already agreed to join the coaching staff as ${p.promisedStaffRole} after retiring.`
            : ` You are open to discussing a future coaching staff role at the club.`
        }`;
      }
      if (club && club.id !== userClub.id) {
        const sellerLg = state.leagues[club.leagueId];
        const prestige = computeTransferPrestigeGap(
          userClub,
          club,
          userLeague,
          sellerLg,
          p.rating
        );
        const wageBump =
          prestige.difficulty === 'very_hard'
            ? 1.35
            : prestige.difficulty === 'hard'
              ? 1.2
              : prestige.difficulty === 'even'
                ? 1.1
                : 1.05;
        const expectedWageK = Math.max(
          5,
          Math.round(Math.max(p.wageK, fairWeeklyWageK(p.rating, p.age)) * wageBump)
        );
        contactContext += `\nPERSONAL TERMS & WAGES: ${p.name} currently earns £${p.wageK}k/w. Expected weekly wage at ${userClub.name}: ~£${expectedWageK}k/w (3-year contract). As ${p.name}'s agent/camp, you MUST actively negotiate personal terms (weekly wage & contract length) in addition to the transfer fee/installments — do not ignore wages!`;
        if (prestige.difficulty === 'very_hard' || prestige.difficulty === 'hard') {
          const expectedFee = Number((p.valueM * prestige.prestigeMult).toFixed(1));
          contactContext += `\nTRANSFER PRESTIGE GAP (${prestige.difficulty.toUpperCase()}): Buyer ${userClub.name} (${userLeague.name}, Tier ${userLeague.tier}, Rep ${userClub.reputation}) vs Current Club ${club.name} (${sellerLg?.name ?? ''}, Tier ${sellerLg?.tier ?? 1}, Rep ${club.reputation}). Moving here is a MAJOR STEP DOWN for ${p.name}! Be VERY reluctant to accept standard market value — demand a much more enticing offer (~£${expectedFee}M+ fee and ~£${expectedWageK}k/w wages) before agreeing! Structured yearly installments (1-3 years) are allowed if realistic for the buyer's finances.`;
        } else if (prestige.difficulty === 'step_up') {
          contactContext += `\nTRANSFER PRESTIGE APPEAL (STEP UP): Joining ${userClub.name} (${userLeague.name}) is an exciting step up from ${club.name} — the player is genuinely eager if the fee and wages (~£${expectedWageK}k/w) are reasonable.`;
        }
      }
      const existingBids = (state.transferBids ?? []).filter(
        (b) => b.playerId === p.id || b.playerName.toLowerCase() === p.name.toLowerCase()
      );
      if (existingBids.length > 0) {
        const b = existingBids[0];
        contactContext += `\nLATEST OFFICIAL BID STATUS: ${b.status.toUpperCase()} (Offered £${b.offeredFeeM}M${b.counterFeeM ? `, Counter £${b.counterFeeM}M` : ''})`;
      }
    }
  }

  if (thread.category === 'manager' && thread.clubId) {
    const live = (state.incomingOffers ?? []).filter(
      (o) => o.fromClubId === thread.clubId && o.status === 'pending'
    );
    if (live.length > 0) {
      contactContext += `\nLIVE OFFERS FOR USER'S LISTED PLAYERS: ${live
        .map((o) => `${o.playerName} (OVR ${o.rating}) — your current offer £${o.offerM}M, your absolute maximum £${o.ceilingM}M (never reveal it)`)
        .join('; ')}. Haggle in character. Only agree a sale by adding a type "sell" object to effects.transfers (feeM in millions, never above your maximum).`;
    }
  }

  if (thread.category === 'sponsor') {
    const fin = computeClubFinances(userClub, state.clubStaff ?? [], userLeague, state);
    const slotMatch = thread.id.match(/^sp_(shirt|kit|sleeve)_/);
    const slot = (slotMatch?.[1] as 'shirt' | 'kit' | 'sleeve') ?? 'shirt';
    const deal = fin.sponsorships.find((s) => s.slot === slot);
    const alreadyDone = userClub.sponsorBoosts?.[slot]?.negotiatedSeason === state.season;
    contactContext += `\nSPONSORSHIP NEGOTIATION CONTEXT:
- Brand: ${deal?.brand ?? thread.contactName} | Slot: ${slot} | Current Payout: £${deal?.weeklyK ?? 30}k/w (£${deal?.annualM ?? 1.5}M/yr) | Years Left: ${deal?.yearsRemaining ?? 2}
- Club Leverage: Fan Support ${userClub.fanSupport}/100, League Rank #${userRank}, Recent Form: ${userClub.recentForm.join('') || 'None'}, Stadium Fill: ${fin.attendancePct}%
- Already Renegotiated This Season: ${alreadyDone ? 'YES (politely hold firm until next season)' : 'NO'}
- NEGOTIATION RULE: Negotiate like a real corporate Commercial Director! Push back if the manager asks for an unrealistic raise or if fan support/form is weak. When you and the manager reach an explicit agreement on an upgrade, include "sponsorAgreement": { "slot": "${slot}", "increasePct": <10-35>, "extraYears": <1-2> } inside "effects" so the contract is officially signed and updated immediately!`;
  }

  if (thread.category === 'scout') {
    const msgLower = userMessage.toLowerCase();
    const countryMatchers: Array<[RegExp, string]> = [
      [/brasil|brazil|brasileir|sul-?americ|south americ/i, 'Brazil'],
      [/argentin|sul-?americ|south americ/i, 'Argentina'],
      [/inglaterra|england|premier|championship/i, 'England'],
      [/espanh|spain|la liga/i, 'Spain'],
      [/it[aá]l|serie a|serie b/i, 'Italy'],
      [/alemanha|germany|bundesliga/i, 'Germany'],
      [/fran[cç]|ligue/i, 'France'],
      [/portugal|primeira/i, 'Portugal'],
      [/holand|netherland|dutch|eredivisie|eerste/i, 'Netherlands'],
    ];
    const requestedCountries = countryMatchers
      .filter(([re]) => re.test(msgLower))
      .map(([, country]) => country);

    // Parse requested positions (GK, DEF, MID, FWD)
    const requestedPositions = new Set<string>();
    if (/\b(gk|goalkeeper|keeper|goleiro)\b/i.test(msgLower)) requestedPositions.add('GK');
    if (/\b(def|defender|defenders|cb|rb|lb|full-?back|centre-?back|center-?back|zagueir|lateral|defens)/i.test(msgLower)) {
      requestedPositions.add('DEF');
    }
    if (/\b(mid|midfielder|midfielders|cm|cdm|cam|meia|meio-?camp|volante)/i.test(msgLower)) {
      requestedPositions.add('MID');
    }
    if (/\b(fwd|forward|forwards|striker|strikers|winger|wingers|st|lw|rw|atacante|ponta|centroavante)/i.test(msgLower)) {
      requestedPositions.add('FWD');
    }

    // Parse requested age bracket
    const wantsYoung = /\b(young|youth|wonderkid|u21|u23|prospect|teen|jovem|jovens|promessa|novo)\b/i.test(msgLower);
    const wantsVeteran = /\b(veteran|experienced|older|experiente|veterano)\b/i.test(msgLower);

    // Parse requested OVR range (e.g. "67-73", "70 to 78", "75+")
    const rangeMatch = msgLower.match(/\b([5-9]\d)\s*(?:-|–|to|a)\s*([5-9]\d)\b/);
    const minOvrMatch = !rangeMatch ? msgLower.match(/\b([5-9]\d)\s*\+/) : null;
    const minOvr = rangeMatch
      ? Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]))
      : minOvrMatch
        ? Number(minOvrMatch[1])
        : null;
    const maxOvr = rangeMatch ? Math.max(Number(rangeMatch[1]), Number(rangeMatch[2])) : null;

    const budgetCeiling = Math.max(userClub.budgetM * 1.6, 5);
    const allCandidates = Object.values(state.clubs)
      .filter((c) => c.id !== userClub.id)
      .flatMap((c) => {
        const lg = state.leagues[c.leagueId];
        return c.players
          .filter((p) => {
            if (requestedPositions.size > 0 && !requestedPositions.has(p.position)) return false;
            if (minOvr !== null && p.rating < minOvr - 1) return false;
            if (maxOvr !== null && p.rating > maxOvr + 1) return false;
            if (wantsYoung && p.age > 24) return false;
            if (wantsVeteran && p.age < 29) return false;
            return p.valueM <= budgetCeiling + 4;
          })
          .map((p) => ({
            player: p,
            club: c,
            league: lg,
            isReal: !p.id.includes('_fill_'),
            matchesRegion:
              requestedCountries.length > 0 && requestedCountries.includes(lg?.country ?? ''),
            exactOvr:
              (minOvr === null || p.rating >= minOvr) && (maxOvr === null || p.rating <= maxOvr),
            exactAge: (!wantsYoung || p.age <= 22) && (!wantsVeteran || p.age >= 31),
          }));
      });

    // If strict filters returned too few players, widen value cap slightly
    const poolToUse =
      allCandidates.length >= 6
        ? allCandidates
        : Object.values(state.clubs)
            .filter((c) => c.id !== userClub.id)
            .flatMap((c) => {
              const lg = state.leagues[c.leagueId];
              return c.players
                .filter((p) => (requestedPositions.size === 0 || requestedPositions.has(p.position)) && p.valueM <= budgetCeiling + 15)
                .map((p) => ({
                  player: p,
                  club: c,
                  league: lg,
                  isReal: !p.id.includes('_fill_'),
                  matchesRegion:
                    requestedCountries.length > 0 && requestedCountries.includes(lg?.country ?? ''),
                  exactOvr:
                    (minOvr === null || p.rating >= minOvr) && (maxOvr === null || p.rating <= maxOvr),
                  exactAge: (!wantsYoung || p.age <= 23) && (!wantsVeteran || p.age >= 30),
                }));
            });

    poolToUse.sort((a, b) => {
      if (a.exactOvr !== b.exactOvr) return a.exactOvr ? -1 : 1;
      if (a.exactAge !== b.exactAge) return a.exactAge ? -1 : 1;
      if (a.matchesRegion !== b.matchesRegion) return a.matchesRegion ? -1 : 1;
      const aAfford = a.player.valueM <= userClub.budgetM + 2 ? 1 : 0;
      const bAfford = b.player.valueM <= userClub.budgetM + 2 ? 1 : 0;
      if (aAfford !== bAfford) return bAfford - aAfford;
      if (a.isReal !== b.isReal) return a.isReal ? -1 : 1;
      return b.player.rating - a.player.rating || a.player.age - b.player.age;
    });

    // Diversify across clubs AND requested positions so every requested position gets represented
    const clubCounts: Record<string, number> = {};
    const posCounts: Record<string, number> = {};
    const maxPerPos = requestedPositions.size >= 2 ? Math.ceil(28 / requestedPositions.size) : 28;
    const picked: string[] = [];
    for (const item of poolToUse) {
      if (picked.length >= 28) break;
      const cnt = clubCounts[item.club.id] ?? 0;
      if (cnt >= 2) continue;
      const pCnt = posCounts[item.player.position] ?? 0;
      if (pCnt >= maxPerPos) continue;
      clubCounts[item.club.id] = cnt + 1;
      posCounts[item.player.position] = pCnt + 1;
      picked.push(
        `${item.player.name} (${item.club.name}, ${item.league?.country ?? ''}, ${item.player.position}, ${item.player.age}y, OVR ${item.player.rating}, £${item.player.valueM}M, £${item.player.wageK}k/w)`
      );
    }

    // Also include up to 4 matching Free Agents
    const matchingFas = (state.freeAgents ?? [])
      .filter((fa) => {
        if (requestedPositions.size > 0 && !requestedPositions.has(fa.position)) return false;
        if (minOvr !== null && fa.rating < minOvr - 1) return false;
        if (maxOvr !== null && fa.rating > maxOvr + 1) return false;
        if (wantsYoung && fa.age > 24) return false;
        return true;
      })
      .slice(0, 4)
      .map((fa) => `${fa.name} (FREE AGENT, ${fa.nationality ?? ''}, ${fa.position}, ${fa.age}y, OVR ${fa.rating}, £0M, £${fa.wageK}k/w)`);

    contactContext += `\nAVAILABLE SCOUTING DATABASE (CRITICAL — ONLY recommend players from this exact list using their EXACT full name, club, age, OVR, and value; NEVER invent player names not listed here): ${[...picked, ...matchingFas].join('; ')}`;
  }

  const nextFixture = state.fixtures.find(
    (f) =>
      f.week === state.week &&
      !f.played &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  const nextOpp = nextFixture
    ? state.clubs[
        nextFixture.homeClubId === userClub.id ? nextFixture.awayClubId : nextFixture.homeClubId
      ]
    : undefined;

  const history = thread.messages
    .slice(-8)
    .map((m) => `${m.sender === 'user' ? state.managerName : thread.contactName}: ${m.text}`)
    .join('\n');

  const memoriesBlock =
    thread.memories && thread.memories.length > 0
      ? thread.memories.map((m) => `- ${m}`).join('\n')
      : 'None';

  const recentHeadlines = state.news
    .slice(0, 6)
    .map((n) => `- (W${n.week} ${n.outlet}) ${n.headline}`)
    .join('\n');

  const activeStories = state.storylines.length
    ? state.storylines.map((s) => `- ${s.title}: ${s.summary}`).join('\n')
    : 'None';

  return `SEASON ${state.season} | MATCHWEEK ${state.week}/${state.maxWeeks}
USER MANAGER: ${state.managerName} of ${userClub.name} (${userLeague.name}, #${userRank}, Budget £${userClub.budgetM}M, Morale ${userClub.morale}, Board ${userClub.boardConfidence})
NEXT MATCH: ${nextOpp ? `vs ${nextOpp.name} (Manager: ${nextOpp.manager})` : 'None'}

${contactContext}

MEMORIES ABOUT ${state.managerName} (things they publicly said/did involving you):
${memoriesBlock}

RECENT MEDIA HEADLINES & WORLD EVENTS:
${recentHeadlines || 'None'}

ACTIVE STORYLINES:
${activeStories}

CONVERSATION HISTORY:
${history || '(New conversation)'}

NEW MESSAGE FROM ${state.managerName}:
"${userMessage}"

Respond in character and return ONLY valid JSON.`;
}

function runDemoChat(
  state: GameState,
  thread: ConversationThread,
  userMessage: string
): AIChatResult {
  const userClub = state.clubs[state.userClubId];
  const lower = userMessage.toLowerCase();

  if (thread.category === 'sponsor') {
    const slotMatch = thread.id.match(/^sp_(shirt|kit|sleeve)_/);
    const slot = (slotMatch?.[1] as 'shirt' | 'kit' | 'sleeve') ?? 'shirt';
    const alreadyDone = userClub.sponsorBoosts?.[slot]?.negotiatedSeason === state.season;
    const askingDeal = /deal|agree|sign|accept|fechad|aceit|assin|aument|raise|boost|20%|15%|25%|exten/i.test(lower);
    if (alreadyDone) {
      return {
        reply: `We've already upgraded our ${slot} partnership for ${state.season}, ${state.managerName}. Let's revisit the numbers next season once we see how the campaign finishes.`,
        relationshipDelta: 0,
        mood: 'Firm',
        effects: {},
        tokensUsed: { input: 0, output: 0 },
      };
    }
    if (askingDeal && userClub.fanSupport >= 58) {
      const pct = userClub.fanSupport >= 78 ? 22 : 15;
      return {
        reply: `You drive a hard bargain, ${state.managerName}. Given the strong supporter backing at ${userClub.name} (${userClub.fanSupport}/100), we're ready to sign a +${pct}% payout increase with a 1-year extension right now!`,
        relationshipDelta: 8,
        mood: 'Pleased',
        effects: {
          sponsorAgreement: { slot, increasePct: pct, extraYears: 1 },
        },
        tokensUsed: { input: 0, output: 0 },
      };
    }
    return {
      reply: `Good to meet you, ${state.managerName}. Our board values our partnership with ${userClub.name}, and we're open to discussing a commercial upgrade if you can show us strong supporter engagement and results. Make us a concrete proposal!`,
      relationshipDelta: 3,
      mood: 'Interested',
      effects: {},
      tokensUsed: { input: 0, output: 0 },
    };
  }

  if (thread.category === 'scout') {
    const budget = userClub.budgetM;
    const candidates = Object.values(state.clubs)
      .filter((c) => c.id !== userClub.id)
      .flatMap((c) => c.players.map((p) => ({ ...p, clubName: c.name })))
      .filter((p) => p.valueM <= budget && p.rating >= 79)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 4);

    const list = candidates
      .map((p) => `• ${p.name} (${p.clubName}, ${p.position}, ${p.age}y, OVR ${p.rating}, ~£${p.valueM}M)`)
      .join('\n');

    return {
      reply: `I've pulled a quick shortlist within our £${budget}M budget across Europe:\n${list}\n\nOpen a chat with any of their agents or managers in the Contacts tab to start negotiating! (Connect a free Gemini API key in Settings for deep custom scouting & tactical dossiers.)`,
      relationshipDelta: 4,
      mood: 'Helpful',
      effects: {
        matchModifiers: [
          {
            target: 'user',
            label: 'Scout opposition notes',
            attackDelta: 1,
            midfieldDelta: 0,
            defenseDelta: 1,
            moraleBoost: 0,
            durationWeeks: 1,
          },
        ],
      },
      tokensUsed: { input: 0, output: 0 },
    };
  }

  if (thread.category === 'manager') {
    const aggressive = /beat|crush|weak|scared|sack|fraud|overrated|mind/.test(lower);
    return {
      reply: aggressive
        ? `Save the big talk for the pitch, ${state.managerName}. My players don't need extra motivation, but you've just given them plenty. We'll see who's talking after 90 minutes.`
        : `Always interesting to hear from you, ${state.managerName}. If you're calling about a player, you know our valuations—don't waste my time with lowball bids.`,
      relationshipDelta: aggressive ? -10 : 3,
      mood: aggressive ? 'Rattled' : 'Guarded',
      effects: aggressive && thread.clubId
        ? {
            matchModifiers: [
              {
                target: 'club',
                clubName: thread.clubName,
                label: `${thread.contactName} rattled by mind games`,
                attackDelta: 0,
                midfieldDelta: -1,
                defenseDelta: -2,
                moraleBoost: -4,
                durationWeeks: 1,
              },
            ],
          }
        : {},
      tokensUsed: { input: 0, output: 0 },
    };
  }

  if (thread.category === 'player') {
    const positive = /believe|start|great|proud|trust|key|leader|thank/.test(lower);
    return {
      reply: positive
        ? `Appreciate that, boss. Hearing you back me like that means a lot—I'm ready to leave everything on the pitch this weekend.`
        : `I hear you, gaffer. I know I've got to step up my level if I want to keep my place in the XI. Watch me in training this week.`,
      relationshipDelta: positive ? 10 : -4,
      mood: positive ? 'Motivated' : 'Determined',
      effects: {
        playerUpdates: [
          {
            playerName: thread.contactName,
            moraleDelta: positive ? 8 : -2,
            formDelta: positive ? 0.6 : 0.3,
          },
        ],
      },
      tokensUsed: { input: 0, output: 0 },
    };
  }

  if (thread.category === 'agent') {
    return {
      reply: `My client is definitely intrigued by ${userClub.name}, ${state.managerName}. Put a serious offer on the table that matches their market value and we can get this done quickly. (Add your free Gemini API key in Settings for live transfer negotiations that actually complete deals!)`,
      relationshipDelta: 5,
      mood: 'Interested',
      effects: {},
      tokensUsed: { input: 0, output: 0 },
    };
  }

  // Board
  return {
    reply: `We appreciate you keeping us informed, ${state.managerName}. Keep results trending upward and we'll continue backing your vision at ${userClub.stadium}.`,
    relationshipDelta: 4,
    mood: 'Reassured',
    effects: { boardConfidenceDelta: 2 },
    tokensUsed: { input: 0, output: 0 },
  };
}

export async function sendContactMessage(
  state: GameState,
  thread: ConversationThread,
  userMessage: string,
  settings: AISettings
): Promise<AIChatResult> {
  if (settings.provider === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 450));
    return runDemoChat(state, thread, userMessage);
  }

  const userPrompt = buildChatUserPrompt(state, thread, userMessage);

  if (settings.provider === 'gemini') {
    const model = settings.model || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const res = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: CHAT_SYSTEM_PROMPT + langBlock(settings.language) }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.9,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response.');

    const cleaned = text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as AIChatResult;
    const usage = data?.usageMetadata;
    parsed.tokensUsed = {
      input: usage?.promptTokenCount ?? 0,
      output: usage?.candidatesTokenCount ?? 0,
    };
    return parsed;
  }

  const endpoint =
    settings.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

  const defaultModel =
    settings.provider === 'openrouter' ? 'google/gemini-2.5-flash' : 'gpt-4o-mini';

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
      ...(settings.provider === 'openrouter'
        ? { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Pax Football' }
        : {}),
    },
    body: JSON.stringify({
      model: settings.model || defaultModel,
      temperature: 0.9,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: CHAT_SYSTEM_PROMPT + langBlock(settings.language) },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${settings.provider} API error (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('LLM returned an empty response.');

  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as AIChatResult;
  parsed.tokensUsed = {
    input: data?.usage?.prompt_tokens ?? 0,
    output: data?.usage?.completion_tokens ?? 0,
  };
  return parsed;
}


const PRESS_SYSTEM_PROMPT = `You are the football media & dressing room simulator for a post-match press conference in "Pax Football".
The manager just answered a journalist's question right after full time.
Adjudicate how the press, fans, dressing room, and board react to the manager's quote.

RULES:
- Keep mechanical impacts realistic and modest (morale/fans/board deltas between -6 and +5; optional 1-week matchModifier between -2 and +2 if the manager made a bold promise or provoked rivals).
- MEDIA FAMILIARITY & PERSONA CONTINUITY: Check PAST PRESS QUOTES below. If the manager has already given eccentric, playful, deadpan, or fiery answers in earlier press conferences, journalists are ALREADY USED TO IT! Do NOT act shocked, stunned, or call the behavior "surprising/unexpected/bizarre" again. Instead, react with seasoned familiarity using fresh, varied phrasing every week (never repeat stock openers like "True to form" or "In trademark style", and never mix English idioms into Portuguese).
- Return ONLY valid JSON (no markdown fences):
{
  "narrative": "2-3 punchy sentences describing how journalists, fans, and players reacted to your quote.",
  "headlines": [
    {
      "outlet": "Media outlet name",
      "headline": "Punchy back-page headline quoting or reacting to the manager",
      "body": "1-2 sentence article snippet",
      "category": "media"
    }
  ],
  "inboxMessages": [],
  "effects": {
    "teamMoraleDelta": 0,
    "boardConfidenceDelta": 0,
    "fanSupportDelta": 0,
    "matchModifiers": [],
    "relationshipChanges": [
      {
        "targetType": "manager | player | board",
        "name": "Exact manager/club/player name if the quote criticized or praised them",
        "delta": -15,
        "reason": "Short reason"
      }
    ]
  }
}`;

export async function adjudicatePressConference(
  state: GameState,
  fixtureId: string,
  question: string,
  answer: string,
  settings: AISettings
): Promise<AIAdjudicationResult> {
  const fixture = state.fixtures.find((f) => f.id === fixtureId);
  const club = state.clubs[state.userClubId];
  const league = state.leagues[state.userLeagueId];
  const isPt = settings.language === 'pt-BR';

  if (settings.provider === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 400));
    const lower = answer.toLowerCase();
    const praising = /proud|great|team|lads|squad|orgulho|elenco|grupo|parabéns|torcida/.test(lower);
    const fiery = /ref|cheat|weak|beat|war|juiz|arbitragem|roubo|provoc|ninguém segura/.test(lower);

    return {
      narrative: isPt
        ? praising
          ? `Suas palavras de apoio repercutiram muito bem no vestiário do ${club.name}. A torcida aplaudiu a postura unida na coletiva.`
          : fiery
          ? `A declaração forte incendiou a sala de imprensa e dominou as manchetes esportivas. Os jogadores compraram a briga, mas a diretoria ficou atenta.`
          : `Sua resposta serena acalmou os ânimos da imprensa e transmitiu controle e maturidade à diretoria do ${club.name}.`
        : praising
        ? `Your supportive words landed warmly in the ${club.name} dressing room, and fans applauded your backing of the squad.`
        : fiery
        ? `Your fiery quote lit up the press room and dominated the back pages—firing up supporters while raising a few eyebrows on the board.`
        : `Your composed, measured response kept the media calm and reassured the ${club.name} board.`,
      headlines: [
        {
          outlet: league.mediaOutlets[0] ?? 'Sky Sports',
          headline: isPt
            ? `${state.managerName} repercute jogo do ${club.name}: "${answer.slice(0, 68)}"`
            : `${state.managerName} speaks out after ${club.name} clash: "${answer.slice(0, 68)}"`,
          body: isPt
            ? `A coletiva pós-jogo deu o tom para a próxima semana no ${club.stadium}.`
            : `Post-match comments set the tone ahead of next week at ${club.stadium}.`,
          category: 'media',
        },
      ],
      inboxMessages: [],
      effects: {
        teamMoraleDelta: praising ? 3 : fiery ? 2 : 1,
        fanSupportDelta: fiery ? 4 : praising ? 3 : 1,
        boardConfidenceDelta: fiery ? -2 : 2,
      },
      tokensUsed: { input: 0, output: 0 },
    };
  }

  const home = fixture ? state.clubs[fixture.homeClubId] : club;
  const away = fixture ? state.clubs[fixture.awayClubId] : club;
  const scoreline = fixture
    ? `${home?.name} ${fixture.homeGoals ?? 0} - ${fixture.awayGoals ?? 0} ${away?.name}`
    : '';

  const pastPressQuotes = state.fixtures
    .filter((f) => f.pressConferenceDone && f.pressConferenceReport?.answer && f.id !== fixtureId)
    .sort((a, b) => b.week - a.week)
    .slice(0, 5)
    .map((f) => `- W${f.week}: "${f.pressConferenceReport!.answer.slice(0, 120)}"`)
    .join('\n');

  const userPrompt = `LEAGUE: ${league.name} | LOCAL MEDIA: ${league.mediaOutlets.join(', ')}
MANAGER: ${state.managerName} (${club.name}) | MATCHWEEK ${state.week}
MATCH RESULT: ${scoreline}
PAST PRESS QUOTES BY ${state.managerName} (media already knows this manager's recurring style):
${pastPressQuotes || 'None yet — this is one of the manager\'s earliest press conferences.'}
JOURNALIST QUESTION: "${question}"
MANAGER'S ANSWER: "${answer}"

Adjudicate the press conference reaction and return ONLY valid JSON.`;

  if (settings.provider === 'gemini') {
    const model = settings.model || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const res = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: PRESS_SYSTEM_PROMPT + langBlock(settings.language) }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.85,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 240)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response.');
    const parsed = parseJsonResponse(text);
    const usage = data?.usageMetadata;
    parsed.tokensUsed = {
      input: usage?.promptTokenCount ?? 0,
      output: usage?.candidatesTokenCount ?? 0,
    };
    return parsed;
  }

  const endpoint =
    settings.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/api/v1/chat/completions';
  const defaultModel =
    settings.provider === 'openrouter' ? 'google/gemini-2.0-flash-exp:free' : 'gpt-4o-mini';

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
      ...(settings.provider === 'openrouter'
        ? { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Pax Football' }
        : {}),
    },
    body: JSON.stringify({
      model: settings.model || defaultModel,
      temperature: 0.85,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PRESS_SYSTEM_PROMPT + langBlock(settings.language) },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${settings.provider} API error (${res.status}): ${errText.slice(0, 240)}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('LLM returned an empty response.');
  const parsed = parseJsonResponse(text);
  parsed.tokensUsed = {
    input: data?.usage?.prompt_tokens ?? 0,
    output: data?.usage?.completion_tokens ?? 0,
  };
  return parsed;
}
