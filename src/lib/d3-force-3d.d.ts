declare module 'd3-force-3d' {
  // tipos mínimos do que usamos
  export function forceSimulation(nodes?: unknown[], numDimensions?: number): any;
  export function forceLink(links?: unknown[]): any;
  export function forceManyBody(): any;
  export function forceCenter(x?: number, y?: number, z?: number): any;
  export function forceCollide(radius?: number): any;
}
