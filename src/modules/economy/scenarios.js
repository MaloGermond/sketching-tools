export const DEFAULT_SETTINGS = {
  buyers: 30, sellers: 30, value: 50, cost: 30,
  tax: 0, ceiling: 0, floor: 0, visits: 0, cartel: false,
};

export const SCENARIOS = [
  { id: 'free', label: 'Marché libre', changes: {},
    lesson: "Personne ne connaît le « bon » prix. Pourtant, à force d'ajustements, il se rapproche du croisement de l'offre et de la demande." },
  { id: 'demand-up', label: 'La demande monte', changes: { value: 70 },
    lesson: 'Les acheteurs sont prêts à payer plus : le prix et les quantités montent tous les deux.' },
  { id: 'supply-shock', label: "Choc d'offre", changes: { cost: 50 },
    lesson: 'Produire coûte plus cher (pénurie de matière première) : le prix monte, les quantités baissent.' },
  { id: 'competition', label: 'Plus de vendeurs', changes: { sellers: 45 },
    lesson: 'Plus de concurrence : le prix baisse et davantage de gens peuvent acheter.' },
  { id: 'tax', label: 'Taxe', changes: { tax: 15 },
    lesson: "La taxe est partagée : l'acheteur paie plus, le vendeur reçoit moins, et des échanges disparaissent." },
  { id: 'ceiling', label: 'Prix plafond', changes: { ceiling: 30 },
    lesson: "Sous le prix d'équilibre, plus de gens veulent acheter et moins veulent vendre : c'est la pénurie (cercles rouges)." },
  { id: 'floor', label: 'Prix plancher', changes: { floor: 50 },
    lesson: 'Au-dessus du prix d’équilibre, des biens restent invendus : c’est le surplus. Le salaire minimum est souvent étudié avec ce modèle, qui le simplifie beaucoup.' },
  { id: 'cartel', label: 'Cartel', changes: { cartel: true },
    lesson: "Les vendeurs s'entendent sur un prix unique : ils vendent moins, mais gagnent plus au total." },
  { id: 'fog', label: 'Acheteurs mal informés', changes: { visits: 2 },
    lesson: 'Chacun ne compare que 2 vendeurs : les prix se dispersent et restent plus élevés.' },
];

/**
 * @returns {Object} réglages complets d'un scénario
 * @pure
 */
export function getScenarioSettings(id) {
  const scenario = SCENARIOS.find((item) => item.id === id) ?? SCENARIOS[0];
  return { ...DEFAULT_SETTINGS, ...scenario.changes };
}
