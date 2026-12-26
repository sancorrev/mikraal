package app.mikraal.platform.push;

import java.util.Map;
import java.util.UUID;

/**
 * Package 11. Push to a phone. The real services (APNs and FCM) are pending behind this interface, with no credentials
 * in the repository; locally, {@link LocalPushChannel}. Anyone can see a locked screen: a push never carries health
 * data, amounts, reasons, people's names nor text written by a person.
 */
public interface PushChannel {

    /**
     * @param id    the notification's: the same in every attempt, so an adapter can pass it as the collapse id and a
     *              repeated delivery replaces the first one instead of showing twice
     * @param token the device's credential at the push service: never logged
     * @param data  what the app opens when it is tapped: identifiers only
     */
    record Push(UUID id, String platform, String token, String title, String body, Map<String, String> data) {
    }

    enum Result {
        SENT,
        /** The push service no longer knows the device: it is not tried again. */
        UNREGISTERED
    }

    /** Any exception means that it was not sent and can be tried again later. */
    Result send(Push push);
}
