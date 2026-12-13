// Input: mouse hover/click on the board and panels, plus keyboard
// shortcuts (Tab cycles the squad, Space ends the turn, 1-5 pick a unit,
// A arms the ability, Esc backs out, M mutes).

export function attachInput(canvas, layout, handlers) {
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      px: (event.clientX - rect.left) * (canvas.width / rect.width),
      py: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('mousemove', event => {
    const { px, py } = toCanvas(event);
    handlers.onHover(px, py, layout.tileAt(px, py));
  });

  canvas.addEventListener('click', event => {
    const { px, py } = toCanvas(event);
    handlers.onClick(px, py, layout.tileAt(px, py));
  });

  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    handlers.onCancel();
  });

  window.addEventListener('keydown', event => {
    const key = event.key;
    if (key === 'Tab') { event.preventDefault(); handlers.onCycleUnit(event.shiftKey ? -1 : 1); }
    else if (key === ' ' || key === 'Enter') { event.preventDefault(); handlers.onEndTurnKey(); }
    else if (key === 'Escape') handlers.onCancel();
    else if (key === 'a' || key === 'A') handlers.onAbilityKey();
    else if (key === 'm' || key === 'M') handlers.onMuteKey();
    else if (key >= '1' && key <= '5') handlers.onPickUnit(Number(key) - 1);
  });
}
