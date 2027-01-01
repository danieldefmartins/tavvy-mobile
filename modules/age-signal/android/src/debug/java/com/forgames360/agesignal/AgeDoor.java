package com.forgames360.agesignal;

import android.app.Activity;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;

/** Test builds only. adb shell am start -n <app>/<activity> --es age_pretend "yes 13-15" makes a pretend Google answer, see AgePretend. */
public final class AgeDoor {

    private AgeDoor() {}

    public static AgeSignal open(Activity screen) {
        String words = screen.getIntent().getStringExtra("age_pretend");
        AgeSignalsManager google = words == null ? AgeSignalsManagerFactory.create(screen.getApplicationContext()) : new AgePretend(words);
        return new AgeSignal(google, screen.getMainExecutor());
    }
}
