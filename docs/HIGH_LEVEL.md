# Counting Blackjack: High-Level Documentation

## Purpose
Counting Blackjack is a full-stack training app for practicing blackjack play while tracking card counting metrics (running count and true count) in real time.

The project is split into:
- `frontend/`: React + Vite single-page app for game setup and gameplay UI.
- `backend/`: Express REST API with an in-memory blackjack engine.

## System Architecture
- Frontend renders game state and sends user actions (`start`, `bet`, `hit`, `stand`, `double`, `next round`) as API calls.
- Backend owns all game logic and authoritative state.
- Each game session is stored in-memory in a `Map`, keyed by UUID game ID.
- Backend returns a serialized game model tailored for UI display (including hidden dealer hole card behavior).

## Runtime Components

### Frontend (`frontend/src`)
- `main.jsx`: React bootstrap entry point.
- `App.jsx`: Main UI/state container.
  - `HomeScreen`: Accepts initial bankroll and deck count.
  - `PlayScreen`: Table UI, cards, actions, and round result transitions.
- `api.js`: Thin API client wrapper around `fetch`.

Frontend state model:
- `setup`: initial game settings before session start.
- `game`: server-provided game snapshot.
- `loading` / `error`: request UX state.

### Backend (`backend/src`)
- `index.js`: Express server and route definitions.
- `gameEngine.js`: Core blackjack and counting logic.

Engine responsibilities:
- Shoe creation/shuffling.
- Card draw and Hi-Lo running count updates.
- Hand total calculation with Ace adjustment.
- Round state transitions and payout resolution.
- Action validation by phase.
- Serialization of internal state for client consumption.

## Core Game Lifecycle
1. `POST /api/game/start`
- Creates new game with validated `bankroll` and `deckCount`.
- Initializes shuffled shoe, count = 0, phase = `waiting_bet`.

2. `POST /api/game/:gameId/bet`
- Validates phase and bet constraints.
- Deducts bet, deals two player cards and two dealer cards (hole card hidden to player).
- Handles immediate blackjack outcomes.
- Moves to `player_turn` or `round_over`.

3. Player action phase (`player_turn`)
- `hit`: draws one card; bust ends round.
- `stand`: transitions to dealer play.
- `double`: allowed only on first decision and with sufficient bankroll; doubles bet, draws one, then dealer plays unless bust.

4. Dealer phase
- Dealer reveals hole card, draws until total >= 17, then round is evaluated.

5. `round_over`
- Outcome and payout applied.
- `POST /api/game/:gameId/next-round` resets round and returns to `waiting_bet` if bankroll > 0.

## State and Domain Model
Top-level serialized game fields include:
- `gameId`, `bankroll`, `phase`
- `runningCount`, `trueCount`
- `cardsRemaining`, `decksRemaining`, `deckCount`
- `round` (or `null`)

Round payload includes:
- `bet`
- `player`: cards, total, bust flag
- `dealer`: cards (hole masked as `??` until reveal), total/bust when visible
- `outcome`, `message`
- `actions`: UI-enablement flags (`canHit`, `canStand`, `canDouble`)

Phases:
- `waiting_bet`
- `player_turn`
- `dealer_turn`
- `round_over`

## Counting Logic
Hi-Lo mapping:
- `2-6`: +1
- `7-9`: 0
- `10/J/Q/K/A`: -1

Rules used:
- Running count updates only for visible cards.
- Dealer hole card contributes when revealed.
- True count = `runningCount / decksRemaining`, rounded to 2 decimals.

Reshuffle behavior:
- Shoe is rebuilt when cards left < 52 (or if empty on draw).
- Running count resets to 0 on reshuffle.

## API Endpoints
- `GET /api/health`
- `POST /api/game/start`
- `GET /api/game/:gameId`
- `POST /api/game/:gameId/bet`
- `POST /api/game/:gameId/hit`
- `POST /api/game/:gameId/stand`
- `POST /api/game/:gameId/double`
- `POST /api/game/:gameId/next-round`

All mutating endpoints return the updated serialized game state.
Errors are returned as `{ error: string }` with 400/404 responses.

## Operational Notes
- Storage mode:
  - Redis (`REDIS_URL` set): shared session storage for multi-instance deployments.
  - In-memory (`REDIS_URL` unset): process-local only; restarting backend clears all games.
- No authentication/session isolation beyond possession of `gameId`.
- Designed for single-player practice, not multiplayer or persistent progression.
- Sessions expire after inactivity using a `lastActivityAt` timestamp updated on session access.
- Cleanup is automatic on an interval:
  - `GAME_SESSION_TTL_MS` (default 30 minutes)
  - `GAME_SESSION_CLEANUP_INTERVAL_MS` (default 5 minutes, minimum 30 seconds)
- For horizontal scaling, sessions can be stored in Redis by setting `REDIS_URL`.
- Redis mode uses optimistic concurrency (`WATCH`/`MULTI`/`EXEC`) for atomic game updates.
- Redis mode refreshes per-session TTL on read/write, so inactive sessions expire automatically.

## Local Development
Backend:
- `cd backend`
- `npm install`
- `npm run dev` (default `http://localhost:4000`)

Frontend:
- `cd frontend`
- `npm install`
- `npm run dev` (default `http://localhost:5173`)

Optional frontend env:
- `VITE_API_BASE` to point at a non-default backend URL.
