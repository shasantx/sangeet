/**
 * Web Audio effects chain for songs played through the page's own <audio>
 * element (Audius, offline, local files; on every platform).
 *
 *   source -> headroom -> 5-band EQ -> spatial (or 8D) -> output
 *
 * The EQ curves, headroom rule and spatial algorithm deliberately mirror the
 * Android native processor (DhunAudioEffects.java) so a preset sounds the same
 * in the browser, the Windows app and the Android app.
 */

export type SpatialMode = "off" | "natural" | "immersive" | "8d";
export type EightDSpeed = "slow" | "medium" | "fast";

/** Seconds for one full circle around the listener's head. */
export const EIGHT_D_PERIOD_S: Record<EightDSpeed, number> = { slow: 12, medium: 8, fast: 4 };

// 8D shape (identical on Android): how far the song swings to each side, the
// interaural delay at the side, and how dull / quiet it gets passing behind.
export const EIGHT_D = { panDepth: 0.8, itdSeconds: 0.0003, behindCutoffHz: 2000, behindLevel: 0.85, outLevel: 0.85 };

/** Value sent to the Android bridge: "8d:<seconds per circle>" or the plain mode. */
export function spatialBridgeValue(mode: SpatialMode, speed: EightDSpeed): string {
  return mode === "8d" ? `8d:${EIGHT_D_PERIOD_S[speed] ?? 8}` : mode;
}

export const EQ_BANDS_HZ = [60, 230, 910, 3600, 14000] as const;

const REFLECTIONS_MS = [7.1, 11.3, 17.9, 23.7, 31.3];
const REFLECTION_GAINS = [0.2, 0.16, 0.12, 0.09, 0.06];

export interface EffectsChain {
  update: (eqEnabled: boolean, gainsDb: readonly number[], spatial: SpatialMode, speed?: EightDSpeed) => void;
}

/** Same rule as Android: half the biggest single boost, or the whole average boost. */
export function headroomDb(eqEnabled: boolean, gainsDb: readonly number[]): number {
  if (!eqEnabled) return 0;
  let max = 0;
  let sum = 0;
  for (const g of gainsDb) {
    max = Math.max(max, g);
    sum += g;
  }
  return Math.max(max * 0.5, Math.max(0, sum / gainsDb.length));
}

export function spatialParams(mode: SpatialMode) {
  if (mode === "natural") return { width: 1.3, crossfeed: 0.18, reflections: 0 };
  if (mode === "immersive") return { width: 1.55, crossfeed: 0.22, reflections: 1 };
  // 8D replaces the widening matrix with a moving source, but keeps the room.
  if (mode === "8d") return { width: 1, crossfeed: 0, reflections: 1 };
  return { width: 1, crossfeed: 0, reflections: 0 };
}

export function createEffectsChain(ctx: AudioContext, source: AudioNode): EffectsChain {
  // Up-mix mono files to both ears before splitting (a splitter alone would leave mono left-only).
  const input = ctx.createGain();
  input.channelCount = 2;
  input.channelCountMode = "explicit";
  input.channelInterpretation = "speakers";
  source.connect(input);

  const filters = EQ_BANDS_HZ.map((freq, i) => {
    const f = ctx.createBiquadFilter();
    f.type = i === 0 ? "lowshelf" : i === EQ_BANDS_HZ.length - 1 ? "highshelf" : "peaking";
    f.frequency.value = freq;
    f.Q.value = 1.1;
    f.gain.value = 0;
    return f;
  });
  input.connect(filters[0]);
  for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
  const eqOut = filters[filters.length - 1];

  // ---- spatial: widening matrix + crossfeed + early reflections ----
  const split = ctx.createChannelSplitter(2);
  const merge = ctx.createChannelMerger(2);
  eqOut.connect(split);

  const sumL = ctx.createGain();
  const sumR = ctx.createGain();
  sumL.connect(merge, 0, 0);
  sumR.connect(merge, 0, 1);

  const gain = (v = 0) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };

  // L' = a*L + b*R ; R' = b*L + a*R
  const lToL = gain(1);
  const rToL = gain(0);
  const lToR = gain(0);
  const rToR = gain(1);
  split.connect(lToL, 0);
  split.connect(rToL, 1);
  split.connect(lToR, 0);
  split.connect(rToR, 1);
  lToL.connect(sumL);
  rToL.connect(sumL);
  lToR.connect(sumR);
  rToR.connect(sumR);

  // Crossfeed: each ear hears the other speaker ~0.27 ms later and duller.
  const crossPath = (fromChannel: 0 | 1, to: GainNode) => {
    const d = ctx.createDelay(0.01);
    d.delayTime.value = 0.00027;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 700;
    lp.Q.value = 0.5;
    const g = gain(0);
    split.connect(d, fromChannel);
    d.connect(lp);
    lp.connect(g);
    g.connect(to);
    return g;
  };
  const cfToL = crossPath(1, sumL);
  const cfToR = crossPath(0, sumR);

  // Early reflections, alternating sides, softened like the Android version.
  const reflLpL = ctx.createBiquadFilter();
  const reflLpR = ctx.createBiquadFilter();
  for (const lp of [reflLpL, reflLpR]) {
    lp.type = "lowpass";
    lp.frequency.value = 4500;
    lp.Q.value = 0.5;
  }
  reflLpL.connect(sumL);
  reflLpR.connect(sumR);
  const reflGains: GainNode[] = [];
  REFLECTIONS_MS.forEach((ms, k) => {
    for (const fromChannel of [0, 1] as const) {
      const d = ctx.createDelay(0.1);
      d.delayTime.value = ms / 1000;
      const g = gain(0);
      split.connect(d, fromChannel);
      d.connect(g);
      // even taps cross sides, odd taps stay on their side
      const toLeft = k % 2 === 0 ? fromChannel === 1 : fromChannel === 0;
      g.connect(toLeft ? reflLpL : reflLpR);
      reflGains.push(g);
    }
  });

  // ---- 8D: the song circles the listener ----
  // Two locked low-frequency oscillators give the position on the circle:
  //   p = sin(angle): -1 left ... +1 right,   c = cos(angle): +1 front ... -1 behind
  const lfoSin = ctx.createOscillator();
  const lfoCos = ctx.createOscillator();
  lfoCos.setPeriodicWave(
    ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true })
  );
  for (const o of [lfoSin, lfoCos]) o.frequency.value = 1 / EIGHT_D_PERIOD_S.medium;

  // Narrow the mix (keep 25% of its width) so it moves as one source; these gains also switch 8D on/off.
  const narrowGains: GainNode[] = [];
  const narrowed = ([0, 1] as const).map((side) => {
    const sum = ctx.createGain();
    for (const fromChannel of [0, 1] as const) {
      const g = gain(0);
      split.connect(g, fromChannel);
      g.connect(sum);
      narrowGains.push(g);
    }
    return { side, sum };
  });

  // Behind the head: crossfade toward a duller, slightly quieter copy (same one-pole low-pass as Android).
  const cosFront = gain(0.5); // dry  = 0.5 + 0.5c
  const cosBehind = gain(-EIGHT_D.behindLevel / 2); // dull = behind/2 * (1 - c)
  lfoCos.connect(cosFront);
  lfoCos.connect(cosBehind);
  const alpha = 1 - Math.exp((-2 * Math.PI * EIGHT_D.behindCutoffHz) / ctx.sampleRate);
  // Far ear hears it a fraction of a millisecond later: delay = itd * (1 ± p)
  const itdPos = gain(EIGHT_D.itdSeconds);
  const itdNeg = gain(-EIGHT_D.itdSeconds);
  lfoSin.connect(itdPos);
  lfoSin.connect(itdNeg);

  const panCurve = (side: 0 | 1) => {
    const n = 2049;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = (i / (n - 1)) * 2 - 1;
      const angle = ((EIGHT_D.panDepth * p + 1) * Math.PI) / 4; // equal-power pan
      curve[i] = Math.SQRT2 * (side === 0 ? Math.cos(angle) : Math.sin(angle));
    }
    return curve;
  };

  for (const { side, sum } of narrowed) {
    const dry = gain(0.5);
    cosFront.connect(dry.gain);
    const lp = ctx.createIIRFilter([alpha], [1, -(1 - alpha)]);
    const dull = gain(EIGHT_D.behindLevel / 2);
    cosBehind.connect(dull.gain);
    sum.connect(dry);
    sum.connect(lp);
    lp.connect(dull);

    const delay = ctx.createDelay(0.01);
    delay.delayTime.value = EIGHT_D.itdSeconds;
    (side === 0 ? itdPos : itdNeg).connect(delay.delayTime);
    dry.connect(delay);
    dull.connect(delay);

    const shaper = ctx.createWaveShaper();
    shaper.curve = panCurve(side);
    lfoSin.connect(shaper);
    const pan = gain(0);
    shaper.connect(pan.gain);
    delay.connect(pan);
    pan.connect(side === 0 ? sumL : sumR);
  }
  const t0 = ctx.currentTime;
  lfoSin.start(t0);
  lfoCos.start(t0);

  const output = gain(1);
  merge.connect(output);
  output.connect(ctx.destination);

  const set = (param: AudioParam, value: number) => {
    // Short ramp so changes don't click.
    param.setTargetAtTime(value, ctx.currentTime, 0.02);
  };

  return {
    update(eqEnabled, gainsDb, spatial, speed = "medium") {
      const headroom = headroomDb(eqEnabled, gainsDb);
      set(input.gain, Math.pow(10, -headroom / 20));
      filters.forEach((f, i) => set(f.gain, eqEnabled ? (gainsDb[i] ?? 0) : 0));

      const p = spatialParams(spatial);
      const is8d = spatial === "8d";
      // In 8D the static widening path is muted and the moving source takes over.
      const a = is8d ? 0 : (1 + p.width) / 2;
      const b = is8d ? 0 : (1 - p.width) / 2;
      set(lToL.gain, a);
      set(rToR.gain, a);
      set(rToL.gain, b);
      set(lToR.gain, b);
      set(cfToL.gain, p.crossfeed);
      set(cfToR.gain, p.crossfeed);
      reflGains.forEach((g, i) => set(g.gain, p.reflections ? REFLECTION_GAINS[Math.floor(i / 2)] : 0));
      const reflSum = p.reflections ? REFLECTION_GAINS.reduce((s, v) => s + v, 0) : 0;
      // narrowGains order: [toL from L, toL from R, toR from L, toR from R]
      [0.625, 0.375, 0.375, 0.625].forEach((v, i) => set(narrowGains[i].gain, is8d ? v : 0));
      const hz = 1 / (EIGHT_D_PERIOD_S[speed] ?? EIGHT_D_PERIOD_S.medium);
      set(lfoSin.frequency, hz); // same ramp on both keeps them locked a quarter-turn apart
      set(lfoCos.frequency, hz);
      set(
        output.gain,
        spatial === "off" ? 1 : (is8d ? EIGHT_D.outLevel : 1) / (1 + p.crossfeed + reflSum * 0.5)
      );
    }
  };
}
