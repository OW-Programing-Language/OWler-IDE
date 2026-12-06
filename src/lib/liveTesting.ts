// A quiet period avoids launching the interpreter for each keystroke.
export const LIVE_TEST_DEBOUNCE_MS = 900;

export function shouldScheduleLiveTest(enabled:boolean,busy:boolean,revision:number,attempted:number):boolean {
 return enabled && !busy && revision > attempted;
}
