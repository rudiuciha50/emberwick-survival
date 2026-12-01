// The clock that runs the whole game: day, dusk, night, dawn, fourteen of them. It owns the
// phase, the 0..1 darkness the renderer grades with, the Hearthlight's charge and the
// feeding, and it calls out to the run when a phase turns (announceNightfall, night ticks).

import { TUNING } from './config.js';

export const PHASES = ['day', 'dusk', 'night', 'dawn'];

export function createDayNight() {
  const state = {
    night: 1,
    phase: 'day',
    phaseTime: 0,
    nightLength: TUNING.nightLength,
    hearth: 100,
    hearthFed: 0,
    nightsSurvived: 0,
    victory: false,
    endless: false,
    totalNights: TUNING.nights,
  };

  function phaseLength(phase) {
    switch (phase) {
      case 'day':
        return TUNING.dayLength;
      case 'dusk':
        return TUNING.duskLength;
      case 'night':
        return state.nightLength;
      default:
        return TUNING.dawnLength;
    }
  }

  /** darkness: 0 in full day, 1 at deep night, with soft ramps across dusk and dawn. */
  function darkness() {
    switch (state.phase) {
      case 'day':
        return 0;
      case 'dusk':
        return Math.min(0.82, (state.phaseTime / TUNING.duskLength) * 0.82);
      case 'night': {
        const left = phaseLength('night') - state.phaseTime;
        const rise = Math.min(1, state.phaseTime / 6);
        const fall = Math.min(1, Math.max(0, left / 8));
        return 0.55 + 0.45 * Math.min(rise, fall);
      }
      default:
        return Math.max(0, 0.8 * (1 - state.phaseTime / TUNING.dawnLength));
    }
  }

  function isNight() {
    return state.phase === 'night';
  }

  function isDark() {
    return state.phase === 'night' || (state.phase === 'dusk' && state.phaseTime > TUNING.duskLength * 0.5);
  }

  /** hearthDrainPerSecond: the ward burns faster every night, and faster still un-fed. */
  function hearthDrainPerSecond() {
    if (state.phase !== 'night') return 0;
    return 1.05 + state.night * 0.12;
  }

  /**
   * feedHearthlight: three embers buys the ward back to full, the core verb of the game.
   * Returns what happened so the HUD can float the result.
   */
  function feedHearthlight(inventory, player) {
    if (state.phase !== 'night' && state.phase !== 'dusk') {
      return { ok: false, why: 'the hearth only wants feeding after dusk' };
    }
    if (inventory.count('ember') < TUNING.hearthCost) {
      return { ok: false, why: `needs ${TUNING.hearthCost} ember` };
    }
    inventory.take('ember', TUNING.hearthCost);
    const before = state.hearth;
    state.hearth = Math.min(100, state.hearth + 26);
    state.hearthFed += 1;
    if (player) player.dread = Math.max(0, player.state.dread - 24);
    return { ok: true, gain: state.hearth - before };
  }

  /** drainHearth: the ward thins through the night; at zero the beasts are bolder and dread rises. */
  function drainHearth(dt) {
    const drain = hearthDrainPerSecond();
    if (drain > 0) state.hearth = Math.max(0, state.hearth - drain * dt);
    return state.hearth;
  }

  function wardStrength() {
    return state.hearth / 100;
  }

  /**
   * tick: advances the phase clock and returns the phase change, if the clock crossed one.
   * onPhase is called by the run for nightfall, dawn and the last dawn.
   */
  function tick(dt) {
    state.phaseTime += dt;
    const length = phaseLength(state.phase);
    if (state.phaseTime < length) return null;
    const carry = state.phaseTime - length;
    state.phaseTime = carry;
    const was = state.phase;
    if (was === 'day') state.phase = 'dusk';
    else if (was === 'dusk') state.phase = 'night';
    else if (was === 'night') {
      state.phase = 'dawn';
      state.nightsSurvived += 1;
    } else {
      state.phase = 'day';
      state.night += 1;
      if (state.night > state.totalNights) state.endless = true;
    }
    return { from: was, to: state.phase };
  }

  function progress() {
    return state.phaseTime / phaseLength(state.phase);
  }

  /** secondsLeftInPhase: the number the "night falls in Ns" banner counts down. */
  function secondsLeftInPhase() {
    return Math.max(0, phaseLength(state.phase) - state.phaseTime);
  }

  /** objectives: the one line a new Wick-Keeper reads, which changes with the phase and the run. */
  function objectives(player) {
    const total = state.endless ? 'endless' : state.totalNights;
    if (state.phase === 'day') {
      if (state.nightsSurvived >= state.totalNights && !state.endless) {
        return `Day ${state.night} — take 8 ember to the Beacon Spire and relight it`;
      }
      return `Day ${state.night}/${total} — gather ember for the Hearthlight (${TUNING.hearthCost} per feed)`;
    }
    if (state.phase === 'dusk') {
      return `Dusk ${state.night} — night falls in ${Math.ceil(secondsLeftInPhase())}s, build or repair`;
    }
    if (state.phase === 'night') {
      const held = player ? player.carried : 0;
      return `Night ${state.night}/${total} — the Hearthlight wants ${TUNING.hearthCost} ember (E at the totem, ${held} held)`;
    }
    return `Dawn ${state.night} — the land grows back, ${state.nightsSurvived} nights kept`;
  }

  /** beginEndless: "keep the wick": past fourteen nights the clock keeps its night count and scales. */
  function beginEndless() {
    state.endless = true;
    state.night = Math.max(state.night, state.totalNights + 1);
    state.nightsSurvived = Math.max(state.nightsSurvived, state.totalNights);
    state.phase = 'day';
    state.phaseTime = 0;
    state.victory = false;
  }

  /** reset: a fresh run, night one, the hearth full. */
  function reset() {
    state.night = 1;
    state.phase = 'day';
    state.phaseTime = 0;
    state.hearth = 100;
    state.hearthFed = 0;
    state.nightsSurvived = 0;
    state.victory = false;
    state.endless = false;
    state.nightLength = TUNING.nightLength;
  }

  /** shortenNight: the bedroll's gift, a night skipped for two embers. */
  function shortenNight() {
    if (state.phase !== 'night') return false;
    state.phaseTime = Math.max(state.phaseTime, phaseLength('night') - 2);
    return true;
  }

  /** escalateNightDifficulty: nights past fourteen get longer and the hearth burns hotter. */
  function escalateNightDifficulty() {
    state.nightLength = TUNING.nightLength + Math.max(0, state.night - 14) * 8;
  }

  return {
    state,
    tick,
    darkness,
    isNight,
    isDark,
    phaseLength,
    progress,
    secondsLeftInPhase,
    feedHearthlight,
    drainHearth,
    wardStrength,
    hearthDrainPerSecond,
    objectives,
    reset,
    shortenNight,
    escalateNightDifficulty,
    beginEndless,
  };
}
