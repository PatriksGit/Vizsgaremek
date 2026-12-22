/** The BroadcastChannel between the popup and the tab: vi.stubGlobal('BroadcastChannel', FakeChannel), `all` emptied before each test. */
export class FakeChannel {
  static all: FakeChannel[] = []
  closed = false
  posted: unknown[] = []
  private listeners = new Set<(event: MessageEvent) => void>()
  name: string
  constructor(name: string) {
    this.name = name
    FakeChannel.all.push(this)
  }
  /** To every open channel, like the browser. */
  static deliver(data: unknown) {
    for (const channel of FakeChannel.all) for (const listener of [...channel.listeners]) listener({ data } as MessageEvent)
  }
  postMessage(data: unknown) {
    this.posted.push(data)
  }
  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }
  close() {
    this.closed = true
    this.listeners.clear()
  }
}
