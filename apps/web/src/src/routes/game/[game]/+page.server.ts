import { error } from "@sveltejs/kit";
import type { EntryGenerator, PageServerLoad } from "./$types";
import { getAllGames } from "$lib/game-data.server";

export const entries: EntryGenerator = () =>
  getAllGames().map((game) => ({ game: String(game.id) }));

export const load: PageServerLoad = ({ params }) => {
  const gameStats = getAllGames().find((game) => game.id === params.game);
  if (!gameStats) throw error(404, "Game not found");
  return { gameStats };
};
