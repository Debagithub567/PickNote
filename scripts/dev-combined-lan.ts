import { startCombined } from "../experiments/combined-feasibility/server";
startCombined(true, true).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
