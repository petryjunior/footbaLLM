import React, { useMemo, useState } from 'react';
import { createAllInitialClubs, LEAGUE_ORDER, LEAGUES } from '../data/leagues';
import { AISettings, Continent, LeagueId } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { t } from '../i18n';
import { Sparkles, Trophy, KeyRound, Play, Globe, ChevronRight } from 'lucide-react';

interface ClubSelectProps {
  aiSettings: AISettings;
  onUpdateSettings: (s: AISettings) => void;
  onStartCareer: (clubId: string, managerName: string) => void;
}

export const ClubSelect: React.FC<ClubSelectProps> = ({
  aiSettings,
  onUpdateSettings,
  onStartCareer,
}) => {
  const allClubs = useMemo(() => Object.values(createAllInitialClubs()), []);
  const [selectedContinent, setSelectedContinent] = useState<Continent>('Europe');
  const [selectedCountry, setSelectedCountry] = useState<string>('England');
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>('premier_league');

  const countriesInContinent = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const lid of LEAGUE_ORDER) {
      const lg = LEAGUES[lid];
      if (lg.continent === selectedContinent && !seen.has(lg.country)) {
        seen.add(lg.country);
        list.push(lg.country);
      }
    }
    return list;
  }, [selectedContinent]);

  const divisionsInCountry = useMemo(
    () =>
      LEAGUE_ORDER.filter(
        (lid) =>
          LEAGUES[lid].continent === selectedContinent &&
          LEAGUES[lid].country === selectedCountry
      ),
    [selectedContinent, selectedCountry]
  );

  const clubs = useMemo(
    () => allClubs.filter((c) => c.leagueId === selectedLeagueId),
    [allClubs, selectedLeagueId]
  );
  const [selectedClubId, setSelectedClubId] = useState<string>('arsenal');
  const [managerName, setManagerName] = useState<string>('Alex Mercer');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);

  const handleSelectLeague = (leagueId: LeagueId) => {
    setSelectedLeagueId(leagueId);
    const firstInLeague = allClubs.find((c) => c.leagueId === leagueId);
    if (firstInLeague) setSelectedClubId(firstInLeague.id);
  };

  const handleSelectCountry = (country: string, continentOverride?: Continent) => {
    const cont = continentOverride ?? selectedContinent;
    setSelectedCountry(country);
    const firstDiv = LEAGUE_ORDER.find(
      (lid) => LEAGUES[lid].continent === cont && LEAGUES[lid].country === country && LEAGUES[lid].tier === 1
    );
    if (firstDiv) handleSelectLeague(firstDiv);
  };

  const handleSelectContinent = (continent: Continent) => {
    setSelectedContinent(continent);
    const firstLeague = LEAGUE_ORDER.find((lid) => LEAGUES[lid].continent === continent);
    if (firstLeague) {
      handleSelectCountry(LEAGUES[firstLeague].country, continent);
    }
  };

  const selectedClub = allClubs.find((c) => c.id === selectedClubId) ?? clubs[0];
  const selectedLeague = LEAGUES[selectedLeagueId];
  const lang = aiSettings.language ?? 'en';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/50 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
                PAX FOOTBALL
                <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  AI Sandbox
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                {t(lang, 'select_subtitle')} ({allClubs.length} clubs)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-950 rounded-lg border border-slate-700 p-0.5 text-xs font-bold">
              <button
                onClick={() => onUpdateSettings({ ...aiSettings, language: 'en' })}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  lang === 'en' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => onUpdateSettings({ ...aiSettings, language: 'pt-BR' })}
                className={`px-2.5 py-1 rounded cursor-pointer ${
                  lang === 'pt-BR' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                PT-BR
              </button>
            </div>

            <button
              onClick={() => setShowKeyInput((v) => !v)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 transition cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              {aiSettings.apiKey
                ? `${t(lang, 'ai_ready')} (${aiSettings.provider.toUpperCase()})`
                : t(lang, 'configure_api')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-8 flex-1 flex flex-col gap-6">
        {showKeyInput && (
          <div className="p-4 rounded-xl bg-slate-900 border border-emerald-500/30 flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs text-slate-400 mb-1">
                Gemini API Key (leave blank to try Offline Demo Mode first)
              </label>
              <input
                type="password"
                value={aiSettings.apiKey}
                onChange={(e) =>
                  onUpdateSettings({
                    ...aiSettings,
                    provider: e.target.value.trim() ? 'gemini' : 'demo',
                    model: aiSettings.model || 'gemini-3.5-flash-lite',
                    apiKey: e.target.value,
                  })
                }
                placeholder="AIzaSy..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="w-52">
              <label className="block text-xs text-slate-400 mb-1">Model</label>
              <select
                value={aiSettings.model}
                onChange={(e) => onUpdateSettings({ ...aiSettings, model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              >
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended)</option>
                <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash (Legacy)</option>
              </select>
            </div>
            <p className="text-xs text-slate-400 w-full">
              Keys are stored strictly in your browser&apos;s localStorage. You can also switch to OpenRouter or OpenAI anytime in Settings.
            </p>
          </div>
        )}

        {/* Hierarchical Selector: 1. Continent -> 2. League (Country) -> 3. Division */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
          {/* Step 1: Continent */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 w-28 shrink-0">
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              {t(lang, 'step_continent')}
            </span>
            {(['Europe', 'South America'] as Continent[]).map((cont) => (
              <button
                key={cont}
                onClick={() => handleSelectContinent(cont)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  selectedContinent === cont
                    ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cont === 'Europe' ? t(lang, 'europe') : t(lang, 'south_america')}
              </button>
            ))}
          </div>

          {/* Step 2: Country / League System */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 w-28 shrink-0">
              <ChevronRight className="w-3.5 h-3.5 text-indigo-400" />
              {t(lang, 'step_league')}
            </span>
            {countriesInContinent.map((country) => {
              const active = country === selectedCountry;
              return (
                <button
                  key={country}
                  onClick={() => handleSelectCountry(country)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {country}
                </button>
              );
            })}
          </div>

          {/* Step 3: Division */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 w-28 shrink-0">
              <ChevronRight className="w-3.5 h-3.5 text-emerald-400" />
              {t(lang, 'step_division')}
            </span>
            {divisionsInCountry.map((lid) => {
              const lg = LEAGUES[lid];
              const active = lid === selectedLeagueId;
              return (
                <button
                  key={lid}
                  onClick={() => handleSelectLeague(lid)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {lg.name}{' '}
                  <span className="text-[10px] text-slate-500 ml-1">
                    (Tier {lg.tier})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Manager Name & Start Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Select Your {selectedLeague.name} Club ({clubs.length} Clubs)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {clubs.map((club) => {
                const active = club.id === selectedClubId;
                const avgOvr = Math.round(
                  club.players.slice(0, 11).reduce((s, p) => s + p.rating, 0) / 11
                );
                return (
                  <button
                    key={club.id}
                    onClick={() => setSelectedClubId(club.id)}
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-slate-800/90 border-emerald-500 ring-1 ring-emerald-500/40'
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <ClubBadge club={club} size="md" />
                      <span className="text-xs font-mono text-slate-400">OVR {avgOvr}</span>
                    </div>
                    <div className="font-semibold text-sm truncate">{club.name}</div>
                    <div className="text-xs text-emerald-400/90 mt-0.5">£{club.budgetM}M budget</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Club Dossier */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-6 h-fit sticky top-6">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <ClubBadge club={selectedClub} size="lg" />
                <div>
                  <h3 className="text-lg font-bold">{selectedClub.name}</h3>
                  <p className="text-xs text-slate-400">{selectedClub.stadium}</p>
                </div>
              </div>

              <div className="space-y-3 text-sm border-y border-slate-800 py-4">
                <div className="flex justify-between">
                  <span className="text-slate-400">Transfer Budget</span>
                  <span className="font-semibold text-emerald-400">£{selectedClub.budgetM}M</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Default Formation</span>
                  <span className="font-mono text-slate-200">{selectedClub.tactics.formation}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400 shrink-0">Board Target</span>
                  <span className="text-right text-slate-200">{selectedClub.boardExpectation}</span>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Key Stars
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...selectedClub.players]
                    .sort((a, b) => b.rating - a.rating)
                    .slice(0, 5)
                    .map((p) => (
                      <span
                        key={p.id}
                        className="px-2 py-1 rounded-md bg-slate-800 text-xs text-slate-200 border border-slate-700"
                      >
                        {p.name} <span className="text-emerald-400 font-mono">{p.rating}</span>
                      </span>
                    ))}
                </div>
              </div>

              <div className="mt-5">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Your Manager Name
                </label>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
                  placeholder="Enter manager name"
                />
              </div>
            </div>

            <button
              onClick={() => onStartCareer(selectedClub.id, managerName.trim() || 'Manager')}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {t(lang, 'take_charge')} {selectedClub.shortName}
            </button>

            <div className="flex items-start gap-2 text-xs text-slate-400 bg-slate-950/60 p-3 rounded-lg border border-slate-800/80">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Every week you can issue freeform directives—transfers, mind games, dressing room talks, board politics—and watch the AI reshape morale, squads, and matchday odds.
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
