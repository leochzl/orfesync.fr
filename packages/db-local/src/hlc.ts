/** Hybrid Logical Clock : "ppppppppppppppp-cccc-deviceId" — comparable lexicographiquement. */
export class HlcClock {
  private last = 0;
  private counter = 0;
  constructor(private deviceId: string) {}

  now(): string {
    const pt = Date.now();
    if (pt > this.last) {
      this.last = pt;
      this.counter = 0;
    } else this.counter++;
    return HlcClock.format(this.last, this.counter, this.deviceId);
  }

  /** À appeler en recevant une HLC distante. */
  receive(remote: string): void {
    const { pt, c } = HlcClock.parse(remote);
    const now = Date.now();
    if (pt > this.last && pt > now) {
      this.last = pt;
      this.counter = c + 1;
    } else if (pt === this.last) this.counter = Math.max(this.counter, c) + 1;
    else if (now > this.last) {
      this.last = now;
      this.counter = 0;
    }
  }

  static format(pt: number, c: number, dev: string) {
    return `${pt.toString().padStart(15, '0')}-${c.toString(36).padStart(4, '0')}-${dev}`;
  }
  static parse(h: string) {
    const [pt, c] = h.split('-');
    return { pt: Number(pt), c: parseInt(c ?? '0', 36) };
  }
}
