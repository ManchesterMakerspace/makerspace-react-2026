package org.manchestermakerspace.portal;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(MakerspaceNfcPlugin.class);
        registerPlugin(MakerspaceCookiesPlugin.class);
        registerPlugin(MakerspaceGiftPdfPlugin.class);
        super.onCreate(state);
    }
}
