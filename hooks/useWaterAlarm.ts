import {useEffect, useSyncExternalStore} from "react";

import {useLiveBrew} from "@/hooks/useLiveBrew";
import {sharedMachine} from "@/hooks/useMachine";
import {
    WATER_ALARM_LIMIT_MS, WATER_STALL_SECONDS, WaterWatch, flatSeconds, type WaterAlarmView
} from "@/library/brew/waterAlarm";
import {startWaterAlarmSound, stopWaterAlarmSound} from "@/library/waterAlarmSound";

let watch: WaterWatch | null = null;

/** The one watch, listening to the one machine from the first time it is asked for. */
export function sharedWaterWatch(): WaterWatch {
    if (watch === null) {
        const made = new WaterWatch();
        const machine = sharedMachine();
        machine.onPhase((phase) => made.phase(phase));
        machine.onFrame((direction, _frame, parsed) => {
            if (direction === "received") made.frame(parsed);
        });
        watch = made;
    }
    return watch;
}

/**
 * Fork-only: the out-of-water alarm, for the one place that shows it.
 *
 * Feeds the watch the one thing the machine does not say outright, that the
 * water has stopped moving, and plays the chime while the watch wants it.
 */
export function useWaterAlarm(): WaterAlarmView & {silence: () => void} {
    const shared = sharedWaterWatch();
    const view = useSyncExternalStore(shared.subscribe, shared.snapshot, shared.snapshot);
    const {run} = useLiveBrew();

    const still = run !== null && run.holding && run.activeIndex !== null
        && (run.phase.name === "pouring" || run.phase.name === "bypass")
        && flatSeconds(run.samples, run.activeIndex + 1) >= WATER_STALL_SECONDS;
    useEffect(() => {
        shared.still(still);
    }, [shared, still]);

    useEffect(() => {
        if (!view.ringing) return;
        startWaterAlarmSound();
        const limit = setTimeout(() => shared.silence(), WATER_ALARM_LIMIT_MS);
        return () => {
            clearTimeout(limit);
            stopWaterAlarmSound();
        };
    }, [shared, view.ringing]);

    return {...view, silence: () => shared.silence()};
}

/** Tests only. */
export function __resetWaterWatch(): void {
    watch = null;
}
