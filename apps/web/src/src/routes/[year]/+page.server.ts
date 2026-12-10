import { error } from "@sveltejs/kit";
import type { EntryGenerator, PageServerLoad } from "./$types";
import { getAllGames, getAvailableYears, getLastWeek } from "$lib/game-data.server";

export const entries: EntryGenerator = () =>
  getAvailableYears().map((year) => ({ year: String(year) }));

export const load: PageServerLoad = ({ params }) => {
  const year = Number(params.year);
  if (!getAvailableYears().includes(year)) throw error(404, "Season not found");
  const gameStats = getAllGames().filter((game) => game.year === year);
  return { gameStats, lastWeek: getLastWeek(gameStats), year, years: getAvailableYears() };
};
