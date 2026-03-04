import React, { useEffect, useMemo, useState } from "react";
import { startGame, placeBet, hit, stand, doubleDown, nextRound } from "./api.js";

const initialSetup = {
  bankroll: 1000,
  deckCount: 6,
};

const chipValues = [10, 25, 50, 100];
const suitSymbols = {
  S: "\u2660",
  H: "\u2665",
  D: "\u2666",
  C: "\u2663",
};
const defaultRoute = "home";
const staticRoutes = new Set(["about", "privacy", "terms", "contact", "ad-disclosure", "responsible-play"]);

function getRouteFromHash() {
  const hash = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (!hash || hash === "/") return defaultRoute;
  return staticRoutes.has(hash) ? hash : defaultRoute;
}

function navigateTo(route) {
  window.location.hash = route === defaultRoute ? "" : `/${route}`;
}

function decodeCard(code) {
  if (!code || code === "??") {
    return { rank: "?", suit: "?" };
  }

  if (code.length === 3) {
    return { rank: code.slice(0, 2), suit: code[2] };
  }

  return { rank: code[0], suit: code[1] };
}

function HomeScreen({ setup, setSetup, onStart, loading, error }) {
  return (
    <section className="panel lobby">
      <div className="lobby-banner">COUNTING BLACKJACK</div>
      <h1>Take a Seat at the Main Table</h1>
      <p className="lobby-copy">
        Train blackjack decisions with live running and true count from a real backend shoe.
      </p>

      <div className="home-form">
        <label className="label-group">
          Starting Bankroll
          <input
            type="number"
            min="10"
            value={setup.bankroll}
            onChange={(e) => setSetup((s) => ({ ...s, bankroll: Number(e.target.value) }))}
          />
        </label>

        <label className="label-group">
          Deck Count (1-8)
          <input
            type="number"
            min="1"
            max="8"
            value={setup.deckCount}
            onChange={(e) => setSetup((s) => ({ ...s, deckCount: Number(e.target.value) }))}
          />
        </label>
      </div>

      <div className="row">
        <button className="btn-primary start-btn" onClick={onStart} disabled={loading}>
          {loading ? "Opening Table..." : "Enter Table"}
        </button>
      </div>

      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}

function PlayingCard({ code }) {
  const card = decodeCard(code);
  const isHidden = card.rank === "?";
  const symbol = suitSymbols[card.suit] ?? "?";
  const isRed = card.suit === "H" || card.suit === "D";

  return (
    <div className={`playing-card ${isHidden ? "hidden-card" : ""} ${isRed ? "red" : "black"}`}>
      {isHidden ? (
        <div className="card-back" />
      ) : (
        <>
          <span className="corner top">
            {card.rank}
            <small>{symbol}</small>
          </span>
          <span className="suit-center">{symbol}</span>
          <span className="corner bottom">
            {card.rank}
            <small>{symbol}</small>
          </span>
        </>
      )}
    </div>
  );
}

function Cards({ cards, fan = false }) {
  return (
    <div className={`cards ${fan ? "fan" : ""}`}>
      {cards.map((card, index) => (
        <div key={`${card.code}-${index}`} className="card-slot">
          <PlayingCard code={card.code} />
        </div>
      ))}
    </div>
  );
}

function Chip({ value, onClick, disabled, selected }) {
  return (
    <button
      className={`chip ${selected ? "selected" : ""}`}
      onClick={onClick}
      disabled={disabled}
      type="button"
    >
      <span>${value}</span>
    </button>
  );
}

function SiteNav({ route }) {
  const links = [
    { label: "Home", route: "home" },
    { label: "About", route: "about" },
    { label: "Privacy", route: "privacy" },
    { label: "Terms", route: "terms" },
    { label: "Contact", route: "contact" },
  ];

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <button className="brand-link" type="button" onClick={() => navigateTo("home")}>
          Counting Blackjack
        </button>
        <nav className="site-nav" aria-label="Site">
          {links.map((link) => (
            <button
              key={link.route}
              className={`site-nav-link ${route === link.route ? "active" : ""}`}
              type="button"
              onClick={() => navigateTo(link.route)}
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  const links = [
    { label: "Privacy Policy", route: "privacy" },
    { label: "Terms of Use", route: "terms" },
    { label: "About", route: "about" },
    { label: "Contact", route: "contact" },
    { label: "Ad Disclosure", route: "ad-disclosure" },
    { label: "Responsible Play", route: "responsible-play" },
  ];

  return (
    <footer className="site-footer">
      <nav className="site-footer-links" aria-label="Legal">
        {links.map((link) => (
          <button key={link.route} type="button" onClick={() => navigateTo(link.route)}>
            {link.label}
          </button>
        ))}
      </nav>
      <p className="site-footer-note">Last updated: March 4, 2026</p>
    </footer>
  );
}

function InfoPage({ title, intro, sections }) {
  return (
    <section className="panel info-page">
      <h1>{title}</h1>
      <p className="info-intro">{intro}</p>
      <div className="info-sections">
        {sections.map((section) => (
          <section key={section.heading} className="info-section">
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}

function StaticPage({ route }) {
  const pages = {
    about: {
      title: "About Counting Blackjack",
      intro:
        "Counting Blackjack is a training site designed to help players practice blackjack strategy and count tracking in a simulated casino table environment.",
      sections: [
        {
          heading: "What We Provide",
          paragraphs: [
            "We offer a browser-based blackjack training simulator with running and true count visibility for learning and practice purposes.",
            "The game uses virtual currency only and does not offer cash wagering, prizes, or withdrawals.",
          ],
        },
        {
          heading: "Who This Is For",
          paragraphs: [
            "This website is intended for adults who want to improve blackjack decision-making and card-count awareness.",
            "Users are responsible for understanding and following the gambling laws in their local jurisdiction.",
          ],
        },
      ],
    },
    privacy: {
      title: "Privacy Policy",
      intro: "This policy explains what information may be collected and how it is used on this website.",
      sections: [
        {
          heading: "Information We Collect",
          paragraphs: [
            "We may collect basic analytics data such as page views, browser type, device type, and referral source to improve website performance.",
            "If you contact us directly, we may receive your name, email address, and message content.",
          ],
        },
        {
          heading: "Cookies and Advertising",
          paragraphs: [
            "This site may use cookies and similar technologies for analytics and ad delivery.",
            "Third-party vendors, including Google, may use cookies to serve ads based on your previous visits to this or other websites.",
            "You can opt out of personalized advertising by visiting Google Ads Settings and other industry opt-out tools.",
          ],
        },
        {
          heading: "Data Use and Retention",
          paragraphs: [
            "Collected data is used to operate, secure, and improve the website and to respond to support requests.",
            "We retain data only as long as reasonably necessary for these purposes or as required by law.",
          ],
        },
      ],
    },
    terms: {
      title: "Terms of Use",
      intro: "By using this website, you agree to the following terms and conditions.",
      sections: [
        {
          heading: "Educational Use",
          paragraphs: [
            "This website is provided for educational and entertainment purposes only.",
            "Nothing on this website constitutes legal, financial, or professional advice.",
          ],
        },
        {
          heading: "User Responsibilities",
          paragraphs: [
            "You agree to use the site lawfully and not attempt to disrupt, reverse engineer, or abuse the service.",
            "You are responsible for ensuring your use complies with local laws and age restrictions.",
          ],
        },
        {
          heading: "No Guarantees",
          paragraphs: [
            "All content and tools are provided on an as-is basis without warranties of any kind.",
            "We are not liable for losses or damages arising from reliance on training results or site content.",
          ],
        },
      ],
    },
    contact: {
      title: "Contact",
      intro: "For support, policy questions, or partnership inquiries, please contact the site operator.",
      sections: [
        {
          heading: "Support",
          paragraphs: [
            "Email: support@countingblackjack.com",
            "For faster support, include your browser, device, and a short description of the issue.",
          ],
        },
        {
          heading: "Business and Compliance",
          paragraphs: [
            "Email: compliance@countingblackjack.com",
            "We respond to policy and legal notices in a reasonable timeframe.",
          ],
        },
      ],
    },
    "ad-disclosure": {
      title: "Advertising Disclosure",
      intro: "This website may display advertisements from Google and other advertising partners.",
      sections: [
        {
          heading: "How Ads Work",
          paragraphs: [
            "Ads may be personalized based on your browsing activity and interests.",
            "Advertisers and ad networks may use cookies and similar technologies to measure campaign performance.",
          ],
        },
        {
          heading: "Editorial Independence",
          paragraphs: [
            "Advertising partners do not control gameplay logic, training guidance, or policy content on this website.",
            "Sponsored content, if published, will be clearly identified.",
          ],
        },
      ],
    },
    "responsible-play": {
      title: "Responsible Play Notice",
      intro: "Gambling can involve risk. This training website encourages safe and responsible behavior.",
      sections: [
        {
          heading: "Play Responsibly",
          paragraphs: [
            "Only gamble with money you can afford to lose and set personal limits before playing.",
            "Do not treat gambling as a source of income.",
          ],
        },
        {
          heading: "Get Help",
          paragraphs: [
            "If gambling is becoming a problem, seek help from local responsible gambling organizations and support services.",
          ],
        },
      ],
    },
  };

  const page = pages[route] ?? pages.about;
  return <InfoPage title={page.title} intro={page.intro} sections={page.sections} />;
}

function PlayScreen({ game, setGame, onRestart, loading, setLoading, error, setError }) {
  const [bet, setBet] = useState(25);
  const [canAdvance, setCanAdvance] = useState(true);

  const status = useMemo(() => {
    if (!game.round) return "Place your bet to start the hand.";
    return game.round.message ?? "Your move.";
  }, [game.round]);

  useEffect(() => {
    if (game.phase !== "round_over") {
      setCanAdvance(true);
      return;
    }

    setCanAdvance(false);
    const timer = setTimeout(() => setCanAdvance(true), 1400);
    return () => clearTimeout(timer);
  }, [game.phase, game.round?.outcome, game.round?.message]);

  const executeAction = async (action) => {
    setLoading(true);
    setError("");

    try {
      const updated = await action();
      setGame(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel casino-stage">
      <div className="top-line">
        <div>
          <h2>Main Floor Blackjack</h2>
          <p className="subtle">Single player trainer table</p>
        </div>
        <button className="btn-danger" onClick={onRestart} disabled={loading}>
          Leave Table
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat-label">Bankroll</div>
          <div className="stat-value">${game.bankroll.toFixed(2)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Running Count</div>
          <div className="stat-value">{game.runningCount}</div>
        </div>
        <div className="stat">
          <div className="stat-label">True Count</div>
          <div className="stat-value">{game.trueCount}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Cards Left</div>
          <div className="stat-value">{game.cardsRemaining}</div>
        </div>
      </div>

      <div className="table">
        <div className="table-markings">
          <span>BLACKJACK PAYS 3 TO 2</span>
          <span>DEALER STANDS ON 17</span>
        </div>

        <div className="table-ring">
          <div className="hand dealer">
            <h3>Dealer {game.round ? `(Total: ${game.round.dealer.total ?? "?"})` : ""}</h3>
            {game.round ? <Cards cards={game.round.dealer.cards} fan /> : <p className="empty">No cards yet.</p>}
          </div>

          <div className="table-center">
            <div className="count-chip">TC {game.trueCount}</div>
            <div className="bet-spot">
              <span>Current Bet</span>
              <strong>{game.round ? `$${game.round.bet.toFixed(2)}` : "$0.00"}</strong>
            </div>
            <p className="status">{status}</p>
          </div>

          <div className="hand player">
            <h3>Player {game.round ? `(Total: ${game.round.player.total})` : ""}</h3>
            {game.round ? <Cards cards={game.round.player.cards} fan /> : <p className="empty">No cards yet.</p>}
          </div>
        </div>
      </div>

      {game.phase === "waiting_bet" ? (
        <div className="bet-area">
          <div className="chip-row">
            {chipValues.map((value) => (
              <Chip
                key={value}
                value={value}
                selected={bet === value}
                disabled={loading || value > game.bankroll}
                onClick={() => setBet(value)}
              />
            ))}
          </div>
          <div className="bet-controls">
            <input
              type="number"
              min="1"
              value={bet}
              onChange={(e) => setBet(Number(e.target.value))}
              className="bet-input"
            />
            <button
              className="btn-primary"
              disabled={loading}
              onClick={() => executeAction(() => placeBet(game.gameId, bet))}
            >
              Deal Hand
            </button>
          </div>
        </div>
      ) : null}

      {game.phase === "player_turn" && game.round ? (
        <div className="row action-bar">
          <button
            className="btn-primary"
            disabled={loading || !game.round.actions.canHit}
            onClick={() => executeAction(() => hit(game.gameId))}
          >
            Hit
          </button>
          <button
            className="btn-secondary"
            disabled={loading || !game.round.actions.canStand}
            onClick={() => executeAction(() => stand(game.gameId))}
          >
            Stand
          </button>
          <button
            className="btn-secondary"
            disabled={loading || !game.round.actions.canDouble}
            onClick={() => executeAction(() => doubleDown(game.gameId))}
          >
            Double
          </button>
        </div>
      ) : null}

      {game.phase === "round_over" ? (
        <div className="result-panel">
          <div className={`result-badge result-${game.round?.outcome ?? "push"}`}>
            {(game.round?.outcome ?? "push").toUpperCase()}
          </div>
          <div className="result-message">{game.round?.message ?? "Round complete."}</div>
          <div className="row action-bar">
            <button
              className="btn-primary"
              disabled={loading || game.bankroll <= 0 || !canAdvance}
              onClick={() => executeAction(() => nextRound(game.gameId))}
            >
              {canAdvance ? "Deal Next Hand" : "Showing Result..."}
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}

export default function App() {
  const [setup, setSetup] = useState(initialSetup);
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [route, setRoute] = useState(getRouteFromHash);

  useEffect(() => {
    const onHashChange = () => setRoute(getRouteFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const handleStart = async () => {
    setLoading(true);
    setError("");

    try {
      const created = await startGame({
        bankroll: setup.bankroll,
        deckCount: setup.deckCount,
      });
      setGame(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRestart = () => {
    setGame(null);
    setError("");
  };

  return (
    <main className="app">
      <div className="container">
        <SiteNav route={route} />

        {route === "home" ? (
          !game ? (
            <HomeScreen
              setup={setup}
              setSetup={setSetup}
              onStart={handleStart}
              loading={loading}
              error={error}
            />
          ) : (
            <PlayScreen
              game={game}
              setGame={setGame}
              onRestart={handleRestart}
              loading={loading}
              setLoading={setLoading}
              error={error}
              setError={setError}
            />
          )
        ) : (
          <StaticPage route={route} />
        )}

        <SiteFooter />
      </div>
    </main>
  );
}
