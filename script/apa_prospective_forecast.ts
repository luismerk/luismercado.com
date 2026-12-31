import { readFileSync } from "node:fs";
import { prospectiveForecast } from "../app/javascript/apa/prospectiveForecast.ts";
import type { ForecastInput } from "../app/javascript/apa/prospectiveForecast.ts";

// Internal stdin/stdout protocol only. No credentials, network or database access.
try {
  const input = JSON.parse(readFileSync(0, "utf8")) as ForecastInput;
  process.stdout.write(JSON.stringify(prospectiveForecast(input)));
} catch {
  process.stderr.write("Unable to calculate prospective forecast.\n");
  process.exitCode = 1;
}
