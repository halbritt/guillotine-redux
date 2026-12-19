// Short, original mono samples. Render once per cue, then reuse the buffers.
// Fixed-rate samples keep pitch and envelopes independent of the output device.
export const sampleRate = 24000;
const durations = { pick: .09, deal: .32, play: .18, cut: .24, grey: .75, turn: .32, day: .54, finish: .84 };

export function synthesize(cue) {
  const pcm = new Float32Array(Math.ceil(durations[cue] * sampleRate));
  const tau = 2 * Math.PI;
  function mix(start, length, wave) {
    const at = Math.round(start * sampleRate);
    const count = Math.min(Math.round(length * sampleRate), pcm.length - at);
    for (let i = 0; i < count; i++) {
      const t = i / sampleRate;
      const fade = Math.min(1, t / .002, (count - 1 - i) / (.008 * sampleRate));
      pcm[at + i] += wave(t, i / count) * fade;
    }
  }

  // A card edge scraping across felt, followed by a short wooden tap.
  let seed = 547;
  function paper(start, length, level) {
    let last = 0, grain = 0;
    mix(start, length, (_, u) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const edge = noise - .66 * last;
      last = noise;
      grain += (.9 - .5 * u) * (edge - grain);
      return level * grain * 1.35 * Math.sin(Math.PI * u) * (1 - u);
    });
  }
  function tap(start, hz, level) {
    mix(start, .075, t => level * Math.exp(-68 * t) *
      (Math.sin(tau * hz * t) + .28 * Math.sin(tau * hz * 2.8 * t)));
  }
  function bell(start, hz, level) {
    mix(start, .38, t => level * Math.exp(-11 * t) *
      (Math.sin(tau * t * hz) + .26 * Math.sin(tau * t * hz * 2.04) * Math.exp(-17 * t)));
  }
  function brass(start, length, hz, drop) {
    let phase = 0;
    mix(start, length, (t, u) => {
      phase += tau * (hz - drop * u ** 2 + 1.8 * Math.sin(tau * 5 * t)) / sampleRate;
      const breath = Math.sin(Math.PI * u) ** .55;
      return .22 * breath * (Math.sin(phase) + .54 * Math.sin(phase * 2)
        + .35 * breath * Math.sin(phase * 3) + .18 * Math.sin(phase * 5));
    });
  }
  if (cue === 'pick') {
    paper(0, .055, .18);
    tap(.013, 570, .18);
  } else if (cue === 'deal') {
    for (const start of [0, .085, .175]) {
      paper(start, .09, .23);
      tap(start + .05, 320 + 300 * start, .2);
    }
  } else if (cue === 'play') {
    paper(0, .115, .28);
    tap(.076, 185, .46);
  } else if (cue === 'cut' || cue === 'grey') {
    // Dry paper-cutter snick, with a descending trombone on a grey penalty.
    paper(0, .104, .36);
    paper(.067, .033, .51);
    tap(.088, 125, .49);
    tap(.091, 1480, .19);
    if (cue === 'grey') {
      brass(.145, .17, 233, 19);
      brass(.323, .41, 196, 52);
    }
  } else if (cue === 'turn') {
    bell(0, 784, .17);
  } else if (cue === 'day') {
    bell(0, 523, .28);
    bell(.145, 784, .27);
  } else if (cue === 'finish') {
    [523, 659, 784, 1047].forEach((hz, i) => bell(i * .14, hz, .28));
  }
  return pcm;
}

// Compare public outcomes, never log strings, hidden hands or unconfirmed moves.
// A reconnect baseline, duplicate stream frame or local re-render is silent.
export function turnSounds(before, after) {
  if (!before || after.version <= before.version) return [];
  const cues = [];
  const added = after.players.flatMap((player, i) => player.pile.slice(before.players[i].pile.length));
  if (added.length) {
    cues.push(added.some(c => c.color === 'grey' && c.pts < 0) ? 'grey' : 'cut');
  } else if (after.actionDiscard.at(-1)?.uid !== before.actionDiscard.at(-1)?.uid ||
             after.players.some((p, i) => p.faceups.length > before.players[i].faceups.length)) {
    cues.push('play');
  }
  if (after.phase === 'gameover') cues.push('finish');
  else if (after.day !== before.day) cues.push('day');
  else if ((after.current !== before.current && after.current === after.you) ||
           (after.pendingChoice?.yours && !before.pendingChoice?.yours)) cues.push('turn');
  return cues;
}

export function createSounds(Audio = globalThis.AudioContext || globalThis.webkitAudioContext, hidden = () => document.hidden) {
  const buffers = new Map();
  const voices = new Set();
  let context, master, pending, volume = 0;
  function silence() {
    pending = null;
    for (const voice of voices) voice.stop();
    voices.clear();
  }
  function play(...cues) {
    if (!cues.length || !volume || !master || hidden() || context.state === 'closed') return;
    if (context.state !== 'running') {
      // A browser can defer the first gesture. Never queue up a whole turn
      // of sounds to play when a suspended device comes back.
      pending = { cues, at: performance.now() };
      return;
    }
    pending = null;
    let start = context.currentTime;
    try {
      for (const cue of cues) {
        if (!buffers.has(cue)) {
          const samples = synthesize(cue);
          const buffer = context.createBuffer(1, samples.length, sampleRate);
          buffer.copyToChannel(samples, 0);
          buffers.set(cue, buffer);
        }
        const voice = context.createBufferSource();
        voice.buffer = buffers.get(cue);
        voice.connect(master);
        voice.onended = () => voices.delete(voice);
        voice.start(start);
        voices.add(voice);
        start += voice.buffer.duration * .88;
      }
    } catch {
      // Losing the audio device must not interrupt a move or an SSE update.
      silence();
    }
  }
  return {
    supported: !!Audio,
    setVolume(percent) {
      volume = percent / 100;
      if (master) master.gain.value = volume;
      if (!volume) silence();
    },
    // Called from an input gesture only. Audio is optional even when a
    // browser exposes the API but refuses to create or resume a context.
    unlock() {
      if (!Audio || !volume) return;
      try {
        if (!context) {
          context = new Audio();
          master = context.createGain();
          master.gain.value = volume;
          master.connect(context.destination);
        }
        if (context.state !== 'running') {
          context.resume().then(() => {
            const last = pending;
            pending = null;
            if (last && performance.now() - last.at < 300) play(...last.cues);
          }).catch(() => { pending = null; });
        }
      } catch { /* Keep the table usable without an audio device. */ }
    },
    play,
    silence,
  };
}
