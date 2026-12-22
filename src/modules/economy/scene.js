/** Dessin du marché : bonshommes, biens et argent qui circulent. */

// ===== PURE: LAYOUT =====

/**
 * Positions en grille dans un rectangle.
 * @pure
 */
export function getGrid(count, area) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * area.width / area.height)));
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => ({
    x: area.x + ((i % columns) + 0.5) * (area.width / columns),
    y: area.y + (Math.floor(i / columns) + 0.5) * (area.height / rows),
  }));
}

/**
 * @returns {{buyers: Object[], sellers: Object[], state: Object}}
 * @pure
 */
export function getLayout(width, height, buyers, sellers) {
  const side = width * 0.34;
  const top = 56;
  const area = { y: top, width: side, height: height - top - 12 };
  return {
    buyers: getGrid(buyers, { ...area, x: 8 }),
    sellers: getGrid(sellers, { ...area, x: width - side - 8 }),
    state: { x: width / 2, y: 36 },
  };
}

/**
 * Point entre deux positions, décalé pour que les flux ne se superposent pas.
 * @pure
 */
export function travel(from, to, t, lift) {
  const ease = t * t * (3 - 2 * t);
  return {
    x: from.x + (to.x - from.x) * ease,
    y: from.y + (to.y - from.y) * ease + Math.sin(ease * Math.PI) * lift,
  };
}

// ===== IMPURE: DRAWING =====

/**
 * @impure - Dessine sur le contexte canvas reçu
 */
function drawDot(ctx, point, radius, color) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * @impure - Dessine sur le contexte canvas reçu
 */
function drawRing(ctx, point, radius, color) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/**
 * @impure - Dessine les acheteurs, les vendeurs et l'État
 */
function drawPeople(ctx, layout, view, colors) {
  layout.buyers.forEach((point, i) => {
    drawDot(ctx, point, 7, colors.demand);
    if (view.frustrated.has(i)) drawRing(ctx, point, 11, colors.shortage);
  });
  layout.sellers.forEach((point) => drawDot(ctx, point, 7, colors.supply));
  if (!view.tax) return;
  drawDot(ctx, layout.state, 16, colors.state);
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.fillText('État', layout.state.x, layout.state.y - 22);
}

/**
 * @impure - Écrit les titres des deux camps
 */
function drawTitles(ctx, size, colors) {
  ctx.font = `700 12px ${colors.font}`;
  ctx.fillStyle = colors.demand;
  ctx.textAlign = 'left';
  ctx.fillText('LES ACHETEURS', 8, 16);
  ctx.fillStyle = colors.supply;
  ctx.textAlign = 'right';
  ctx.fillText('LES VENDEURS', size.width - 8, 16);
  ctx.font = `12px ${colors.font}`;
}

/**
 * @impure - Dessine le bien, le paiement et la taxe d'un échange
 */
function drawTrade(ctx, layout, trade, view, colors) {
  const buyer = layout.buyers[trade.buyer];
  const seller = layout.sellers[trade.seller];
  drawDot(ctx, travel(seller, buyer, view.progress, -18), 4.5, colors.good);
  drawDot(ctx, travel(buyer, seller, view.progress, 18), 4, colors.money);
  if (!view.tax) return;
  drawDot(ctx, travel(buyer, layout.state, view.progress, 0), 3, colors.money);
}

/**
 * Dessine une image complète de la journée.
 * @param {Object} view - { trades, offers, frustrated, tax, progress }
 * @impure - Efface et redessine le canvas reçu
 */
export function drawScene(ctx, size, layout, view, colors) {
  ctx.clearRect(0, 0, size.width, size.height);
  ctx.font = `12px ${colors.font}`;
  drawTitles(ctx, size, colors);
  drawPeople(ctx, layout, view, colors);
  const sold = new Set(view.trades.map((trade) => trade.seller));
  view.offers.forEach((offer, i) => {
    if (offer === null || sold.has(i)) return;
    const { x, y } = layout.sellers[i];
    drawDot(ctx, { x: x - 11, y }, 4.5, colors.good);
  });
  view.trades.forEach((trade) => drawTrade(ctx, layout, trade, view, colors));
}
