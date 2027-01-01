package com.forgames360.agesignal;

import android.app.Activity;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;
import java.util.concurrent.Executor;

/**
 * Google's part of the age signal: Play Age Signals 0.0.6. The same file goes into the Godot plugin and the Capacitor apps.
 * Written from developer.android.com/google/play/age-signals, 2027-01-01.
 *
 * It keeps nothing, sends nothing and logs nothing. Google's install number and the other fields are never read.
 */
public final class AgeSignal {

    public interface Told {
        /** result: yes, no, error for check. shared, refused, error for ask. group: unknown, under13, 13-15, 16-17, adult. */
        void told(String result, String group);
    }

    private final AgeSignalsManager google;
    private final Executor where;

    public AgeSignal(AgeSignalsManager google, Executor where) {
        this.google = google;
        this.where = where;
    }

    /** Does a law ask for it, for this person? Shows nothing. */
    public void check(Told to) {
        try {
            google.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
                .addOnSuccessListener(where, (r) -> to.told(r.features().contains(ApplicableAgeFeature.MANDATORY_SHARING) ? "yes" : "no", "unknown"))
                .addOnFailureListener(where, (e) -> to.told("error", "unknown"))
                .addOnCanceledListener(where, () -> to.told("error", "unknown"));
        } catch (Exception | LinkageError e) {
            to.told("error", "unknown");
        }
    }

    /** Asks in Google's own way. Only after check said yes. Where the law says so, Google answers without a question. */
    public void ask(Activity screen, Told to) {
        try {
            google.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(screen).build())
                .addOnSuccessListener(where, (r) -> {
                    Integer status = r.ageSignalsStatus();
                    if (status != null && status == AgeSignalsStatus.SHARED) read(to);
                    // Not shared is an answer. "Verify first" is none yet: the person does that in the Play Store, we try again at the next start.
                    else to.told(status != null && status == AgeSignalsStatus.NOT_SHARED ? "refused" : "error", "unknown");
                })
                .addOnFailureListener(where, (e) -> to.told("error", "unknown"))
                .addOnCanceledListener(where, () -> to.told("error", "unknown"));
        } catch (Exception | LinkageError e) {
            to.told("error", "unknown");
        }
    }

    private void read(Told to) {
        try {
            google.checkAgeSignals(AgeSignalsRequest.builder().build())
                .addOnSuccessListener(where, (r) -> to.told("shared", group(r.ageLower(), r.ageUpper())))
                .addOnFailureListener(where, (e) -> to.told("error", "unknown"))
                .addOnCanceledListener(where, () -> to.told("error", "unknown"));
        } catch (Exception | LinkageError e) {
            to.told("error", "unknown");
        }
    }

    /** The words of all our games. Regional rules may send other limits than ours: then the youngest possible age counts. */
    static String group(Integer lower, Integer upper) {
        if (lower == null && upper == null) return "unknown";
        int from = lower == null ? 0 : lower;
        return from >= 18 ? "adult" : from >= 16 ? "16-17" : from >= 13 ? "13-15" : "under13";
    }
}
