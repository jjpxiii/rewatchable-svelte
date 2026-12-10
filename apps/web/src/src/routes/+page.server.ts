import type { PageServerLoad } from "./$types";
import { getAllGames, getAvailableYears, getLastWeek } from "$lib/game-data.server";

export const load: PageServerLoad = () => {
  const gameStats = getAllGames();
  return { gameStats, lastWeek: getLastWeek(gameStats), years: getAvailableYears() };
};
