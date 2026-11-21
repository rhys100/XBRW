import type {AudioPlayer} from "expo-audio";

/**
 * Fork-only: the out-of-water chime, started and stopped.
 *
 * One looping player, made the first time it is wanted and kept. The file has
 * its own quiet tail, so a plain loop rings about every 2.6 seconds.
 *
 * It plays as media. On Android that is the media volume, which the ringer's
 * silent and vibrate settings do not touch; media turned right down, or Do Not
 * Disturb set to block media, does silence it. On iOS it is asked to play with
 * the silent switch on.
 *
 * The audio module is asked for when the sound is first wanted, not when this
 * file loads, so a build or a test without it loses the chime and nothing
 * else.
 *
 * Nothing here may throw: a phone that cannot play the sound still shows the
 * message, and a brew must never fail over a chime.
 */
let player: AudioPlayer | null = null;
let moded = false;

export function startWaterAlarmSound(): void {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const audio = require("expo-audio") as typeof import("expo-audio");
        if (!moded) {
            moded = true;
            void audio.setAudioModeAsync({playsInSilentMode: true}).catch(() => {});
        }
        if (player === null) {
            player = audio.createAudioPlayer(require("../assets/sounds/water-alarm.wav"));
            player.loop = true;
        }
        void Promise.resolve(player.seekTo(0)).catch(() => {});
        player.play();
    } catch {
        // The message is still on the screen.
    }
}

export function stopWaterAlarmSound(): void {
    try {
        player?.pause();
    } catch {
        // Nothing to do about a player that will not stop being asked.
    }
}
