/**
 * Moteur du marché : chaque acheteur veut une unité par jour, chaque vendeur
 * peut en produire une. Personne ne connaît le prix d'équilibre : les vendeurs
 * montent leur prix quand ils vendent et le baissent quand ils ne vendent pas.
 */

// ===== PURE: RANDOM =====

/**
 * Générateur pseudo-aléatoire mulberry32.
 * @param {number} seed
 * @returns {[number, number]} [valeur dans [0, 1[, graine suivante]
 * @pure
 */
export function nextRandom(seed) {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/**
 * @param {Array} items
 * @param {number} seed
 * @returns {[Array, number]} [copie mélangée, graine suivante]
 * @pure
 */
export function shuffle(items, seed) {
  const result = [...items];
  let current = seed;
  for (let i = result.length - 1; i > 0; i--) {
    const [value, next] = nextRandom(current);
    const j = Math.floor(value * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
    current = next;
  }
  return [result, current];
}

// ===== PURE: AGENTS =====

/**
 * Valeurs régulièrement réparties autour d'une moyenne (±50 %).
 * @param {number} count
 * @param {number} average
 * @returns {number[]}
 * @pure
 */
export function spreadValues(count, average) {
  return Array.from({ length: count }, (_, i) => average * (0.5 + (i + 0.5) / count));
}

/**
 * @param {Object} settings - { buyers, sellers, value, cost }
 * @returns {{values: number[], costs: number[]}}
 * @pure
 */
export function getReservations(settings) {
  return {
    values: spreadValues(settings.buyers, settings.value),
    costs: spreadValues(settings.sellers, settings.cost),
  };
}

// ===== PURE: PRICES =====

/**
 * Applique prix plancher et prix plafond (0 = aucun).
 * @pure
 */
export function clampPrice(price, settings) {
  const floored = settings.floor > 0 ? Math.max(price, settings.floor) : price;
  return settings.ceiling > 0 ? Math.min(floored, settings.ceiling) : floored;
}

/**
 * Nombre de valeurs supérieures ou égales au seuil.
 * @pure
 */
export function countAtLeast(values, threshold) {
  return values.filter((value) => value >= threshold).length;
}

/**
 * Nombre de coûts inférieurs ou égaux au seuil.
 * @pure
 */
export function countAtMost(costs, threshold) {
  return costs.filter((cost) => cost <= threshold).length;
}

/**
 * Équilibre théorique d'un marché libre (taxe comprise).
 * @returns {{price: number|null, quantity: number}} prix reçu par le vendeur
 * @pure
 */
export function getEquilibrium(values, costs, tax = 0) {
  const demand = values.map((v) => v - tax).sort((a, b) => b - a);
  const supply = [...costs].sort((a, b) => a - b);
  let quantity = 0;
  while (quantity < Math.min(demand.length, supply.length) && demand[quantity] >= supply[quantity]) {
    quantity++;
  }
  if (!quantity) return { price: null, quantity };
  const low = Math.max(supply[quantity - 1], demand[quantity] ?? -Infinity);
  const high = Math.min(demand[quantity - 1], supply[quantity] ?? Infinity);
  return { price: (low + high) / 2, quantity };
}

/**
 * Prix unique qui maximise le profit total d'un cartel de vendeurs.
 * @pure
 */
export function getCartelPrice(values, costs, tax = 0) {
  const supply = [...costs].sort((a, b) => a - b);
  let best = { price: 0, profit: 0 };
  values.forEach((value) => {
    const price = value - tax;
    const quantity = Math.min(countAtLeast(values, value), supply.length);
    const profit = supply.slice(0, quantity).reduce((sum, cost) => sum + price - cost, 0);
    if (profit > best.profit) best = { price, profit };
  });
  return best.price;
}

// ===== PURE: MARKET DAY =====

/**
 * @returns {Object} état initial : prix demandés au hasard au-dessus des coûts
 * @pure
 */
export function createMarket(settings, seed = 1) {
  let current = seed;
  const asks = getReservations(settings).costs.map((cost) => {
    const [value, next] = nextRandom(current);
    current = next;
    return cost * (1 + value);
  });
  return { day: 0, asks, seed: current };
}

/**
 * Prix proposé par chaque vendeur aujourd'hui, null s'il ne produit pas.
 * @pure
 */
export function getOffers(asks, costs, settings) {
  const cartel = settings.cartel
    ? getCartelPrice(spreadValues(settings.buyers, settings.value), costs, settings.tax)
    : null;
  return costs.map((cost, i) => {
    const price = clampPrice(cartel ?? Math.max(asks[i], cost), settings);
    return price >= cost ? price : null;
  });
}

/**
 * L'acheteur compare des vendeurs (tous par défaut) et choisit le moins cher.
 * @returns {[number|undefined, number]} [index du vendeur, graine suivante]
 * @pure
 */
export function chooseSeller(offers, open, budget, seed, visits = open.length) {
  const [candidates, next] = shuffle(open, seed);
  const [best] = candidates
    .slice(0, visits)
    .filter((i) => offers[i] <= budget)
    .sort((a, b) => offers[a] - offers[b]);
  return [best, next];
}

/**
 * Nouveau prix demandé après une journée : baisse sans vente, hausse si des
 * clients repartis les mains vides auraient payé plus cher.
 * @pure
 */
export function adjustAsk(price, cost, sold, waitingBudget, settings) {
  const raised = waitingBudget >= price * 1.02 ? price * 1.02 : price;
  const adjusted = sold ? raised : price * 0.97;
  return clampPrice(Math.max(adjusted, cost), settings);
}

/**
 * Meilleur budget parmi les acheteurs non servis.
 * @pure
 */
export function getWaitingBudget(values, trades, tax) {
  const served = new Set(trades.map((trade) => trade.buyer));
  return Math.max(0, ...values.filter((_, i) => !served.has(i)).map((value) => value - tax));
}

/**
 * Joue une journée de marché.
 * @returns {{state: Object, trades: Object[], offers: Array, stats: Object}}
 * @pure
 */
export function runDay(state, settings) {
  const { values, costs } = getReservations(settings);
  const offers = getOffers(state.asks, costs, settings);
  let open = offers.map((price, i) => (price === null ? -1 : i)).filter((i) => i >= 0);
  let [queue, seed] = shuffle(values.map((_, i) => i), state.seed);
  const trades = [];
  for (const buyer of queue) {
    const [seller, next] = chooseSeller(offers, open, values[buyer] - settings.tax, seed, settings.visits || open.length);
    seed = next;
    if (seller === undefined) continue;
    trades.push({ buyer, seller, price: offers[seller] });
    open = open.filter((i) => i !== seller);
  }
  const waitingBudget = getWaitingBudget(values, trades, settings.tax);
  const asks = costs.map((cost, i) => (offers[i] === null
    ? state.asks[i]
    : adjustAsk(offers[i], cost, !open.includes(i), waitingBudget, settings)));
  const nextState = { day: state.day + 1, asks, seed };
  return { state: nextState, trades, offers, stats: getStats(trades, offers, values, costs, settings) };
}

/**
 * Indicateurs d'une journée.
 * @returns {Object} price, quantity, shortage, surplus, welfare, taxes
 * @pure
 */
export function getStats(trades, offers, values, costs, settings) {
  const quantity = trades.length;
  const price = quantity ? trades.reduce((sum, t) => sum + t.price, 0) / quantity : null;
  const offered = offers.filter((offer) => offer !== null).length;
  const reference = price ?? clampPrice(Math.min(...offers.filter((o) => o !== null)), settings);
  const demanded = countAtLeast(values, reference + settings.tax);
  const welfare = trades.reduce((sum, t) => sum + values[t.buyer] - costs[t.seller], 0);
  return {
    price,
    quantity,
    shortage: settings.ceiling > 0 ? Math.max(0, demanded - quantity) : 0,
    surplus: offered - quantity,
    welfare,
    taxes: quantity * settings.tax,
  };
}

// ===== PURE: POPULATION =====

/**
 * Ajuste la liste des prix demandés quand le nombre de vendeurs change.
 * @pure
 */
export function resizeState(state, settings) {
  const fresh = createMarket(settings, state.seed);
  const asks = fresh.asks.map((ask, i) => state.asks[i] ?? ask);
  return { ...state, asks };
}
