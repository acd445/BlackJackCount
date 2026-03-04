import express from "express";
import cors from "cors";
import {
  createGame,
  getGameState,
  placeBet,
  hit,
  stand,
  doubleDown,
  nextRound,
} from "./gameEngine.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

function errorStatus(error) {
  const message = error?.message ?? "";

  if (message === "Game not found" || message === "Game session expired. Start a new game.") {
    return 404;
  }

  if (message === "Concurrent update conflict. Please retry.") {
    return 409;
  }

  return 400;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/game/start", async (req, res) => {
  const { bankroll, deckCount } = req.body ?? {};

  try {
    const game = await createGame({ bankroll, deckCount });
    res.status(201).json(game);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.get("/api/game/:gameId", async (req, res) => {
  const state = await getGameState(req.params.gameId);

  if (!state) {
    return res.status(404).json({ error: "Game not found" });
  }

  return res.json(state);
});

app.post("/api/game/:gameId/bet", async (req, res) => {
  try {
    const state = await placeBet(req.params.gameId, req.body?.amount);
    res.json(state);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.post("/api/game/:gameId/hit", async (req, res) => {
  try {
    const state = await hit(req.params.gameId);
    res.json(state);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.post("/api/game/:gameId/stand", async (req, res) => {
  try {
    const state = await stand(req.params.gameId);
    res.json(state);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.post("/api/game/:gameId/double", async (req, res) => {
  try {
    const state = await doubleDown(req.params.gameId);
    res.json(state);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.post("/api/game/:gameId/next-round", async (req, res) => {
  try {
    const state = await nextRound(req.params.gameId);
    res.json(state);
  } catch (error) {
    res.status(errorStatus(error)).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${PORT}`);
});
