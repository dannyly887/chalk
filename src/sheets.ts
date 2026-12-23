const stack: (() => void)[] = []
export const sheetOpen = () => stack.length > 0
export const closeTopSheet = () => stack.at(-1)?.()
export function registerSheet(close: () => void) {
  stack.push(close)
  return () => { stack.splice(stack.indexOf(close), 1) }
}
