import {WaterWatch, flatSeconds, lowWaterFrame} from "@/library/brew/waterAlarm";
import {EVENT, MACHINE_STATE, type Notification} from "@/library/machine/protocol";

const LOW_STATUS: Notification = {kind: "status", state: MACHINE_STATE.NO_WATER};
const LOW_EVENT: Notification = {kind: "event", code: EVENT.WATER_LOW, value: 0};
const POURING = {name: "pouring", pour: 1, pours: 2} as const;

function info(waterFeed: "tank" | "tap", waterEnough: boolean): Notification {
    return {kind: "info", waterFeed, waterEnough} as unknown as Notification;
}

describe("a low-water frame", () => {
    it("is the no-water state, the low-water event, or a tank that reports low", () => {
        expect(lowWaterFrame(LOW_STATUS)).toBe(true);
        expect(lowWaterFrame(LOW_EVENT)).toBe(true);
        expect(lowWaterFrame(info("tank", false))).toBe(true);
    });

    it("is not a full tank, a plumbed machine, another state or a weight", () => {
        expect(lowWaterFrame(info("tank", true))).toBe(false);
        expect(lowWaterFrame(info("tap", false))).toBe(false);
        expect(lowWaterFrame({kind: "status", state: MACHINE_STATE.IDLE})).toBe(false);
        expect(lowWaterFrame({kind: "waterWeight", grams: 0})).toBe(false);
    });
});

describe("how long the water has stood still", () => {
    it("counts back to the last rise in the stage", () => {
        const samples = [
            {at: 0, water: 10, cup: 0, pour: 1},
            {at: 1000, water: 20, cup: 0, pour: 1},
            {at: 3000, water: 20.2, cup: 0, pour: 1},
            {at: 7500, water: 20.3, cup: 0, pour: 1}
        ];
        expect(flatSeconds(samples, 1)).toBe(6.5);
    });

    it("is zero while the water is rising, with one reading, and for another stage", () => {
        const rising = [{at: 0, water: 10, cup: 0, pour: 1}, {at: 4000, water: 30, cup: 0, pour: 1}];
        expect(flatSeconds(rising, 1)).toBe(0);
        expect(flatSeconds([rising[0]], 1)).toBe(0);
        expect(flatSeconds(rising, 2)).toBe(0);
    });
});

describe("the water watch", () => {
    it("rings for a no-water failure once grinding had begun", () => {
        const watch = new WaterWatch();
        watch.phase({name: "sending"});
        watch.phase({name: "grinding"});
        watch.phase({name: "failed", reason: "noWater"});
        expect(watch.snapshot()).toEqual({out: true, ringing: true, cause: "failed"});
    });

    it("stays quiet for a brew that had not started", () => {
        const watch = new WaterWatch();
        watch.phase({name: "sending"});
        watch.phase({name: "pressPlay"});
        watch.phase({name: "failed", reason: "noWater"});
        expect(watch.snapshot().out).toBe(false);
        watch.phase({name: "waking"});
        watch.phase({name: "failed", reason: "blocked", block: "noWater"});
        expect(watch.snapshot().out).toBe(false);
    });

    it("stays quiet for a warning in a brew that keeps pouring", () => {
        const watch = new WaterWatch();
        watch.phase(POURING);
        watch.frame(LOW_EVENT);
        watch.frame(LOW_STATUS);
        expect(watch.snapshot().out).toBe(false);
        watch.phase({name: "done"});
        expect(watch.snapshot().out).toBe(false);
    });

    it("stays quiet for still water with no warning", () => {
        const watch = new WaterWatch();
        watch.phase(POURING);
        watch.still(true);
        expect(watch.snapshot().out).toBe(false);
    });

    it("rings for still water after a warning, and stops when the water moves", () => {
        const watch = new WaterWatch();
        const heard = jest.fn();
        watch.subscribe(heard);
        watch.phase(POURING);
        watch.frame(LOW_STATUS);
        watch.still(true);
        expect(watch.snapshot()).toEqual({out: true, ringing: true, cause: "stalled"});
        watch.still(false);
        expect(watch.snapshot()).toEqual({out: false, ringing: false, cause: null});
        expect(heard).toHaveBeenCalledTimes(2);
    });

    it("ignores a warning from before the brew began", () => {
        const watch = new WaterWatch();
        watch.frame(LOW_STATUS);
        watch.phase(POURING);
        watch.still(true);
        expect(watch.snapshot().out).toBe(false);
    });

    it("keeps the message and drops the sound when a stall is silenced, then rings for the next one", () => {
        const watch = new WaterWatch();
        watch.phase(POURING);
        watch.frame(LOW_EVENT);
        watch.still(true);
        watch.silence();
        expect(watch.snapshot()).toEqual({out: true, ringing: false, cause: "stalled"});
        watch.still(false);
        watch.still(true);
        expect(watch.snapshot().ringing).toBe(true);
    });

    it("stops when the brew is cancelled", () => {
        const watch = new WaterWatch();
        watch.phase(POURING);
        watch.frame(LOW_EVENT);
        watch.still(true);
        watch.phase({name: "cancelled"});
        expect(watch.snapshot().out).toBe(false);
    });

    it("rings when the machine walks back unfinished after a warning, and not without one", () => {
        const warned = new WaterWatch();
        warned.phase(POURING);
        warned.frame(LOW_EVENT);
        warned.phase({name: "failed", reason: "stopped"});
        expect(warned.snapshot()).toEqual({out: true, ringing: true, cause: "failed"});

        const plain = new WaterWatch();
        plain.phase(POURING);
        plain.phase({name: "failed", reason: "stopped"});
        expect(plain.snapshot().out).toBe(false);
    });

    it("clears a failure when silenced, and when the next brew starts", () => {
        const watch = new WaterWatch();
        watch.phase({name: "grinding"});
        watch.phase({name: "failed", reason: "noWater"});
        watch.silence();
        expect(watch.snapshot().out).toBe(false);

        watch.phase({name: "grinding"});
        watch.phase({name: "failed", reason: "noWater"});
        watch.phase({name: "idle"});
        expect(watch.snapshot().out).toBe(true);
        watch.phase({name: "waking"});
        expect(watch.snapshot().out).toBe(false);
    });
});

describe("the order things arrive in", () => {
    it("rings when the warning comes after the water had already stopped", () => {
        const watch = new WaterWatch();
        watch.still(true);
        watch.phase(POURING);
        expect(watch.snapshot().out).toBe(false);
        watch.frame(LOW_EVENT);
        expect(watch.snapshot()).toEqual({out: true, ringing: true, cause: "stalled"});
    });
});
