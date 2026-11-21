import type {BrewSample} from "@/library/brew/BrewRecord";
import {NOISE_FLOOR_ML} from "@/library/brew/stalls";
import type {BrewPhase} from "@/library/machine/Machine";
import {EVENT, MACHINE_STATE, type Notification} from "@/library/machine/protocol";

/**
 * Fork-only: the out-of-water alarm.
 *
 * The machine code is careful, for good reason, not to end a brew over a water
 * reading: the status and the event that say "no water" are level warnings,
 * and both have been captured in brews that finished normally. So a warning
 * alone rings nothing here. The alarm wants one of three things:
 *
 * - the brew failed with `noWater` after it had begun (grinding or later);
 * - the brew failed with `stopped` (the machine walked back to its loaded
 *   screen unfinished) in a run that had a low-water warning;
 * - the water has stood still for a few seconds in a stage that still owes
 *   millilitres, in a run that had a low-water warning.
 *
 * A brew that was refused before it began is none of these. It has its own
 * message on the brew screen and makes no sound.
 */

/** How long the water has to stand still, with a warning seen, before the alarm. */
export const WATER_STALL_SECONDS = 5;

/** The longest the alarm rings unanswered. A bar that has closed should not chime all night. */
export const WATER_ALARM_LIMIT_MS = 10 * 60 * 1000;

const BEGUN: ReadonlySet<string> = new Set(["grinding", "pouring", "bypass", "settling"]);
const FRESH: ReadonlySet<string> = new Set(["waking", "sending", "readyToStart", "armed", "pressPlay"]);
const ENDED: ReadonlySet<string> = new Set(["done", "cancelled"]);

/** Whether a frame from the machine is one of its low-water warnings. */
export function lowWaterFrame(parsed: Notification): boolean {
    if (parsed.kind === "status") return parsed.state === MACHINE_STATE.NO_WATER;
    if (parsed.kind === "event") return parsed.code === EVENT.WATER_LOW;
    if (parsed.kind === "info") return parsed.waterFeed === "tank" && !parsed.waterEnough;
    return false;
}

/**
 * Seconds since the water last rose, by the readings of one stage.
 *
 * Zero with fewer than two readings: a stall has to have been seen, and a
 * quiet radio is not one.
 */
export function flatSeconds(samples: readonly BrewSample[], stage: number): number {
    let last: BrewSample | undefined;
    let since: BrewSample | undefined;
    for (let i = samples.length - 1; i >= 0; i--) {
        const s = samples[i];
        if (s.pour !== stage) continue;
        if (last === undefined) {
            last = s;
            since = s;
            continue;
        }
        if (last.water - s.water > NOISE_FLOOR_ML) break;
        since = s;
    }
    if (last === undefined || since === undefined) return 0;
    return Math.max(0, (last.at - since.at) / 1000);
}

export type WaterAlarmView = {
    /** The machine is out of water in a brew that had begun. The message shows. */
    out: boolean;
    /** The sound should be playing. */
    ringing: boolean;
    /** Which of the two ways it was found, for the log and the bridge. */
    cause: "failed" | "stalled" | null;
};

const QUIET: WaterAlarmView = {out: false, ringing: false, cause: null};

/**
 * What one brew has said about its water, and whether the alarm is wanted.
 *
 * Fed the machine's phases and frames and, from the brew screen's own data,
 * whether the water is standing still. Holds no timers and plays nothing.
 */
export class WaterWatch {
    private begun = false;
    private low = false;
    private failed = false;
    private isStill = false;
    private silenced = false;
    private view: WaterAlarmView = QUIET;
    private listeners = new Set<() => void>();

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    snapshot = (): WaterAlarmView => this.view;

    phase(phase: BrewPhase): void {
        if (BEGUN.has(phase.name)) {
            this.begun = true;
            // Water moving again, or a new brew under way: an old failure is over.
            this.failed = false;
        } else if (phase.name === "failed") {
            if ((phase.reason === "noWater" && this.begun) || (phase.reason === "stopped" && this.low)) {
                this.failed = true;
            }
            this.begun = false;
            this.low = false;
        } else if (ENDED.has(phase.name)) {
            this.reset();
        } else if (FRESH.has(phase.name)) {
            // The start of the next attempt. Nothing carries over from the last.
            this.reset();
        }
        this.publish();
    }

    frame(parsed: Notification): void {
        if (!this.begun || this.low || !lowWaterFrame(parsed)) return;
        this.low = true;
        this.publish();
    }

    /**
     * Whether the live stage has stood still long enough, as the brew data has
     * it. Kept as given: the warning that makes it an alarm may come after.
     */
    still(still: boolean): void {
        if (still === this.isStill) return;
        this.isStill = still;
        this.publish();
    }

    /**
     * The person has heard it.
     *
     * A stall keeps its message, because the brew is still waiting on the
     * tank. A failure has its own screen, so the message goes with the sound.
     */
    silence(): void {
        if (!this.view.out) return;
        this.silenced = true;
        this.failed = false;
        this.publish();
    }

    private reset(): void {
        this.begun = false;
        this.low = false;
        this.failed = false;
    }

    private publish(): void {
        const stalled = this.isStill && this.begun && this.low;
        const out = this.failed || stalled;
        if (!out) this.silenced = false;
        const next: WaterAlarmView = out
            ? {out, ringing: !this.silenced, cause: this.failed ? "failed" : "stalled"}
            : QUIET;
        const was = this.view;
        if (was.out === next.out && was.ringing === next.ringing && was.cause === next.cause) return;
        this.view = next;
        for (const listener of [...this.listeners]) listener();
    }
}
