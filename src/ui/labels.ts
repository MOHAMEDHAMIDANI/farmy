const COSTS = ['labour', 'bills', 'expense', 'pressing', 'repair', 'livestock'];
/** Names a cost category, whether it is a kind of stock or a kind of work. */
export const catLabel = (t: (k: string) => string, category: string) => t(COSTS.includes(category) ? `cost_${category}` : `cat_${category}`);
