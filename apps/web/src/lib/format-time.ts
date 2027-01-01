export function formatElapsedMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatPreciseMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function formatClockTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatHumanDuration(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = clamped / 1000;
  if (totalSeconds < 59.5) {
    const rounded =
      totalSeconds < 10 ? totalSeconds.toFixed(1) : Math.round(totalSeconds).toString();
    return `${rounded} ${rounded === '1' || rounded === '1.0' ? 'second' : 'seconds'}`;
  }
  const roundedTotalSeconds = Math.round(totalSeconds);
  const minutes = Math.floor(roundedTotalSeconds / 60);
  const seconds = roundedTotalSeconds % 60;
  const minuteWord = minutes === 1 ? 'minute' : 'minutes';
  if (seconds === 0) {
    return `${minutes} ${minuteWord}`;
  }
  const secondWord = seconds === 1 ? 'second' : 'seconds';
  return `${minutes} ${minuteWord} ${seconds} ${secondWord}`;
}

export function formatOrdinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function formatFailureReason(reason?: string): string {
  switch (reason) {
    case 'exhausted':
      return 'Out of guesses';
    case 'cutoff':
      return 'Time ran out';
    case 'abandoned':
      return 'Left the game';
    default:
      return 'Did not finish';
  }
}
