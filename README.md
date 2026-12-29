# Pax Football — AI Football Manager Sandbox

**Football Manager meets Pax Historia**, built for cheap, fast personal testing with Google Gemini Flash (plus OpenRouter, OpenAI, and an instant Offline Demo Mode).

## Features
- **20 Real Premier League Clubs & Squads**: Pick any of the 20 clubs with real players, budgets, rivalries, stadiums, and board expectations.
- **Freeform Manager's Command Desk**: Each matchweek, submit 1–3 natural-language directives (mind games, press leaks, transfer bids, dressing room meetings, set-piece drills, boardroom politics).
- **Direct Mechanical Consequences**: The AI returns structured JSON mutations that directly alter squad morale, board confidence, transfer budgets, player stats/injuries, signings/sales, persistent storylines, and **active matchday modifiers** that shift Attack / Midfield / Defense odds.
- **Deterministic Matchweek Engine**: Full 38-matchweek round-robin season, tactical formations/mentality/pressing, minute-by-minute match events, Golden Boot race, and automatic localStorage save.

## Quick Start
```powershell
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173` in your browser.

## AI Setup (Cheap & Accessible)
- **Default**: Google Gemini API (`gemini-2.5-flash` or `gemini-2.5-flash-lite` — both have a generous free tier and ultra-low token cost).
- You can also switch to **OpenRouter**, **OpenAI**, or **Offline Demo Mode** anytime in **Settings**.
