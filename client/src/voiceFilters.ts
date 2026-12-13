export type VoiceFilters = {
  tone: "natural" | "warm" | "clear" | "radio";
  noise: boolean;
  level: boolean;
};

export const defaultVoiceFilters: VoiceFilters = { tone: "natural", noise: false, level: false };

export async function filterVoice(data: AudioBuffer, settings?: VoiceFilters) {
  if (!settings || (!settings.noise && !settings.level && settings.tone === "natural")) return data;
  const context = new OfflineAudioContext(data.numberOfChannels, data.length, data.sampleRate);
  const source = context.createBufferSource();
  source.buffer = data;
  let previous: AudioNode = source;
  function eq(type: BiquadFilterType, frequency: number, gain = 0) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.gain.value = gain;
    previous.connect(node);
    previous = node;
  }
  if (settings.noise || settings.tone === "radio") eq("highpass", settings.tone === "radio" ? 280 : 80);
  if (settings.tone === "warm") {
    eq("lowshelf", 240, 3);
    eq("highshelf", 4600, -2);
  }
  if (settings.tone === "clear") {
    eq("lowshelf", 260, -3);
    eq("peaking", 2800, 4);
  }
  if (settings.tone === "radio") eq("lowpass", 3800);
  if (settings.noise) eq("highshelf", 7000, -5);
  if (settings.level) {
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;
    const makeup = context.createGain();
    makeup.gain.value = 1.25;
    previous.connect(compressor).connect(makeup);
    previous = makeup;
  }
  previous.connect(context.destination);
  source.start();
  const result = await context.startRendering();
  if (!settings.noise) return result;

  // Attenuate quiet gaps while ramping the gain to preserve the edges of words.
  const channels = Array.from({ length: result.numberOfChannels }, (_, index) => result.getChannelData(index));
  const window = Math.max(1, Math.round(result.sampleRate * 0.012));
  let gain = 1;
  let hold = 0;
  for (let start = 0; start < result.length; start += window) {
    const end = Math.min(result.length, start + window);
    let rms = 0;
    for (const samples of channels) {
      let squares = 0;
      for (let index = start; index < end; index++) squares += samples[index] ** 2;
      rms = Math.max(rms, Math.sqrt(squares / (end - start)));
    }
    if (rms >= 0.008) hold = 8;
    const target = hold > 0 ? 1 : 0.18;
    const next = gain + (target - gain) * (target > gain ? 0.95 : 0.25);
    const step = (next - gain) / (end - start);
    for (const samples of channels) {
      for (let index = start; index < end; index++) samples[index] *= gain + step * (index - start);
    }
    gain = next;
    hold = Math.max(0, hold - 1);
  }
  return result;
}
