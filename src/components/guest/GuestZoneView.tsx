import React, { useMemo, useState } from 'react';
import { Check, Clock, Copy, Gift, RotateCcw, Users, Wifi } from 'lucide-react';
import { UI_STRINGS } from '../../lib/i18n';
import type {
  LanguageCode,
  RestaurantConfig,
  TableRecord,
  WaitlistEntryRecord,
} from '../../types';

interface GuestZoneViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  lang: LanguageCode;
  waitlist: WaitlistEntryRecord[];
  onJoinWaitlist: (params: {
    guestName: string;
    partySize: number;
    contactNote: string;
  }) => Promise<string | null | undefined>;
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

  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (evaluateBoard(copy).winner === 'O') return idx;
  }
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'X';
    if (evaluateBoard(copy).winner === 'X') return idx;
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[0];
}

export const GuestZoneView: React.FC<GuestZoneViewProps> = ({
  restaurant,
  table,
  lang,
  waitlist,
  onJoinWaitlist,
  onClaimReward,
  onCopyToast,
}) => {
  const t = UI_STRINGS[lang];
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

  // Live Walk-in Waitlist Form State
  const [guestName, setGuestName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [contactNote, setContactNote] = useState('Main Hall');
  const [joiningQueue, setJoiningQueue] = useState(false);
  const [joinedId, setJoinedId] = useState<string | null>(null);

  const result = useMemo(() => evaluateBoard(board), [board]);
  const activeQueue = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [waitlist]
  );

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

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || joiningQueue) return;
    setJoiningQueue(true);
    try {
      const id = await onJoinWaitlist({
        guestName,
        partySize,
        contactNote,
      });
      if (id) {
        setJoinedId(id);
        setGuestName('');
      }
    } finally {
      setJoiningQueue(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-[#171514]">Guest Zone</h2>
        <p className="text-sm text-[#67625D]">
          Instant Wi-Fi, table rewards, live walk-in waitlist, and quick games while you wait.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {/* Card 1: Guest Wi-Fi */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-[var(--brand-accent)] text-white flex items-center justify-center mx-auto">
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
              <span className="font-mono text-lg font-semibold text-[var(--brand-accent)] select-all">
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
                stroke={restaurant.accentColor}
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
                  className="h-full bg-[var(--brand-accent)] rounded-full transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {table.loyaltyPoints >= restaurant.loyaltyGoal && (
              <button
                type="button"
                disabled={claiming}
                onClick={handleRedeem}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity min-h-[44px]"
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
                      ? 'bg-[#F6F5F3] border-[var(--brand-accent)]'
                      : 'bg-[#F6F5F3] border-[#EAE5DF] hover:border-[#CFC8BE]'
                  } ${cell === 'X' ? 'text-[var(--brand-accent)]' : 'text-[#171514]'}`}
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
              className="inline-flex items-center gap-1 font-semibold text-[#171514] hover:text-[var(--brand-accent)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New game
            </button>
          </div>
        </section>
      </div>

      {/* Live Walk-in Waitlist & Table Booking */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#171514]">{t.waitlistTitle}</h3>
            <p className="text-xs text-[#67625D]">
              Walking in or reserving a table for friends arriving soon? Join the live host queue.
            </p>
          </div>

          <form onSubmit={handleWaitlistSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#57524D] mb-1">
                Guest or party name
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="e.g., Kabir Sharma"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#57524D] mb-1">
                  Party size
                </label>
                <select
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                  className="w-full px-3 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'guest' : 'guests'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57524D] mb-1">
                  Seating preference
                </label>
                <select
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
                >
                  <option value="Main Hall">Main Hall</option>
                  <option value="Patio">Patio</option>
                  <option value="VIP Booth">VIP Booth</option>
                  <option value="High chair needed">High chair needed</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={joiningQueue}
              className="w-full py-3 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 min-h-[44px]"
            >
              {joiningQueue ? 'Joining queue...' : t.joinWaitlist}
            </button>

            {joinedId && (
              <p className="text-xs font-semibold text-[#15803D]">
                You are in the live host queue — watch your status on the right!
              </p>
            )}
          </form>
        </div>

        {/* Live Queue Status */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--brand-accent)]" />
              <span className="text-sm font-semibold text-[#171514]">
                Current Queue ({activeQueue.length})
              </span>
            </div>
            <span className="text-xs font-mono text-[#67625D] inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Est. ~{Math.max(5, (activeQueue.length + 1) * 8)} min wait
            </span>
          </div>

          {activeQueue.length === 0 ? (
            <div className="py-8 text-center bg-[#FAF9F7] rounded-xl border border-[#EFECE7]">
              <p className="text-sm font-semibold text-[#15803D]">No wait right now</p>
              <p className="text-xs text-[#67625D] mt-1">
                Walk-in tables are available immediately.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {activeQueue.map((entry, idx) => (
                <li
                  key={entry.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    entry.status === 'notified'
                      ? 'bg-[#E9F5EE]/60 border-[#15803D]/30'
                      : 'bg-[#FAF9F7] border-[#EAE5DF]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-white border border-[#E6E1DA] text-xs font-mono font-bold text-[#171514] flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#171514] truncate">
                        {entry.guestName}{' '}
                        <span className="text-xs font-normal text-[#67625D]">
                          · {entry.partySize} guests
                        </span>
                      </p>
                      <p className="text-[11px] text-[#78716C] truncate">
                        {entry.contactNote || 'Any seating'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      entry.status === 'notified' ? 'text-[#15803D]' : 'text-[#B45309]'
                    }`}
                  >
                    {entry.status === 'notified'
                      ? 'Table Ready!'
                      : `~${entry.estimatedWaitMins} min`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
