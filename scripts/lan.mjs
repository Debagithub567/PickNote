import { networkInterfaces } from "node:os";
for (const [name, addresses] of Object.entries(networkInterfaces()))
  for (const a of addresses ?? [])
    if (a.family === "IPv4" && !a.internal)
      console.log(
        `${name}: ${a.address} (verify tablet reachability; addresses can change)`,
      );
