export function GameBallIcon({ gameType }: {gameType: string}) {
  if (!["eight_ball", "nine_ball"].includes(gameType)) {
    return null;
  }
  const nine = gameType === "nine_ball";
  return (
<svg className="apa-history-ball" viewBox="0 0 40 40" role="img" aria-label={nine ? "9-ball" : "8-ball"}>
    <circle cx="20" cy="20" r="18" fill={nine ? "#fffdf3" : "#171a20"} stroke="#8996a8" />
    {nine && <path d="M3.88 12 A18 18 0 0 0 3.88 28 H36.12 A18 18 0 0 0 36.12 12 Z" fill="#e8b91d" />}
    <ellipse cx="13" cy="8" rx="5" ry="2" fill="#fff" opacity=".28" />
    <circle cx="20" cy="20" r="9" fill="#fff" />
    <text
      x="20"
      y="20"
      dy=".35em"
      textAnchor="middle"
      fontSize="13"
      fontWeight="700"
      fill="#151515"
    >{nine ? "9" : "8"}</text>
  </svg>
);
}
