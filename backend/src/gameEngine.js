import { randomUUID } from "crypto";

const memoryGames = new Map();

const DEFAULT_SESSION_TTL_MS = 30 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const MIN_CLEANUP_INTERVAL_MS = 30 * 1000;
const DEFAULT_REDIS_UPDATE_RETRIES = 6;
const GAME_KEY_PREFIX = process.env.GAME_KEY_PREFIX ?? "game:";
const REDIS_URL = process.env.REDIS_URL?.trim() || "";

function parsePositiveIntEnv(name, fallback) {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const SESSION_TTL_MS = parsePositiveIntEnv("GAME_SESSION_TTL_MS", DEFAULT_SESSION_TTL_MS);
const CLEANUP_INTERVAL_MS = Math.max(
  parsePositiveIntEnv("GAME_SESSION_CLEANUP_INTERVAL_MS", DEFAULT_CLEANUP_INTERVAL_MS),
  MIN_CLEANUP_INTERVAL_MS
);
const REDIS_UPDATE_RETRIES = parsePositiveIntEnv(
  "GAME_REDIS_UPDATE_RETRIES",
  DEFAULT_REDIS_UPDATE_RETRIES
);

const SUITS = ["S", "H", "D", "C"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const BLACKJACK = 21;
const DEALER_STAND_VALUE = 17;

let redisClientPromise = null;

function nowMs() {
  return Date.now();
}

function gameKey(gameId) {
  return `${GAME_KEY_PREFIX}${gameId}`;
}

function touchGame(game) {
  game.lastActivityAt = nowMs();
}

function createNotFoundError() {
  return new Error("Game not found");
}

function createExpiredError() {
  return new Error("Game session expired. Start a new game.");
}

function createConflictError() {
  return new Error("Concurrent update conflict. Please retry.");
}

async function getRedisClient() {
  if (!REDIS_URL) {
    return null;
  }

  if (!redisClientPromise) {
    redisClientPromise = (async () => {
      const { createClient } = await import("redis");
      const client = createClient({ url: REDIS_URL });

      client.on("error", (error) => {
        // eslint-disable-next-line no-console
        console.error("Redis client error", error);
      });

      await client.connect();
      return client;
    })();
  }

  return redisClientPromise;
}

function isExpired(game, currentTime = nowMs()) {
  return currentTime - game.lastActivityAt > SESSION_TTL_MS;
}

function purgeExpiredMemoryGames() {
  const currentTime = nowMs();

  for (const [gameId, game] of memoryGames.entries()) {
    if (isExpired(game, currentTime)) {
      memoryGames.delete(gameId);
    }
  }
}

function serializeGame(game) {
  const base = {
    gameId: game.id,
    bankroll: game.bankroll,
    phase: game.phase,
    runningCount: game.runningCount,
    trueCount: getTrueCount(game),
    cardsRemaining: game.shoe.length,
    decksRemaining: Number(getDecksRemaining(game).toFixed(2)),
    deckCount: game.deckCount,
  };

  if (!game.round) {
    return { ...base, round: null };
  }

  const round = game.round;
  const dealerCardsForPlayer = round.dealerCards.map((card, index) => {
    if (index === 1 && !round.dealerHoleRevealed) {
      return { rank: "?", suit: "?", code: "??" };
    }

    return { ...card, code: cardToString(card) };
  });

  const playerCards = round.playerCards.map((card) => ({ ...card, code: cardToString(card) }));

  return {
    ...base,
    round: {
      bet: round.bet,
      player: {
        cards: playerCards,
        total: handValue(round.playerCards),
        isBust: handValue(round.playerCards) > BLACKJACK,
      },
      dealer: {
        cards: dealerCardsForPlayer,
        total: round.dealerHoleRevealed ? handValue(round.dealerCards) : null,
        isBust: round.dealerHoleRevealed ? handValue(round.dealerCards) > BLACKJACK : false,
      },
      outcome: round.outcome,
      message: round.message,
      dealerHoleRevealed: round.dealerHoleRevealed,
      actions: {
        canHit: game.phase === "player_turn",
        canStand: game.phase === "player_turn",
        canDouble:
          game.phase === "player_turn" &&
          round.playerCards.length === 2 &&
          game.bankroll >= round.bet,
      },
    },
  };
}

function hiLoValue(rank) {
  if (["2", "3", "4", "5", "6"].includes(rank)) return 1;
  if (["10", "J", "Q", "K", "A"].includes(rank)) return -1;
  return 0;
}

function buildShoe(deckCount) {
  const cards = [];

  for (let d = 0; d < deckCount; d += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ rank, suit });
      }
    }
  }

  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  return cards;
}

function cardToString(card) {
  return `${card.rank}${card.suit}`;
}

function handValue(cards) {
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    if (card.rank === "A") {
      total += 11;
      aces += 1;
    } else if (["K", "Q", "J", "10"].includes(card.rank)) {
      total += 10;
    } else {
      total += Number(card.rank);
    }
  }

  while (total > BLACKJACK && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  return total;
}

function isBlackjack(cards) {
  return cards.length === 2 && handValue(cards) === BLACKJACK;
}

function getDecksRemaining(game) {
  return Math.max(game.shoe.length / 52, 0.01);
}

function getTrueCount(game) {
  return Number((game.runningCount / getDecksRemaining(game)).toFixed(2));
}

function shouldReshuffle(game) {
  return game.shoe.length < 52;
}

function reshuffle(game) {
  game.shoe = buildShoe(game.deckCount);
  game.runningCount = 0;
}

function drawCard(game, options = { visible: true }) {
  if (game.shoe.length === 0) {
    reshuffle(game);
  }

  const card = game.shoe.pop();

  if (options.visible) {
    game.runningCount += hiLoValue(card.rank);
  }

  return card;
}

function evaluateRound(game, revealDealerHole = true) {
  const round = game.round;
  if (!round) return;

  if (revealDealerHole && !round.dealerHoleRevealed) {
    game.runningCount += hiLoValue(round.dealerCards[1].rank);
    round.dealerHoleRevealed = true;
  }

  const playerTotal = handValue(round.playerCards);
  const dealerTotal = handValue(round.dealerCards);

  let outcome;
  let message;

  if (playerTotal > BLACKJACK) {
    outcome = "lose";
    message = "Player busts. Dealer wins.";
  } else if (dealerTotal > BLACKJACK) {
    outcome = "win";
    message = "Dealer busts. Player wins.";
    game.bankroll += round.bet * 2;
  } else if (playerTotal > dealerTotal) {
    outcome = "win";
    message = "Player wins.";
    game.bankroll += round.bet * 2;
  } else if (playerTotal < dealerTotal) {
    outcome = "lose";
    message = "Dealer wins.";
  } else {
    outcome = "push";
    message = "Push.";
    game.bankroll += round.bet;
  }

  round.outcome = outcome;
  round.message = message;
  game.phase = "round_over";
}

function playDealer(game) {
  const round = game.round;
  if (!round) return;

  if (!round.dealerHoleRevealed) {
    game.runningCount += hiLoValue(round.dealerCards[1].rank);
    round.dealerHoleRevealed = true;
  }

  while (handValue(round.dealerCards) < DEALER_STAND_VALUE) {
    round.dealerCards.push(drawCard(game, { visible: true }));
  }

  evaluateRound(game, false);
}

function mutatePlaceBet(game, amount) {
  if (game.phase !== "waiting_bet") {
    throw new Error("Cannot place bet right now");
  }

  if (shouldReshuffle(game)) {
    reshuffle(game);
  }

  const bet = Number(amount);
  if (!Number.isFinite(bet) || bet <= 0) {
    throw new Error("Bet must be greater than 0");
  }

  if (bet > game.bankroll) {
    throw new Error("Bet cannot exceed bankroll");
  }

  game.bankroll -= bet;

  const playerCards = [drawCard(game, { visible: true }), drawCard(game, { visible: true })];
  const dealerCards = [drawCard(game, { visible: true }), drawCard(game, { visible: false })];

  game.round = {
    bet,
    playerCards,
    dealerCards,
    dealerHoleRevealed: false,
    outcome: null,
    message: null,
  };

  const playerBJ = isBlackjack(playerCards);
  const dealerBJ = isBlackjack(dealerCards);

  if (playerBJ || dealerBJ) {
    game.runningCount += hiLoValue(dealerCards[1].rank);
    game.round.dealerHoleRevealed = true;
    game.phase = "round_over";

    if (playerBJ && dealerBJ) {
      game.bankroll += bet;
      game.round.outcome = "push";
      game.round.message = "Both have blackjack. Push.";
    } else if (playerBJ) {
      game.bankroll += bet * 2.5;
      game.round.outcome = "blackjack";
      game.round.message = "Blackjack! Player wins 3:2.";
    } else {
      game.round.outcome = "lose";
      game.round.message = "Dealer has blackjack.";
    }

    return;
  }

  game.phase = "player_turn";
}

function mutateHit(game) {
  if (game.phase !== "player_turn") {
    throw new Error("Hit is not available right now");
  }

  game.round.playerCards.push(drawCard(game, { visible: true }));

  if (handValue(game.round.playerCards) > BLACKJACK) {
    game.phase = "round_over";
    game.round.outcome = "lose";
    game.round.message = "Player busts. Dealer wins.";
  }
}

function mutateStand(game) {
  if (game.phase !== "player_turn") {
    throw new Error("Stand is not available right now");
  }

  game.phase = "dealer_turn";
  playDealer(game);
}

function mutateDoubleDown(game) {
  if (game.phase !== "player_turn") {
    throw new Error("Double is not available right now");
  }

  const round = game.round;

  if (round.playerCards.length !== 2) {
    throw new Error("Double is only available on the first decision");
  }

  if (game.bankroll < round.bet) {
    throw new Error("Insufficient bankroll to double");
  }

  game.bankroll -= round.bet;
  round.bet *= 2;
  round.playerCards.push(drawCard(game, { visible: true }));

  if (handValue(round.playerCards) > BLACKJACK) {
    game.phase = "round_over";
    round.outcome = "lose";
    round.message = "Player busts after double.";
    return;
  }

  game.phase = "dealer_turn";
  playDealer(game);
}

function mutateNextRound(game) {
  if (game.phase !== "round_over") {
    throw new Error("Round is not finished");
  }

  if (game.bankroll <= 0) {
    throw new Error("Bankroll is 0. Start a new game.");
  }

  game.round = null;
  game.phase = "waiting_bet";

  if (shouldReshuffle(game)) {
    reshuffle(game);
  }
}

function createFreshGame({ bankroll = 1000, deckCount = 6 } = {}) {
  const parsedBankroll = Number(bankroll);
  const parsedDeckCount = Number(deckCount);

  if (!Number.isFinite(parsedBankroll) || parsedBankroll <= 0) {
    throw new Error("Bankroll must be a positive number");
  }

  if (!Number.isInteger(parsedDeckCount) || parsedDeckCount < 1 || parsedDeckCount > 8) {
    throw new Error("deckCount must be an integer between 1 and 8");
  }

  const startedAt = nowMs();

  return {
    id: randomUUID(),
    deckCount: parsedDeckCount,
    shoe: buildShoe(parsedDeckCount),
    runningCount: 0,
    bankroll: parsedBankroll,
    createdAt: startedAt,
    lastActivityAt: startedAt,
    phase: "waiting_bet",
    round: null,
  };
}

async function saveRedisGame(game) {
  const client = await getRedisClient();
  await client.set(gameKey(game.id), JSON.stringify(game), { PX: SESSION_TTL_MS });
}

async function createStoredGame(game) {
  const client = await getRedisClient();

  if (client) {
    await saveRedisGame(game);
    return;
  }

  memoryGames.set(game.id, game);
}

async function getStoredGame(gameId) {
  const client = await getRedisClient();

  if (client) {
    const key = gameKey(gameId);
    const raw = await client.get(key);
    if (!raw) return null;

    const game = JSON.parse(raw);
    touchGame(game);
    await client.set(key, JSON.stringify(game), { PX: SESSION_TTL_MS });
    return game;
  }

  const game = memoryGames.get(gameId);
  if (!game) return null;
  if (isExpired(game)) {
    memoryGames.delete(gameId);
    return null;
  }

  touchGame(game);
  return game;
}

async function updateStoredGame(gameId, mutator) {
  const client = await getRedisClient();

  if (client) {
    const key = gameKey(gameId);

    for (let attempt = 0; attempt < REDIS_UPDATE_RETRIES; attempt += 1) {
      await client.watch(key);
      const raw = await client.get(key);

      if (!raw) {
        await client.unwatch();
        throw createNotFoundError();
      }

      const game = JSON.parse(raw);
      touchGame(game);

      try {
        mutator(game);
      } catch (error) {
        await client.unwatch();
        throw error;
      }

      const tx = client.multi();
      tx.set(key, JSON.stringify(game), { PX: SESSION_TTL_MS });
      const execResult = await tx.exec();

      if (execResult) {
        return game;
      }
    }

    throw createConflictError();
  }

  const game = memoryGames.get(gameId);
  if (!game) {
    throw createNotFoundError();
  }
  if (isExpired(game)) {
    memoryGames.delete(gameId);
    throw createExpiredError();
  }

  touchGame(game);
  mutator(game);
  return game;
}

export async function createGame({ bankroll = 1000, deckCount = 6 } = {}) {
  const game = createFreshGame({ bankroll, deckCount });
  await createStoredGame(game);
  return serializeGame(game);
}

export async function getGameState(gameId) {
  const game = await getStoredGame(gameId);
  if (!game) return null;
  return serializeGame(game);
}

export async function placeBet(gameId, amount) {
  const game = await updateStoredGame(gameId, (storedGame) => mutatePlaceBet(storedGame, amount));
  return serializeGame(game);
}

export async function hit(gameId) {
  const game = await updateStoredGame(gameId, mutateHit);
  return serializeGame(game);
}

export async function stand(gameId) {
  const game = await updateStoredGame(gameId, mutateStand);
  return serializeGame(game);
}

export async function doubleDown(gameId) {
  const game = await updateStoredGame(gameId, mutateDoubleDown);
  return serializeGame(game);
}

export async function nextRound(gameId) {
  const game = await updateStoredGame(gameId, mutateNextRound);
  return serializeGame(game);
}

if (!REDIS_URL) {
  const cleanupTimer = setInterval(purgeExpiredMemoryGames, CLEANUP_INTERVAL_MS);
  cleanupTimer.unref?.();
}
