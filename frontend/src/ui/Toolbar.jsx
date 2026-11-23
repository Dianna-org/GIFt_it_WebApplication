import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store.js';
import { CARD_SIZES, DRAW_TOOLS, PASTELS, TAPE_PATTERNS, TOOL_LABELS } from '../config.js';
import { ALL_FONTS, FONT_GROUPS, loadFont } from './fonts.js';
import { stickersFor, stickerCanvas } from '../engine/stickers.js';
import { TrialBar, expiryDate } from './Shop.jsx';
import { ALL_PAPER, PAPERS, WHITE_PAPER, canUse, paperChoices, rollPattern, tapeChoices, usableIds } from '../shop/catalog.js';
import { PATTERNS } from '../engine/patterns.js';
import { renderStroke } from '../engine/brushes.js';
import { cardIsOpen, putCardDown, turnCardPage } from '../scene/Card.jsx';
import { eraseAllWithConfirm } from '../actions.js';
import { ZoomControls } from './Zoom.jsx';
import { heldToolId, putBackTool } from '../scene/Desk.jsx';
import { SHAPES, drawShape } from '../engine/shapeLibrary.js';
import { EDGES, EDGE_SIZES, decorateCut } from '../engine/edges.js';
import { STAMPS, STAMP_INKS, stampMask } from '../engine/stamps.js';
import { pointer } from '../scene/pointer.js';
import { containsProfanity } from '../moderation.js';
import { applyKbdHighlight, KEY_HELP } from './keys.js';

function Slider({ label, value, min, max, onChange, suffix = '', hint }) {
  return (
    <label className="slider" data-kbd="range">
      <span className="slider-label">{label}<b>{Math.round(value)}{suffix}</b></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} />
      {hint && <span className="slider-hint">{hint}</span>}
    </label>
  );
}

/** "My colours": empty slots the user fills with colours they like, plus the full colour wheel and the picker. */
function ColorPalette() {
  const color = useStore((s) => s.color);
  const myColors = useStore((s) => s.myColors);
  const setColor = useStore((s) => s.setColor);
  const addMyColor = useStore((s) => s.addMyColor);
  const setMyColor = useStore((s) => s.setMyColor);
  const removeMyColor = useStore((s) => s.removeMyColor);
  // a double-click starts with a click, which already switched to the slot's colour:
  // remember the colour you had before, that is the one that goes into the slot
  const before = useRef(color);
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const showToast = useStore((s) => s.showToast);

  const add = () => {
    const r = addMyColor(color);
    if (r === 'full') showToast('Your palette is full. Right-click a colour to remove it first.', 'error');
    if (r === 'exists') showToast('That colour is already in your palette.');
  };

  return (
    <div className="palette-wrap" data-kbd="colors">
      <div className="palette" role="group" aria-label="My colours">
        <span className="palette-title">My colours</span>
        {myColors.map((c, i) => c ? (
          <button key={i} className={'swatch' + (c.toLowerCase() === color.toLowerCase() ? ' on' : '')}
            style={{ background: c }}
            onClick={(e) => { if (e.detail <= 1) { before.current = color; setColor(c); } }}
            onDoubleClick={() => { setMyColor(i, before.current); setColor(before.current); }}
            onContextMenu={(e) => { e.preventDefault(); removeMyColor(i); }}
            aria-label={`Colour ${c}`} title={`${c} – click to use · double-click to replace it with your current colour · right-click to empty`} />
        ) : (
          <button key={i} className="swatch empty" onClick={() => setMyColor(i, color)} aria-label="Empty slot – put the current colour here" title="Empty – click to put your current colour here" />
        ))}
      </div>
      <div className="palette">
        <label className="swatch custom" title="Colour wheel – any colour you like">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Colour wheel" />
          <span style={{ background: color }} />
        </label>
        <span className="current" style={{ background: color }} title={`Current colour ${color}`} />
        <button className="btn small" onClick={add} title="Save the current colour in My colours">＋ Save colour</button>
        <button className={'btn small' + (tool === 'picker' ? ' active' : '')} onClick={() => setTool('picker')} title="Take a colour from the card">
          💧 Pick from card
        </button>
      </div>
    </div>
  );
}

/** A little preview of a pattern: shapes stamped along a gentle wave. */
function PatternPreview({ id, color, rainbow }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current;
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const pts = Array.from({ length: 40 }, (_, i) => ({ x: 10 + i * 3.3, y: c.height / 2 + Math.sin(i / 6) * 6 }));
    renderStroke(g, 'pattern', pts, { size: 18, color, seed: 7, pattern: id, spacing: 100, rainbow });
  }, [id, color, rainbow]);
  return <canvas ref={ref} width={150} height={40} />;
}

function PatternOptions() {
  const t = useStore((s) => s.toolSettings.pattern);
  const color = useStore((s) => s.color);
  const setToolSetting = useStore((s) => s.setToolSetting);
  return (
    <>
      <div className="patterns" data-kbd="choice">
        {PATTERNS.map((p) => (
          <button key={p.id} className={'pat' + (t.pattern === p.id ? ' on' : '')} onClick={() => setToolSetting('pattern', { pattern: p.id })} title={p.label}>
            <PatternPreview id={p.id} color={color} rainbow={t.rainbow} />
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      <div className="row" data-kbd="choice">
        <button className={'chip wide-chip' + (!t.rainbow ? ' on' : '')} onClick={() => setToolSetting('pattern', { rainbow: false })}>My colour</button>
        <button className={'chip wide-chip' + (t.rainbow ? ' on' : '')} onClick={() => setToolSetting('pattern', { rainbow: true })}>🌈 Rainbow</button>
      </div>
      <Slider label="Spacing" value={t.spacing} min={40} max={250} suffix="%" onChange={(v) => setToolSetting('pattern', { spacing: v })} hint="how far apart the shapes are" />
    </>
  );
}

function StickerButton({ id }) {
  const stickerId = useStore((s) => s.stickerId);
  const setSticker = useStore((s) => s.setSticker);
  const url = stickerCanvas(id, 128).toDataURL();
  return (
    <button className={'stk' + (stickerId === id ? ' on' : '')} onClick={() => setSticker({ stickerId: id })} title={id}>
      <img src={url} alt={id} />
    </button>
  );
}

// ---------------------------------------------------------------- gift shop tools of round 47
/** Little picture of a decorative edge: a strip of paper cut with it. */
const edgeIcons = {};
function edgeIcon(id) {
  if (!edgeIcons[id]) {
    const c = document.createElement('canvas'); c.width = 120; c.height = 44;
    const g = c.getContext('2d');
    const line = decorateCut([{ x: -10, y: 22 }, { x: 130, y: 22 }], id, 22, 5);
    g.fillStyle = '#f3ead8'; g.strokeStyle = '#8a7b6b'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-10, 60); line.forEach((p) => g.lineTo(p.x, p.y)); g.lineTo(130, 60); g.closePath(); g.fill(); g.stroke();
    edgeIcons[id] = c.toDataURL();
  }
  return edgeIcons[id];
}

/** Decorative scissors: which edge, and how big the pattern is. */
function FancyScissorsOptions() {
  const edge = useStore((s) => s.edge);
  const edgeSize = useStore((s) => s.edgeSize);
  return (
    <>
      <p className="muted">Cut the card like with the normal scissors – the cut gets a patterned edge. The thin line shows exactly where it will be cut.</p>
      <div className="edge-grid" data-kbd="choice">
        {EDGES.map((e) => (
          <button key={e.id} className={'edge-btn' + (edge === e.id ? ' on' : '')} onClick={() => useStore.setState({ edge: e.id })} title={`${e.label} – ${e.hint}`}>
            <img src={edgeIcon(e.id)} alt="" /><span>{e.label}</span>
          </button>
        ))}
      </div>
      <div className="seg" data-kbd="choice" role="group" aria-label="Pattern size">
        <span className="seg-label">Pattern size</span>
        {EDGE_SIZES.map((z) => <button key={z.id} className={edgeSize === z.id ? 'on' : ''} onClick={() => useStore.setState({ edgeSize: z.id })}>{z.label}</button>)}
      </div>
    </>
  );
}

/** A stamp design's button picture (the design in dark ink). */
const stampIcons = {};
function stampIcon(id) {
  if (!stampIcons[id]) {
    const c = document.createElement('canvas'); c.width = c.height = 72;
    const g = c.getContext('2d');
    g.drawImage(stampMask(id, 72), 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#5b3a1e'; g.fillRect(0, 0, 72, 72);
    stampIcons[id] = c.toDataURL();
  }
  return stampIcons[id];
}

/** Stamp set: design, amount of ink (with what it does), size and the little random tilt. */
function StampOptions() {
  const stampId = useStore((s) => s.stampId);
  const ink = useStore((s) => s.stampInk);
  const size = useStore((s) => s.stampSize);
  const tilt = useStore((s) => s.stampTilt);
  return (
    <>
      <div className="stickers stamp-grid" data-kbd="choice">
        {STAMPS.map((d) => (
          <button key={d.id} className={'stk' + (stampId === d.id ? ' on' : '')} onClick={() => useStore.setState({ stampId: d.id })} title={d.label}>
            <img src={stampIcon(d.id)} alt={d.label} />
          </button>
        ))}
      </div>
      <div className="seg ink-seg" data-kbd="choice" role="group" aria-label="Amount of ink">
        <span className="seg-label">Ink</span>
        {STAMP_INKS.map((k) => (
          <button key={k.id} className={ink === k.id ? 'on' : ''} onClick={() => useStore.setState({ stampInk: k.id })} title={k.hint}>
            <span className={'ink-dot ' + k.id} />{k.label}
          </button>
        ))}
      </div>
      <p className="muted small-note">{STAMP_INKS.find((k) => k.id === ink)?.hint}{ink !== 'lots' && ' – every print comes out different.'}</p>
      <div className="grid3">
        <Slider label="Size" value={size} min={50} max={420} onChange={(v) => useStore.setState({ stampSize: v })} />
        <label className="check"><input type="checkbox" checked={tilt} onChange={(e) => useStore.setState({ stampTilt: e.target.checked })} /> A little random tilt</label>
      </div>
      <p className="muted">Click the card to stamp. The ink is the colour chosen below; the eraser takes prints away.</p>
    </>
  );
}

const shapeIcons = {};
function shapeIcon(kind) {
  if (!shapeIcons[kind]) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const def = SHAPES.find((x) => x.id === kind);
    const asp = def.aspect, w = asp >= 1 ? 50 : 50 * asp, h = asp >= 1 ? 50 / asp : 50;
    drawShape(c.getContext('2d'), { kind, x: 32, y: 32, w, h, rot: 0, color: '#2b2a33', width: 3 });
    shapeIcons[kind] = c.toDataURL();
  }
  return shapeIcons[kind];
}

function ShapeButton({ def }) {
  const kind = useStore((s) => s.toolSettings.shapes.kind);
  const pick = () => {
    const s = useStore.getState();
    s.setToolSetting('shapes', { kind: def.id });
    if (s.paper.selected) s.paper.selectShape(null); // the next click on the card adds this shape
  };
  return (
    <button className={'stk shape-btn' + (kind === def.id ? ' on' : '')} title={def.label + ' – click it, then click the card (or drag it onto the card)'}
      onPointerDown={(e) => { if (e.button === 0) { pick(); pointer.shapeFromPanel = true; } }}
      onClick={pick} draggable={false}>
      <img src={shapeIcon(def.id)} alt={def.label} draggable={false} />
    </button>
  );
}

/**
 * Font list (round 39). The browser's own drop-down closed by itself the first time it was opened: showing
 * every font name in its own font made the browser download all the fonts, and when they arrived it closed
 * its drop-down. This list is part of the page, so it stays open; each font is shown in its own style.
 * A hidden <select> keeps the keyboard's A/D font stepping (ui/keys.js, kind "select") working.
 */
function FontPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState(null); // where the list goes on the screen (above the button, or below)
  const ref = useRef();
  const list = useRef();
  const cur = ALL_FONTS.find((f) => f.family === value);
  useLayoutEffect(() => {
    if (!open) return;
    // the list is put on top of the page (the tool panel scrolls and would cut it off)
    const r = ref.current.getBoundingClientRect();
    const above = r.top > window.innerHeight - r.bottom;
    const room = (above ? r.top : window.innerHeight - r.bottom) - 16;
    setPlace({ left: r.left, width: r.width, maxHeight: Math.max(160, Math.min(380, room)), ...(above ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  }, [open]);
  useEffect(() => {
    if (!open || !place) return undefined;
    list.current?.querySelector('.on')?.scrollIntoView({ block: 'center' });
    const away = (e) => { if (!ref.current?.contains(e.target) && !list.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [open, place]);
  const pick = (family) => { onChange(family); setOpen(false); };
  return (
    <div className="font-picker" ref={ref} data-kbd="select">
      <select className="kbd-only" tabIndex={-1} aria-hidden="true" value={value} onChange={(e) => onChange(e.target.value)}>
        {!cur && <option value={value}>Font</option>}
        {ALL_FONTS.map((f) => <option key={f.label} value={f.family}>{f.label}</option>)}
      </select>
      <button type="button" className="font-current" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} title={`Font – ${ALL_FONTS.length} to choose from`}>
        <span style={{ fontFamily: value }}>{cur ? cur.label : 'Font'}</span>
        <span className="font-caret" aria-hidden="true">▾</span>
      </button>
      {open && place && createPortal(
        <div className="font-list" role="listbox" aria-label="Fonts" ref={list} style={place}>
          {FONT_GROUPS.map((g) => (
            <div key={g.group} role="group" aria-label={g.group}>
              <div className="font-group">{g.group}</div>
              {g.fonts.map((f) => (
                <button key={f.label} type="button" role="option" aria-selected={f.family === value}
                  className={'font-opt' + (f.family === value ? ' on' : '')} style={{ fontFamily: f.family }} onClick={() => pick(f.family)}>
                  {f.label}
                </button>
              ))}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** Little Word-style alignment icons (lines of text). */
function AlignIcon({ kind }) {
  const rows = [16, 11, 16, 9];
  return (
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
      {rows.map((w, i) => {
        const len = kind === 'justify' ? (i === 3 ? 9 : 16) : w;
        const x = kind === 'right' ? 17 - len : kind === 'center' ? (18 - len) / 2 : 1;
        return <rect key={i} x={x} y={1 + i * 3.4} width={len} height="1.8" rx="0.9" fill="currentColor" />;
      })}
    </svg>
  );
}

let lastStyleEdit = { id: null, t: 0 };
/** Change the selected shape / text box; quick changes in a row (typing, a slider drag) are one undo step. */
function editSelected(patch) {
  const paper = useStore.getState().paper, sel = paper.selectedShape();
  if (!sel) return;
  const now = performance.now(), fresh = lastStyleEdit.id !== sel.id || now - lastStyleEdit.t > 1500;
  lastStyleEdit = { id: sel.id, t: now };
  paper.updateShape(paper.selected.face, sel.id, patch, { undo: fresh });
  useStore.getState().markDirty();
}

/**
 * Text tool panel. Nothing selected: the text you are about to place. A text box on the card selected:
 * the same controls change that text box (words, font, bold, italic, size, colour).
 */
function TextOptions() {
  const textSpec = useStore((s) => s.textSpec);
  const setTextSpec = useStore((s) => s.setTextSpec);
  const paper = useStore((s) => s.paper);
  const showToast = useStore((s) => s.showToast);
  const sel = paper.selectedShape();
  const v = sel || textSpec;
  const set = (patch) => {
    if (!sel) { setTextSpec(patch); return; }
    if ('text' in patch) {
      if (!patch.text.trim()) { showToast('A text box needs some words – use “🗑 Delete text” to remove it.', 'error'); return; }
      if (containsProfanity(patch.text)) { showToast('That text contains words that are not allowed on cards.', 'error'); return; }
    }
    // a placed box grows / shrinks with its letters (like dragging a corner handle)
    if ('size' in patch && patch.size > 0) { const k = patch.size / sel.size; patch = { ...patch, w: sel.w * k, h: sel.h * k }; }
    editSelected(patch);
  };
  const remove = () => { if (paper.deleteShape(paper.selected.face, sel.id)) useStore.getState().markDirty(); };
  // a font is downloaded the first time it is used: redraw the card (and the preview) once it is there
  useEffect(() => { loadFont(v.family, () => useStore.getState().paper.emit()); }, [v.family]);
  const align = v.align || 'center', list = v.list || 'none';
  return (
    <>
      <textarea rows={2} maxLength={200} value={v.text} placeholder="Type your message… (Enter = a new line / a new bullet)" onChange={(e) => set({ text: e.target.value })} />
      <FontPicker value={v.family} onChange={(family) => set({ family })} />
      <div className="row text-format">
        <span className="fmt-group">
          <button className={'chip' + (v.bold ? ' on' : '')} onClick={() => set({ bold: !v.bold })} title="Bold"><b>B</b></button>
          <button className={'chip' + (v.italic ? ' on' : '')} onClick={() => set({ italic: !v.italic })} title="Italic"><i>I</i></button>
          <button className={'chip' + (v.underline ? ' on' : '')} onClick={() => set({ underline: !v.underline })} title="Underline"><u>U</u></button>
          <button className={'chip' + (v.strike ? ' on' : '')} onClick={() => set({ strike: !v.strike })} title="Strikethrough (crossed out)"><s>S</s></button>
        </span>
        <span className="fmt-group" data-kbd="choice" role="group" aria-label="Alignment">
          {[['left', 'Align left'], ['center', 'Center'], ['right', 'Align right'], ['justify', 'Justify (both sides straight)']].map(([a, t]) => (
            <button key={a} className={'chip align-btn' + (align === a ? ' on' : '')} onClick={() => set({ align: a })} title={t} aria-label={t}><AlignIcon kind={a} /></button>
          ))}
        </span>
        <span className="fmt-group" data-kbd="choice" role="group" aria-label="List">
          <button className={'chip' + (list === 'none' ? ' on' : '')} onClick={() => set({ list: 'none' })} title="No list">¶</button>
          <button className={'chip' + (list === 'bullet' ? ' on' : '')} onClick={() => set({ list: 'bullet' })} title="Bullets – every line you type gets a •">• ≡</button>
          <button className={'chip' + (list === 'number' ? ' on' : '')} onClick={() => set({ list: 'number' })} title="Numbering – every line you type gets a number">1. ≡</button>
        </span>
      </div>
      <Slider label="Text size" value={v.size} min={Math.min(20, Math.round(v.size))} max={Math.max(400, Math.round(v.size))} onChange={(n) => set({ size: n })} />
      <div className="grid3 two">
        <Slider label="Letter spacing" value={Math.round((v.letterSpacing || 0) * 100)} min={-10} max={100} suffix="%" onChange={(n) => set({ letterSpacing: n / 100 })} hint="0% = normal" />
        <Slider label="Line spacing" value={Math.round((v.lineSpacing || 1.2) * 100)} min={70} max={300} suffix="%" onChange={(n) => set({ lineSpacing: n / 100 })} hint="120% = normal (single)" />
      </div>
      {sel ? (
        <>
          <p className="muted"><b>Text box selected:</b> drag it to move it · corner handles make the letters bigger or smaller · side handles make the box wider or narrower (the words wrap) · top/bottom handles make it taller · the round handle rotates it. The words, font, size and colour above change it too.</p>
          <div className="row">
            <button className="chip wide-chip" onClick={() => paper.selectShape(null)}>✓ Done</button>
            <button className="chip wide-chip" onClick={remove}>🗑 Delete text</button>
          </div>
        </>
      ) : (
        <p className="muted">Move over the card to preview exactly how it will look, then click to place it. Click a text on the card later to move, resize, rotate or change it.</p>
      )}
    </>
  );
}
function ShapeOptions() {
  const t = useStore((s) => s.toolSettings.shapes);
  const setToolSetting = useStore((s) => s.setToolSetting);
  const paper = useStore((s) => s.paper);
  const sel = paper.selectedShape();
  const setWidth = (width) => {
    setToolSetting('shapes', { width });
    if (!sel) return;
    // one undo step for one slider drag
    const now = performance.now(), fresh = lastStyleEdit.id !== sel.id || now - lastStyleEdit.t > 1500;
    lastStyleEdit = { id: sel.id, t: now };
    paper.updateShape(paper.selected.face, sel.id, { width }, { undo: fresh });
    useStore.getState().markDirty();
  };
  const remove = () => { if (paper.deleteShape(paper.selected.face, sel.id)) useStore.getState().markDirty(); };
  return (
    <>
      <div className="stickers shapes-grid" data-kbd="choice">{SHAPES.map((d) => <ShapeButton key={d.id} def={d} />)}</div>
      <Slider label="Line thickness" value={sel ? sel.width : t.width} min={2} max={40} onChange={setWidth} />
      {sel ? (
        <>
          <p className="muted"><b>{SHAPES.find((d) => d.id === sel.kind)?.label}</b> selected: drag it to move it, drag the square handles to make it bigger or smaller (Shift keeps the proportions), drag the round handle to rotate it. A new colour or thickness changes it too.</p>
          <div className="row">
            <button className="chip wide-chip" onClick={() => paper.selectShape(null)}>✓ Done</button>
            <button className="chip wide-chip" onClick={remove}>🗑 Delete shape</button>
          </div>
        </>
      ) : (
        <p className="muted">Pick a shape, then click the card – or drag a box on the card, or drag the shape from here onto the card. Shapes are outlines: colour them in with the paint bucket or the pens. Click a shape on the card later to move, resize or rotate it.</p>
      )}
    </>
  );
}

export function ToolOptions() {
  const tool = useStore((s) => s.tool);
  const user = useStore((s) => s.user);
  useStore((s) => s.trial); // a sticker pack being tried shows its stickers
  const settings = useStore((s) => s.toolSettings);
  const setToolSetting = useStore((s) => s.setToolSetting);
  const tapeWidth = useStore((s) => s.tapeWidth);
  const setTapeWidth = useStore((s) => s.setTapeWidth);
  const tapePattern = useStore((s) => s.tapePattern);
  useStore((s) => s.rollDesign[s.tapePattern]); // the tape name follows the roll's design
  const stickerSize = useStore((s) => s.stickerSize);
  const stickerRot = useStore((s) => s.stickerRot);
  const setSticker = useStore((s) => s.setSticker);
  const putBack = useStore((s) => s.putBack);
  const paper = useStore((s) => s.paper);
  const cardHeld = useStore((s) => s.cardHeld);
  const panelHidden = useStore((s) => s.panelHidden);
  useStore((s) => s.kbdRow + (s.kbdOn ? 1000 : 0)); // re-render (and re-apply the highlight) when it moves
  useLayoutEffect(() => applyKbdHighlight()); // keyboard-chosen row keeps its frame after every render
  const [, force] = useState(0);
  useEffect(() => paper.onChange(() => force((n) => n + 1)), [paper]);

  const draw = tool && DRAW_TOOLS[tool];
  const t = draw ? settings[tool] : null;

  const title = paper.choice ? '✂ Choose a piece' : tool ? TOOL_LABELS[tool] : cardHeld ? 'Holding the card' : 'Tools';
  if (panelHidden) {
    // folded away: only a small button in the corner, so the whole card can be used
    return (
      <button className="options-pill" onClick={() => useStore.setState({ panelHidden: false })} title="Show the panel again (H)">
        ▴ {title} – show options
      </button>
    );
  }
  const hideBtn = <button className="hide-btn" onClick={() => useStore.setState({ panelHidden: true })} title="Hide this panel so it doesn't cover the card (H)" aria-label="Hide the panel">▾ Hide</button>;

  if (paper.choice) {
    return (
      <div className="options choice">
        <div className="options-head"><strong>✂ The card is in {paper.choice.pieces.length} pieces</strong>{hideBtn}</div>
        <p className="muted">Click the piece you want to keep – the other pieces fall away. Undo puts them back.</p>
      </div>
    );
  }

  return (
    <div className="options">
      <div className="options-head">
        <strong>{tool ? TOOL_LABELS[tool] : cardHeld ? 'Holding the card' : 'Pick something from the desk'}</strong>
        <span className="head-actions">
          {tool && tool !== 'picker' && <button className="link" onClick={() => putBackTool(heldToolId(useStore.getState()))}>Put it back (Esc)</button>}
          {tool === 'picker' && <button className="link" onClick={() => useStore.getState().clearTool()}>Cancel (Esc)</button>}
          {!tool && cardHeld && <button className="link" onClick={putCardDown}>Put the card down</button>}
          {hideBtn}
        </span>
      </div>

      {!tool && !cardHeld && <p className="muted">Press on a crayon, marker, tape, stickers… and drag straight onto the card, or click it and then draw. Click the desk to leave a tool there. Drag the card sideways to open or close it, from either side; click the card to pick it up and turn it.</p>}
      {!tool && cardHeld && <p className="muted">Drag on the card to turn it (hold Shift to turn it diagonally). Click it, or the desk, to put it down. You can also draw on it while holding it.</p>}

      {tool === 'pattern' && <PatternOptions />}

      {draw && (
        <div className="grid3">
          <Slider label={tool === 'pattern' ? 'Size' : 'Thickness'} value={t.size} min={DRAW_TOOLS[tool].minSize} max={DRAW_TOOLS[tool].maxSize} onChange={(v) => setToolSetting(tool, { size: v })} />
          <Slider label="Transparency" value={100 - t.opacity} min={0} max={85} suffix="%" onChange={(v) => setToolSetting(tool, { opacity: 100 - v })} hint="0% = solid" />
          <Slider label="Line shape" value={t.straight} min={0} max={100} onChange={(v) => setToolSetting(tool, { straight: v })} hint="0 wobbly · 50 natural · 100 ruler-straight" />
        </div>
      )}

      {tool === 'eraser' && (
        <>
          <Slider label="Eraser size" value={settings.eraser.size} min={8} max={140} onChange={(v) => setToolSetting('eraser', { size: v })} />
          <p className="muted">Rubs out anything drawn with the pens, crayons and brush. Stickers, tape and text stay – use Undo for those.</p>
        </>
      )}
      {tool === 'bucket' && (
        <>
          <p className="muted">Click the card to fill an area with your colour: an empty folded card fills the whole side you see, an open card fills the half you click, and a closed shape you drew gets filled inside. Lines and stickers stay on top; the eraser can remove the fill.</p>
          <div className="grid3">
            <Slider label="Transparency" value={100 - settings.bucket.opacity} min={0} max={85} suffix="%" onChange={(v) => setToolSetting('bucket', { opacity: 100 - v })} hint="0% = solid" />
            <Slider label="Tolerance" value={settings.bucket.tolerance} min={4} max={100} onChange={(v) => setToolSetting('bucket', { tolerance: v })} hint="higher = also fills similar colours" />
          </div>
        </>
      )}
      {tool === 'picker' && <p className="muted">The pointer is now a crosshair: click anywhere on the card to take that colour. It goes straight onto your tools; use “＋ Save colour” to keep it in your palette.</p>}

      {tool === 'tape' && (
        <>
          <p className="muted">Press on the card and drag to pull the tape out, then release. The roll waits there until you cut the tape with the scissors. Tape: {rollPattern(useStore.getState(), tapePattern).label}.</p>
          <Slider label="Tape width" value={tapeWidth} min={30} max={160} onChange={setTapeWidth} />
          <TapeDesigns />
        </>
      )}
      {tool === 'scissors' && (paper.pendingTape
        ? <p className="muted">Drag a straight line across the tape to cut it (any angle). The scissors only cut the tape now – the card is safe.</p>
        : <p className="muted">Cut the card any way you like: press and drag along the cut. Start from outside the card to cut in from an edge. If the card falls into pieces you choose which one to keep.</p>)}

      {tool === 'fancyScissors' && <FancyScissorsOptions />}
      {tool === 'stamp' && <StampOptions />}

      {tool === 'sticker' && (
        <>
          <div className="stickers" data-kbd="choice">{stickersFor(usableIds(user)).map((s) => <StickerButton key={s.id} id={s.id} />)}</div>
          <button className="link shop-link" onClick={() => useStore.getState().setPanel('shop')}>🎁 More sticker packs in the gift shop</button>
          <div className="grid3">
            <Slider label="Size" value={stickerSize} min={80} max={520} onChange={(v) => setSticker({ stickerSize: v })} />
            <Slider label="Rotation" value={stickerRot} min={-180} max={180} suffix="°" onChange={(v) => setSticker({ stickerRot: v })} />
          </div>
          <p className="muted">Click the card to stick it. Stickers cover everything and can’t be drawn over.</p>
        </>
      )}

      {tool === 'shapes' && <ShapeOptions />}

      {tool === 'text' && <TextOptions />}

      {(draw || tool === 'text' || tool === 'picker' || tool === 'bucket' || tool === 'shapes' || tool === 'stamp' || !tool) && <ColorPalette />}
    </div>
  );
}

export function HoverLabel() {
  const hover = useStore((s) => s.hover);
  return hover ? <div className="hover-label">{hover}</div> : null;
}

export function Toast() {
  const toast = useStore((s) => s.toast);
  if (!toast) return null;
  return <div className={'toast ' + toast.kind} role="status" key={toast.id}>{toast.message}</div>;
}

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    // Esc closes an open pop-up (and only that – the tool in your hand stays)
    const key = (e) => { if (e.key === 'Escape' && ref.current?.querySelector('.pop')) { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', key, true); };
  }, []);
  return { open, setOpen, ref };
}

/** Title row of a pop-up with a ✕ that closes it (pop-ups can cover the card). */
function PopHead({ title, onClose }) {
  return (
    <div className="pop-head">
      <strong>{title}</strong>
      <button className="pop-close" onClick={onClose} title="Close (Esc)" aria-label={`Close ${title.toLowerCase()}`}>✕</button>
    </div>
  );
}

/** "⌨ Keys": every keyboard key the app understands, with a short explanation. */
function KeysHelp() {
  const { open, setOpen, ref } = usePopover();
  // round 44: the button sits low in the column under the logo, so the list is pinned to the window (top to
  // bottom, left of the column) instead of hanging from the button – it is never cut off and scrolls inside
  const [right, setRight] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const beside = window.innerWidth - r.left + 10;
      // not enough room left of the column (phones): it covers the column instead
      setRight(window.innerWidth - beside - 12 >= 280 ? beside : 12);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="popwrap" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title="Keyboard keys you can use">⌨ Keys</button>
      {open && (
        <div className="pop keys" style={{ right, maxWidth: `calc(100vw - ${right + 12}px)` }}>
          <PopHead title="Keyboard keys" onClose={() => setOpen(false)} />
          <table className="keys-table">
            <tbody>
              {KEY_HELP.map((k, i) => (k.group
                ? <tr key={i}><th colSpan={2}>{k.group}</th></tr>
                : (
                  <tr key={i}>
                    <td className="keys-cell">{k.keys.map((x, j) => (x === '+' && j > 0 && j < k.keys.length - 1 ? <span key={j} className="plus">+</span> : <kbd key={j}>{x}</kbd>))}</td>
                    <td>{k.text}</td>
                  </tr>
                )))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** "🎁 120": the user's gift points – opens the gift shop (round 40). */
function PointsButton() {
  const user = useStore((s) => s.user);
  return (
    <button className="btn points-btn" onClick={() => useStore.getState().setPanel('shop')} title={user ? `Your gift points – open the gift shop${user.pointsExpire ? ` (they expire if GIFt it! isn't used until ${expiryDate(user.pointsExpire)})` : ''}` : 'Gift shop – log in to collect gift points'}>
      🎁 {user ? <><b>{user.points ?? 0}</b> points</> : 'Gift shop'}
    </button>
  );
}

/** "📄 Paper": the colour of the card's paper – white, the colours bought in the shop, or any colour with "All coloured paper". */
function PaperPicker() {
  const user = useStore((s) => s.user);
  useStore((s) => s.trial); // trying a paper in the shop makes it usable
  const paper = useStore((s) => s.paper);
  const [, force] = useState(0);
  useEffect(() => paper.onChange(() => force((n) => n + 1)), [paper]);
  const { open, setOpen, ref } = usePopover();
  const cur = paper.paperColor;
  const choices = paperChoices(user);
  const any = canUse(user, ALL_PAPER);
  const locked = PAPERS.filter((p) => !canUse(user, p.id));
  const pick = (c) => useStore.getState().setPaperColor(c);
  // only there once you own a coloured paper (round 42) – or the card already is coloured (opened / trying one)
  if (choices.length < 2 && !any && cur.toLowerCase() === WHITE_PAPER) return null;
  return (
    <div className="popwrap" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title="Colour of the card's paper"><span className="dot" style={{ background: cur }} /> Paper</button>
      {open && (
        <div className="pop paper-pop">
          <PopHead title="Paper colour" onClose={() => setOpen(false)} />
          {/* round 45: with "All coloured paper" only the colour picker is shown – the single colours are in it */}
          {!any && <div className="pop-grid">
            {choices.map((p) => (
              <button key={p.id} className={'swatch paper-swatch' + (p.color.toLowerCase() === cur.toLowerCase() ? ' on' : '')} style={{ background: p.color }} title={p.name} aria-label={p.name} onClick={() => pick(p.color)} />
            ))}
            {locked.map((p) => (
              <button key={p.id} className="swatch paper-swatch locked" style={{ background: p.color }} title={`${p.name} – in the gift shop`} aria-label={`${p.name} (locked)`} onClick={() => useStore.getState().setPanel('shop')}>🔒</button>
            ))}
          </div>}
          {any ? (
            <label className="pick-any">
              <span className="swatch custom"><input type="color" value={cur} onChange={(e) => pick(e.target.value)} aria-label="Any paper colour" /><span style={{ background: cur }} /></span>
              Any colour…
            </label>
          ) : (
            <p className="muted">🔒 colours and “All coloured paper” (any colour) are in the <button className="link" onClick={() => useStore.getState().setPanel('shop')}>gift shop</button>.</p>
          )}
          {cur.toLowerCase() !== WHITE_PAPER && <p className="muted">The paper colour is saved with this card.</p>}
        </div>
      )}
    </div>
  );
}

/** Tape panel: the roll in your hand can wear its own design or one bought in the gift shop. */
function TapeDesigns() {
  const user = useStore((s) => s.user);
  useStore((s) => s.trial);
  const variant = useStore((s) => s.tapePattern);
  const current = useStore((s) => s.rollDesign[variant]);
  const extras = tapeChoices(user);
  const set = (id) => useStore.getState().setRollDesign(variant, id);
  return (
    <div className="tape-designs">
      <span className="slider-label">Tape design</span>
      <div className="row" data-kbd="choice">
        <button className={'chip wide-chip' + (!current || !extras.some((t) => t.id === current) ? ' on' : '')} onClick={() => set(null)}>This roll's own</button>
        {extras.map((t) => (
          <button key={t.id} className={'chip wide-chip' + (current === t.id ? ' on' : '')} onClick={() => set(t.id)} title={t.label}>{t.label}</button>
        ))}
      </div>
      {!extras.length && <button className="link shop-link" onClick={() => useStore.getState().setPanel('shop')}>🎁 More tape designs in the gift shop</button>}
    </div>
  );
}

/** "📐 Card size": choose the card's size (moved here from the menu in round 30). */
function CardSizePicker() {
  const cardSize = useStore((s) => s.cardSize);
  const changeCardSize = useStore((s) => s.changeCardSize);
  const { open, setOpen, ref } = usePopover();
  const cur = CARD_SIZES.find((c) => c.id === cardSize) || CARD_SIZES[0];
  // Size can change at any time: the design is scaled to fit, and Undo brings the old size back.
  const pick = (id) => { if (id !== cardSize) changeCardSize(id); setOpen(false); };
  return (
    <div className="popwrap" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title="Card size – change it any time, the design is scaled to fit">📐 {cur.label.split(' ')[0]}</button>
      {open && (
        <div className="pop sizes">
          <PopHead title="Card size" onClose={() => setOpen(false)} />
          {CARD_SIZES.map((c) => (
            <button key={c.id} className={'size-opt' + (c.id === cardSize ? ' on' : '')} onClick={() => pick(c.id)}>
              <span className="size-shape" style={{ aspectRatio: `${c.w} / ${c.h}` }} />
              <span>{c.label}<small>{c.note}</small></span>
            </button>
          ))}
          <p className="muted">You can change it any time: the design is scaled to fit, and Undo brings the old size back.</p>
        </div>
      )}
    </div>
  );
}

function BgPicker() {
  const bg = useStore((s) => s.bg);
  const setBg = useStore((s) => s.setBg);
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="popwrap" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title="Background colour">
        <span className="dot" style={{ background: bg }} /> Background
      </button>
      {open && (
        <div className="pop">
          <PopHead title="Background colour" onClose={() => setOpen(false)} />
          <div className="pop-grid">
            {PASTELS.map((p) => (
              <button key={p.color} className={'swatch' + (p.color === bg ? ' on' : '')} style={{ background: p.color }}
                title={p.name} aria-label={p.name} onClick={() => setBg(p.color)} />
            ))}
          </div>
          <label className="pick-any">
            <span className="swatch custom"><input type="color" value={bg} onChange={(e) => setBg(e.target.value)} aria-label="Any background colour" /><span style={{ background: bg }} /></span>
            Any colour…
          </label>
        </div>
      )}
    </div>
  );
}

const AXES = [
  { id: 'v', label: 'Vertical', hint: 'spin it around, like on a turntable' },
  { id: 'l', label: 'Longitudinal', hint: 'flip it top over bottom' },
  { id: 'd', label: 'Diagonal', hint: 'turn it corner to corner' },
];

function TurnCard() {
  const angles = useStore((s) => s.angles);
  const turnCard = useStore((s) => s.turnCard);
  const setAngle = useStore((s) => s.setAngle);
  const cardHeld = useStore((s) => s.cardHeld);
  const setCardHeld = useStore((s) => s.setCardHeld);
  const resetCard = useStore((s) => s.resetCard);
  const { open, setOpen, ref } = usePopover();
  const deg = (a) => ((Math.round(a) % 360) + 360) % 360;
  return (
    <div className="popwrap" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title="Turn the card">⟳ Turn card</button>
      {open && (
        <div className="pop turn">
          <PopHead title="Turn the card" onClose={() => setOpen(false)} />
          {AXES.map((a) => (
            <div key={a.id} className="axis">
              <span className="axis-label">{a.label}<small>{a.hint}</small></span>
              <div className="axis-ctl">
                <button className="btn icon" onClick={() => turnCard(a.id, -15)} aria-label={`${a.label} turn left`}>⟲</button>
                <input type="range" min={0} max={359} value={deg(angles[a.id])} onChange={(e) => setAngle(a.id, +e.target.value)} aria-label={`${a.label} angle`} />
                <button className="btn icon" onClick={() => turnCard(a.id, 15)} aria-label={`${a.label} turn right`}>⟳</button>
                <span className="deg">{deg(angles[a.id])}°</span>
              </div>
            </div>
          ))}
          <div className="row">
            <button className="btn small" onClick={() => (cardHeld ? putCardDown() : setCardHeld(true))}>{cardHeld ? 'Put the card down' : 'Pick the card up'}</button>
            <button className="btn small" onClick={resetCard}>Reset</button>
          </div>
          <p className="muted">Tip: click the card (with no tool in hand) to pick it up, then drag to turn it.</p>
        </div>
      )}
    </div>
  );
}

function OpenClose() {
  const halves = useStore((s) => s.halves);
  if (!cardIsOpen(halves)) {
    return <button className="btn" onClick={() => turnCardPage(-1)} title="Open the card (O) – or drag it sideways, from either side">📖 Open card</button>;
  }
  return (
    <span className="btn-pair">
      <button className="btn" onClick={() => turnCardPage(-1)} title="Fold the right part over to the left (O)">📕 Close ←</button>
      <button className="btn" onClick={() => turnCardPage(1)} title="Fold the left part over to the right">📘 Close →</button>
    </span>
  );
}

export function TopBar() {
  const paper = useStore((s) => s.paper);
  const setMenu = useStore((s) => s.setMenu);
  const menuOpen = useStore((s) => s.menuOpen);
  // while zoomed in the logo (= menu button) is hidden, so it can't be pressed by accident (round 29)
  const zoomed = useStore((s) => s.zoom > 0 && !s.zoomClosing);
  const markDirty = useStore((s) => s.markDirty);
  const [, force] = useState(0);
  useEffect(() => paper.onChange(() => force((n) => n + 1)), [paper]);

  const eraseAll = eraseAllWithConfirm;

  return (
    <header className="topbar">
      <div className="center">
        <TrialBar />
        <button className="btn" disabled={!paper.canUndo && !paper.choice} onClick={() => { if (paper.undo()) markDirty(); }} title={`Undo (Ctrl+Z) – ${paper.history.length} step${paper.history.length === 1 ? '' : 's'} available`}>↶ Undo</button>
        <button className="btn danger-soft" onClick={eraseAll} title="Erase everything on the card">🧽 Erase all</button>
        <OpenClose />
        <TurnCard />
        <button className="btn" onClick={() => useStore.getState().resetCard()} title="Put the card back flat, the way it started">🎯 Reset rotation</button>
        <button className="btn" onClick={() => useStore.getState().putBackAll()} title="Every tool goes back to its usual place">🧹 Put all tools back</button>
        <ZoomControls />
      </div>
      {/* top-right corner: the logo (the user's picture, unchanged) = the menu button, and under it one
          button below the other (round 42, the user's order): points, card size, paper colour, background, keys */}
      <div className={'corner' + (zoomed ? ' gone' : '')} aria-hidden={zoomed} inert={zoomed ? '' : undefined}>
        <button className="menu-btn logo-btn" onClick={() => setMenu(!menuOpen)} aria-label="Open menu" aria-expanded={menuOpen} tabIndex={zoomed ? -1 : 0} title="Menu – account, save, portfolio, export…">
          <img src="/logo.jpeg" alt="GIFt it! – open the menu" />
        </button>
        <div className="corner-btns">
          <PointsButton />
          <CardSizePicker />
          <PaperPicker />
          <BgPicker />
          <KeysHelp />
        </div>
      </div>
    </header>
  );
}
