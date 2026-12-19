// The sound of a slap, made on the spot: a short burst of noise over a low thump.
let context = null;
let noise = null;

// Browsers only allow sound after a press, so call this from one.
export const wakeSound = () => {
  if (!context) {
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate * 0.2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  }
  if (context.state !== "running") context.resume().catch(() => {});
};

const fade = (from, seconds) => {
  const gain = context.createGain();
  gain.gain.setValueAtTime(from, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
  gain.connect(context.destination);
  return gain;
};

export const clap = (strength) => {
  if (context?.state !== "running") return;
  const now = context.currentTime;

  const crack = context.createBufferSource();
  crack.buffer = noise;
  // No two slaps sound quite the same.
  crack.playbackRate.value = 0.85 + Math.random() * 0.3;
  const tone = context.createBiquadFilter();
  tone.type = "bandpass";
  tone.frequency.value = 1500;
  tone.Q.value = 0.6;
  crack.connect(tone).connect(fade(0.55 * strength, 0.08 + 0.05 * strength));
  crack.start(now);

  const thump = context.createOscillator();
  thump.frequency.setValueAtTime(190, now);
  thump.frequency.exponentialRampToValueAtTime(55, now + 0.1);
  thump.connect(fade(0.4 * strength, 0.12));
  thump.start(now);
  thump.stop(now + 0.14);
};
