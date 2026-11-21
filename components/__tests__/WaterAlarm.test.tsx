import {act, fireEvent} from "@testing-library/react-native";
import React from "react";

import WaterAlarm from "@/components/WaterAlarm";
import {WATER_ALARM} from "@/constants/brewCopy";
import {__resetWaterWatch} from "@/hooks/useWaterAlarm";
import {WATER_ALARM_LIMIT_MS} from "@/library/brew/waterAlarm";
import type {BrewPhase} from "@/library/machine/Machine";
import {MACHINE_STATE, type Notification} from "@/library/machine/protocol";
import {renderWithProviders} from "@/test-utils/render";

const mockStart = jest.fn();
const mockStop = jest.fn();
let mockRun: object | null = null;
let mockOnPhase: (phase: BrewPhase) => void = () => {};
let mockOnFrame: (direction: string, frame: Uint8Array, parsed: Notification) => void = () => {};

jest.mock("@/library/waterAlarmSound", () => ({
    startWaterAlarmSound: () => mockStart(),
    stopWaterAlarmSound: () => mockStop()
}));

jest.mock("@/hooks/useLiveBrew", () => ({
    useLiveBrew: () => ({run: mockRun})
}));

jest.mock("@/hooks/useMachine", () => ({
    sharedMachine: () => ({
        onPhase: (listener: (phase: BrewPhase) => void) => {
            mockOnPhase = listener;
            return () => {};
        },
        onFrame: (listener: (direction: string, frame: Uint8Array, parsed: Notification) => void) => {
            mockOnFrame = listener;
            return () => {};
        }
    })
}));

const POURING: BrewPhase = {name: "pouring", pour: 1, pours: 1};
const STILL = [
    {at: 0, water: 10, cup: 0, pour: 1},
    {at: 1000, water: 20, cup: 0, pour: 1},
    {at: 7000, water: 20, cup: 0, pour: 1}
];

function warn(): void {
    mockOnFrame("received", new Uint8Array(), {kind: "status", state: MACHINE_STATE.NO_WATER});
}

beforeEach(() => {
    mockStart.mockClear();
    mockStop.mockClear();
    mockRun = null;
    __resetWaterWatch();
});

describe("WaterAlarm", () => {
    it("shows nothing and plays nothing in an ordinary brew", async () => {
        mockRun = {phase: POURING, holding: false, activeIndex: 0, samples: STILL.slice(0, 2)};
        const {queryByTestId} = await renderWithProviders(<WaterAlarm/>);
        await act(async () => {
            mockOnPhase(POURING);
            warn();
        });
        expect(queryByTestId("water-alarm")).toBeNull();
        expect(mockStart).not.toHaveBeenCalled();
    });

    it("says so and chimes when the water stops after a warning, until silenced", async () => {
        mockRun = {phase: POURING, holding: true, activeIndex: 0, samples: STILL};
        const {getByTestId, queryByTestId, getByText} = await renderWithProviders(<WaterAlarm/>);
        // The water was already still when the warning came.
        await act(async () => {
            mockOnPhase(POURING);
            warn();
        });
        expect(getByText(WATER_ALARM.message)).toBeTruthy();
        expect(mockStart).toHaveBeenCalledTimes(1);

        await act(async () => {
            fireEvent.press(getByTestId("water-alarm-silence"));
        });
        expect(mockStop).toHaveBeenCalled();
        expect(getByTestId("water-alarm")).toBeTruthy();
        expect(queryByTestId("water-alarm-silence")).toBeNull();
    });

    it("chimes for a no-water failure after grinding and gives up by itself in the end", async () => {
        const {getByTestId, queryByTestId} = await renderWithProviders(<WaterAlarm/>);
        jest.useFakeTimers();
        try {
            await act(async () => {
                mockOnPhase({name: "grinding"});
                mockOnPhase({name: "failed", reason: "noWater"});
            });
            expect(getByTestId("water-alarm")).toBeTruthy();
            expect(mockStart).toHaveBeenCalledTimes(1);
            await act(async () => {
                jest.advanceTimersByTime(WATER_ALARM_LIMIT_MS + 10);
            });
            expect(mockStop).toHaveBeenCalled();
            expect(queryByTestId("water-alarm")).toBeNull();
        } finally {
            jest.useRealTimers();
        }
    });
});
