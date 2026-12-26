package org.manchestermakerspace.portal;

import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "MakerspaceGiftPdf")
public class MakerspaceGiftPdfPlugin extends Plugin {
    private ActivityResultLauncher<String> createDocument;
    // Keep the bearer PDF in memory only. Capacitor's startActivityForResult
    // would serialize the full call into the activity's saved state.
    private PluginCall pending;

    @Override public void load() {
        createDocument = bridge.registerForActivityResult(
            new ActivityResultContracts.CreateDocument("application/pdf"), this::onDestination);
    }

    @PluginMethod public void save(PluginCall call) {
        String filename = call.getString("filename", "");
        if (!filename.matches("gift-[0-9]+\\.pdf") || call.getString("base64", "").isEmpty()) {
            call.reject("Invalid gift PDF.");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (pending != null) {
                call.reject("A gift PDF save is already in progress.");
                return;
            }
            pending = call;
            try {
                createDocument.launch(filename);
            } catch (RuntimeException error) {
                pending = null;
                call.reject("Could not open the document picker.");
            }
        });
    }

    private void onDestination(Uri destination) {
        PluginCall call = pending;
        pending = null;
        if (call == null) return; // The app was restarted while the picker was open.
        if (destination == null) {
            call.resolve(); // The user cancelled.
            return;
        }
        if (!"content".equals(destination.getScheme())) {
            call.reject("Invalid save location.");
            return;
        }
        execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(destination)) {
                if (out == null) throw new IOException();
                out.write(Base64.decode(call.getString("base64"), Base64.NO_WRAP));
            } catch (IOException | RuntimeException error) {
                call.reject("Could not save the gift PDF.");
                return;
            }
            call.resolve();
        });
    }
}
