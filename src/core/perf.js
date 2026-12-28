// The switch of the « i/s » counter: F3, ?fps, or « Compteur d'i/s » in the settings; kept in localStorage. The counter is drawn by main.js.
export function createPerf(events) {
  let on = /[?&]fps/.test(location.search); try { on ||= localStorage.getItem('nova.fps') === '1'; } catch { /* private mode */ }
  const perf = {
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem('nova.fps', on ? '1' : '0'); } catch { /* ignore */ } events.emit('perf:toggle', { on }); },
  };
  addEventListener('keydown', e => { if (e.code === 'F3') { e.preventDefault(); perf.set(!on); } });
  return perf;
}
