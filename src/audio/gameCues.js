// Maps the result of a game action to sound cues. Reads the engine's verdict only;
// no rule is evaluated here.
export const CHECK_DELAY = 0.08;
export const END_DELAY = 0.3;

/**
 * @param result value returned by game.selectAt()/move(), or {status, winner} for resign/draw
 * @param humanSide the player's side against the bot, or null for two players on one device
 * @returns [{ play: method name, delay: seconds }]
 */
export function cuesFor(result, humanSide = null) {
  const cues = [];
  if (!result?.ok) return cues;
  if (result.action === 'move') {
    cues.push({ play: result.captured ? 'playCapture' : 'playMove', delay: 0 });
    if (result.status === 'check') cues.push({ play: 'playCheck', delay: result.captured ? CHECK_DELAY : 0.06 });
  }
  if (result.winner) {
    const lost = humanSide && result.winner !== humanSide;
    cues.push({ play: lost ? 'playLose' : 'playWin', delay: result.action === 'move' ? END_DELAY : 0 });
  }
  return cues;
}

export function announce(sound, result, humanSide) {
  for (const { play, delay } of cuesFor(result, humanSide)) sound[play](delay);
}
