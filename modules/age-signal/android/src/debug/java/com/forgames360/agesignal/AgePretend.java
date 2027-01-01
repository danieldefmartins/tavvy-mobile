package com.forgames360.agesignal;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.TaskCompletionSource;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsAccessResult;
import com.google.android.play.agesignals.AgeSignalsException;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.AgeSignalsResult;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.ApplicableAgeFeaturesResult;
import com.google.android.play.agesignals.model.AgeSignalsErrorCode;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Only for tests, never in a store build. Words separated by spaces, the same as on the iPhone:
 * no | error | yes, then under13 13-15 16-17 adult refuse verify fail, and slow (eight seconds each), window (a pretend question).
 */
final class AgePretend implements AgeSignalsManager {

    private static final String TAG = "AGE_PRETEND";
    private final List<String> words;

    AgePretend(String words) {
        this.words = Arrays.asList(words.split(" "));
    }

    private <T> Task<T> answer(T value) {
        TaskCompletionSource<T> later = new TaskCompletionSource<>();
        Runnable tell = () -> {
            if (value != null) later.setResult(value);
            else later.setException(new AgeSignalsException(AgeSignalsErrorCode.NETWORK_ERROR));
        };
        if (words.contains("slow")) new Handler(Looper.getMainLooper()).postDelayed(tell, 8000);
        else tell.run();
        return later.getTask();
    }

    @Override
    public Task<ApplicableAgeFeaturesResult> getApplicableAgeFeatures(ApplicableAgeFeaturesRequest request) {
        Log.i(TAG, "asked: is it required?");
        boolean yes = words.contains("yes");
        if (!yes && !words.contains("no")) return answer(null);
        return answer(ApplicableAgeFeaturesResult.builder().setFeatures(yes ? Collections.singleton(ApplicableAgeFeature.MANDATORY_SHARING) : Collections.emptySet()).build());
    }

    @Override
    public Task<AgeSignalsAccessResult> requestAgeSignalsAccess(AgeSignalsAccessRequest request) {
        Log.i(TAG, "asked: the question");
        if (words.contains("fail")) return answer(null);
        int status = words.contains("refuse") ? AgeSignalsStatus.NOT_SHARED : words.contains("verify") ? AgeSignalsStatus.VERIFICATION_REQUIRED : AgeSignalsStatus.SHARED;
        if (!words.contains("window")) return answer(access(status));
        TaskCompletionSource<AgeSignalsAccessResult> later = new TaskCompletionSource<>();
        Activity screen = request.activity();
        new AlertDialog.Builder(screen)
            .setTitle("Pretend age question")
            .setMessage("Only in test builds")
            .setPositiveButton("Share", (d, w) -> later.setResult(access(status)))
            .setNegativeButton("Don't share", (d, w) -> later.setResult(access(AgeSignalsStatus.NOT_SHARED)))
            .setOnCancelListener((d) -> later.setResult(access(AgeSignalsStatus.NOT_SHARED)))
            .show();
        return later.getTask();
    }

    private static AgeSignalsAccessResult access(int status) {
        return AgeSignalsAccessResult.builder().setAgeSignalsStatus(status).build();
    }

    @Override
    public Task<AgeSignalsResult> checkAgeSignals(AgeSignalsRequest request) {
        AgeSignalsResult.Builder r = AgeSignalsResult.builder();
        if (words.contains("under13")) r.setAgeLower(0).setAgeUpper(12);
        else if (words.contains("13-15")) r.setAgeLower(13).setAgeUpper(15);
        else if (words.contains("16-17")) r.setAgeLower(16).setAgeUpper(17);
        else if (words.contains("adult")) r.setAgeLower(18);
        return answer(r.build());
    }
}
