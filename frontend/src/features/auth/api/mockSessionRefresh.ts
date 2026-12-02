let paused = false

export function setMockRefreshPaused(value: boolean) {
  paused = value
}

export function isMockRefreshPaused() {
  return paused
}
