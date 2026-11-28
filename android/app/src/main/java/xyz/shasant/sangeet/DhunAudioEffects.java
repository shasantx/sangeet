package xyz.shasant.sangeet;

import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Dhun's own audio effects, applied inside ExoPlayer's audio pipeline to every
 * song the native player plays (YouTube, streams, downloads):
 *
 *  - 5-band equalizer (60 Hz low-shelf, 230 / 910 / 3600 Hz peaking, 14 kHz
 *    high-shelf) using the same RBJ biquad formulas as Web Audio's
 *    BiquadFilterNode, so presets sound the same on web and Android.
 *  - Spatial sound for stereo music on headphones:
 *      natural    = wider stereo image + speaker-style crossfeed
 *      immersive  = wider still + crossfeed + early "room" reflections
 *      8D         = the song circles the listener's head (equal-power pan,
 *                   interaural delay, duller behind) inside the same room
 *
 * Implemented in plain Java (not android.media.audiofx) so it behaves the same
 * on every phone. Settings change live; no re-buffering.
 */
public final class DhunAudioEffects extends BaseAudioProcessor {

    public static final int SPATIAL_OFF = 0;
    public static final int SPATIAL_NATURAL = 1;
    public static final int SPATIAL_IMMERSIVE = 2;
    public static final int SPATIAL_8D = 3;

    // 8D shape, identical to EIGHT_D in src/lib/audio-effects.ts
    private static final double EIGHT_D_PAN_DEPTH = 0.8;
    private static final double EIGHT_D_ITD_SECONDS = 0.0003;
    private static final double EIGHT_D_BEHIND_CUTOFF_HZ = 2000;
    private static final double EIGHT_D_BEHIND_LEVEL = 0.85;
    private static final double EIGHT_D_OUT_LEVEL = 0.85;

    private static final double[] FREQS = {60, 230, 910, 3600, 14000};
    private static final double PEAK_Q = 1.1;

    // ---- shared settings (written from the JS bridge thread) ----
    private static volatile boolean eqEnabled = false;
    private static volatile double[] eqGainsDb = new double[5];
    private static volatile int spatialMode = SPATIAL_OFF;
    private static volatile double rotationSeconds = 8;
    private static volatile int settingsVersion = 0;

    public static void setEqualizer(boolean enabled, double[] gainsDb) {
        double[] g = new double[5];
        for (int i = 0; i < 5; i++) {
            double v = gainsDb != null && i < gainsDb.length ? gainsDb[i] : 0;
            g[i] = Math.max(-12, Math.min(12, Double.isNaN(v) ? 0 : v));
        }
        eqGainsDb = g;
        eqEnabled = enabled;
        settingsVersion++;
    }

    public static void setSpatialMode(int mode) {
        setSpatialMode(mode, rotationSeconds);
    }

    /** @param secondsPerCircle 8D speed: how long one trip around the head takes. */
    public static void setSpatialMode(int mode, double secondsPerCircle) {
        spatialMode = (mode == SPATIAL_NATURAL || mode == SPATIAL_IMMERSIVE || mode == SPATIAL_8D) ? mode : SPATIAL_OFF;
        if (!Double.isNaN(secondsPerCircle)) rotationSeconds = Math.max(2, Math.min(30, secondsPerCircle));
        settingsVersion++;
    }

    // ---- per-instance DSP state ----
    private int sampleRate;
    private int channels;
    private int encoding;
    private int appliedVersion = -1;

    private boolean eqOn;
    private final double[][] coef = new double[5][5]; // b0 b1 b2 a1 a2 (normalised)
    private double[][][] z;                            // [channel][band][z1,z2]
    private double preGain = 1.0;

    private int spatial;
    private double widenA = 1, widenB = 0, crossfeed = 0, outGain = 1;
    private static final int RING = 4096;              // ~85 ms at 48 kHz
    private final double[] ringL = new double[RING];
    private final double[] ringR = new double[RING];
    private int ringPos = 0;
    private int crossfeedDelay;
    private double cfLpL, cfLpR, cfAlpha;              // one-pole low-pass on the crossfeed path
    private int[] reflDelay = new int[0];
    private double[] reflGain = new double[0];
    private double reflLpL, reflLpR, reflAlpha;

    // 8D: position on the circle, behind-the-head filter, per-ear delay lines
    private double theta = 0, rotStep = 0;
    private double lp8L, lp8R, lp8Alpha, itdSamples;
    private static final int D8 = 256;                 // > 0.6 ms even at 192 kHz
    private final double[] d8L = new double[D8];
    private final double[] d8R = new double[D8];
    private int d8Pos = 0;

    @Override
    protected AudioProcessor.AudioFormat onConfigure(AudioProcessor.AudioFormat in)
            throws AudioProcessor.UnhandledAudioFormatException {
        boolean pcm = in.encoding == C.ENCODING_PCM_16BIT || in.encoding == C.ENCODING_PCM_FLOAT;
        if (!pcm || in.channelCount < 1 || in.channelCount > 2) {
            // Not ours to process (e.g. surround): stay inactive so playback continues untouched.
            return AudioProcessor.AudioFormat.NOT_SET;
        }
        sampleRate = in.sampleRate;
        channels = in.channelCount;
        encoding = in.encoding;
        z = new double[channels][5][2];
        appliedVersion = -1;
        return in; // same format out: we only change sample values
    }

    private void refreshSettings() {
        int v = settingsVersion;
        if (v == appliedVersion) return;
        appliedVersion = v;

        double[] g = eqGainsDb;
        eqOn = eqEnabled;
        double maxBoost = 0, sum = 0;
        for (int i = 0; i < 5; i++) {
            double gain = eqOn ? g[i] : 0;
            maxBoost = Math.max(maxBoost, gain);
            sum += gain;
            designBand(i, gain);
        }
        // Headroom so boosted presets don't distort: half the biggest single-band
        // boost, or the whole average boost when many bands are raised together.
        // The soft clipper only catches rare peaks after that.
        double headroomDb = Math.max(maxBoost * 0.5, Math.max(0, sum / 5.0));
        preGain = Math.pow(10, -headroomDb / 20.0);

        spatial = channels == 2 ? spatialMode : SPATIAL_OFF;
        double width;
        if (spatial == SPATIAL_NATURAL) {
            width = 1.3;
            crossfeed = 0.18;
            reflDelay = new int[0];
            reflGain = new double[0];
        } else if (spatial == SPATIAL_IMMERSIVE || spatial == SPATIAL_8D) {
            // 8D keeps this room but replaces the widening with a moving source.
            width = spatial == SPATIAL_8D ? 1.0 : 1.55;
            crossfeed = spatial == SPATIAL_8D ? 0 : 0.22;
            double[] ms = {7.1, 11.3, 17.9, 23.7, 31.3};
            double[] gs = {0.20, 0.16, 0.12, 0.09, 0.06};
            reflDelay = new int[ms.length];
            reflGain = gs;
            for (int i = 0; i < ms.length; i++) {
                reflDelay[i] = Math.min(RING - 1, (int) Math.round(ms[i] / 1000.0 * sampleRate));
            }
        } else {
            width = 1.0;
            crossfeed = 0;
            reflDelay = new int[0];
            reflGain = new double[0];
        }
        // L' = a*L + b*R ; R' = b*L + a*R  (mid/side widening)
        widenA = (1 + width) / 2;
        widenB = (1 - width) / 2;
        crossfeedDelay = Math.max(1, (int) Math.round(0.00027 * sampleRate));
        cfAlpha = onePoleAlpha(700);
        reflAlpha = onePoleAlpha(4500);
        double reflSum = 0;
        for (double r : reflGain) reflSum += r;
        outGain = spatial == SPATIAL_OFF ? 1
                : (spatial == SPATIAL_8D ? EIGHT_D_OUT_LEVEL : 1.0) / (1 + crossfeed + reflSum * 0.5);
        rotStep = 2 * Math.PI / (rotationSeconds * sampleRate);
        lp8Alpha = onePoleAlpha(EIGHT_D_BEHIND_CUTOFF_HZ);
        itdSamples = EIGHT_D_ITD_SECONDS * sampleRate;
    }

    private double onePoleAlpha(double cutoffHz) {
        return 1 - Math.exp(-2 * Math.PI * cutoffHz / sampleRate);
    }

    /** RBJ Audio EQ Cookbook, matching the Web Audio BiquadFilterNode definitions. */
    private void designBand(int band, double gainDb) {
        double f = Math.min(FREQS[band], sampleRate * 0.45);
        double w0 = 2 * Math.PI * f / sampleRate;
        double cos = Math.cos(w0);
        double sin = Math.sin(w0);
        double A = Math.pow(10, gainDb / 40.0);
        double b0, b1, b2, a0, a1, a2;
        if (gainDb == 0) {
            coef[band][0] = 1; coef[band][1] = 0; coef[band][2] = 0; coef[band][3] = 0; coef[band][4] = 0;
            return;
        }
        if (band == 0 || band == 4) {
            double alpha = sin / 2 * Math.sqrt(2); // shelf slope S = 1
            double sqA = 2 * Math.sqrt(A) * alpha;
            if (band == 0) { // low shelf
                b0 = A * ((A + 1) - (A - 1) * cos + sqA);
                b1 = 2 * A * ((A - 1) - (A + 1) * cos);
                b2 = A * ((A + 1) - (A - 1) * cos - sqA);
                a0 = (A + 1) + (A - 1) * cos + sqA;
                a1 = -2 * ((A - 1) + (A + 1) * cos);
                a2 = (A + 1) + (A - 1) * cos - sqA;
            } else { // high shelf
                b0 = A * ((A + 1) + (A - 1) * cos + sqA);
                b1 = -2 * A * ((A - 1) + (A + 1) * cos);
                b2 = A * ((A + 1) + (A - 1) * cos - sqA);
                a0 = (A + 1) - (A - 1) * cos + sqA;
                a1 = 2 * ((A - 1) - (A + 1) * cos);
                a2 = (A + 1) - (A - 1) * cos - sqA;
            }
        } else { // peaking
            double alpha = sin / (2 * PEAK_Q);
            b0 = 1 + alpha * A;
            b1 = -2 * cos;
            b2 = 1 - alpha * A;
            a0 = 1 + alpha / A;
            a1 = -2 * cos;
            a2 = 1 - alpha / A;
        }
        coef[band][0] = b0 / a0;
        coef[band][1] = b1 / a0;
        coef[band][2] = b2 / a0;
        coef[band][3] = a1 / a0;
        coef[band][4] = a2 / a0;
    }

    private double eq(int ch, double x) {
        for (int b = 0; b < 5; b++) {
            double[] c = coef[b];
            if (c[0] == 1 && c[1] == 0 && c[2] == 0 && c[3] == 0 && c[4] == 0) continue;
            double[] s = z[ch][b];
            // transposed direct form II
            double y = c[0] * x + s[0];
            s[0] = c[1] * x - c[3] * y + s[1];
            s[1] = c[2] * x - c[4] * y;
            x = y;
        }
        return x;
    }

    private static double softClip(double x) {
        if (x > 0.9) return 0.9 + 0.1 * Math.tanh((x - 0.9) / 0.1);
        if (x < -0.9) return -0.9 + 0.1 * Math.tanh((x + 0.9) / 0.1);
        return x;
    }

    @Override
    public void queueInput(ByteBuffer input) {
        int remaining = input.remaining();
        if (remaining == 0) return;
        refreshSettings();
        ByteBuffer out = replaceOutputBuffer(remaining);
        boolean isFloat = encoding == C.ENCODING_PCM_FLOAT;
        int bytesPerSample = isFloat ? 4 : 2;
        int frames = remaining / (bytesPerSample * channels);
        ByteBuffer in = input.order(ByteOrder.nativeOrder());
        boolean passthrough = !eqOn && spatial == SPATIAL_OFF;

        for (int i = 0; i < frames; i++) {
            double l = isFloat ? in.getFloat() : in.getShort() / 32768.0;
            double r = channels == 2 ? (isFloat ? in.getFloat() : in.getShort() / 32768.0) : l;

            if (!passthrough) {
                if (eqOn) {
                    l = eq(0, l * preGain);
                    if (channels == 2) r = eq(1, r * preGain);
                }
                if (spatial != SPATIAL_OFF) {
                    ringL[ringPos] = l;
                    ringR[ringPos] = r;
                    double wl, wr;
                    if (spatial == SPATIAL_8D) {
                        // narrow the mix so it moves as one source
                        double xl = 0.625 * l + 0.375 * r;
                        double xr = 0.375 * l + 0.625 * r;
                        double p = Math.sin(theta);           // -1 left ... +1 right
                        double c = Math.cos(theta);           // +1 front ... -1 behind
                        theta += rotStep;
                        if (theta >= 2 * Math.PI) theta -= 2 * Math.PI;
                        // behind the head: crossfade toward a duller, slightly quieter copy
                        lp8L += lp8Alpha * (xl - lp8L);
                        lp8R += lp8Alpha * (xr - lp8R);
                        double dull = EIGHT_D_BEHIND_LEVEL / 2 * (1 - c);
                        double dry = 0.5 + 0.5 * c;
                        d8L[d8Pos] = dry * xl + dull * lp8L;
                        d8R[d8Pos] = dry * xr + dull * lp8R;
                        // far ear hears it a fraction of a millisecond later
                        double yl = readDelayed(d8L, itdSamples * (1 + p));
                        double yr = readDelayed(d8R, itdSamples * (1 - p));
                        d8Pos = (d8Pos + 1) & (D8 - 1);
                        double angle = (EIGHT_D_PAN_DEPTH * p + 1) * Math.PI / 4; // equal-power pan
                        wl = SQRT2 * Math.cos(angle) * yl;
                        wr = SQRT2 * Math.sin(angle) * yr;
                    } else {
                        wl = widenA * l + widenB * r;
                        wr = widenB * l + widenA * r;

                        int cf = (ringPos - crossfeedDelay + RING) % RING;
                        cfLpL += cfAlpha * (ringR[cf] - cfLpL);   // right ear hears a little of the left speaker...
                        cfLpR += cfAlpha * (ringL[cf] - cfLpR);   // ...and vice versa, slightly later and duller
                        wl += crossfeed * cfLpL;
                        wr += crossfeed * cfLpR;
                    }

                    if (reflDelay.length > 0) {
                        double rl = 0, rr = 0;
                        for (int k = 0; k < reflDelay.length; k++) {
                            int p = (ringPos - reflDelay[k] + RING) % RING;
                            // alternate sides so reflections arrive from around the listener
                            if ((k & 1) == 0) { rl += reflGain[k] * ringR[p]; rr += reflGain[k] * ringL[p]; }
                            else { rl += reflGain[k] * ringL[p]; rr += reflGain[k] * ringR[p]; }
                        }
                        reflLpL += reflAlpha * (rl - reflLpL);
                        reflLpR += reflAlpha * (rr - reflLpR);
                        wl += reflLpL;
                        wr += reflLpR;
                    }
                    ringPos = (ringPos + 1) % RING;
                    l = wl * outGain;
                    r = wr * outGain;
                }
                l = softClip(l);
                r = softClip(r);
            }

            if (isFloat) {
                out.putFloat((float) l);
                if (channels == 2) out.putFloat((float) r);
            } else {
                out.putShort(toShort(l));
                if (channels == 2) out.putShort(toShort(r));
            }
        }
        input.position(input.limit());
        out.flip();
    }

    private static final double SQRT2 = Math.sqrt(2);

    /** Linear-interpolated read, delay samples behind the newest write. */
    private double readDelayed(double[] buf, double delay) {
        double pos = d8Pos - delay;
        int i0 = (int) Math.floor(pos);
        double frac = pos - i0;
        double a = buf[i0 & (D8 - 1)];
        double b = buf[(i0 + 1) & (D8 - 1)];
        return a + (b - a) * frac;
    }

    private static short toShort(double v) {
        double s = Math.round(v * 32767.0);
        if (s > 32767) s = 32767;
        if (s < -32768) s = -32768;
        return (short) s;
    }

    private void clearState() {
        if (z != null) {
            for (double[][] ch : z) for (double[] b : ch) { b[0] = 0; b[1] = 0; }
        }
        java.util.Arrays.fill(ringL, 0);
        java.util.Arrays.fill(ringR, 0);
        ringPos = 0;
        cfLpL = cfLpR = reflLpL = reflLpR = 0;
        java.util.Arrays.fill(d8L, 0);
        java.util.Arrays.fill(d8R, 0);
        d8Pos = 0;
        lp8L = lp8R = 0;
    }

    @Override
    protected void onFlush() {
        clearState();
    }

    @Override
    protected void onReset() {
        clearState();
        appliedVersion = -1;
    }
}
