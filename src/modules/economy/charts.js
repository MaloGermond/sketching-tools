/** Graphiques SVG générés sous forme de chaînes. */

const BOX = { width: 420, height: 260, left: 36, right: 12, top: 12, bottom: 30 };

// ===== PURE =====

/**
 * @returns {{x: Function, y: Function}} échelles données -> pixels
 * @pure
 */
export function getScales(xMax, yMax) {
  const width = BOX.width - BOX.left - BOX.right;
  const height = BOX.height - BOX.top - BOX.bottom;
  return {
    x: (value) => BOX.left + (value / xMax) * width,
    y: (value) => BOX.top + height - (Math.min(value, yMax) / yMax) * height,
  };
}

/** @pure */
function line(x1, y1, x2, y2, cls) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
}

/** @pure */
function text(x, y, content, anchor = 'start') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}">${content}</text>`;
}

/** @pure */
function getAxes(scales, xMax, yMax, xLabel) {
  const grid = [0, 0.25, 0.5, 0.75, 1].map((part) => {
    const y = scales.y(yMax * part);
    return line(BOX.left, y, BOX.width - BOX.right, y, 'grid') + text(BOX.left - 6, y + 4, Math.round(yMax * part), 'end');
  }).join('');
  const bottom = BOX.height - 10;
  return grid + text(BOX.left, bottom, '0') + text(BOX.width - BOX.right, bottom, `${xMax} ${xLabel}`, 'end');
}

/** @pure */
function getStepPath(values, scales) {
  return values.map((value, i) => `${i ? 'L' : 'M'}${scales.x(i)},${scales.y(value)}H${scales.x(i + 1)}`).join('');
}

/** @pure */
function getLevel(scales, value, cls, label) {
  if (!value) return '';
  const y = scales.y(value);
  return line(BOX.left, y, BOX.width - BOX.right, y, cls) + text(BOX.width - BOX.right, y - 4, label, 'end');
}

/**
 * Écart entre quantités offertes et demandées à un prix encadré.
 * @pure
 */
function getGap(scales, values, costs, tax, limit) {
  if (!limit) return '';
  const demanded = values.filter((v) => v - tax >= limit).length;
  const supplied = costs.filter((cost) => cost <= limit).length;
  if (demanded === supplied) return '';
  const y = scales.y(limit);
  const label = demanded > supplied ? `pénurie : ${demanded - supplied}` : `surplus : ${supplied - demanded}`;
  const middle = (scales.x(demanded) + scales.x(supplied)) / 2;
  return line(scales.x(supplied), y, scales.x(demanded), y, 'gap')
    + `<text x="${middle}" y="${y + 16}" text-anchor="middle" class="note">${label}</text>`;
}

/**
 * Courbes d'offre et de demande avec le prix du jour.
 * @pure
 */
export function getCurvesChart({ values, costs, tax, ceiling, floor, price, quantity, yMax }) {
  const demand = values.map((v) => Math.max(0, v - tax)).sort((a, b) => b - a);
  const supply = [...costs].sort((a, b) => a - b);
  const xMax = Math.max(demand.length, supply.length);
  const scales = getScales(xMax, yMax);
  const point = price === null ? ''
    : `<circle cx="${scales.x(quantity)}" cy="${scales.y(price)}" r="5" class="today"/>`;
  const names = `<text x="${scales.x(0) + 4}" y="${scales.y(demand[0]) - 8}" class="name demand">Demande</text>`
    + `<text x="${scales.x(supply.length)}" y="${scales.y(supply.at(-1)) - 8}" text-anchor="end" class="name supply">Offre</text>`;
  return getAxes(scales, xMax, yMax, 'unités')
    + `<path d="${getStepPath(demand, scales)}" class="curve demand"/>`
    + `<path d="${getStepPath(supply, scales)}" class="curve supply"/>`
    + getLevel(scales, ceiling, 'limit', 'plafond')
    + getLevel(scales, floor, 'limit', 'plancher')
    + getGap(scales, values, costs, tax, ceiling || floor)
    + names
    + point;
}

/** @pure */
function getSeriesPath(series, scales) {
  return series.map((value, i) => {
    if (value === null) return '';
    const command = i && series[i - 1] !== null ? 'L' : 'M';
    return `${command}${scales.x(i)},${scales.y(value)}`;
  }).join('');
}

/**
 * Évolution d'une mesure et de sa valeur théorique.
 * @param {Array<number|null>} observed
 * @param {Array<number|null>} expected
 * @pure
 */
export function getHistoryChart(observed, expected, yMax) {
  const xMax = Math.max(30, observed.length - 1);
  const scales = getScales(xMax, yMax);
  return getAxes(scales, xMax, yMax, 'jours')
    + `<path d="${getSeriesPath(expected, scales)}" class="curve expected"/>`
    + `<path d="${getSeriesPath(observed, scales)}" class="curve observed"/>`;
}

/**
 * Index de la donnée sous le pointeur.
 * @param {number} ratio - position horizontale dans le SVG, de 0 à 1
 * @pure
 */
export function getHoverIndex(ratio, xMax) {
  const position = ratio * BOX.width - BOX.left;
  const index = Math.round((position / (BOX.width - BOX.left - BOX.right)) * xMax);
  return Math.min(xMax, Math.max(0, index));
}
