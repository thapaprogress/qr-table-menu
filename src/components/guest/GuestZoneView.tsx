import React, { useMemo, useState } from 'react';
import { Check, Copy, Gift, RotateCcw, Wifi } from 'lucide-react';
import type { RestaurantConfig, TableRecord } from '../../types';

interface GuestZoneViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  onClaimReward: () => Promise<void>;
  onCopyToast: (msg: string) => void;
}

type Cell = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateBoard(board: Cell[]): { winner: Cell | 'draw'; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function chooseBotMove(board: Cell[]): number {
  const empty = board
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  // Win if possible
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (evaluateBoard(copy).winner === 'O') return idx;
  }
  // Block player win
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'X';
    if (evaluateBoard(copy).winner === 'X') return idx;
  }
  // Center then corners
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[0];
}

export const GuestZoneView: React.FC<GuestZoneViewProps> = ({
  restaurant,
  table,
  onClaimReward,
  onCopyToast,
}) => {
  const [copied, setCopied] = useState(false);
  const [board, setBoard] = useState<Cell[]>([
    'X', null, null,
    null, 'O', null,
    null, null, null,
  ]);
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [vsBot, setVsBot] = useState(true);
  const [scores, setScores] = useState({ X: 0, O: 0, draws: 0 });
  const [claiming, setClaiming] = useState(false);

  const result = useMemo(() => evaluateBoard(board), [board]);

  const progressPct = Math.min(
    100,
    Math.round((table.loyaltyPoints / Math.max(1, restaurant.loyaltyGoal)) * 100)
  );
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progressPct / 100) * circumference;

  const handleCopyWifi = async () => {
    try {
      await navigator.clipboard.writeText(restaurant.wifiPassword);
    } catch {
      // Clipboard API fallback still gives clear confirmation
    }
    setCopied(true);
    onCopyToast(`Wi-Fi password "${restaurant.wifiPassword}" copied`);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleCellClick = (idx: number) => {
    if (board[idx] !== null || result.winner !== null) return;

    const next = [...board];
    next[idx] = turn;
    const afterPlayer = evaluateBoard(next);

    if (afterPlayer.winner) {
      setBoard(next);
      setScores((s) => ({
        ...s,
        X: afterPlayer.winner === 'X' ? s.X + 1 : s.X,
        O: afterPlayer.winner === 'O' ? s.O + 1 : s.O,
        draws: afterPlayer.winner === 'draw' ? s.draws + 1 : s.draws,
      }));
      return;
    }

    if (vsBot && turn === 'X') {
      const botIdx = chooseBotMove(next);
      if (botIdx !== -1) {
        next[botIdx] = 'O';
        const afterBot = evaluateBoard(next);
        if (afterBot.winner) {
          setScores((s) => ({
            ...s,
            O: afterBot.winner === 'O' ? s.O + 1 : s.O,
            draws: afterBot.winner === 'draw' ? s.draws + 1 : s.draws,
          }));
        }
      }
      setBoard(next);
      setTurn('X');
    } else {
      setBoard(next);
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  const resetGame = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
  };

  const handleRedeem = async () => {
    if (table.loyaltyPoints < restaurant.loyaltyGoal || claiming) return;
    setClaiming(true);
    try {
      await onClaimReward();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-[#171514]">Guest Zone</h2>
        <p className="text-sm text-[#67625D]">
          Food on the way · Instant Wi-Fi, table rewards, and quick games while you wait.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {/* Card 1: Guest Wi-Fi */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-[#7D1D34] text-white flex items-center justify-center mx-auto">
              <Wifi className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#171514]">Guest Wi-Fi</h3>
              <p className="text-xs font-mono tracking-wide text-[#78716C] mt-0.5">
                {restaurant.wifiSsid}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="bg-[#F6F5F3] border border-[#EAE5DF] rounded-xl py-3.5 px-4 text-center">
              <span className="font-mono text-lg font-semibold text-[#7D1D34] select-all">
                {restaurant.wifiPassword}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyWifi}
              className={`w-full py-3 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors min-h-[44px] ${
                copied
                  ? 'bg-[#15803D] text-white'
                  : 'bg-[#E9F5EE] text-[#15803D] hover:bg-[#DCF0E4]'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Password copied' : 'Tap to copy'}
            </button>
          </div>

          <p className="text-xs text-center text-[#78716C]">
            No need to ask the waiter — connects at 200 Mbps.
          </p>
        </section>

        {/* Card 2: Rewards Progress Ring */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="text-center">
            <h3 className="text-lg font-semibold text-[#171514]">Rewards</h3>
            <p className="text-xs text-[#78716C] mt-0.5">{table.label} loyalty tracker</p>
          </div>

          <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 132 132">
              <circle
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke="#EAE5DF"
                strokeWidth="10"
              />
              <circle
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke="#7D1D34"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold font-mono tabular-nums text-[#171514]">
                {table.loyaltyPoints}
              </span>
              <span className="text-[11px] font-medium text-[#78716C]">Points</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="bg-[#E9F5EE] text-[#15803D] text-xs font-semibold text-center py-2 px-3 rounded-lg">
              +50 pts added on every table order
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#67625D]">
                <span>{restaurant.loyaltyRewardText}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {Math.min(table.loyaltyPoints, restaurant.loyaltyGoal)}/{restaurant.loyaltyGoal}
                </span>
              </div>
              <div className="h-2 w-full bg-[#EAE5DF] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#7D1D34] rounded-full transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {table.loyaltyPoints >= restaurant.loyaltyGoal && (
              <button
                type="button"
                disabled={claiming}
                onClick={handleRedeem}
                className="w-full py-2.5 px-4 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#631528] transition-colors min-h-[44px]"
              >
                <Gift className="w-4 h-4" />
                {claiming ? 'Redeeming...' : 'Redeem Free Dessert'}
              </button>
            )}
          </div>
        </section>

        {/* Card 3: Tic-Tac-Toe Mini-Game */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#171514]">Tic-Tac-Toe</h3>
              <p className="text-xs text-[#78716C]">
                {result.winner === 'draw'
                  ? 'Round ended in a draw'
                  : result.winner
                    ? `Player ${result.winner} wins`
                    : vsBot
                      ? 'Your turn (X)'
                      : `Turn: Player ${turn}`}
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setVsBot(true);
                  resetGame();
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  vsBot ? 'bg-[#171514] text-white' : 'text-[#67625D]'
                }`}
              >
                Bot
              </button>
              <button
                type="button"
                onClick={() => {
                  setVsBot(false);
                  resetGame();
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  !vsBot ? 'bg-[#171514] text-white' : 'text-[#67625D]'
                }`}
              >
                2P
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 max-w-[228px] w-full mx-auto">
            {board.map((cell, idx) => {
              const isWinCell = result.line.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCellClick(idx)}
                  aria-label={`Board cell ${idx + 1} ${cell ?? 'empty'}`}
                  className={`aspect-square rounded-xl border text-2xl font-bold font-display flex items-center justify-center transition-all ${
                    isWinCell
                      ? 'bg-[#7D1D34]/10 border-[#7D1D34]'
                      : 'bg-[#F6F5F3] border-[#EAE5DF] hover:border-[#CFC8BE]'
                  } ${cell === 'X' ? 'text-[#7D1D34]' : 'text-[#171514]'}`}
                >
                  {cell}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#F0ECE6] text-xs text-[#67625D]">
            <span className="font-mono tabular-nums">
              X: {scores.X} · O: {scores.O} · Draw: {scores.draws}
            </span>
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex items-center gap-1 font-semibold text-[#171514] hover:text-[#7D1D34]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New game
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
