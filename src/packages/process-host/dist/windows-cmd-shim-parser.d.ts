export type ParsedWindowsCmdShim =
  | {
      kind: 'node'
      script: string
      nodePathPrefix?: string
    }
  | {
      kind: 'direct'
      target: string
    }
/** Returns paths as spelled in the shim, relative to its directory. */
export declare function parseWindowsCmdShim(contents: string): ParsedWindowsCmdShim | null
//# sourceMappingURL=windows-cmd-shim-parser.d.ts.map
