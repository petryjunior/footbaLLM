import React from 'react';
import { GameState, Language } from '../types/game';
import { t, translateRole } from '../i18n';
import { LinkedEntityText } from './PersonProfileModal';
import { formatMatchweekDate } from '../utils/dates';
import { Mail, Newspaper, MessageSquare } from 'lucide-react';

interface InboxNewsProps {
  state: GameState;
  language: Language;
  onMarkAllRead: () => void;
  onOpenThread: (threadId: string) => void;
}

export const InboxNews: React.FC<InboxNewsProps> = ({
  state,
  language,
  onMarkAllRead,
  onOpenThread,
}) => {
  const toneStyle = (tone: string) => {
    switch (tone) {
      case 'positive':
        return 'border-l-emerald-500';
      case 'warning':
        return 'border-l-amber-500';
      case 'urgent':
        return 'border-l-rose-500';
      default:
        return 'border-l-sky-500';
    }
  };

  const isPt = language === 'pt-BR';
  const catLabel = (cat: string) => {
    if (!isPt) return cat;
    switch (cat) {
      case 'transfer':
        return 'mercado';
      case 'media':
        return 'mídia';
      case 'match':
        return 'jogo';
      case 'board':
        return 'diretoria';
      case 'drama':
        return 'bastidores';
      default:
        return cat;
    }
  };
  const visibleNews = state.news.filter((item) => Boolean(item.headline?.trim() || item.body?.trim()));
  const visibleInbox = state.inbox.filter((msg) => Boolean(msg.subject?.trim() || msg.body?.trim()));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Club Inbox */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Mail className="w-4 h-4 text-emerald-400" />
            {t(language, 'club_inbox')}
          </h2>
          {visibleInbox.some((m) => !m.read) && (
            <button
              onClick={onMarkAllRead}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              {t(language, 'mark_all_read')}
            </button>
          )}
        </div>

        <div className="space-y-3">
          {visibleInbox.map((msg) => {
            const isThisWeek = msg.week === state.week;
            return (
              <div
                key={msg.id}
                className={`p-4 rounded-xl border border-l-4 ${toneStyle(msg.tone)} ${
                  isThisWeek
                    ? 'bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/25'
                    : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="font-semibold text-sm text-slate-100 flex items-center gap-2">
                    <span>
                      <LinkedEntityText text={msg.subject} />
                    </span>
                    {isThisWeek && (
                      <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                        {isPt ? 'ESTA SEMANA' : 'THIS WEEK'}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    {formatMatchweekDate(state.season, msg.week, language, state.maxWeeks)} • {isPt ? 'R' : 'W'}{msg.week}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mb-2">
                  <LinkedEntityText text={msg.sender} /> • <span className="text-slate-500">{translateRole(msg.role, language)}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <LinkedEntityText text={msg.body} />
                </p>
                {msg.threadId && state.threads?.[msg.threadId] && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex justify-end">
                    <button
                      onClick={() => onOpenThread(msg.threadId!)}
                      className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t(language, 'reply_in_contacts')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Media & Press Feed */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Newspaper className="w-4 h-4 text-sky-400" />
          {t(language, 'football_media')}
        </h2>

        <div className="space-y-3">
          {visibleNews.map((item) => {
            const isThisWeek = item.week === state.week;
            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border space-y-1.5 ${
                  isThisWeek
                    ? 'bg-sky-950/20 border-sky-500/40 ring-1 ring-sky-500/20'
                    : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold uppercase tracking-wider text-sky-400 flex items-center gap-2">
                    {item.outlet}
                    {isThisWeek && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/40">
                        {isPt ? 'ESTA SEMANA' : 'THIS WEEK'}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-slate-500">
                    {formatMatchweekDate(state.season, item.week, language, state.maxWeeks)} • {isPt ? 'R' : 'W'}{item.week} • {catLabel(item.category)}
                  </span>
                </div>
                <h3 className="font-semibold text-sm text-slate-100">
                  <LinkedEntityText text={item.headline} />
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  <LinkedEntityText text={item.body} />
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
