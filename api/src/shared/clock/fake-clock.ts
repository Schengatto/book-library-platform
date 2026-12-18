import type { BusinessClock } from "./business-clock";

const millisecondsPerHour = 3_600_000;
const millisecondsPerDay = 24 * millisecondsPerHour;

export class FakeClock implements BusinessClock {
  private currentTime: number;

  constructor(start: Date) {
    this.currentTime = start.getTime();
  }

  now(): Date {
    return new Date(this.currentTime);
  }

  advance(by: { days?: number; hours?: number }): void {
    this.currentTime += (by.days ?? 0) * millisecondsPerDay + (by.hours ?? 0) * millisecondsPerHour;
  }

  set(instant: Date): void {
    this.currentTime = instant.getTime();
  }
}
