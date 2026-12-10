'use client';

import { useMemo, useState } from 'react';
import type { InventoryItem } from '@betadraft3d/types';
import { useHoldThumbnail } from '../lib/holdThumbnails';
import {
  EMPTY_FILTER, HOLD_KINDS, filterInventory, inventoryColors, sortInventory, type LibraryFilter,
} from '../lib/holdLibrary';
import { COLORS, FONT } from '../theme';

interface Props {
  items: InventoryItem[];
  /** 'panel': compact selectable list (setter workspace). 'page': browsable grid. */
  variant: 'panel' | 'page';
  selectedId?: string | null;
  onSelect?: (item: InventoryItem) => void;
}

export default function HoldLibrary({ items, variant, selectedId, onSelect }: Props) {
  const [filter, setFilter] = useState<LibraryFilter>(EMPTY_FILTER);
  const colors = useMemo(() => inventoryColors(items), [items]);
  const shown = useMemo(() => sortInventory(filterInventory(items, filter)), [items, filter]);

  const totals = useMemo(() => items.reduce(
    (t, it) => ({ owned: t.owned + it.quantity, onWall: t.onWall + it.onWall }),
    { owned: 0, onWall: 0 },
  ), [items]);

  const set = (patch: Partial<LibraryFilter>) => setFilter(f => ({ ...f, ...patch }));

  return (
    <div style={{ fontFamily: FONT, color: COLORS.text, display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' }}>
      <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 10 }}>
        {totals.owned} holds owned · {totals.onWall} on walls · {totals.owned - totals.onWall} free
      </div>

      {/* Filters */}
      <input
        value={filter.search}
        onChange={e => set({ search: e.target.value })}
        placeholder="Search holds…"
        style={searchStyle}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '8px 0' }}>
        {(['all', ...HOLD_KINDS] as const).map(k => (
          <button key={k} onClick={() => set({ kind: k })} style={chip(filter.kind === k)}>
            {k === 'all' ? 'All' : k}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 8 }}>
        <button
          onClick={() => set({ color: 'all' })}
          style={{ ...chip(filter.color === 'all'), padding: '2px 8px' }}
        >
          Any colour
        </button>
        {colors.map(c => (
          <button
            key={c.color}
            title={c.colorName}
            aria-label={c.colorName}
            onClick={() => set({ color: filter.color === c.color ? 'all' : c.color })}
            style={swatch(c.color, filter.color === c.color)}
          />
        ))}
      </div>

      <label style={{ fontSize: 11, color: COLORS.muted, display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, cursor: 'pointer' }}>
        <input type="checkbox" checked={filter.availableOnly} onChange={e => set({ availableOnly: e.target.checked })} />
        Only show holds I can place
      </label>

      {/* Items */}
      <div style={variant === 'page' ? gridStyle : listStyle}>
        {shown.map(it => (
          <LibraryItem
            key={it.id}
            item={it}
            variant={variant}
            selected={it.id === selectedId}
            onSelect={onSelect}
          />
        ))}
        {shown.length === 0 && (
          <div style={{ fontSize: 12, color: COLORS.dim, padding: '12px 0' }}>No holds match these filters.</div>
        )}
      </div>
    </div>
  );
}

function LibraryItem({ item, variant, selected, onSelect }: {
  item: InventoryItem;
  variant: Props['variant'];
  selected: boolean;
  onSelect?: (item: InventoryItem) => void;
}) {
  const thumb = useHoldThumbnail(item.design.modelUrl, item.color);
  const soldOut = item.available <= 0;
  const big = variant === 'page';
  const clickable = !!onSelect && !soldOut;

  return (
    <button
      onClick={clickable ? () => onSelect!(item) : undefined}
      disabled={!!onSelect && soldOut}
      title={soldOut ? 'All of these are on the wall' : undefined}
      style={itemStyle(selected, clickable, soldOut, big)}
    >
      <div style={thumbBox(big)}>
        {thumb
          ? <img src={thumb} alt="" width={big ? 120 : 52} height={big ? 120 : 52} />
          : <div style={{ width: '60%', height: '60%', borderRadius: '50%', background: `${item.color}33` }} />}
      </div>

      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div style={{ fontSize: big ? 14 : 12, fontWeight: 700, color: COLORS.text }}>
          {item.design.name}
          <span style={{ fontWeight: 400, color: COLORS.dim }}> · {item.design.size.toUpperCase()}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '3px 0', fontSize: 11, color: COLORS.muted }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: item.color, border: '1px solid rgba(255,255,255,0.2)' }} />
          {item.colorName}
          <span style={{ textTransform: 'capitalize', color: COLORS.dim }}>· {item.design.kind}</span>
        </div>
        <Availability item={item} />
      </div>
    </button>
  );
}

function Availability({ item }: { item: InventoryItem }) {
  const pct = item.quantity > 0 ? (item.onWall / item.quantity) * 100 : 100;
  return (
    <div>
      <div style={{ fontSize: 10, color: item.available > 0 ? COLORS.muted : COLORS.red }}>
        {item.available} free · {item.onWall}/{item.quantity} on wall
      </div>
      <div style={{ height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, marginTop: 3 }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 2, background: item.available > 0 ? COLORS.orange : COLORS.red }} />
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const searchStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '7px 9px', borderRadius: 6,
  border: `1px solid ${COLORS.border}`, background: 'rgba(255,255,255,0.04)',
  color: COLORS.text, fontFamily: 'inherit', fontSize: 12, outline: 'none',
};

function chip(active: boolean): React.CSSProperties {
  return {
    padding: '3px 9px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 11, textTransform: 'capitalize',
    border: `1px solid ${active ? COLORS.orange : COLORS.border}`,
    background: active ? `${COLORS.orange}22` : 'transparent',
    color: active ? COLORS.orange : COLORS.muted,
  };
}

function swatch(color: string, active: boolean): React.CSSProperties {
  return {
    width: 18, height: 18, borderRadius: '50%', cursor: 'pointer', padding: 0,
    background: color,
    border: active ? '2px solid #fff' : '1px solid rgba(255,255,255,0.25)',
    boxShadow: active ? `0 0 0 2px ${COLORS.orange}` : 'none',
  };
}

const listStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', minHeight: 0, flex: 1, paddingRight: 2,
};

const gridStyle: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12,
};

function itemStyle(selected: boolean, clickable: boolean, soldOut: boolean, big: boolean): React.CSSProperties {
  return {
    display: 'flex', gap: big ? 14 : 10, alignItems: 'center', width: '100%',
    padding: big ? 14 : 8, borderRadius: 10, fontFamily: 'inherit',
    background: selected ? `${COLORS.orange}18` : COLORS.surface,
    border: `1px solid ${selected ? COLORS.orange : COLORS.border}`,
    cursor: clickable ? 'pointer' : 'default',
    opacity: soldOut ? 0.5 : 1,
  };
}

function thumbBox(big: boolean): React.CSSProperties {
  const s = big ? 120 : 52;
  return {
    width: s, height: s, flexShrink: 0, borderRadius: 8,
    background: 'radial-gradient(circle at 50% 40%, #2a2a36, #15151d)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  };
}
