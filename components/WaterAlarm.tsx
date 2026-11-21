import React from "react";
import {Pressable, StyleSheet, Text, View} from "react-native";
import {useSafeAreaInsets} from "react-native-safe-area-context";

import {WATER_ALARM} from "@/constants/brewCopy";
import {waterAlarmColours} from "@/constants/colors";
import {useWaterAlarm} from "@/hooks/useWaterAlarm";

/**
 * Fork-only: the machine has run out of water in the middle of a brew.
 *
 * Mounted beside the navigator, like the brew bar, so it is said on whatever
 * screen is open. It sits over the top of the screen rather than taking a row,
 * so nothing underneath moves when it arrives.
 */
export default function WaterAlarm() {
    const alarm = useWaterAlarm();
    const insets = useSafeAreaInsets();
    if (!alarm.out) return null;
    return (
        <View testID="water-alarm" accessibilityRole="alert" accessibilityLiveRegion="assertive"
              style={[styles.band, {paddingTop: insets.top + 10}]}>
            <Text style={styles.message} testID="water-alarm-message">{WATER_ALARM.message}</Text>
            {alarm.ringing && (
                <Pressable testID="water-alarm-silence" accessibilityRole="button"
                           accessibilityLabel={WATER_ALARM.silenceLabel} hitSlop={8}
                           onPress={alarm.silence} style={styles.button}>
                    <Text style={styles.buttonText}>{WATER_ALARM.silence}</Text>
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    band: {
        position: "absolute", top: 0, left: 0, right: 0, zIndex: 50, elevation: 50,
        flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
        paddingHorizontal: 16, paddingBottom: 10, backgroundColor: waterAlarmColours.ground
    },
    message: {flex: 1, color: waterAlarmColours.text, fontSize: 17, fontWeight: "700"},
    button: {
        minHeight: 44, minWidth: 96, paddingHorizontal: 16, borderRadius: 22,
        alignItems: "center", justifyContent: "center", backgroundColor: waterAlarmColours.button
    },
    buttonText: {color: waterAlarmColours.buttonText, fontSize: 15, fontWeight: "800", letterSpacing: 0.5}
});
