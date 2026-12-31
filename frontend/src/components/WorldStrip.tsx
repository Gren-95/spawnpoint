import { useMemo } from 'react';
import type { ServerStatus } from '../stores/serversStore';
import { getLightLeft, getTerrain, TERRAIN_HEIGHT, TERRAIN_WIDTH } from '../utils/getTerrain';

// Day while running, sunrise and sunset in between, night when stopped.
const SKIES: Record<ServerStatus, { sky: string; shade: string; darkness: number; light: string; lightTop: number }> = {
  running: { sky: '#6fb2e0', shade: '#101a30', darkness: 0, light: '#fff3b8', lightTop: 2 },
  starting: { sky: '#e39a66', shade: '#3a1f30', darkness: 0.25, light: '#ffe2a0', lightTop: 5 },
  stopping: { sky: '#8a6a9c', shade: '#241a3a', darkness: 0.4, light: '#ffc58a', lightTop: 5 },
  stopped: { sky: '#1a2540', shade: '#0f1830', darkness: 0.62, light: '#cfd8e8', lightTop: 2 },
  crashed: { sky: '#5c2326', shade: '#2a0c10', darkness: 0.55, light: '#f08a5c', lightTop: 2 },
};

const PANORAMA_WIDTH = 384;
const LIGHT_SIZE = 2;
const CHANGE = 'transition-[fill,fill-opacity] duration-1000';

interface WorldStripProps {
  serverId: string;
  status: ServerStatus;
  isPanorama?: boolean; // For a low strip across the whole page.
  className?: string;
}

/** The status is always written next to this, so screen readers skip it. */
export function WorldStrip({ serverId, status, isPanorama, className = '' }: WorldStripProps) {
  const width = isPanorama ? PANORAMA_WIDTH : TERRAIN_WIDTH;
  const { colors, surface, soil, stone, trunks, leaves } = useMemo(() => getTerrain(serverId, width), [serverId, width]);
  const { sky, shade, darkness, light, lightTop } = SKIES[status];
  return (
    <svg
      viewBox={`0 0 ${width} ${TERRAIN_HEIGHT}`} preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges"
      aria-hidden className={`block w-full ${className}`}
    >
      <rect width={width} height={TERRAIN_HEIGHT} fill={sky} className={CHANGE} />
      <rect x={getLightLeft(width)} y={lightTop} width={LIGHT_SIZE} height={LIGHT_SIZE} fill={light} className={CHANGE} />
      <path d={trunks} fill={colors.trunk} />
      <path d={leaves} fill={colors.leaves} />
      <path d={stone} fill={colors.stone} />
      <path d={soil} fill={colors.soil} />
      <path d={surface} fill={colors.surface} />
      <path d={trunks + leaves + stone + soil + surface} fill={shade} fillOpacity={darkness} className={CHANGE} />
    </svg>
  );
}
