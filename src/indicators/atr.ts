export class ATR {
  private period: number;
  private value: number = 0;
  private previousClose: number | null = null;
  private trSum: number = 0;
  private count: number = 0;

  constructor(period: number) {
    this.period = period;
  }

  update(high: number, low: number, close: number): number {
    const trueRange = this.previousClose !== null
      ? Math.max(
          high - low,
          Math.abs(high - this.previousClose),
          Math.abs(low - this.previousClose)
        )
      : high - low;

    if (this.count < this.period) {
      this.trSum += trueRange;
      this.count++;
      if (this.count === this.period) {
        this.value = this.trSum / this.period;
      }
    } else {
      this.value = (this.value * (this.period - 1) + trueRange) / this.period;
    }

    this.previousClose = close;
    return this.value || 0;
  }

  isReady(): boolean {
    return this.value !== 0;
  }
}