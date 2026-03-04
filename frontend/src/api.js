const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4000";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    ...options,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? "Request failed");
  }

  return data;
}

export function startGame(payload) {
  return request("/api/game/start", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchGame(gameId) {
  return request(`/api/game/${gameId}`);
}

export function placeBet(gameId, amount) {
  return request(`/api/game/${gameId}/bet`, {
    method: "POST",
    body: JSON.stringify({ amount }),
  });
}

export function hit(gameId) {
  return request(`/api/game/${gameId}/hit`, {
    method: "POST",
  });
}

export function stand(gameId) {
  return request(`/api/game/${gameId}/stand`, {
    method: "POST",
  });
}

export function doubleDown(gameId) {
  return request(`/api/game/${gameId}/double`, {
    method: "POST",
  });
}

export function nextRound(gameId) {
  return request(`/api/game/${gameId}/next-round`, {
    method: "POST",
  });
}
