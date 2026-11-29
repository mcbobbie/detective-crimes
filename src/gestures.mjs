const HOLD_MS = 450;
const MOVE_LIMIT = 8;

/**
 * @param {HTMLElement} root
 * @param {(cell: number, person?: number) => void} apply
 */
export function boardGestures(root, apply) {
  /** @type {{id:number, start:Element, x:number, y:number, person?:number, portrait?:Element, ghost?:Element, target?:HTMLButtonElement, timer?:number, held:boolean, moved?:boolean}|null} */
  let gesture = null;
  /** @type {{until:number,x:number,y:number}|null} */
  let completed = null;
  /** @param {number} x @param {number} y */
  function squareAt(x, y) {
    const tile = document.elementFromPoint(x, y)?.closest('button.tile');
    return tile instanceof HTMLButtonElement &&
      root.contains(tile) &&
      !tile.disabled
      ? tile
      : undefined;
  }
  function clear() {
    const previous = gesture;
    if (!previous) return;
    gesture = null;
    clearTimeout(previous.timer);
    previous.start.classList.remove('gesture-hold');
    previous.target?.classList.remove('gesture-target');
    previous.ghost?.remove();
    if (previous.start.hasPointerCapture(previous.id)) {
      previous.start.releasePointerCapture(previous.id);
    }
  }

  root.addEventListener('pointerdown', (event) => {
    if (
      gesture ||
      !event.isPrimary ||
      event.button !== 0 ||
      !(event.target instanceof Element)
    )
      return;
    completed = null;
    const { pointerId: id, clientX: x, clientY: y } = event;
    const handle = event.target.closest('[data-note-drag]');
    if (handle) {
      const portrait = handle.querySelector('.portrait');
      if (!portrait) return;
      gesture = {
        id,
        x,
        y,
        start: handle,
        person: Number(handle.getAttribute('data-note-drag')),
        portrait,
        held: false,
      };
      handle.setPointerCapture(id);
      return;
    }
    const tile = event.target.closest('button.tile:not(:disabled)');
    if (!tile) return;
    const press = { id, x, y, start: tile, held: false, timer: 0 };
    gesture = press;
    press.timer = window.setTimeout(() => {
      if (gesture !== press || !press.start.isConnected) return;
      press.held = true;
      press.start.classList.add('gesture-hold');
    }, HOLD_MS);
  });

  document.addEventListener('pointermove', (event) => {
    const current = gesture;
    if (!current || event.pointerId !== current.id) return;
    if (!current.start.isConnected) {
      clear();
      return;
    }
    const { clientX: x, clientY: y } = event;
    const moved = Math.hypot(x - current.x, y - current.y) > MOVE_LIMIT;
    if (!current.portrait) {
      if (moved && !current.moved) {
        current.moved = true;
        clearTimeout(current.timer);
        current.start.classList.remove('gesture-hold');
      }
      return;
    }
    if (!current.ghost && moved) {
      current.ghost = /** @type {Element} */ (current.portrait.cloneNode(true));
      current.ghost.classList.add('gesture-portrait');
      document.body.append(current.ghost);
    }
    if (!current.ghost) return;
    current.ghost.setAttribute('style', `--drag-x:${x}px;--drag-y:${y}px`);
    current.target?.classList.remove('gesture-target');
    const tile = squareAt(x, y);
    current.target = tile?.dataset.occupied === 'true' ? undefined : tile;
    current.target?.classList.add('gesture-target');
  });

  document.addEventListener('pointerup', (event) => {
    const current = gesture;
    if (!current || event.pointerId !== current.id) return;
    const tile = squareAt(event.clientX, event.clientY);
    const drag = Boolean(current.ghost);
    const hold = current.held && !current.moved && current.start === tile;
    const validDrop =
      drag &&
      tile &&
      tile.dataset.occupied !== 'true' &&
      current.start.isConnected;
    clear();
    if (drag || current.held || current.moved) {
      completed = {
        until: performance.now() + 500,
        x: event.clientX,
        y: event.clientY,
      };
    }
    if ((validDrop || hold) && tile)
      apply(Number(tile.dataset.id), current.person);
  });

  document.addEventListener('pointercancel', (event) => {
    if (gesture?.id === event.pointerId) clear();
  });
  root.addEventListener('lostpointercapture', (event) => {
    if (gesture?.id === event.pointerId) clear();
  });
  window.addEventListener('blur', clear);

  // Suppress the compatibility click emitted after a drag or completed hold.
  document.addEventListener(
    'click',
    (event) => {
      if (
        !completed ||
        event.detail === 0 ||
        performance.now() > completed.until
      )
        return;
      if (
        Math.hypot(event.clientX - completed.x, event.clientY - completed.y) >
        MOVE_LIMIT
      )
        return;
      completed = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  root.addEventListener('contextmenu', (event) => {
    if (gesture) event.preventDefault();
  });
}
