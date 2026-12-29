import { Terminal as TerminalImplementation } from './src/headless/public/Terminal'
import type { Terminal as TerminalApi } from './headless-api'

export type * from './headless-api'
// The class has private members the published API type does not.
export const Terminal = TerminalImplementation as unknown as typeof TerminalApi
export type Terminal = TerminalApi
