import { startCombined } from "../experiments/combined-feasibility/server";
startCombined().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
