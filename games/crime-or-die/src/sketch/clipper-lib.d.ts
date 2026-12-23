/** The part of clipper-lib 6.4.2 that `clip.ts` uses. The package has no types of its own. */
declare module "clipper-lib" {
  export interface IntPoint {
    X: number;
    Y: number;
  }
  export type Path = IntPoint[];
  export type Paths = Path[];
  export interface PolyNode {
    Contour(): Path;
    Childs(): PolyNode[];
  }
  export interface PolyTree extends PolyNode {
    readonly m_AllPolys: PolyNode[];
  }
  interface Clipper {
    StrictlySimple: boolean;
    AddPaths(paths: Paths, type: number, closed: boolean): boolean;
    Execute(op: number, out: Paths | PolyTree, subject: number, clip: number): boolean;
  }
  interface ClipperOffset {
    AddPaths(paths: Paths, join: number, end: number): void;
    Execute(out: Paths, delta: number): void;
  }
  const lib: {
    Clipper: {
      new (options?: number): Clipper;
      Area(path: Path): number;
      CleanPolygons(paths: Paths, distance: number): Paths;
    };
    ClipperOffset: new (miterLimit?: number, arcTolerance?: number) => ClipperOffset;
    PolyTree: new () => PolyTree;
    ClipType: { ctIntersection: number; ctUnion: number; ctDifference: number };
    PolyType: { ptSubject: number; ptClip: number };
    PolyFillType: { pftEvenOdd: number; pftNonZero: number };
    JoinType: { jtMiter: number };
    EndType: { etOpenSquare: number; etClosedPolygon: number };
  };
  export default lib;
}
