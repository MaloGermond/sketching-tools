/** Contrôleur de la page : relie réglages, moteur, animation et graphiques. */
import { createMarket, runDay, resizeState, getReservations, getEquilibrium, getCartelPrice, countAtLeast, spreadValues } from './market.js';
import { SCENARIOS, getScenarioSettings } from './scenarios.js';
import { getLayout, drawScene } from './scene.js';
import { getCurvesChart, getHistoryChart, getHoverIndex } from './charts.js';

const HISTORY_LENGTH = 120;
const Y_MAX = 120;

// ===== PURE =====

/** @pure */
function formatNumber(value) {
  return value === null ? '–' : value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

/** @pure */
function formatSetting(name, value) {
  if (name === 'visits') return value ? `${value}` : 'tous';
  if (name === 'ceiling' || name === 'floor') return value ? `${value} €` : 'aucun';
  if (name === 'buyers' || name === 'sellers') return `${value}`;
  return `${value} €`;
}

/**
 * Prix et quantité attendus par la théorie (libre, encadré ou cartel).
 * @pure
 */
function getExpected(settings) {
  const { values, costs } = getReservations(settings);
  const free = getEquilibrium(values, costs, settings.tax);
  if (free.price === null) return free;
  const target = settings.cartel ? getCartelPrice(values, costs, settings.tax) : free.price;
  const floored = Math.max(target, settings.floor);
  const price = settings.ceiling ? Math.min(floored, settings.ceiling) : floored;
  const demanded = countAtLeast(values, price + settings.tax);
  const supplied = costs.filter((cost) => cost <= price).length;
  return { price, quantity: Math.min(demanded, supplied) };
}

/**
 * Acheteurs qui auraient payé le prix du jour mais n'ont rien obtenu.
 * @pure
 */
function getFrustrated(settings, trades) {
  if (!settings.ceiling) return new Set();
  const served = new Set(trades.map((trade) => trade.buyer));
  const values = spreadValues(settings.buyers, settings.value);
  return new Set(values.map((value, i) => i).filter((i) => !served.has(i) && values[i] >= settings.ceiling + settings.tax));
}

// ===== IMPURE =====

/**
 * Démarre le simulateur dans l'élément racine.
 * @param {HTMLElement} root
 * @impure - Modifie le DOM, lance une boucle d'animation, écoute les entrées
 */
export function startSimulator(root) {
  if (!root) return;
  const find = (selector) => root.querySelector(selector);
  const canvas = find('canvas');
  const ctx = canvas.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let settings = getScenarioSettings('free');
  let market = createMarket(settings);
  let history = [];
  let day = null;
  let running = !reducedMotion;
  let progress = 0;
  let lastTime = 0;

  function playDay() {
    const result = runDay(market, settings);
    market = result.state;
    day = result;
    history = [...history, { day: market.day, ...result.stats, expected: getExpected(settings) }].slice(-HISTORY_LENGTH);
    renderNumbers();
  }

  function renderStats() {
    const expected = getExpected(settings);
    const shown = {
      day: market.day, price: day.stats.price, quantity: day.stats.quantity,
      expectedPrice: expected.price, expectedQuantity: expected.quantity,
      shortage: day.stats.shortage, surplus: day.stats.surplus,
      welfare: day.stats.welfare, taxes: day.stats.taxes,
    };
    Object.entries(shown).forEach(([key, value]) => {
      find(`[data-stat="${key}"]`).textContent = formatNumber(value);
    });
  }

  function renderCharts() {
    const { values, costs } = getReservations(settings);
    find('[data-chart="curves"]').innerHTML = getCurvesChart({ ...settings, values, costs, price: day.stats.price, quantity: day.stats.quantity, yMax: Y_MAX });
    find('[data-chart="price"]').innerHTML = getHistoryChart(history.map((h) => h.price), history.map((h) => h.expected.price), Y_MAX);
    find('[data-chart="quantity"]').innerHTML = getHistoryChart(history.map((h) => h.quantity), history.map((h) => h.expected.quantity), 60);
  }

  function renderTable() {
    find('tbody').innerHTML = history.slice(-10).reverse().map((h) => `<tr><td>${h.day}</td><td>${formatNumber(h.price)}</td><td>${formatNumber(h.expected.price)}</td><td>${h.quantity}</td><td>${h.expected.quantity}</td></tr>`).join('');
  }

  function renderNumbers() {
    renderStats();
    renderCharts();
    renderTable();
  }

  function renderScene() {
    const ratio = window.devicePixelRatio || 1;
    const size = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = size.width * ratio;
    canvas.height = size.height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const css = getComputedStyle(root);
    const read = (name) => css.getPropertyValue(name).trim();
    const colors = { demand: read('--eco-demand'), supply: read('--eco-supply'), good: read('--eco-good'), money: read('--eco-money'), state: read('--eco-state'), shortage: read('--text-error'), text: read('--text-subdue'), font: read('--font-sans') };
    const layout = getLayout(size.width, size.height, settings.buyers, settings.sellers);
    const view = { ...day, tax: settings.tax, progress: reducedMotion ? 0.5 : progress, frustrated: getFrustrated(settings, day.trades) };
    drawScene(ctx, size, layout, view, colors);
  }

  function frame(time) {
    const elapsed = Math.min(100, time - lastTime) / 1000;
    lastTime = time;
    if (running) progress += elapsed * Number(find('[name="speed"]').value);
    if (progress >= 1) {
      progress = 0;
      playDay();
    }
    renderScene();
    requestAnimationFrame(frame);
  }

  function setRunning(value) {
    running = value;
    find('[data-action="toggle"]').textContent = running ? 'Pause' : 'Lecture';
  }

  function syncControls() {
    root.querySelectorAll('[data-setting]').forEach((input) => {
      const name = input.dataset.setting;
      input.value = settings[name];
      input.checked = Boolean(settings[name]);
      find(`output[for="${name}"]`)?.replaceChildren(formatSetting(name, settings[name]));
    });
  }

  function applySettings(next) {
    settings = next;
    market = resizeState(market, settings);
    progress = 0;
    syncControls();
    playDay();
  }

  function selectScenario(id) {
    const scenario = SCENARIOS.find((item) => item.id === id);
    if (!scenario) return;
    find('[data-lesson]').textContent = scenario.lesson;
    root.querySelectorAll('[data-scenario]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.scenario === id);
    });
    applySettings(getScenarioSettings(id));
    window.umami?.track('economy_scenario', { scenario: id });
  }

  function reset() {
    market = createMarket(settings);
    history = [];
    playDay();
  }

  function showHover(event) {
    const chart = event.currentTarget;
    const box = chart.getBoundingClientRect();
    const index = getHoverIndex((event.clientX - box.left) / box.width, Math.max(30, history.length - 1));
    const entry = history[index];
    if (!entry) return;
    const key = chart.dataset.chart;
    chart.nextElementSibling.textContent = `Jour ${entry.day} : ${formatNumber(entry[key])} (théorie ${formatNumber(entry.expected[key])})`;
  }

  const actions = { toggle: () => setRunning(!running), step: () => { setRunning(false); playDay(); progress = 0.5; }, reset };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.scenario) selectScenario(button.dataset.scenario);
    actions[button?.dataset.action]?.();
  });
  root.addEventListener('input', (event) => {
    const name = event.target.dataset.setting;
    if (!name) return;
    const value = event.target.type === 'checkbox' ? event.target.checked : Number(event.target.value);
    applySettings({ ...settings, [name]: value });
  });
  root.querySelectorAll('[data-chart="price"], [data-chart="quantity"]').forEach((chart) => chart.addEventListener('pointermove', showHover));

  setRunning(running);
  playDay();
  selectScenario('free');
  requestAnimationFrame(frame);
}
