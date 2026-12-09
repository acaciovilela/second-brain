/** Approximate CSS pixels per terminal cell: the pane only tells its size in cells. */
export const CELL = { width: 8, height: 18 }
const HEADER = 124

/**
 * Sizes of the four blocks, in drawing pixels. `scale` is what they are shown at: big screens
 * grow the whole dashboard instead of stretching it.
 */
export const layout = (columns: number, rows: number) => {
  const W = columns * CELL.width
  const H = rows * CELL.height
  if (W >= 1100 && H >= 680) {
    const scale = Math.min(1.5, Math.max(1, Math.min(W / 1440, H / 820)))
    const width = Math.floor(W / scale)
    const height = Math.floor(H / scale)
    const sideWidth = Math.round(Math.min(360, Math.max(288, width * 0.24)))
    const main = width - sideWidth - 2 * CELL.width
    // One row of gap under the header, one between company and graph.
    const useful = height - HEADER - 2 * CELL.height
    const floorHeight = Math.floor(useful * 0.54)

    return {
      kind: 'full' as const,
      scale,
      header: { width, height: HEADER },
      floor: { width: main, height: floorHeight },
      flow: { width: main, height: useful - floorHeight },
      side: { width: sideWidth, height: height - HEADER - CELL.height },
    }
  }
  const width = Math.max(320, W)

  return {
    kind: 'narrow' as const,
    scale: 1,
    header: { width: Math.max(640, width), height: HEADER },
    floor: { width, height: 190 },
    flow: { width, height: 0 },
    side: { width, height: 620 },
  }
}
