package com.forgames360.agesignal;

import android.app.Activity;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;

/** Store builds: always the real Google. Test builds have another file with this name (folder pretend). */
public final class AgeDoor {

    private AgeDoor() {}

    public static AgeSignal open(Activity screen) {
        AgeSignalsManager google = AgeSignalsManagerFactory.create(screen.getApplicationContext());
        return new AgeSignal(google, screen.getMainExecutor());
    }
}
