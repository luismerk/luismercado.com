// Mark only the recorded terminal outcome, never ordinary scratch totals.
export function gameFinishMarker(reason) {
  switch (reason) {
    case "eight_scratch":
      return { symbol: "*", label: "Opponent scratched on the 8-ball" };
    case "eight_on_break":
      return { symbol: "★", label: "8-ball on the break" };
    default:
      return null;
  }
}
