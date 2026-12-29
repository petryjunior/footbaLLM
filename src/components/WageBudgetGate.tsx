import React, { useState } from 'react';
import { GameState, Language } from '../types/game';
import { checkWageBudgetApproval } from '../engine/simulation';
import { AlertTriangle, ShieldAlert, Send } from 'lucide-react';

interface WageBudgetGateProps {
  state: GameState;
  language: Language;
  offeredWageK: number;
  boardBlocked: boolean;
  appealAttempted: boolean;
  onAppeal: (pitch: string) => void;
}

export const WageBudgetGate: React.FC<WageBudgetGateProps> = ({
  state,
  language,
  offeredWageK,
  boardBlocked,
  appealAttempted,
  onAppeal,
}) => {
  const [pitch, setPitch] = useState('');
  const isPt = language === 'pt-BR';
  const check = checkWageBudgetApproval(state, offeredWageK, language);
  const pctUsed = Math.min(
    140,
    Math.round((check.projectedWagesK / Math.max(1, check.wageBudgetK)) * 100)
  );

  const diffMeta = {
    moderate: {
      en: 'Moderate chance',
      pt: 'Chance moderada',
      cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40',
    },
    tough: {
      en: 'Tough sell',
      pt: 'Difícil convencer',
      cls: 'text-orange-300 bg-orange-500/15 border-orange-500/40',
    },
    very_hard: {
      en: 'Very Hard',
      pt: 'Muito difícil',
      cls: 'text-rose-300 bg-rose-500/15 border-rose-500/40',
    },
    near_impossible: {
      en: 'Nearly Impossible',
      pt: 'Quase impossível',
      cls: 'text-rose-200 bg-rose-600/25 border-rose-500/60',
    },
  }[check.difficultyLabel];

  return (
    <div className="space-y-2.5">
      {/* Always-visible Wage Budget Status Bar */}
      <div
        className={`p-3 rounded-xl border text-xs space-y-1.5 ${
          check.blocked
            ? 'bg-rose-500/10 border-rose-500/35'
            : 'bg-slate-950/80 border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
            {isPt ? 'Teto Salarial do Clube' : 'Club Wage Budget'}
          </span>
          <span
            className={`font-mono font-bold ${
              check.blocked ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            £{check.currentWagesK}k / £{check.wageBudgetK}k/{isPt ? 'sem' : 'w'}
          </span>
        </div>

        <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
          <div
            className={`h-full transition-all ${
              check.blocked ? 'bg-rose-500' : pctUsed >= 90 ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(100, pctUsed)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">
            {isPt ? 'Após contratação:' : 'After signing:'}{' '}
            <strong className={`font-mono ${check.blocked ? 'text-rose-300' : 'text-slate-200'}`}>
              £{check.projectedWagesK}k/{isPt ? 'sem' : 'w'}
            </strong>
          </span>
          {check.blocked ? (
            <span className="font-mono font-bold text-rose-400 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {isPt
                ? `+£${check.overByK}k acima (+${Math.round(check.overPct * 100)}%)`
                : `+£${check.overByK}k over (+${Math.round(check.overPct * 100)}%)`}
            </span>
          ) : (
            <span className="font-mono text-emerald-400">
              {isPt
                ? `£${check.wageBudgetK - check.projectedWagesK}k livres`
                : `£${check.wageBudgetK - check.projectedWagesK}k remaining`}
            </span>
          )}
        </div>
      </div>

      {/* Board Veto & Convince-the-Board Appeal Box */}
      {boardBlocked && check.blocked && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/45 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                {isPt ? 'Veto da Diretoria — Convencer Diretoria' : 'Board Veto — Convince the Board'}
              </span>
            </div>
            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${diffMeta.cls}`}>
              {isPt ? diffMeta.pt : diffMeta.en}
            </span>
          </div>

          <p className="text-[11px] text-rose-200/85 leading-relaxed">
            {isPt
              ? 'Quanto mais o clube estiver no vermelho, mais difícil será convencer a diretoria a abrir uma exceção salarial.'
              : 'The further the club goes into the red, the harder it becomes to convince the Board to grant a wage exception.'}
          </p>

          {!appealAttempted ? (
            <>
              <input
                type="text"
                value={pitch}
                onChange={(e) => setPitch(e.target.value)}
                placeholder={
                  isPt
                    ? 'Seu argumento para a diretoria (ex: titular absoluto para brigar pelo título)...'
                    : 'Your pitch to the Board (e.g., key starter for our title push, commercial boost)...'
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950/90 border border-rose-500/35 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
              />
              <button
                onClick={() => onAppeal(pitch)}
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {isPt ? 'Tentar Convencer a Diretoria' : 'Convince the Board to Approve'}
              </button>
            </>
          ) : (
            <div className="text-[11px] text-rose-300 font-semibold">
              {isPt
                ? 'Você já apelou para a diretoria nesta negociação. Reduza o salário ou libere folha vendendo jogadores.'
                : 'You already appealed to the Board for this deal. Lower the wage or free up payroll by selling players.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
