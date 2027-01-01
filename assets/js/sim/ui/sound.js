import { KMH } from "../ops/index.js";

// Everything is synthesised. Trains are panned and faded by distance from the camera.
export function createSound(app) {
  let context = null, master, noise, enabled = false, volume = .6, last = new Map(), bellTime = 0, offEvents = null, opsSeen = null;
  const voices = new Map(), forward = { x: 0, y: 0, z: 0 };

  function start() {
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return false;
    context = new Context();
    master = context.createGain(); master.gain.value = 0;
    const limiter = context.createDynamicsCompressor(); master.connect(limiter); limiter.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0, seed = 1; i < data.length; i++) { seed = seed * 16807 % 2147483647; data[i] = seed / 1073741824 - 1; }
    return true;
  }

  function voice() {
    const out = context.createGain(), pan = context.createStereoPanner?.() ?? context.createGain();
    out.gain.value = 0; out.connect(pan); pan.connect(master);
    const filter = context.createBiquadFilter(); filter.type = "bandpass"; filter.Q.value = 1.6;
    const whine = context.createGain(); whine.gain.value = 0; filter.connect(whine); whine.connect(out);
    const motors = [["sawtooth", 1], ["square", 2.01], ["triangle", 5.03]].map(([type, ratio], i) => {
      const oscillator = context.createOscillator(), level = context.createGain();
      oscillator.type = type; level.gain.value = [.5, .16, .3][i]; oscillator.connect(level); level.connect(filter); oscillator.start();
      return { oscillator, ratio };
    });
    const roll = context.createBufferSource(), rollFilter = context.createBiquadFilter(), rollGain = context.createGain();
    roll.buffer = noise; roll.loop = true; rollFilter.type = "bandpass"; rollFilter.Q.value = .6; rollGain.gain.value = 0;
    roll.connect(rollFilter); rollFilter.connect(rollGain); rollGain.connect(out); roll.start();
    return { out, pan, filter, whine, motors, roll, rollFilter, rollGain, clicks: 0, stop() { motors.forEach(({ oscillator }) => oscillator.stop()); roll.stop(); out.disconnect(); pan.disconnect(); } };
  }

  // One wheelset crossing a rail joint.
  function click(target, when, strength) {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = noise; filter.type = "bandpass"; filter.frequency.value = 1500 + 900 * strength; filter.Q.value = 2.4;
    gain.gain.setValueAtTime(.55 * strength, when); gain.gain.exponentialRampToValueAtTime(.001, when + .035);
    source.connect(filter); filter.connect(gain); gain.connect(target);
    source.start(when, (when * 7.3) % 1.8, .05);
  }
  function tone(target, frequency, when, length, level, type = "sine") {
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = type; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, when); gain.gain.exponentialRampToValueAtTime(level, when + .012); gain.gain.exponentialRampToValueAtTime(.0001, when + length);
    oscillator.connect(gain); gain.connect(target); oscillator.start(when); oscillator.stop(when + length + .02);
  }
  const chime = target => [0, .42, .84].forEach((delay, i) => tone(target, [659, 523, 659][i] * 1.5, context.currentTime + delay, .7, .16));

  function hear(x, y, z) {
    const { position } = app.ctx.camera;
    const dx = x - position.x, dy = y - position.y, dz = z - position.z, distance = Math.hypot(dx, dy, dz);
    const length = Math.hypot(forward.x, forward.z) || 1, side = (-dx * forward.z + dz * forward.x) / length;
    return { level: 1 / (1 + (distance / 420) ** 1.7), pan: Math.max(-.85, Math.min(.85, side / (distance + 1))) };
  }

  function update(dt) {
    if (!context || !enabled) return;
    const now = context.currentTime, running = dt > 0;
    app.ctx.camera.getWorldDirection?.(app.ctx.camera.userData.hear ??= app.ctx.camera.position.clone());
    Object.assign(forward, app.ctx.camera.userData.hear);
    if (opsSeen !== app.ops) {
      offEvents?.(); opsSeen = app.ops;
      offEvents = app.ops.on(({ type, train }) => { const entry = voices.get(train); if (enabled && entry && (type === "arrived" || type === "doorsClosing")) chime(entry.out); });
    }
    for (const [train, entry] of voices) if (!app.ops.trains.includes(train)) { entry.stop(); voices.delete(train); last.delete(train); }
    for (const train of app.ops.trains) {
      let entry = voices.get(train);
      if (!entry) { if (train.parked) continue; voices.set(train, entry = voice()); }
      const middle = train.path.at(train.consist.length / 2), heard = hear(middle.x, middle.z, -middle.y);
      entry.out.gain.setTargetAtTime(running ? heard.level : 0, now, .08);
      entry.pan.pan?.setTargetAtTime(heard.pan, now, .08);
      const speed = train.speed * KMH, fast = Math.min(1, speed / 110), effort = Math.min(1, Math.abs(train.accel) / 14);
      // Inverter steps: the pitch climbs, drops back and climbs again.
      const gear = speed < 18 ? 0 : speed < 42 ? 1 : 2, base = [70 + speed * 11, 90 + (speed - 18) * 7, 110 + (speed - 42) * 3.1][gear];
      for (const { oscillator, ratio } of entry.motors) oscillator.frequency.setTargetAtTime(base * ratio, now, .05);
      entry.filter.frequency.setTargetAtTime(350 + base * 2.2, now, .08);
      entry.whine.gain.setTargetAtTime(speed > .4 ? .05 + .15 * effort : 0, now, .12);
      entry.rollFilter.frequency.setTargetAtTime(260 + 900 * fast, now, .1);
      entry.rollGain.gain.setTargetAtTime(.22 * fast, now, .1);
      if (train.moved > 0 && heard.level > .04) joints(train, entry, now, dt);
    }
    bellTime -= dt;
    const ringing = app.ops.crossings.find(crossing => crossing.active);
    if (ringing && bellTime <= 0 && running) {
      bellTime = .43;
      const heard = hear(ringing.x, 20, -ringing.y);
      tone(master, 745, now + .01, .36, .12 * heard.level + .0002, "triangle"); tone(master, 1490, now + .01, .2, .05 * heard.level + .0002);
    }
  }

  // Each bogie strikes the UniJoiners between the pieces the train stands on.
  function joints(train, entry, now, dt) {
    const { path, consist, moved } = train, wheelbase = 14, positions = [];
    let position = 0;
    for (const step of path.steps.slice(0, -1)) { position += step.edge.length; positions.push(path.front - position); }
    let behind = 0, count = 0;
    for (const car of consist.cars) {
      const middle = behind + car.length / 2;
      for (const bogie of [middle - car.bogieOffset, middle + car.bogieOffset]) for (const axle of [-wheelbase / 2, wheelbase / 2]) for (const joint of positions) {
        const offset = bogie + axle - joint;
        if (offset <= 0 && offset > -moved && count++ < 6) click(entry.out, now + .01 + dt * (1 + offset / moved), .35 + .65 * Math.min(1, train.speed / 170));
      }
      behind += car.length;
    }
  }

  return {
    update, get enabled() { return enabled; },
    async toggle(on = !enabled) {
      if (on && !context && !start()) return false;
      enabled = on;
      if (context) { if (on) await context.resume(); master.gain.setTargetAtTime(on ? volume : 0, context.currentTime, .1); }
      return enabled;
    },
    setVolume(value) { volume = value; if (enabled) master.gain.setTargetAtTime(volume, context.currentTime, .05); },
  };
}
