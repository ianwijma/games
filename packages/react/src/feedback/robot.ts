/**
 * The check of Cloudflare Turnstile that somebody is no robot. It begins when the form opens, so it is mostly done before they press
 * Send, and they only see it when it wants a tap from them. Its script loads with the form, never before.
 */
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Milliseconds that Send waits for it, unless it waits for them. */
const PATIENCE = 20_000;

export interface Turnstile {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
type Page = Window & { turnstile?: Turnstile };

let script: Promise<Turnstile | null> | null = null;
function load(): Promise<Turnstile | null> {
  const own = (window as Page).turnstile;
  if (own) return Promise.resolve(own);
  script ??= new Promise((done) => {
    const tag = document.createElement("script");
    Object.assign(tag, { src: SCRIPT, async: true });
    tag.onload = () => done((window as Page).turnstile ?? null);
    tag.onerror = () => {
      // Another try loads it again.
      tag.remove();
      script = null;
      done(null);
    };
    document.head.append(tag);
  });
  return script;
}

export class Robot {
  private api: Turnstile | null = null;
  private id: string | null = null;
  /** Good for one report, and for some five minutes. */
  private ready: string | null = null;
  private wants: ((token: string | null) => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private over = false;
  private asks = false;
  /** Somebody had one already, or it failed: the next one needs a new check. */
  private used = false;

  /** `onAsks`: it wants a tap, in `box`, or it no longer does. */
  constructor(
    private readonly box: HTMLElement,
    private readonly siteKey: string,
    private readonly onAsks: (asks: boolean) => void,
    private readonly loads: () => Promise<Turnstile | null> = load,
  ) {
    void this.begin();
  }

  private async begin() {
    this.api = await this.loads().catch(() => null);
    if (this.over) return;
    if (!this.api) return this.give(null);
    this.id = this.api.render(this.box, {
      sitekey: this.siteKey,
      ...{ appearance: "interaction-only", "refresh-expired": "never", retry: "never" },
      callback: (token: string) => {
        this.ask(false);
        this.ready = token;
        if (this.wants) this.give(token);
      },
      "error-callback": () => {
        this.ask(false);
        this.give(null);
        // Handled. Else it complains in the console.
        return true;
      },
      // Nobody used it. The next one is there before they press Send.
      "expired-callback": () => {
        this.ready = null;
        this.again();
      },
      "before-interactive-callback": () => this.ask(true),
      "after-interactive-callback": () => this.ask(false),
    });
  }
  private again() {
    if (this.api && this.id !== null) this.api.reset(this.id);
    else void this.begin();
  }
  private ask(asks: boolean) {
    if (this.over || asks === this.asks) return;
    this.asks = asks;
    // Nobody is hurried while they look for the right pictures.
    if (asks) clearTimeout(this.timer);
    this.onAsks(asks);
  }
  private give(token: string | null) {
    clearTimeout(this.timer);
    const { wants } = this;
    this.wants = null;
    // It failed before they pressed Send. Then that begins another one, instead of waiting for this one.
    if (!token) this.used = true;
    if (!wants) return;
    if (token) this.ready = null;
    wants(token);
  }

  /** For one report. Null: it cannot be reached, or it said no. The next one starts again. */
  token(): Promise<string | null> {
    const { ready } = this;
    if (ready) {
      this.ready = null;
      this.used = true;
      return Promise.resolve(ready);
    }
    return new Promise((done) => {
      this.wants = done;
      if (this.used) this.again();
      this.used = true;
      if (!this.asks) this.timer = setTimeout(() => this.give(null), PATIENCE);
    });
  }

  remove() {
    this.over = true;
    this.give(null);
    if (this.api && this.id !== null) this.api.remove(this.id);
  }
}
