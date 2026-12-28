package app.mikraal.platform.push;

import java.util.Map;
import java.util.UUID;

/**
 * Package 11. Push to a browser that has the families app (Web Push): {@link WebPushChannel}, or locally
 * {@link LocalPushChannel}. An addition: email is the channel that guarantees the delivery. Anyone can see a locked
 * screen: a push never carries health data, amounts, reasons, people's names nor text written by a person.
 */
public interface PushChannel {

    /**
     * What the browser gave the app when the person allowed notifications. The endpoint is a capability: whoever has it
     * can write to it, so neither it nor the keys are ever logged.
     *
     * @param endpoint where the push service takes the messages; only those {@link PushEndpoints} accepts
     * @param p256dh   the browser's public key, base64url
     * @param auth     its secret, base64url
     */
    record Subscription(String endpoint, String p256dh, String auth) {

        @Override
        public String toString() {
            return "Subscription[hidden]";
        }
    }

    /**
     * @param id   the notification's: the same in every attempt, so that a repeated delivery replaces the first one
     *             instead of showing twice
     * @param data what the app opens when it is tapped: identifiers only
     */
    record Push(UUID id, Subscription to, String title, String body, Map<String, String> data) {
    }

    enum Result {
        SENT,
        /** The push service no longer knows the subscription: it is not tried again. */
        UNREGISTERED
    }

    /** Any exception means that it was not sent and can be tried again later. */
    Result send(Push push);
}
